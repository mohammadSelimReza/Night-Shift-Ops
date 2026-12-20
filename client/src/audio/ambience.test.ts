import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAmbience, createStepCadence, distanceGain, footstepSound, fountainMix, mulberry32, planCricketCluster, type Pulse,
} from "./ambience";

const LOW = () => 0;
const HIGH = () => 0.999999;
const MID = () => 0.5;

describe("distanceGain", () => {
  it("is full inside the near radius", () => {
    expect(distanceGain(0, 3, 18)).toBe(1);
    expect(distanceGain(3, 3, 18)).toBe(1);
  });

  it("is silent at and beyond the far radius", () => {
    expect(distanceGain(18, 3, 18)).toBe(0);
    expect(distanceGain(40, 3, 18)).toBe(0);
    expect(distanceGain(Infinity, 3, 18)).toBe(0);
  });

  it("follows a smoothstep between near and far", () => {
    expect(distanceGain(6.75, 3, 18)).toBeCloseTo(0.84375, 9);
    expect(distanceGain(10.5, 3, 18)).toBeCloseTo(0.5, 9);
    expect(distanceGain(14.25, 3, 18)).toBeCloseTo(0.15625, 9);
  });

  it("eases in and out, so there is no audible edge at either radius", () => {
    expect(distanceGain(3.15, 3, 18)).toBeGreaterThan(0.999); // a linear fade would give 0.99
    expect(distanceGain(17.85, 3, 18)).toBeLessThan(0.001);
  });

  it("never gets louder as the listener walks away", () => {
    let previous = 1;
    for (let d = 0; d <= 20; d += 0.25) {
      const g = distanceGain(d, 3, 18);
      expect(g).toBeLessThanOrEqual(previous);
      previous = g;
    }
  });

  it("treats an unknown distance as silence and a zero-width band as a hard edge", () => {
    expect(distanceGain(Number.NaN, 3, 18)).toBe(0);
    expect(distanceGain(5, 5, 5)).toBe(1);
    expect(distanceGain(5.01, 5, 5)).toBe(0);
  });
});

describe("fountainMix", () => {
  it("is full and centred when standing at the fountain", () => {
    expect(fountainMix({ x: 2, z: 3 }, { x: 2, z: 3 })).toEqual({ gain: 1, pan: 0 });
  });

  it("fades with distanceGain(listener→fountain, 3, 18)", () => {
    expect(fountainMix({ x: 0, z: 10.5 }, { x: 0, z: 0 }).gain).toBeCloseTo(0.5, 9);
    expect(fountainMix({ x: 6, z: 8 }, { x: 0, z: 0 }).gain).toBeCloseTo(0.549926, 5); // 10 m away
    expect(fountainMix({ x: 0, z: 30 }, { x: 0, z: 0 }).gain).toBe(0);
  });

  it("pans gently toward the fountain's side of the fixed camera view", () => {
    const right = fountainMix({ x: 0, z: 0 }, { x: 10, z: 0 }).pan;
    expect(right).toBeGreaterThan(0.5);
    expect(right).toBeLessThanOrEqual(0.7);
    expect(fountainMix({ x: 0, z: 0 }, { x: -10, z: 0 }).pan).toBeCloseTo(-right, 9);
    expect(fountainMix({ x: 0, z: 0 }, { x: 0, z: -10 }).pan).toBeCloseTo(0, 9);
  });
});

