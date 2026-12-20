import { describe, it, expect } from "vitest";
import * as THREE from "three";
import {
  BOB_AMPLITUDE, BOB_PERIOD, CELEBRATION_TIME, CLICK_RING_TIME, MARKER_HEIGHT,
  bobOffset, createCelebration, createClickRing, createQuestMarker,
} from "./markers";

const visibleMeshNames = (root: THREE.Object3D) => {
  const names: string[] = [];
  root.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) names.push(o.name); });
  return names;
};

const visibleGlyph = (root: THREE.Object3D) => {
  root.updateMatrixWorld(true);
  return root.getObjectByName(visibleMeshNames(root)[0])!;
};

type Disposable = { addEventListener(type: "dispose", listener: () => void): void };

/** Geometries, materials and textures owned by `root` (sprites share one geometry inside three.js). */
function ownedResources(root: THREE.Object3D): Disposable[] {
  const found = new Set<Disposable>();
  root.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh;
    if (geometry && !(o as THREE.Sprite).isSprite) found.add(geometry);
    for (const m of [material].flat()) {
      if (!m) continue;
      found.add(m);
      const map = (m as THREE.MeshBasicMaterial).map;
      if (map) found.add(map);
    }
  });
  return [...found];
}

const expectFullDispose = (object: THREE.Object3D, dispose: () => void) => {
  const parent = new THREE.Group();
  parent.add(object);
  const resources = ownedResources(object);
  let freed = 0;
  resources.forEach((r) => r.addEventListener("dispose", () => freed++));
  dispose();
  expect(resources.length).toBeGreaterThan(0);
  expect(freed).toBe(resources.length);
  expect(object.parent).toBeNull();
};

describe("bobOffset", () => {
  it("starts at rest, peaks a quarter period in and dips at three quarters", () => {
    expect(bobOffset(0)).toBeCloseTo(0, 10);
    expect(bobOffset(BOB_PERIOD / 4)).toBeCloseTo(BOB_AMPLITUDE, 10);
    expect(bobOffset((3 * BOB_PERIOD) / 4)).toBeCloseTo(-BOB_AMPLITUDE, 10);
  });

  it("repeats with a slow period of about 2 s", () => {
    expect(BOB_PERIOD).toBeGreaterThanOrEqual(1.8);
    expect(BOB_PERIOD).toBeLessThanOrEqual(2.2);
    for (const t of [0.13, 0.7, 1.9, 5.31, 100.4]) expect(bobOffset(t + BOB_PERIOD)).toBeCloseTo(bobOffset(t), 10);
  });

  it("keeps a gentle amplitude and speed (no jitter)", () => {
    expect(BOB_AMPLITUDE).toBeGreaterThanOrEqual(0.06);
    expect(BOB_AMPLITUDE).toBeLessThanOrEqual(0.15);
    const dt = 1 / 60;
    for (let t = 0; t < 2 * BOB_PERIOD; t += dt) {
      expect(Math.abs(bobOffset(t))).toBeLessThanOrEqual(BOB_AMPLITUDE + 1e-9);
      expect(Math.abs(bobOffset(t + dt) - bobOffset(t)) / dt).toBeLessThan(0.5);
    }
  });
});

describe("quest marker", () => {
  it("floats about 3.2 m above the NPC's feet and bobs by the full amplitude", () => {
    const marker = createQuestMarker("available");
    marker.object.position.set(3, 0, -5);
    const heights: number[] = [];
    for (let t = 0; t <= BOB_PERIOD; t += BOB_PERIOD / 20) {
      marker.update(1 / 60, t);
      heights.push(visibleGlyph(marker.object).getWorldPosition(new THREE.Vector3()).y);
    }
    expect(MARKER_HEIGHT).toBeCloseTo(3.2, 5);
    for (const y of heights) expect(Math.abs(y - MARKER_HEIGHT)).toBeLessThanOrEqual(BOB_AMPLITUDE + 1e-6);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1.8 * BOB_AMPLITUDE);
  });

  it("spins slowly", () => {
    const marker = createQuestMarker("active");
    marker.update(1 / 60, 0);
    const before = visibleGlyph(marker.object).getWorldQuaternion(new THREE.Quaternion());
    marker.update(1 / 60, 1);
    const after = visibleGlyph(marker.object).getWorldQuaternion(new THREE.Quaternion());
    const turnedPerSecond = before.angleTo(after);
    expect(turnedPerSecond).toBeGreaterThan(0.2);
    expect(turnedPerSecond).toBeLessThan(1.6);
  });

  it("shows exactly one glyph for its kind and swaps on setKind", () => {
    const marker = createQuestMarker("available");
    expect(visibleMeshNames(marker.object)).toEqual(["marker-available"]);
    marker.setKind("active");
    expect(visibleMeshNames(marker.object)).toEqual(["marker-active"]);
    marker.update(0.5, 0.5);
    marker.setKind("done");
    marker.update(0.5, 1);
    expect(visibleMeshNames(marker.object)).toEqual(["marker-done"]);
  });

  it("eases a new glyph in instead of popping", () => {
    const marker = createQuestMarker("available");
    marker.update(1, 0);
    marker.setKind("active");
    marker.update(0.05, 0.05);
    const growing = visibleGlyph(marker.object).scale.x;
    marker.update(1, 1);
    const settled = visibleGlyph(marker.object).scale.x;
    expect(growing).toBeGreaterThan(0);
    expect(growing).toBeLessThan(settled);
  });

  it("frees every geometry, material and texture on dispose", () => {
    const marker = createQuestMarker("done");
    expectFullDispose(marker.object, marker.dispose);
  });
});

