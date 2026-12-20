import { describe, it, expect } from "vitest";
import { CheckScheduler } from "./checkScheduler";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("CheckScheduler", () => {
  it("coalesces rapid pokes into one run", async () => {
    let runs = 0;
    const s = new CheckScheduler(async () => { runs++; }, 50);
    for (let i = 0; i < 5; i++) { s.poke(); await wait(10); }
    await wait(120);
    expect(runs).toBe(1);
  });

  it("never overlaps runs and schedules one follow-up for pokes during a run", async () => {
    let running = 0, maxRunning = 0, runs = 0;
    const s = new CheckScheduler(async () => {
      runs++; running++; maxRunning = Math.max(maxRunning, running);
      await wait(100);
      running--;
    }, 20);
    s.poke();
    await wait(50);
    s.poke(); s.poke(); s.poke();
    await wait(400);
    expect(runs).toBe(2);
    expect(maxRunning).toBe(1);
  });
});
