import { EventEmitter } from "node:events";
import type { ClientMsg, ServerMsg } from "../../shared/protocol";
import type { Quest } from "../../shared/quest";
import { MachineError, type Machine } from "../machine/containerManager";
import { CheckScheduler } from "../net/checkScheduler";
import type { SaveStore } from "./saveStore";
import type { Session } from "./session";

/** Connects the session, the player's machine and every open socket. */
export class GameHub extends EventEmitter {
  private readonly clients = new Set<(m: ServerMsg) => void>();
  private readonly scheduler: CheckScheduler;
  private machineReady: Promise<boolean> | null = null;

  constructor(
    private readonly session: Session,
    private readonly store: SaveStore,
    private readonly machine: Machine,
    private readonly quests: Quest[],
    debounceMs?: number,
  ) {
    super();
    this.scheduler = new CheckScheduler(() => this.runChecks(), debounceMs);
  }

  addClient(send: (m: ServerMsg) => void): () => void {
    this.clients.add(send);
    return () => this.clients.delete(send);
  }

  /** Resolves true once the machine is up; reports problems to clients instead of throwing. */
  ready(): Promise<boolean> {
    this.machineReady ??= this.machine.ensure().then(
      () => true,
      (err) => { this.machineReady = null; this.reportMachineError(err); return false; },
    );
    return this.machineReady;
  }

  async handle(msg: ClientMsg, reply: (m: ServerMsg) => void): Promise<void> {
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
        if ((await this.ready()) && this.session.activeQuestId() === msg.questId) await this.setup(msg.questId);
        return;
      case "hint": {
        const hint = this.session.nextHint(msg.questId);
        this.save();
        reply({ t: "hint", questId: msg.questId, level: hint.level, text: hint.text, source: "script" });
        return;
      }
      case "restoreMachine":
        await this.restore(true);
        return;
    }
  }

  onTerminalInput(data: string): void {
    if (data.includes("\r") && this.session.activeQuestId()) this.scheduler.poke();
  }

  /** Brings the machine back after the shell died; `rebuild` wipes it first. */
  async restore(rebuild: boolean): Promise<void> {
    this.broadcast({ t: "machine", state: "restarting" });
    try {
      if (rebuild) await this.machine.recreate();
      else await this.machine.ensure();
      const active = this.session.activeQuestId();
      if (active) await this.setup(active);
      this.broadcast({ t: "machine", state: "ready" });
      this.emit("machineReset");
    } catch (err) {
      this.reportMachineError(err);
    }
  }

  private async setup(questId: string): Promise<void> {
    await this.machine.runSetup(questId);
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

  private reportMachineError(err: unknown): void {
    const message = err instanceof MachineError ? err.hint : "The machine stopped unexpectedly. Use 'Restore machine'.";
    this.broadcast({ t: "machine", state: "error", message });
  }

  private broadcast(m: ServerMsg): void {
    this.clients.forEach((send) => send(m));
  }

  private save(): void {
    this.store.save(this.session.snapshot());
  }
}
