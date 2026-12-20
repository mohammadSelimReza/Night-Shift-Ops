import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { SETTLE_MS, monotonic, ratio, trackLoading, type LoadingProgress } from "./loadingProgress";

describe("ratio", () => {
  it("is 0 while nothing is queued", () => {
    expect(ratio(0, 0)).toBe(0);
    expect(ratio(3, 0)).toBe(0);
  });

  it("is the loaded fraction, clamped to 0..1", () => {
    expect(ratio(1, 4)).toBe(0.25);
    expect(ratio(9, 4)).toBe(1);
    expect(ratio(-2, 4)).toBe(0);
  });

  it("treats nonsense input as 0", () => {
    expect(ratio(Number.NaN, 4)).toBe(0);
    expect(ratio(1, -4)).toBe(0);
  });
});

describe("monotonic", () => {
  it("never goes backwards and ignores NaN", () => {
    const step = monotonic();
    expect([0.2, 0.5, 0.3, 0.8, Number.NaN].map(step)).toEqual([0.2, 0.5, 0.5, 0.8, 0.8]);
  });
});

describe("trackLoading", () => {
  afterEach(() => vi.useRealTimers());

  const track = (manager?: THREE.LoadingManager) => {
    vi.useFakeTimers();
    const tracker = trackLoading(manager);
    const seen: LoadingProgress[] = [];
    const stop = tracker.subscribe((p) => seen.push(p));
    return { tracker, seen, stop, last: () => seen[seen.length - 1] };
  };

  it("reports the current state as soon as you subscribe", () => {
    const { last } = track(new THREE.LoadingManager());
    expect(last()).toEqual({ loaded: 0, total: 0, ratio: 0 });
  });

  it("reports progress as items finish", () => {
    const manager = new THREE.LoadingManager();
    const { last } = track(manager);
    manager.itemStart("a");
    manager.itemStart("b");
    manager.itemEnd("a");
    expect(last()).toEqual({ loaded: 1, total: 2, ratio: 0.5 });
  });

  it("never moves the bar backwards when more items are queued mid-load", () => {
    const manager = new THREE.LoadingManager();
    const { last } = track(manager);
    manager.itemStart("a");
    manager.itemStart("b");
    manager.itemEnd("a");
    ["c", "d", "e"].forEach((url) => manager.itemStart(url));
    manager.itemEnd("b");
    expect(last()).toEqual({ loaded: 2, total: 5, ratio: 0.5 });
  });

  it("finishes only after loading stays idle, so chained loads are not cut off", async () => {
    const manager = new THREE.LoadingManager();
    const { tracker, last } = track(manager);
    let finished = false;
    void tracker.done().then(() => (finished = true));

    manager.itemStart("town.gltf");
    manager.itemEnd("town.gltf");
    expect(last().ratio).toBeLessThan(1);
    await vi.advanceTimersByTimeAsync(SETTLE_MS / 2);
    manager.itemStart("hero.glb");
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(finished).toBe(false);

    manager.itemEnd("hero.glb");
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(finished).toBe(true);
    expect(last()).toEqual({ loaded: 2, total: 2, ratio: 1 });
  });

  it("stops calling a listener after it unsubscribes", () => {
    const manager = new THREE.LoadingManager();
    const { seen, stop } = track(manager);
    stop();
    manager.itemStart("a");
    manager.itemEnd("a");
    expect(seen).toHaveLength(1);
  });

  it("keeps the handlers that were already on the manager", () => {
    const manager = new THREE.LoadingManager();
    const onStart = vi.fn();
    const onProgress = vi.fn();
    const onLoad = vi.fn();
    Object.assign(manager, { onStart, onProgress, onLoad });
    track(manager);
    manager.itemStart("a");
    manager.itemEnd("a");
    expect(onStart).toHaveBeenCalledWith("a", 0, 1);
    expect(onProgress).toHaveBeenCalledWith("a", 1, 1);
    expect(onLoad).toHaveBeenCalledOnce();
  });

  it("tracks THREE.DefaultLoadingManager by default", () => {
    const { last } = track();
    THREE.DefaultLoadingManager.itemStart("default.gltf");
    expect(last()).toEqual({ loaded: 0, total: 1, ratio: 0 });
  });
});
