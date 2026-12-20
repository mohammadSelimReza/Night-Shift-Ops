/** Axis-aligned rectangle on the ground (metres); corners may come in any order. */
export interface Rect { x1: number; z1: number; x2: number; z2: number }

export interface ScatterPoint { x: number; z: number; r: number }

/** Clearance (m) kept around every excluded rect so nothing pokes over a paving edge. */
export const SCATTER_MARGIN = 0.5;

const TAU = Math.PI * 2;

/** Mulberry32: tiny, fast and good enough for placing grass. Returns values in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The rect with sorted corners, pushed out by `by` metres on every side. */
export function growRect(r: Rect, by: number): Rect {
  return {
    x1: Math.min(r.x1, r.x2) - by, z1: Math.min(r.z1, r.z2) - by,
    x2: Math.max(r.x1, r.x2) + by, z2: Math.max(r.z1, r.z2) + by,
  };
}

const inside = (r: Rect, x: number, z: number) => x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2;

/** Buckets accepted points by cell so the min-gap check only looks at neighbours. */
function gapGrid(gap: number) {
  const cells = new Map<number, ScatterPoint[]>();
  const key = (ix: number, iz: number) => (ix + 0x8000) * 0x10000 + (iz + 0x8000);
  return {
    crowded(x: number, z: number) {
      const ix = Math.floor(x / gap), iz = Math.floor(z / gap);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          for (const p of cells.get(key(ix + dx, iz + dz)) ?? [])
            if ((p.x - x) ** 2 + (p.z - z) ** 2 < gap * gap) return true;
      return false;
    },
    add(p: ScatterPoint) {
      const k = key(Math.floor(p.x / gap), Math.floor(p.z / gap));
      const list = cells.get(k);
      if (list) list.push(p); else cells.set(k, [p]);
    },
  };
}

/**
 * Deterministic random points spread evenly (by area) over a disc around the origin,
 * kept SCATTER_MARGIN clear of every excluded rect and, optionally, `minGap` apart.
 * When the space cannot hold `count` points it returns as many as fit.
 */
export function scatterPoints(count: number, radius: number, exclude: Rect[], seed: number, minGap = 0): ScatterPoint[] {
  const rand = seededRandom(seed);
  const blocked = exclude.map((r) => growRect(r, SCATTER_MARGIN));
  const grid = minGap > 0 ? gapGrid(minGap) : null;
  const out: ScatterPoint[] = [];
  const maxAttempts = count * 30 + 500;
  for (let attempt = 0; out.length < count && attempt < maxAttempts; attempt++) {
    const d = radius * Math.sqrt(rand());
    const a = rand() * TAU;
    const p = { x: d * Math.cos(a), z: d * Math.sin(a), r: rand() * TAU };
    if (blocked.some((r) => inside(r, p.x, p.z)) || grid?.crowded(p.x, p.z)) continue;
    grid?.add(p);
    out.push(p);
  }
  return out;
}
