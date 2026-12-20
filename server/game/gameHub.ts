import { EventEmitter } from "node:events";
import type { ClientMsg, ServerMsg } from "../../shared/protocol";
import type { Quest } from "../../shared/quest";
import { MachineError, type Machine } from "../machine/containerManager";
import { CheckScheduler } from "../net/checkScheduler";
import type { SaveStore } from "./saveStore";
import type { Session } from "./session";
import type { HintInput } from "../ai/hintPrompt";
import { RateLimiter } from "../ai/rateLimit";
import { TerminalHistory } from "./terminalHistory";

export type AiHint = (input: HintInput) => Promise<string>;

export interface GameHubOptions {
  session: Session;
  store: SaveStore;
  machine: Machine;
  quests: Quest[];
  debounceMs?: number;
  aiHint?: AiHint;
  /** Stop the Linux machine after this long without activity (it restarts on demand). */
  idleStopMs?: number;
}

/** Connects the session, the player's machine and every open socket. */
export class GameHub extends EventEmitter {
  private readonly clients = new Set<(m: ServerMsg) => void>();
  private readonly scheduler: CheckScheduler;
  private readonly limiter = new RateLimiter(6);
  private machineReady: Promise<boolean> | null = null;
  private hints: Promise<void> = Promise.resolve();
  private lastActivity = Date.now();
  private readonly idleTimer: NodeJS.Timeout;
  private restoring: { promise: Promise<void>; rebuild: boolean } | null = null;
  private readonly session: Session;
  private readonly store: SaveStore;
  private readonly machine: Machine;
  private readonly quests: Quest[];
  private readonly aiHint?: AiHint;
  readonly history = new TerminalHistory();

  constructor(opts: GameHubOptions) {
    super();
    this.session = opts.session;
    this.store = opts.store;
    this.machine = opts.machine;
    this.quests = opts.quests;
    this.aiHint = opts.aiHint;
    this.scheduler = new CheckScheduler(() => this.runChecks(), opts.debounceMs);
    const idleMs = opts.idleStopMs ?? 15 * 60_000;
    this.idleTimer = setInterval(() => this.stopIfIdle(idleMs), Math.max(50, Math.min(idleMs / 3, 60_000)));
    this.idleTimer.unref();
  }

  addClient(send: (m: ServerMsg) => void): () => void {
    this.clients.add(send);
    return () => this.clients.delete(send);
  }

  /** Resolves true once the machine is up; reports problems to clients instead of throwing. */
  ready(): Promise<boolean> {
    this.machineReady ??= this.machine.ensure().then(
      () => true,
      (err) => { this.reportMachineError(err); return false; },
    );
    return this.machineReady;
  }

  async handle(msg: ClientMsg, reply: (m: ServerMsg) => void): Promise<void> {
    this.touch();
    switch (msg.t) {
      case "hello":
        reply({ t: "state", save: this.session.snapshot(), quests: this.quests });
        await this.ready();
        return;
      case "startQuest":
        if (this.session.startQuest(msg.questId).status === "teaching") this.save();
        return;
      case "teachDone":
        this.session.teachDone(msg.questId);
        this.save();
        if ((await this.ready()) && this.session.activeQuestId() === msg.questId) {
          await this.machine.runSetup(msg.questId).catch((err) => this.reportMachineError(err));
        }
        return;
      case "hint":
        this.hints = this.hints.then(() => this.giveHint(msg.questId, reply)).catch(() => {});
        return this.hints;
      case "enterWorld":
        this.session.setWorld(msg.world);
        this.save();
        return;
      case "restoreMachine":
        await this.restore(true);
        return;
    }
  }

  onTerminalInput(data: string): void {
    this.touch();
    this.history.input(data);
    if (data.includes("\r") && this.session.activeQuestId()) this.scheduler.poke();
  }

  close(): void {
    clearInterval(this.idleTimer);
  }

  private touch(): void {
    this.lastActivity = Date.now();
  }

  private async stopIfIdle(idleMs: number): Promise<void> {
    if (!this.machineReady || Date.now() - this.lastActivity < idleMs) return;
    this.machineReady = null;
    await this.machine.stop();
  }

  /** Brings the machine back. Overlapping calls share one run; a rebuild request upgrades a pending plain restore. */
  restore(rebuild: boolean): Promise<void> {
    if (this.restoring && (this.restoring.rebuild || !rebuild)) return this.restoring.promise;
    const previous = this.restoring?.promise ?? Promise.resolve();
    const promise = previous.then(() => this.runRestore(rebuild)).finally(() => {
      if (this.restoring?.promise === promise) this.restoring = null;
    });
    this.restoring = { promise, rebuild };
    return promise;
  }

  private async runRestore(rebuild: boolean): Promise<void> {
    this.broadcast({ t: "machine", state: "restarting" });
    try {
      if (rebuild) await this.machine.recreate();
      else await this.machine.ensure();
      this.machineReady = Promise.resolve(true);
      const active = this.session.activeQuestId();
      if (active) await this.machine.runSetup(active);
      this.broadcast({ t: "machine", state: "ready" });
      this.emit("machineReset");
    } catch (err) {
      this.reportMachineError(err);
    }
  }

  /** Hints are answered one at a time so rapid requests arrive in ladder order. */
  private async giveHint(questId: string, reply: (m: ServerMsg) => void): Promise<void> {
    const hint = this.session.nextHint(questId);
    this.save();
    const ai = await this.askAi(questId, hint.level);
    reply({ t: "hint", questId, level: hint.level, text: ai ?? hint.text, source: ai ? "ai" : "script" });
  }

  /** AI hint for ladder levels 1-3; null means use the scripted hint. */
  private async askAi(questId: string, level: number): Promise<string | null> {
    if (!this.aiHint || level > 3 || !this.limiter.allow()) return null;
    const quest = this.session.quest(questId);
    const done = this.session.snapshot().quests[questId].objectivesDone;
    try {
      return await this.aiHint({
        quest,
        level: level as 1 | 2 | 3,
        openObjectives: quest.objectives.filter((o) => !done.includes(o.id)),
        recentCommands: this.history.commands(),
        recentOutput: this.history.output(),
      });
    } catch {
      return null;
    }
  }

  private async runChecks(): Promise<void> {
    const id = this.session.activeQuestId();
    if (!id) return;
    const quest = this.session.quest(id);
    const results = await Promise.all(quest.objectives.map(async (o) => [o.id, await this.machine.runCheck(id, o.id)] as const));
    const outcome = this.session.applyObjectives(id, Object.fromEntries(results));
    const done = this.session.snapshot().quests[id].objectivesDone;
    this.save();
    this.broadcast({ t: "objectives", questId: id, status: Object.fromEntries(quest.objectives.map((o) => [o.id, done.includes(o.id)])) });
    if (outcome.completed) this.broadcast({ t: "questComplete", questId: id, xpGained: outcome.xpGained, clue: quest.clue });
  }

  /** Tells every client what went wrong and how to fix it; the next ready() checks the machine again. */
  reportMachineError(err: unknown): void {
    this.machineReady = null;
    const message = err instanceof MachineError ? `${err.message}. ${err.hint}` : "The machine stopped unexpectedly. Use 'Restore machine'.";
    this.broadcast({ t: "machine", state: "error", message });
  }

  private broadcast(m: ServerMsg): void {
    this.clients.forEach((send) => send(m));
  }

  private save(): void {
    this.store.save(this.session.snapshot());
  }
}
