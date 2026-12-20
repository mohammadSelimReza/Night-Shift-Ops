import { describe, it, expect, afterEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { WebSocket } from "ws";
import { startServer } from "../app";
import { FakeMachine } from "./fakeMachine";
import { MachineError } from "../machine/containerManager";
import type { ServerMsg } from "../../shared/protocol";

const F = path.join(import.meta.dirname, "../content/__fixtures__");
let close: (() => Promise<void>) | undefined;
afterEach(async () => { await close?.(); close = undefined; });

async function boot(machine = new FakeMachine(), savePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dq-")), "save.json")) {
  const server = await startServer({
    port: 0, host: "127.0.0.1", machine, savePath,
    contentDir: path.join(F, "valid"), sandboxQuestDir: path.join(F, "sandbox"), checkDebounceMs: 20,
  });
  close = server.close;
  return { machine, savePath, url: `ws://127.0.0.1:${server.port}` };
}

function connect(url: string) {
  const ws = new WebSocket(url);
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
    expect(await g.next("machine")).toMatchObject({ state: "error", message: "Start Docker Desktop (or dockerd) and reload." });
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
});