describe("click ring", () => {
  const opacityOf = (o: THREE.Object3D) => ((o as THREE.Mesh).material as THREE.Material).opacity;

  it("is hidden until shown, then lies just above the clicked ground", () => {
    const ring = createClickRing();
    expect(ring.object.visible).toBe(false);
    ring.show(new THREE.Vector3(2, 0, -3));
    expect(ring.object.visible).toBe(true);
    const { x, y, z } = ring.object.position;
    expect([x, z]).toEqual([2, -3]);
    expect(y).toBeGreaterThan(0.03); // the brick floor tiles top out at 3 cm
    expect(y).toBeLessThan(0.1);
  });

  it("expands and fades, and is gone after about 0.6 s", () => {
    expect(CLICK_RING_TIME).toBeGreaterThanOrEqual(0.5);
    expect(CLICK_RING_TIME).toBeLessThanOrEqual(0.7);
    const ring = createClickRing();
    ring.show(new THREE.Vector3());
    ring.update(0.1);
    const early = { size: ring.object.scale.x, opacity: opacityOf(ring.object) };
    ring.update(0.3);
    expect(ring.object.scale.x).toBeGreaterThan(early.size);
    expect(opacityOf(ring.object)).toBeLessThan(early.opacity);
    ring.update(CLICK_RING_TIME);
    expect(ring.object.visible).toBe(false);
  });

  it("restarts from small when the player clicks again", () => {
    const ring = createClickRing();
    ring.show(new THREE.Vector3());
    ring.update(0.4);
    const late = ring.object.scale.x;
    ring.show(new THREE.Vector3(1, 0, 1));
    ring.update(0.01);
    expect(ring.object.scale.x).toBeLessThan(late);
    expect(ring.object.position.x).toBe(1);
  });

  it("frees its resources on dispose", () => {
    const ring = createClickRing();
    expectFullDispose(ring.object, ring.dispose);
  });
});

describe("celebration", () => {
  /** Sparkles that are currently lit: their height and horizontal distance from the building. */
  const lit = (points: THREE.Object3D, at: THREE.Vector3) => {
    const geo = (points as THREE.Points).geometry;
    const pos = geo.getAttribute("position");
    const col = geo.getAttribute("color");
    const ys: number[] = [];
    const dists: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      if (col.getW(i) <= 0.01) continue;
      ys.push(pos.getY(i));
      dists.push(Math.hypot(pos.getX(i) - at.x, pos.getZ(i) - at.z));
    }
    return { count: ys.length, meanY: ys.reduce((a, b) => a + b, 0) / ys.length, minDist: Math.min(...dists) };
  };

  it("is a single draw call", () => {
    const fx = createCelebration();
    expect(fx.object).toBeInstanceOf(THREE.Points);
    expect(fx.object.children).toHaveLength(0);
  });

  it("raises fading sparkles around the building for about 2 s", () => {
    expect(CELEBRATION_TIME).toBeGreaterThanOrEqual(1.6);
    expect(CELEBRATION_TIME).toBeLessThanOrEqual(2.6);
    const fx = createCelebration();
    expect(fx.object.visible).toBe(false);
    const at = new THREE.Vector3(10, 0, -5);
    fx.burst(at);
    expect(fx.object.visible).toBe(true);
    fx.update(0.5);
    const early = lit(fx.object, at);
    fx.update(0.5);
    const later = lit(fx.object, at);
    expect(early.count).toBeGreaterThan(20);
    expect(later.meanY).toBeGreaterThan(early.meanY);
    expect(early.minDist).toBeGreaterThan(1.5);
    fx.update(CELEBRATION_TIME);
    expect(fx.object.visible).toBe(false);
  });

  it("lets a second burst play while the first is still fading", () => {
    const fx = createCelebration();
    const a = new THREE.Vector3(-10, 0, 0);
    const b = new THREE.Vector3(10, 0, 0);
    fx.burst(a);
    fx.update(0.6);
    fx.burst(b);
    fx.update(0.3);
    const pos = (fx.object as THREE.Points).geometry.getAttribute("position");
    const col = (fx.object as THREE.Points).geometry.getAttribute("color");
    let nearA = 0;
    let nearB = 0;
    for (let i = 0; i < pos.count; i++) {
      if (col.getW(i) <= 0.01) continue;
      if (pos.getX(i) < 0) nearA++; else nearB++;
    }
    expect(nearA).toBeGreaterThan(10);
    expect(nearB).toBeGreaterThan(10);
  });

  it("frees its resources on dispose", () => {
    const fx = createCelebration();
    expectFullDispose(fx.object, fx.dispose);
  });
});
