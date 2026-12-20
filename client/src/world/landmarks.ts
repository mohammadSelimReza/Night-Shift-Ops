import * as THREE from "three";
import {
  CELL, STOREY, type At, type WallSlot,
  addBalcony, addBanner, addChimney, addFlame, addFloor, addKit, addLantern, addPlinth, addProp, addRoof, addSign, addSteps,
  buildShell, buildTower, lightWindows, windowGlow,
} from "./buildingKit";

export const LANDMARK_IDS = [
  "town-hall", "welcome-inn", "records-office", "keymakers-guild", "archives", "power-station", "watchtower",
] as const;
export type LandmarkId = (typeof LANDMARK_IDS)[number];

export interface LandmarkSpec {
  width: number;
  depth: number;
  floors: number;
  material: "Plaster" | "UnevenBrick";
  tower: boolean;
  base: number;   // plinth height
  stoop: number;  // how far steps reach out from the front wall
  openFront?: boolean;
}

export const LANDMARK_SPECS: Record<LandmarkId, LandmarkSpec> = {
  "town-hall": { width: 5, depth: 3, floors: 2, material: "UnevenBrick", tower: false, base: 0.4, stoop: 1.2 },
  "welcome-inn": { width: 3, depth: 3, floors: 2, material: "Plaster", tower: false, base: 0, stoop: 0 },
  "records-office": { width: 3, depth: 3, floors: 1, material: "UnevenBrick", tower: false, base: 0, stoop: 0 },
  "keymakers-guild": { width: 3, depth: 2, floors: 1, material: "UnevenBrick", tower: false, base: 0, stoop: 0, openFront: true },
  archives: { width: 2, depth: 2, floors: 3, material: "UnevenBrick", tower: true, base: 0, stoop: 0 },
  "power-station": { width: 4, depth: 2, floors: 1, material: "UnevenBrick", tower: false, base: 0, stoop: 0 },
  watchtower: { width: 2, depth: 2, floors: 4, material: "UnevenBrick", tower: true, base: 0, stoop: 0 },
};

export interface Landmark {
  object: THREE.Group;
  footprint: { w: number; d: number };
  door: THREE.Vector3;
  npcSpot: THREE.Vector3;
  smoke: THREE.Vector3[];
  lanterns: THREE.Vector3[];
}

const ROOF_HEIGHT = { house: 3.7, tower: 4.5 };
const NPC_GAP = 1.2;

export function landmarkHeight(id: LandmarkId): number {
  const s = LANDMARK_SPECS[id];
  return s.base + s.floors * STOREY + (s.tower ? ROOF_HEIGHT.tower : ROOF_HEIGHT.house);
}

const doorIndex = (width: number) => Math.floor(width / 2);

/** Footprint, door and NPC spot in local space (front = +z). Always fresh vectors. */
export function landmarkLayout(id: LandmarkId): Pick<Landmark, "footprint" | "door" | "npcSpot"> {
  const s = LANDMARK_SPECS[id];
  const w = s.width * CELL;
  const d = s.depth * CELL;
  const doorX = -w / 2 + CELL / 2 + doorIndex(s.width) * CELL;
  return {
    footprint: { w, d },
    door: new THREE.Vector3(doorX, s.base, d / 2),
    npcSpot: new THREE.Vector3(doorX, 0, d / 2 + s.stoop + NPC_GAP),
  };
}

function wallFor(s: LandmarkSpec) {
  const m = s.material;
  return (slot: WallSlot): string | null => {
    const isDoor = slot.side === "front" && slot.index === doorIndex(s.width);
    if (slot.floor === 0) {
      if (s.openFront && slot.side === "front") return null;
      if (isDoor) return `Wall_${m}_Door_Round`;
      return slot.index % 2 === 0 ? `Wall_${m}_Window_Wide_Round` : `Wall_${m}_Straight`;
    }
    return slot.index % 2 === 0 ? "Wall_Plaster_Window_Thin_Round" : "Wall_Plaster_WoodGrid";
  };
}

interface Extras { smoke: THREE.Vector3[]; lanterns: THREE.Vector3[]; label?: string }
type Decorate = (g: THREE.Group, s: LandmarkSpec, x: Extras) => Promise<void>;

const front = (s: LandmarkSpec, out = 0.6): number => (s.depth * CELL) / 2 + out;
const doorX = (s: LandmarkSpec): number => -(s.width * CELL) / 2 + CELL / 2 + doorIndex(s.width) * CELL;
const doorLanterns = async (g: THREE.Group, s: LandmarkSpec, x: Extras) => {
  for (const side of [-1, 1]) x.lanterns.push(await addLantern(g, [doorX(s) + side * 1.25, s.base + 2.3, front(s, 0.1)]));
};

