import * as THREE from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CELL, STOREY, infillFor, roofFor, signBoardSize, wallSlots } from "./buildingKit";
import { LANDMARK_IDS, LANDMARK_SPECS, buildLandmark, landmarkHeight, landmarkLayout, type LandmarkId } from "./landmarks";

// glTF loading needs a browser; every kit piece becomes an empty stand-in with one glass-named mesh.
vi.mock("./assets", async (importOriginal) => {
  const THREE = await import("three");
  return {
    ...(await importOriginal<typeof import("./assets")>()),
    loadModel: async (url: string) => {
      const root = new THREE.Group();
      root.name = url;
      root.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: "MI_WindowGlass" })));
      return root;
    },
  };
});

beforeAll(() => {
  // Sign boards paint their text on a 2D canvas; a do-nothing context is enough outside the browser.
  const ctx = new Proxy({}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: s.length * 40 }) : () => undefined) });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

const BRIEF_CELLS: Partial<Record<LandmarkId, [number, number]>> = {
  "town-hall": [5, 3], "records-office": [3, 3], archives: [2, 2], watchtower: [2, 2],
};
const BRIEF_FLOORS: Partial<Record<LandmarkId, number>> = {
  "town-hall": 2, "welcome-inn": 2, "records-office": 1, archives: 3, watchtower: 4,
};

describe("wallSlots", () => {
  it("covers every wall cell of every storey", () => {
    expect(wallSlots(5, 3, 2)).toHaveLength(2 * (5 + 3) * 2);
  });

  it("lays the front row along +z facing out and the back row along -z turned around", () => {
    const slots = wallSlots(3, 2, 1);
    const front = slots.filter((s) => s.side === "front");
    expect(front.map((s) => s.x)).toEqual([-2, 0, 2]);
    expect(front.every((s) => s.z === CELL && s.rotY === 0)).toBe(true);
    const back = slots.filter((s) => s.side === "back");
    expect(back.every((s) => s.z === -CELL && s.rotY === Math.PI)).toBe(true);
    const right = slots.filter((s) => s.side === "right");
    expect(right.map((s) => s.z)).toEqual([-1, 1]);
    expect(right.every((s) => s.x === 3 && s.rotY === Math.PI / 2)).toBe(true);
  });

  it("stacks storeys STOREY apart and tells each slot how many share its side", () => {
    const top = wallSlots(2, 2, 3).filter((s) => s.floor === 2);
    expect(top.every((s) => s.y === 2 * STOREY && s.count === 2)).toBe(true);
  });
});

describe("roofFor", () => {
  it("runs the ridge along the long side by default", () => {
    expect(roofFor(5, 3)).toMatchObject({ name: "Roof_RoundTiles_6x10", rotY: Math.PI / 2, gable: "Roof_Front_Brick6" });
    expect(roofFor(3, 4)).toMatchObject({ name: "Roof_RoundTiles_6x8", rotY: 0 });
  });

  it("can turn the ridge front-to-back so the gable faces the street", () => {
    expect(roofFor(3, 3, "z")).toMatchObject({ name: "Roof_RoundTiles_6x6", rotY: 0, length: 6 });
  });

  it("returns null when the kit has no roof that size", () => {
    expect(roofFor(7, 7)).toBeNull();
  });
});

describe("infillFor", () => {
  it("glazes window walls and hangs a leaf in door walls", () => {
    expect(infillFor("Wall_UnevenBrick_Window_Wide_Round")?.name).toBe("Window_Wide_Round1");
    expect(infillFor("Wall_Plaster_Window_Thin_Round")?.name).toBe("Window_Thin_Round1");
    expect(infillFor("Wall_Plaster_Door_Round")?.name).toMatch(/^Door_\d_Round$/);
    expect(infillFor("Wall_Plaster_Straight")).toBeNull();
  });
});

describe("signBoardSize", () => {
  it("widens the board for longer names but keeps a sensible minimum", () => {
    const short = signBoardSize("Inn");
    const long = signBoardSize("Keymaker's Guild");
    expect(long.w).toBeGreaterThan(short.w);
    expect(short.w).toBeGreaterThanOrEqual(1);
    expect(long.h).toBe(short.h);
  });
});

