import * as THREE from "three";

export interface LoadingProgress {
  loaded: number;
  total: number;
  /** 0..1, never decreasing; reaches 1 only once loading has settled. */
  ratio: number;
}

export interface LoadingTracker {
  /** Calls `cb` right away with the current state, then on every change. Returns an unsubscribe. */
  subscribe(cb: (p: LoadingProgress) => void): () => void;
  /** Resolves once the manager has gone idle and stayed idle for SETTLE_MS. */
  done(): Promise<void>;
}

/** World awaits its loads one after another, so the manager goes idle between batches; a single onLoad is not the end. */
export const SETTLE_MS = 250;
/** Keeps the bar short of full while a chained batch may still follow. */
const UNSETTLED_MAX = 0.99;

/** Fraction of items loaded, clamped to 0..1; 0 while nothing is queued. */
export function ratio(loaded: number, total: number): number {
  const r = total > 0 ? loaded / total : 0;
  return r > 0 ? Math.min(r, 1) : 0; // the comparison also maps NaN to 0
}

/** A step function whose output never decreases: items queued mid-load must not pull the bar back. */
export function monotonic(start = 0): (value: number) => number {
  let high = start;
  return (value) => (high = value > high ? value : high);
}

/** Observes a three.js LoadingManager, chaining any onStart/onProgress/onLoad handlers it already has. */
export function trackLoading(manager: THREE.LoadingManager = THREE.DefaultLoadingManager): LoadingTracker {
  const listeners = new Set<(p: LoadingProgress) => void>();
  const step = monotonic();
  let current: LoadingProgress = { loaded: 0, total: 0, ratio: 0 };
  let settle: ReturnType<typeof setTimeout> | undefined;
  let finish = () => {};
  const finished = new Promise<void>((resolve) => (finish = resolve));

  const emit = (loaded: number, total: number, r: number) => {
    current = { loaded, total, ratio: step(r) };
    listeners.forEach((cb) => cb(current));
  };
  const update = (loaded: number, total: number) => emit(loaded, total, Math.min(ratio(loaded, total), UNSETTLED_MAX));

  const { onStart, onProgress, onLoad } = manager;
  manager.onStart = (url, loaded, total) => {
    onStart?.call(manager, url, loaded, total);
    clearTimeout(settle);
    update(loaded, total);
  };
  manager.onProgress = (url, loaded, total) => {
    onProgress?.call(manager, url, loaded, total);
    update(loaded, total);
  };
  manager.onLoad = () => {
    onLoad?.call(manager);
    clearTimeout(settle);
    settle = setTimeout(() => {
      emit(current.loaded, current.total, 1);
      finish();
    }, SETTLE_MS);
  };

  return {
    subscribe(cb) {
      listeners.add(cb);
      cb(current);
      return () => void listeners.delete(cb);
    },
    done: () => finished,
  };
}