describe("planCricketCluster", () => {
  const chirpsOf = (pulses: Pulse[]) => {
    const chirps: Pulse[][] = [];
    for (const p of pulses) {
      const last = chirps.at(-1);
      if (last && p.on - last[last.length - 1].off < 0.1) last.push(p);
      else chirps.push([p]);
    }
    return chirps;
  };

  it("groups 2–5 short chirps of 3–4 pulses each", () => {
    for (const rand of [LOW, HIGH, mulberry32(3)]) {
      const chirps = chirpsOf(planCricketCluster(rand, 10).pulses);
      expect(chirps.length).toBeGreaterThanOrEqual(2);
      expect(chirps.length).toBeLessThanOrEqual(5);
      for (const chirp of chirps) {
        expect(chirp.length).toBeGreaterThanOrEqual(3);
        expect(chirp.length).toBeLessThanOrEqual(4);
        expect(chirp[chirp.length - 1].off - chirp[0].on).toBeLessThan(0.15);
      }
    }
  });

  it("lays pulses out in order, without overlap, inside the cluster", () => {
    const cluster = planCricketCluster(mulberry32(11), 10);
    let t = cluster.start;
    for (const p of cluster.pulses) {
      expect(p.on).toBeGreaterThanOrEqual(t);
      expect(p.peak).toBeGreaterThan(p.on);
      expect(p.off).toBeGreaterThan(p.peak);
      t = p.off;
    }
    expect(cluster.start).toBe(10);
    expect(cluster.end).toBeGreaterThanOrEqual(t);
  });

  it("sings in the cricket band, spread across the stereo field", () => {
    const [low, high] = [planCricketCluster(LOW, 0), planCricketCluster(HIGH, 0)];
    for (const c of [low, high]) {
      expect(c.freq).toBeGreaterThanOrEqual(3500);
      expect(c.freq).toBeLessThanOrEqual(5500);
      expect(c.level).toBeGreaterThan(0);
      expect(c.level).toBeLessThanOrEqual(1);
      expect(Math.abs(c.pan)).toBeLessThanOrEqual(0.9);
    }
    expect(low.pan).toBeLessThan(-0.5);
    expect(high.pan).toBeGreaterThan(0.5);
  });

  it("rests at least a second before the same cricket chirps again", () => {
    for (const rand of [LOW, HIGH, mulberry32(5)]) {
      const c = planCricketCluster(rand, 5);
      expect(c.next - c.end).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("footstepSound", () => {
  it("is brighter on stone than on grass, whatever the jitter", () => {
    expect(footstepSound("stone", LOW).freq).toBeGreaterThan(footstepSound("grass", HIGH).freq);
  });

  it("snaps fast on stone and lingers softly on grass", () => {
    const [stone, grass] = [footstepSound("stone", MID), footstepSound("grass", MID)];
    expect(stone.attack).toBeLessThan(grass.attack);
    expect(stone.decay).toBeLessThan(grass.decay);
  });

  it("varies pitch slightly from step to step", () => {
    for (const surface of ["stone", "grass"] as const) {
      const [lo, mid, hi] = [LOW, MID, HIGH].map((rand) => footstepSound(surface, rand));
      expect(lo.freq).toBeLessThan(mid.freq);
      expect(hi.freq).toBeGreaterThan(mid.freq);
      expect(lo.thudFreq).toBeLessThan(mid.thudFreq);
      expect(lo.freq / mid.freq).toBeGreaterThan(0.88);
      expect(hi.freq / mid.freq).toBeLessThan(1.12);
    }
  });

  it("is a short noise burst over a low thud", () => {
    for (const surface of ["stone", "grass"] as const) {
      const s = footstepSound(surface, MID);
      expect(s.attack + s.decay).toBeLessThan(0.2);
      expect(s.thudFreq).toBeLessThan(150);
      expect(s.thudDecay).toBeLessThan(0.2);
    }
  });
});

describe("createStepCadence", () => {
  const walk = (cadence: ReturnType<typeof createStepCadence>, seconds: number, moving: boolean, dt = 1 / 60) => {
    let steps = 0;
    for (let i = 0; i < Math.round(seconds / dt); i++) if (cadence.update(dt, moving)) steps++;
    return steps;
  };

  it("steps as soon as walking starts, then once per interval", () => {
    expect(walk(createStepCadence(0.4), 1, true)).toBe(3); // at 0, 0.4 and 0.8 s
  });

  it("is silent while standing and restarts the rhythm on the next walk", () => {
    const cadence = createStepCadence(0.4);
    walk(cadence, 0.3, true);
    expect(walk(cadence, 2, false)).toBe(0);
    expect(cadence.update(1 / 60, true)).toBe(true);
  });
});

describe("mulberry32", () => {
  it("repeats the same sequence for the same seed", () => {
    expect(Array.from({ length: 5 }, mulberry32(42))).toEqual(Array.from({ length: 5 }, mulberry32(42)));
  });

  it("spreads values evenly over [0, 1) and differs between seeds", () => {
    const rand = mulberry32(7);
    const xs = Array.from({ length: 10_000 }, () => rand());
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(xs.reduce((a, b) => a + b) / xs.length).toBeCloseTo(0.5, 1);
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

// Web Audio does not exist in Node: a minimal stand-in that records automation and
// enforces the real AudioParam rules (finite values only, no exponential ramp to 0).
type Kind = "set" | "linear" | "exp" | "target" | "cancel";

class FakeParam {
  automationRate = "a-rate";
  events: { kind: Kind; value: number; time: number }[] = [];
  constructor(public value: number) {}
  setValueAtTime(value: number, time: number) { return this.log("set", value, time); }
  linearRampToValueAtTime(value: number, time: number) { return this.log("linear", value, time); }
  exponentialRampToValueAtTime(value: number, time: number) {
    if (value === 0) throw new RangeError("exponential ramp to 0");
    return this.log("exp", value, time);
  }
  setTargetAtTime(value: number, time: number, tau: number) {
    if (!(tau > 0)) throw new RangeError("time constant must be > 0");
    return this.log("target", value, time);
  }
  cancelScheduledValues(time: number) { return this.log("cancel", 0, time); }
  /** The value the automation is heading for. */
  get goal() { return this.events.filter((e) => e.kind !== "cancel").at(-1)?.value ?? this.value; }
  private log(kind: Kind, value: number, time: number) {
    if (!Number.isFinite(value) || !Number.isFinite(time)) throw new TypeError("non-finite automation value");
    this.events.push({ kind, value, time });
    return this;
  }
}

class FakeNode {
  outputs: unknown[] = [];
  connect<T>(target: T): T { this.outputs.push(target); return target; }
  disconnect() { this.outputs = []; }
}

class FakeSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  type = "sine";
  started = false;
  onended: (() => void) | null = null;
  frequency = new FakeParam(440);
  detune = new FakeParam(0);
  playbackRate = new FakeParam(1);
  start() { this.started = true; }
  stop() {}
}

class FakeAudioContext {
  static made: FakeAudioContext[] = [];
  currentTime = 0;
  sampleRate = 48_000;
  state = "suspended";
  destination = new FakeNode();
  gains: (FakeNode & { gain: FakeParam })[] = [];
  bufferSources: FakeSource[] = [];
  constructor() { FakeAudioContext.made.push(this); }
  resume() { this.state = "running"; return Promise.resolve(); }
  close() { this.state = "closed"; return Promise.resolve(); }
  createGain() {
    const node = Object.assign(new FakeNode(), { gain: new FakeParam(1) });
    this.gains.push(node);
    return node;
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), {
      type: "lowpass", frequency: new FakeParam(350), Q: new FakeParam(1), gain: new FakeParam(0), detune: new FakeParam(0),
    });
  }
  createStereoPanner() { return Object.assign(new FakeNode(), { pan: new FakeParam(0) }); }
  createOscillator() { return new FakeSource(); }
  createBufferSource() {
    const source = new FakeSource();
    this.bufferSources.push(source);
    return source;
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c: number) => data[c] };
  }
  get master() { return this.gains.find((g) => g.outputs.includes(this.destination))!.gain; }
  /** Footsteps are the only one-shot (non-looping) noise sources. */
  get steps() { return this.bufferSources.filter((s) => s.started && !s.loop).length; }
}

describe("createAmbience", () => {
  const ctx = () => FakeAudioContext.made[0];

  beforeEach(() => {
    FakeAudioContext.made = [];
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("creates no audio context until start(), and can be configured before it", () => {
    const ambience = createAmbience();
    ambience.setVolume(0.5);
    ambience.setListener(4, 4);
    ambience.setFountain(0, 0);
    ambience.mute(true);
    ambience.mute(false);
    ambience.step("grass");
    expect(FakeAudioContext.made).toHaveLength(0);
  });

  it("start() is idempotent: one context, one shared promise", async () => {
    const ambience = createAmbience();
    const first = ambience.start();
    expect(ambience.start()).toBe(first);
    await first;
    await ambience.start();
    expect(FakeAudioContext.made).toHaveLength(1);
    expect(ctx().state).toBe("running");
  });

  it("fades the master in from silence to the volume chosen before start()", async () => {
    const ambience = createAmbience();
    ambience.setVolume(0.4);
    await ambience.start();
    expect(ctx().master.events.find((e) => e.kind === "set")?.value).toBe(0);
    expect(ctx().master.events.at(-1)).toMatchObject({ kind: "target", value: 0.4 });
  });

  it("setVolume() glides, clamps to 0..1 and ignores non-finite values", async () => {
    const ambience = createAmbience();
    await ambience.start();
    ambience.setVolume(3);
    expect(ctx().master.events.at(-1)).toMatchObject({ kind: "target", value: 1 });
    ambience.setVolume(-2);
    expect(ctx().master.goal).toBe(0);
    ambience.setVolume(0.3);
    ambience.setVolume(Number.NaN);
    expect(ctx().master.goal).toBe(0.3);
  });

  it("mute() silences the master; unmuting restores the latest volume", async () => {
    const ambience = createAmbience();
    ambience.setVolume(0.6);
    await ambience.start();
    ambience.mute(true);
    expect(ctx().master.goal).toBe(0);
    ambience.setVolume(0.7);
    expect(ctx().master.goal).toBe(0);
    ambience.mute(false);
    expect(ctx().master.goal).toBe(0.7);
  });

  it("plays a footstep once started and drops steps closer than 0.1 s apart", async () => {
    const ambience = createAmbience();
    await ambience.start();
    ctx().currentTime = 2;
    ambience.step("stone");
    ambience.step("grass");
    expect(ctx().steps).toBe(1);
    ctx().currentTime = 2.3;
    ambience.step("grass");
    expect(ctx().steps).toBe(2);
  });

  it("skips footsteps while muted", async () => {
    const ambience = createAmbience();
    await ambience.start();
    ambience.mute(true);
    ctx().currentTime = 1;
    ambience.step();
    expect(ctx().steps).toBe(0);
  });

  it("ignores non-finite positions instead of throwing", async () => {
    const ambience = createAmbience();
    await ambience.start();
    expect(() => {
      ambience.setListener(Number.NaN, 0);
      ambience.setFountain(0, Number.NaN);
    }).not.toThrow();
  });

  it("dispose() stops the scheduler, closes the context and makes later calls no-ops", async () => {
    const ambience = createAmbience();
    await ambience.start();
    ambience.dispose();
    vi.advanceTimersByTime(1000);
    expect(ctx().state).toBe("closed");
    expect(vi.getTimerCount()).toBe(0);
    ctx().currentTime = 5;
    ambience.step();
    await ambience.start();
    expect(ctx().steps).toBe(0);
    expect(FakeAudioContext.made).toHaveLength(1);
  });
});