const DECOR: Record<LandmarkId, Decorate> = {
  "town-hall": async (g, s, x) => {
    const w = s.width * CELL;
    await addSteps(g, [0, 0, front(s, 0)], 2, s.base);
    await addBalcony(g, [0, s.base + STOREY, front(s, 0)], 3);
    for (const side of [-1, 1]) await addBanner(g, [side * (w / 2 - 1.2), s.base + STOREY * 0.95, front(s, 0.15)]);
    await doorLanterns(g, s, x);
    addSign(g, x.label ?? "Town Hall", [0, s.base + STOREY * 1.85, front(s, 1.1)]);
  },
  "welcome-inn": async (g, s, x) => {
    await doorLanterns(g, s, x);
    addSign(g, x.label ?? "Welcome Inn", [doorX(s) + 2.2, 2.7, front(s, 0.7)]);
    await Promise.all([
      addProp(g, "Barrel", [-2.2, 0, front(s, 1)]), addProp(g, "Barrel_Apples", [-1.4, 0, front(s, 1.3)]),
      addProp(g, "Bench", [2.4, 0, front(s, 1.2)]),
    ]);
  },
  "records-office": async (g, s, x) => {
    x.lanterns.push(await addLantern(g, [doorX(s) + 1.25, 2.3, front(s, 0.1)]));
    addSign(g, x.label ?? "Records Office", [doorX(s) - 2.2, 2.7, front(s, 0.7)]);
    await addProp(g, "Stall_Empty", [-2, 0, front(s, 1.6)], Math.PI);
  },
  "keymakers-guild": async (g, s, x) => {
    const w = s.width * CELL;
    await addFloor(g, s.width, s.depth, 0, "Floor_UnevenBrick");
    x.smoke.push(await addChimney(g, [w / 2 - 1, STOREY, -(s.depth * CELL) / 2 + 1]));
    addFlame(g, [w / 2 - 1, 0.9, -(s.depth * CELL) / 2 + 1.1], 1.2);
    await Promise.all([
      addProp(g, "Anvil", [0.4, 0, 0.6]), addProp(g, "Workbench", [-1.8, 0, -1], Math.PI / 2),
      addProp(g, "WeaponStand", [-2.4, 0, front(s, 0.8)]),
    ]);
    x.lanterns.push(await addLantern(g, [w / 2 - 0.4, 2.4, front(s, 0.1)]));
    addSign(g, x.label ?? "Keymaker's Guild", [doorX(s) + 1.8, 2.8, front(s, 0.7)]);
  },
  archives: async (g, s, x) => {
    await Promise.all([addKit(g, "Prop_Vine1", [-1.9, 0, front(s, 0)]), addKit(g, "Prop_Vine2", [1.9, STOREY, front(s, 0)])]);
    x.lanterns.push(await addLantern(g, [doorX(s) - 1.25, 2.3, front(s, 0.1)]));
    addSign(g, x.label ?? "Archives", [doorX(s) + 1.5, 2.7, front(s, 0.7)]);
  },
  "power-station": async (g, s, x) => {
    const w = s.width * CELL;
    const back = -(s.depth * CELL) / 2 + 0.9;
    for (const cx of [-w / 2 + 1, w / 2 - 1]) x.smoke.push(await addChimney(g, [cx, STOREY, back]));
    await Promise.all([
      addProp(g, "Cauldron", [-2.6, 0, front(s, 1.2)]), addProp(g, "Crate_Wooden", [2.6, 0, front(s, 1)], 0.3),
      addProp(g, "Crate_Wooden", [3.2, 0, front(s, 0.4)], -0.2),
    ]);
    x.lanterns.push(await addLantern(g, [doorX(s) - 1.25, 2.3, front(s, 0.1)]));
    addSign(g, x.label ?? "Power Station", [doorX(s) + 2, 2.7, front(s, 0.7)]);
  },
  watchtower: async (g, s, x) => {
    const top = 3 * STOREY;
    await addBalcony(g, [0, top, front(s, 0)], 1);
    x.lanterns.push(await addLantern(g, [0, top + 2.2, front(s, 0.25)]));
    x.lanterns.push(await addLantern(g, [doorX(s) - 1.25, 2.3, front(s, 0.1)]));
    addSign(g, x.label ?? "Watchtower", [doorX(s) + 1.5, 2.7, front(s, 0.7)]);
  },
};

/** `label` replaces the default sign text (e.g. a guild name). */
export async function buildLandmark(id: LandmarkId, label?: string): Promise<Landmark> {
  const s = LANDMARK_SPECS[id];
  const object = new THREE.Group();
  object.name = id;
  const extras: Extras = { smoke: [], lanterns: [], label };
  const shell = { floors: s.floors, wall: wallFor(s), base: s.base };
  if (s.base > 0) await addPlinth(object, s.width, s.depth, s.base, 0.3);
  if (s.tower) await buildTower(object, shell);
  else {
    await buildShell(object, { ...shell, width: s.width, depth: s.depth });
    await addRoof(object, s.width, s.depth, s.base + s.floors * STOREY);
  }
  await DECOR[id](object, s, extras);
  const glow = windowGlow();
  lightWindows(object, glow);
  object.userData.windowGlow = glow;
  return { object, ...landmarkLayout(id), smoke: extras.smoke, lanterns: extras.lanterns };
}

export type { At };
