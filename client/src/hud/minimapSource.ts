export type PlaceState = "locked" | "available" | "active" | "done";

export interface MinimapPlace { id: string; label: string; x: number; z: number; state: PlaceState }

/** A straight paved strip with flat ends, so one road can cover any rectangle exactly (see roadFromRect). */
export interface MinimapRoad { x1: number; z1: number; x2: number; z2: number; width: number }

/** What the 3D world exposes to the minimap; read about 10 times a second, so keep the calls cheap. */
export interface MinimapSource {
  /** World half-size in metres shown on the map: the disc's edge is this far from the origin. */
  bounds: number;
  /** heading in radians: 0 = facing -z (north), turning clockwise on the map, so π/2 = facing +x (east). */
  player(): { x: number; z: number; heading: number };
  places(): MinimapPlace[];
  roads(): MinimapRoad[];
}

/** A place where it was drawn, in map pixels. */
export interface MapMark { place: MinimapPlace; u: number; v: number }

/**
 * World (x, z) → pixel (u, v) on a round map `size` px across, north (-z) up, the origin in the middle.
 * Points beyond `bounds` are pinned to the edge ring in their direction, so far places still show which way to go.
 */
export function worldToMap(x: number, z: number, bounds: number, size: number): { u: number; v: number } {
  const half = size / 2;
  const du = (x / bounds) * half;
  const dv = (z / bounds) * half;
  const pull = Math.min(1, half / Math.hypot(du, dv));
  return { u: half + du * pull, v: half + dv * pull };
}

/** An axis-aligned paved rect (like the world layout's PAVED) as a single road running along its longer side. */
export function roadFromRect(r: { x1: number; z1: number; x2: number; z2: number }): MinimapRoad {
  const w = r.x2 - r.x1;
  const d = r.z2 - r.z1;
  const cx = (r.x1 + r.x2) / 2;
  const cz = (r.z1 + r.z2) / 2;
  return w > d ? { x1: r.x1, z1: cz, x2: r.x2, z2: cz, width: d } : { x1: cx, z1: r.z1, x2: cx, z2: r.z2, width: w };
}

/** The mark nearest (u, v) within `radius` pixels, if any. */
export function markAt(marks: readonly MapMark[], u: number, v: number, radius: number): MapMark | undefined {
  let best: MapMark | undefined;
  let bestDist = radius;
  for (const m of marks) {
    const dist = Math.hypot(m.u - u, m.v - v);
    if (dist <= bestDist) { best = m; bestDist = dist; }
  }
  return best;
}
