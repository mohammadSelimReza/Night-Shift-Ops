import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type MarkerKind = "available" | "active" | "done";

export interface QuestMarker {
  object: THREE.Object3D;
  setKind(k: MarkerKind): void;
  update(dt: number, t: number): void;
  dispose(): void;
}

export interface ClickRing {
  object: THREE.Object3D;
  show(at: THREE.Vector3): void;
  update(dt: number): void;
  dispose(): void;
}

export interface Celebration {
  object: THREE.Object3D;
  burst(at: THREE.Vector3, radius?: number): void;
  update(dt: number): void;
  dispose(): void;
}

export const MARKER_HEIGHT = 3.2;
export const BOB_AMPLITUDE = 0.1;
export const BOB_PERIOD = 2;
export const CLICK_RING_TIME = 0.6;
export const CELEBRATION_TIME = 2;

const SPIN_SPEED = 0.7;
const SWAP_TIME = 0.4;
const KINDS: MarkerKind[] = ["available", "active", "done"];

// HUD palette: --gold, --ember, --good, --cream.
const GOLD = "#e8b85a";
const EMBER = "#ff9a3c";
const GOOD = "#7fcf8e";
const CREAM = "#efe3c8";

/** Vertical float of a quest marker at time t (seconds): a slow sine, pure so it can be tested. */
export function bobOffset(t: number): number {
  return BOB_AMPLITUDE * Math.sin((2 * Math.PI * t) / BOB_PERIOD);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const smoothstep = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** White square texture whose alpha is `alpha(r, u, v)`; u, v ∈ [-1, 1] and r is the distance from the centre. */
function maskTexture(size: number, alpha: (r: number, u: number, v: number) => number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      data[(y * size + x) * 4 + 3] = Math.round(255 * clamp01(alpha(Math.hypot(u, v), u, v)));
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const softGlow = (r: number) => Math.max(0, 1 - r) ** 2.2;

const groundRing = (r: number) =>
  r >= 1 ? 0 : Math.exp(-(((r - 0.8) / 0.07) ** 2)) + 0.14 * Math.max(0, 1 - r / 0.78) ** 2;

const sparkle = (r: number, u: number, v: number) => {
  const core = Math.exp(-((r / 0.2) ** 2));
  const rays = Math.max(Math.exp(-((u / 0.045) ** 2)), Math.exp(-((v / 0.045) ** 2))) * Math.max(0, 1 - r) ** 1.4;
  return core + 0.6 * rays;
};

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

const v2 = ([x, y]: [number, number]) => new THREE.Vector2(x, y);
const v3 = ([x, y]: [number, number]) => new THREE.Vector3(x, y, 0);
const ball = (radius: number, at: THREE.Vector3) => new THREE.SphereGeometry(radius, 8, 6).translate(at.x, at.y, at.z);

/** "!": a tapered octagonal bar (lathe, chamfered top) over a faceted dot; centred on the origin. */
function exclamation(): THREE.BufferGeometry {
  const profile: [number, number][] = [[0, -0.13], [0.03, -0.12], [0.047, -0.095], [0.085, 0.29], [0.082, 0.33], [0.052, 0.362], [0, 0.366]];
  return merge([new THREE.LatheGeometry(profile.map(v2), 8), ball(0.078, new THREE.Vector3(0, -0.285, 0))]);
}

/** "?": a tube along a hook curve with rounded ends, over a faceted dot. */
function question(): THREE.BufferGeometry {
  const r = 0.056;
  const hook = new THREE.CatmullRomCurve3(([
    [-0.142, 0.19], [-0.125, 0.29], [-0.06, 0.345], [0.02, 0.352], [0.1, 0.318], [0.145, 0.24],
    [0.13, 0.155], [0.07, 0.095], [0.018, 0.045], [0, -0.03], [0, -0.12],
  ] as [number, number][]).map(v3), false, "centripetal");
  return merge([
    new THREE.TubeGeometry(hook, 48, r, 8, false),
    ball(r, hook.getPoint(0)),
    ball(r, hook.getPoint(1)),
    ball(0.074, new THREE.Vector3(0, -0.285, 0)),
  ]);
}

/** "✓": two capsule strokes meeting at a rounded joint. */
function check(): THREE.BufferGeometry {
  const stroke = (a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    return new THREE.CapsuleGeometry(0.055, Math.hypot(dx, dy), 3, 8)
      .rotateZ(Math.atan2(-dx, dy))
      .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
  };
  return merge([stroke([-0.2, 0.03], [-0.07, -0.12]), stroke([-0.07, -0.12], [0.22, 0.21])]);
}

interface GlyphStyle { build: () => THREE.BufferGeometry; color: string; emissive: string; glow: number; size: number; halo: number }

// Emissive stays moderate so ACES keeps ember orange instead of bleaching it to the same yellow as gold.
const GLYPHS: Record<MarkerKind, GlyphStyle> = {
  available: { build: exclamation, color: GOLD, emissive: GOLD, glow: 1.35, size: 1.15, halo: 0.5 },
  active: { build: question, color: EMBER, emissive: "#ff7a1f", glow: 1.15, size: 1.15, halo: 0.45 },
  done: { build: check, color: GOOD, emissive: GOOD, glow: 0.6, size: 0.8, halo: 0.2 },
};

// Facets lit from a fixed upper-left in view space, so the glyph reads as a bevelled gem under any scene lighting.
const BEVEL = "totalEmissiveRadiance *= 0.5 + 0.75 * max(dot(normal, normalize(vec3(-0.45, 0.65, 0.6))), 0.0);";

function glyphMaterial(style: GlyphStyle): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: style.color, emissive: style.emissive, emissiveIntensity: style.glow,
    roughness: 0.35, metalness: 0.2, flatShading: true, fog: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${BEVEL}`);
  };
  return material;
}

/**
 * A floating quest glyph for an NPC. Place `object` at the NPC's feet; the glyph floats MARKER_HEIGHT above,
 * bobbing and turning slowly, with an additive halo so it reads (and blooms) against the night sky.
 */
export function createQuestMarker(kind: MarkerKind): QuestMarker {
  const object = new THREE.Group();
  object.name = "quest-marker";
  const float = new THREE.Group();
  float.position.y = MARKER_HEIGHT;
  object.add(float);

  const haloTexture = maskTexture(64, softGlow);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  float.add(halo);

  const glyphs = {} as Record<MarkerKind, THREE.Mesh>;
  for (const k of KINDS) {
    const mesh = new THREE.Mesh(GLYPHS[k].build(), glyphMaterial(GLYPHS[k]));
    mesh.name = `marker-${k}`;
    float.add(mesh);
    glyphs[k] = mesh;
  }

  // Each marker starts at its own point in the cycle so a row of NPCs doesn't bob in lockstep.
  const phase = Math.random() * BOB_PERIOD;
  let current = kind;
  let grown = 1;

  const pose = (t: number) => {
    const style = GLYPHS[current];
    const ease = easeOut(grown);
    const glyph = glyphs[current];
    float.position.y = MARKER_HEIGHT + bobOffset(t + phase);
    glyph.rotation.y = (t + phase) * SPIN_SPEED;
    glyph.scale.setScalar(style.size * ease);
    halo.scale.setScalar(1.25 * style.size);
    halo.material.opacity = style.halo * ease;
  };

  const show = (k: MarkerKind) => {
    for (const other of KINDS) glyphs[other].visible = other === k;
    halo.material.color.set(GLYPHS[k].color);
  };

  let lastT = 0;
  show(current);
  pose(0);

  return {
    object,
    setKind(k) {
      if (k === current) return;
      current = k;
      grown = 0;
      show(k);
      pose(lastT);
    },
    update(dt, t) {
      lastT = t;
      grown = Math.min(1, grown + dt / SWAP_TIME);
      pose(t);
    },
    dispose() {
      object.removeFromParent();
      for (const mesh of Object.values(glyphs)) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      halo.material.dispose();
      haloTexture.dispose();
    },
  };
}

/** A soft gold ripple on the ground where the player clicked to walk. */
export function createClickRing(): ClickRing {
  const texture = maskTexture(128, groundRing);
  const material = new THREE.MeshBasicMaterial({
    map: texture, color: GOLD, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(geometry, material);
  ring.name = "click-ring";
  ring.visible = false;
  ring.renderOrder = 1;
  let age = CLICK_RING_TIME;

  const pose = () => {
    const k = clamp01(age / CLICK_RING_TIME);
    ring.scale.setScalar(0.3 + 0.55 * easeOut(k));
    material.opacity = 0.8 * (1 - k) ** 1.6;
  };

  return {
    object: ring,
    show(at) {
      // 5 cm up: clears the brick floor tiles (3 cm) without visibly floating.
      ring.position.set(at.x, at.y + 0.05, at.z);
      age = 0;
      ring.visible = true;
      pose();
    },
    update(dt) {
      if (!ring.visible) return;
      age += dt;
      if (age >= CLICK_RING_TIME) ring.visible = false;
      else pose();
    },
    dispose() {
      ring.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

const SPARKS_PER_BURST = 110;
const BURST_SLOTS = 2;

interface Spark { angle: number; spread: number; height: number; rise: number; delay: number; life: number; swirl: number; color: THREE.Color }

/** Golden sparkles that rise and fade around a building whose quest was just completed. One draw call. */
export function createCelebration(): Celebration {
  const count = SPARKS_PER_BURST * BURST_SLOTS;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4).setUsage(THREE.DynamicDrawUsage));
  const texture = maskTexture(64, sparkle);
  const material = new THREE.PointsMaterial({
    map: texture, size: 0.7, sizeAttenuation: true, vertexColors: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = "celebration";
  points.visible = false;
  points.frustumCulled = false;

  const gold = new THREE.Color(GOLD);
  const cream = new THREE.Color(CREAM);
  const sparks: Spark[] = Array.from({ length: count }, () => {
    const delay = Math.random() * 0.6;
    return {
      angle: Math.random() * Math.PI * 2,
      spread: 0.8 + Math.random() * 0.35,
      height: 0.2 + Math.random() * 2.6,
      rise: 1.4 + Math.random() * 2,
      delay,
      life: 1 + Math.random() * (CELEBRATION_TIME - 1 - delay),
      swirl: (Math.random() - 0.5) * 0.7,
      // Values above 1 push the brightest sparks past the bloom threshold.
      color: gold.clone().lerp(cream, Math.random() * 0.6).multiplyScalar(1.6),
    };
  });
  const slots = Array.from({ length: BURST_SLOTS }, () => ({ origin: new THREE.Vector3(), radius: 0, start: -Infinity }));
  let nextSlot = 0;
  let now = 0;

  const write = () => {
    for (let i = 0; i < count; i++) {
      const slot = slots[Math.floor(i / SPARKS_PER_BURST)];
      const s = sparks[i];
      const age = now - slot.start - s.delay;
      const life = age / s.life;
      colors[i * 4] = s.color.r;
      colors[i * 4 + 1] = s.color.g;
      colors[i * 4 + 2] = s.color.b;
      if (!(life > 0 && life < 1)) {
        colors[i * 4 + 3] = 0;
        positions.set([slot.origin.x, slot.origin.y, slot.origin.z], i * 3);
        continue;
      }
      const a = s.angle + s.swirl * age;
      const r = slot.radius * s.spread * (1 + 0.1 * life);
      positions[i * 3] = slot.origin.x + Math.cos(a) * r;
      positions[i * 3 + 1] = slot.origin.y + s.height + s.rise * easeOut(life);
      positions[i * 3 + 2] = slot.origin.z + Math.sin(a) * r;
      colors[i * 4 + 3] = smoothstep(0, 0.2, life) * (1 - smoothstep(0.45, 1, life));
    }
    geometry.getAttribute("position").needsUpdate = true;
    geometry.getAttribute("color").needsUpdate = true;
  };

  return {
    object: points,
    burst(at, radius = 4) {
      const slot = slots[nextSlot];
      slot.origin.copy(at);
      slot.radius = radius;
      slot.start = now;
      nextSlot = (nextSlot + 1) % BURST_SLOTS;
      points.visible = true;
      write();
    },
    update(dt) {
      if (!points.visible) return;
      now += dt;
      if (slots.every((s) => now - s.start >= CELEBRATION_TIME)) points.visible = false;
      else write();
    },
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
