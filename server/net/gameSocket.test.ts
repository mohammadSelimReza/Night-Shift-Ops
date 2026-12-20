import { describe, it, expect, afterEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { WebSocket } from "ws";
import { startServer } from "../app";
import { FakeMachine } from "./fakeMachine";
import { MachineError } from "../machine/containerManager";
import type { ServerMsg } from "../../shared/protocol";
import type { AiHint } from "../game/gameHub";

const F = path.join(import.meta.dirname, "../content/__fixtures__");
let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

let hub: Awaited<ReturnType<typeof startServer>>["hub"];

async function boot(machine = new FakeMachine(), savePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dq-")), "save.json"), aiHint?: AiHint, idleStopMs?: number) {
  const server = await startServer({
    port: 0, host: "127.0.0.1", machine, savePath, aiHint, allowedOrigins: ["http://localhost:7200"], idleStopMs,
    contentDir: path.join(F, "valid"), sandboxQuestDir: path.join(F, "sandbox"), checkDebounceMs: 20,
  });
  close = server.close;
  hub = server.hub;
  return { machine, savePath, url: `ws://127.0.0.1:${server.port}` };
}

function connect(url: string, origin?: string) {
  const ws = new WebSocket(url, origin ? { origin } : {});
  const inbox: ServerMsg[] = [];
  ws.on("message", (m) => { try { inbox.push(JSON.parse(m.toString())); } catch {} });
  const opened = new Promise((r) => ws.on("open", r));
  const next = (t: ServerMsg["t"]) => expect.poll(() => inbox.find((m) => m.t === t), { timeout: 3000 }).toBeTruthy().then(() => inbox.find((m) => m.t === t)!);
  return { ws, inbox, opened, next, send: (m: object) => ws.send(JSON.stringify(m)) };
}

async function startDemo(url: string) {
  const g = connect(`${url}/ws/game`);
  await g.opened;
  g.send({ t: "hello" });
  await g.next("state");
  g.send({ t: "startQuest", questId: "demo" });
  g.send({ t: "teachDone", questId: "demo" });
  return g;
}

describe("game server", () => {
  it("answers hello with the save and quests", async () => {
    const { url } = await boot();
    const g = connect(`${url}/ws/game`);
    await g.opened;
    g.send({ t: "hello" });
    const state = await g.next("state");
    expect(state).toMatchObject({ save: { quests: { demo: { status: "available" } } }, quests: [{ id: "demo" }] });
  });

  it("runs the quest setup once when the quest starts", async () => {
    const { url, machine } = await boot();
    await startDemo(url);
    await expect.poll(() => machine.setups).toEqual(["demo"]);
  });

  it("checks after Enter and completes the quest once", async () => {
    const { url, machine } = await boot();
    const g = await startDemo(url);
    machine.checks = { one: true, two: true };
    const t = connect(`${url}/ws/terminal`);
    await t.opened;
    t.send({ t: "in", data: "useradd aria\r" });
    t.send({ t: "in", data: "id aria\r" });
    expect(await g.next("objectives")).toMatchObject({ questId: "demo", status: { one: true, two: true } });
    expect(await g.next("questComplete")).toMatchObject({ questId: "demo", xpGained: 100 });
    await new Promise((r) => setTimeout(r, 200));
    expect(g.inbox.filter((m) => m.t === "questComplete")).toHaveLength(1);
  });

  it("reports a machine problem with its fix", async () => {
    const machine = new FakeMachine();
    machine.ensureError = new MachineError("Docker is not reachable", "Start Docker Desktop (or dockerd) and reload.");
    const { url } = await boot(machine);
    const g = connect(`${url}/ws/game`);
    await g.opened;
    g.send({ t: "hello" });
    expect(await g.next("machine")).toMatchObject({ state: "error", message: "Docker is not reachable. Start Docker Desktop (or dockerd) and reload." });
  });

  it("keeps progress across a reconnect and a restart", async () => {
    const first = await boot();
    const g = await startDemo(first.url);
    first.machine.checks = { one: true };
    const t = connect(`${first.url}/ws/terminal`);
    await t.opened;
    t.send({ t: "in", data: "x\r" });
    await g.next("objectives");
    await close!(); close = undefined;
    const second = await boot(new FakeMachine(), first.savePath);
    const g2 = connect(`${second.url}/ws/game`);
    await g2.opened;
    g2.send({ t: "hello" });
    expect(await g2.next("state")).toMatchObject({ save: { quests: { demo: { status: "active", objectivesDone: ["one"] } } } });
  });

  it("reopens the shell when the player exits it", async () => {
    const { url, machine } = await boot();
    await startDemo(url);
    const t = connect(`${url}/ws/terminal`);
    await t.opened;
    await expect.poll(() => machine.shells.length).toBe(1);
    machine.exitShells();
    await expect.poll(() => machine.shells.length).toBe(2);
  });

  it("uses the scripted hint when AI is off", async () => {
    const { url } = await boot();
    const g = await startDemo(url);
    g.send({ t: "hint", questId: "demo" });
    expect(await g.next("hint")).toMatchObject({ level: 1, text: "nudge", source: "script" });
  });

  it("asks the AI with the player's recent commands for levels 1-3, scripted reveal at 4", async () => {
    const seen: any[] = [];
    const ai: AiHint = async (input) => { seen.push(input); return `AI hint ${input.level}`; };
    const { url } = await boot(undefined, undefined, ai);
    const g = await startDemo(url);
    const t = connect(`${url}/ws/terminal`);
    await t.opened;
    t.send({ t: "in", data: "groupadd ops\r" });
    for (let i = 0; i < 4; i++) g.send({ t: "hint", questId: "demo" });
    await expect.poll(() => g.inbox.filter((m) => m.t === "hint").length).toBe(4);
    const hints = g.inbox.filter((m) => m.t === "hint") as Extract<ServerMsg, { t: "hint" }>[];
    expect(hints.map((h) => h.source)).toEqual(["ai", "ai", "ai", "script"]);
    expect(hints[3].text).toBe("reveal");
    expect(seen[0].recentCommands).toContain("groupadd ops");
    expect(seen[0].openObjectives.map((o: any) => o.id)).toEqual(["one", "two"]);
  });

  it("falls back to the scripted hint when the AI fails", async () => {
    const { url } = await boot(undefined, undefined, async () => { throw new Error("down"); });
    const g = await startDemo(url);
    g.send({ t: "hint", questId: "demo" });
    expect(await g.next("hint")).toMatchObject({ text: "nudge", source: "script" });
  });

  it("checks the machine again after an error instead of trusting an old 'ready'", async () => {
    const { url, machine } = await boot();
    const g = connect(`${url}/ws/game`);
    await g.opened;
    g.send({ t: "hello" });
    await g.next("state");
    machine.ensureError = new MachineError("Docker is not reachable", "Start Docker Desktop (or dockerd) and reload.");
    await hub.restore(false);
    const calls = machine.ensureCalls;
    g.send({ t: "hello" });
    await expect.poll(() => machine.ensureCalls).toBeGreaterThan(calls);
  });

  it("rebuilds the machine when the shell dies right after opening", async () => {
    const { url, machine } = await boot();
    const t = connect(`${url}/ws/terminal`);
    await t.opened;
    await expect.poll(() => machine.shells.length).toBe(1);
    machine.exitShells();
    await expect.poll(() => machine.recreates).toBe(1);
  });

  it("merges overlapping restores into one rebuild", async () => {
    const { machine } = await boot();
    machine.delayMs = 100;
    let resets = 0;
    hub.on("machineReset", () => resets++);
    await Promise.all([hub.restore(true), hub.restore(false), hub.restore(false)]);
    expect(machine.recreates).toBe(1);
    expect(resets).toBe(1);
  });

  it("refuses sockets from other websites", async () => {
    const { url } = await boot();
    const evil = new WebSocket(`${url}/ws/terminal`, { origin: "https://evil.example" });
    const outcome = await new Promise((r) => { evil.on("open", () => r("open")); evil.on("error", () => r("rejected")); });
    expect(outcome).toBe("rejected");
    const ok = connect(`${url}/ws/game`, "http://localhost:7200");
    await ok.opened;
  });

  it("keeps hints working after a bad hint request", async () => {
    const { url } = await boot();
    const g = await startDemo(url);
    g.send({ t: "hint", questId: "no-such-quest" });
    g.send({ t: "hint", questId: "demo" });
    expect(await g.next("hint")).toMatchObject({ text: "nudge" });
  });

  it("remembers which world the player is in", async () => {
    const { url, savePath } = await boot();
    const g = connect(`${url}/ws/game`);
    await g.opened;
    g.send({ t: "hello" });
    await g.next("state");
    g.send({ t: "enterWorld", world: "sysadmin" });
    await expect.poll(() => JSON.parse(fs.readFileSync(savePath, "utf8")).world).toBe("sysadmin");
  });

  it("stops an idle machine and starts it again when needed", async () => {
    const { url, machine } = await boot(undefined, undefined, undefined, 150);
    const g = await startDemo(url);
    await expect.poll(() => machine.stops, { timeout: 2000 }).toBeGreaterThan(0);
    const calls = machine.ensureCalls;
    g.send({ t: "hello" });
    await expect.poll(() => machine.ensureCalls).toBeGreaterThan(calls);
  });
});
