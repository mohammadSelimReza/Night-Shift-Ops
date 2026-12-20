import type { LandmarkId } from "./landmarks";

export interface Rect { x1: number; z1: number; x2: number; z2: number }
export interface Site { id: LandmarkId; x: number; z: number; rotY: number }

export const SQUARE_HALF = 8;
export const ROAD_HALF = 2;
export const TOWN_RADIUS = 30;

/** Local +z (a building's front) turned toward the origin. */
export const facingCentre = (x: number, z: number): number => Math.atan2(-x, -z);

const site = (id: LandmarkId, x: number, z: number): Site => ({ id, x, z, rotY: facingCentre(x, z) });

/** Town Hall closes the north road; the others ring the square, clear of the roads. */
export const LANDMARK_SITES: Site[] = [
  site("town-hall", 0, -18),
  site("welcome-inn", -15, -12),
  site("records-office", 15, -12),
  site("keymakers-guild", -16, 9),
  site("archives", 16, 9),
  site("power-station", -9, 19),
  site("watchtower", 9, 19),
];

export const PAVED: Rect[] = [
  { x1: -SQUARE_HALF, z1: -SQUARE_HALF, x2: SQUARE_HALF, z2: SQUARE_HALF },
  { x1: -ROAD_HALF, z1: -14, x2: ROAD_HALF, z2: -SQUARE_HALF },
  { x1: -ROAD_HALF, z1: SQUARE_HALF, x2: ROAD_HALF, z2: TOWN_RADIUS - 4 },
  { x1: -TOWN_RADIUS + 4, z1: -ROAD_HALF, x2: -SQUARE_HALF, z2: ROAD_HALF },
  { x1: SQUARE_HALF, z1: -ROAD_HALF, x2: TOWN_RADIUS - 4, z2: ROAD_HALF },
];

export const LAMP_POSTS: [number, number][] = [
  [-7, -7], [7, -7], [-7, 7], [7, 7], [-3, -12], [3, -12], [-14, 3], [14, -3], [-3, 14], [3, 20],
];

/** Looped walking routes for townsfolk (y = 0). */
export const VILLAGER_ROUTES: [number, number][][] = [
  [[-5.5, -5.5], [5.5, -5.5], [5.5, 5.5], [-5.5, 5.5]],
  [[0, 10], [0, 22], [0, 10], [-6, 6]],
  [[-10, 0], [-22, 0], [-10, 0], [-6, -6]],
  [[10, 0], [22, 0], [10, 0], [6, 6]],
];

export const insideRect = (x: number, z: number, r: Rect): boolean => x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2;

/** A point in a site's local space (front = +z) moved into the world. */
export function toWorld(p: { x: number; z: number }, s: Site): { x: number; z: number } {
  const c = Math.cos(s.rotY), sn = Math.sin(s.rotY);
  return { x: s.x + p.x * c + p.z * sn, z: s.z - p.x * sn + p.z * c };
}