describe("landmark layout", () => {
  it("lists the seven quest buildings", () => {
    expect([...LANDMARK_IDS].sort()).toEqual(["archives", "keymakers-guild", "power-station", "records-office", "town-hall", "watchtower", "welcome-inn"]);
  });

  it("matches the footprints and storeys in the brief", () => {
    for (const [id, [w, d]] of Object.entries(BRIEF_CELLS) as [LandmarkId, [number, number]][]) {
      expect(landmarkLayout(id).footprint).toEqual({ w: w * CELL, d: d * CELL });
    }
    for (const [id, floors] of Object.entries(BRIEF_FLOORS) as [LandmarkId, number][]) {
      expect(LANDMARK_SPECS[id].floors).toBe(floors);
    }
  });

  it.each(LANDMARK_IDS)("%s: the door is on the front face and the NPC waits in front of it, clear of the steps", (id) => {
    const { footprint, door, npcSpot } = landmarkLayout(id);
    expect(door.z).toBeCloseTo(footprint.d / 2);
    expect(Math.abs(door.x)).toBeLessThan(footprint.w / 2);
    expect(npcSpot.y).toBe(0);
    expect(npcSpot.z).toBeGreaterThan(footprint.d / 2 + LANDMARK_SPECS[id].stoop);
    expect(Math.abs(npcSpot.x - door.x)).toBeLessThanOrEqual(1.5);
  });

  it("makes the watchtower the tallest and the town hall the broadest", () => {
    const others = LANDMARK_IDS.filter((id) => id !== "watchtower");
    for (const id of others) expect(landmarkHeight("watchtower")).toBeGreaterThan(landmarkHeight(id));
    const area = (id: LandmarkId) => landmarkLayout(id).footprint.w * landmarkLayout(id).footprint.d;
    for (const id of LANDMARK_IDS.filter((i) => i !== "town-hall")) expect(area("town-hall")).toBeGreaterThan(area(id));
  });
});

describe("buildLandmark", () => {
  it.each(LANDMARK_IDS)("%s assembles a group whose door and NPC spot match its layout", async (id) => {
    const lm = await buildLandmark(id);
    const layout = landmarkLayout(id);
    expect(lm.object).toBeInstanceOf(THREE.Group);
    expect(lm.object.children.length).toBeGreaterThan(10);
    expect(lm.footprint).toEqual(layout.footprint);
    expect(lm.door.equals(layout.door)).toBe(true);
    expect(lm.npcSpot.equals(layout.npcSpot)).toBe(true);
    for (const v of [...lm.smoke, ...lm.lanterns]) expect([v.x, v.y, v.z].every(Number.isFinite)).toBe(true);
  });

  it("returns fresh vectors so callers can move them without breaking the layout", async () => {
    const lm = await buildLandmark("archives");
    lm.door.set(99, 99, 99);
    expect(landmarkLayout("archives").door.x).not.toBe(99);
  });

  it("puts smoke on the forge and both power-station chimneys", async () => {
    expect((await buildLandmark("keymakers-guild")).smoke.length).toBeGreaterThanOrEqual(1);
    expect((await buildLandmark("power-station")).smoke).toHaveLength(2);
    for (const p of (await buildLandmark("power-station")).smoke) expect(p.y).toBeGreaterThan(STOREY);
  });

  it("lights the inn's door and the watchtower's lookout", async () => {
    expect((await buildLandmark("welcome-inn")).lanterns.length).toBeGreaterThanOrEqual(2);
    const tower = await buildLandmark("watchtower");
    expect(Math.max(...tower.lanterns.map((p) => p.y))).toBeGreaterThan(3 * STOREY);
  });

  it("swaps clear window glass for one warm glow material per building", async () => {
    const lm = await buildLandmark("records-office");
    const glow = lm.object.userData.windowGlow as THREE.MeshStandardMaterial;
    expect(glow).toBeInstanceOf(THREE.MeshStandardMaterial);
    let glass = 0;
    lm.object.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mat?.name === "MI_WindowGlass") glass++;
    });
    expect(glass).toBe(0);
  });
});
