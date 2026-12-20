import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { QUALITY, type Quality } from "./quality";
import { applyRendererQuality, buildPasses, passPlan } from "./postfx";
import { grainBlend } from "./gradeShader";

const QUALITIES: Quality[] = ["low", "medium", "high"];

describe("passPlan", () => {
  it("enables passes per preset: low grades only, medium adds bloom + SMAA, high adds AO", () => {
    expect(passPlan("low")).toEqual({ ao: false, bloom: false, smaa: false, grade: true });
    expect(passPlan("medium")).toEqual({ ao: false, bloom: true, smaa: true, grade: true });
    expect(passPlan("high")).toEqual({ ao: true, bloom: true, smaa: true, grade: true });
  });

  it("mirrors the QUALITY flags, so retuning a preset retunes the pipeline", () => {
    for (const q of QUALITIES) {
      const { ao, bloom, smaa } = QUALITY[q];
      expect(passPlan(q)).toEqual({ ao, bloom, smaa, grade: true });
    }
  });

  it("never does more work at a lower quality", () => {
    const cost = (q: Quality) => Object.values(passPlan(q)).filter(Boolean).length;
    expect(cost("low")).toBeLessThanOrEqual(cost("medium"));
    expect(cost("medium")).toBeLessThanOrEqual(cost("high"));
  });
});

const kind = (p: Pass) =>
  p instanceof RenderPass ? "render"
  : p instanceof GTAOPass ? "ao"
  : p instanceof UnrealBloomPass ? "bloom"
  : p instanceof SMAAPass ? "smaa"
  : p instanceof OutputPass ? "output"
  : p instanceof ShaderPass && p.material.name === "GradeShader" ? "grade"
  : "unknown";

type GpuResource = THREE.Material | THREE.Texture | THREE.RenderTarget | THREE.BufferGeometry;

/** Every material, texture, render target and geometry a pass holds (not the scene/camera it draws). */
function ownedResources(pass: Pass): GpuResource[] {
  const found = new Set<GpuResource>();
  const seen = new Set<object>();
  const visit = (v: unknown, depth: number): void => {
    if (v === null || typeof v !== "object" || seen.has(v) || depth > 5) return;
    seen.add(v);
    if (v instanceof THREE.Material || v instanceof THREE.Texture || v instanceof THREE.RenderTarget || v instanceof THREE.BufferGeometry) {
      found.add(v);
      return;
    }
    if (v instanceof THREE.Mesh) return [v.geometry, v.material].forEach((x) => visit(x, depth + 1));
    if (v instanceof THREE.Object3D) return;
    Object.values(v).forEach((x) => visit(x, depth + 1));
  };
  visit(pass, 0);
  // A render target frees its own colour/depth textures when it is disposed.
  const viaTarget = new Set<THREE.Texture>();
  for (const r of found) if (r instanceof THREE.RenderTarget) [...r.textures, r.depthTexture].forEach((t) => t && viaTarget.add(t));
  return [...found].filter((r) => !(r instanceof THREE.Texture && viaTarget.has(r)));
}

describe("buildPasses", () => {
  // SMAAPass decodes its lookup tables through Image, which Node lacks.
  beforeAll(() => vi.stubGlobal("Image", class { src = ""; onload: (() => void) | null = null; }));

  const chain = (q: Quality) => buildPasses(new THREE.Scene(), new THREE.PerspectiveCamera(), passPlan(q));

  it("builds the full chain on high", () => {
    expect(chain("high").map(kind)).toEqual(["render", "ao", "bloom", "output", "smaa", "grade"]);
  });

  it("builds only what the preset asks for on medium and low", () => {
    expect(chain("medium").map(kind)).toEqual(["render", "bloom", "output", "smaa", "grade"]);
    expect(chain("low").map(kind)).toEqual(["render", "output", "grade"]);
  });

  it("anti-aliases and grades display-referred colour, after tone mapping", () => {
    const kinds = chain("high").map(kind);
    expect(kinds.indexOf("output")).toBeLessThan(kinds.indexOf("smaa"));
    expect(kinds.at(-1)).toBe("grade");
  });

  it("frees every GPU resource each pass owns when disposed", () => {
    for (const q of QUALITIES) {
      const passes = chain(q);
      const owned = passes.flatMap(ownedResources);
      const freed = new Set<GpuResource>();
      for (const r of owned) (r as THREE.EventDispatcher<{ dispose: object }>).addEventListener("dispose", () => freed.add(r));
      passes.forEach((p) => p.dispose());
      const leaked = owned.filter((r) => !freed.has(r)).map((r) => `${r.constructor.name}:${"name" in r ? r.name : ""}`);
      expect(leaked, q).toEqual([]);
    }
  });
});

function fakeRenderer(pixelRatio = 1) {
  let ratio = pixelRatio;
  return {
    getPixelRatio: () => ratio,
    setPixelRatio: (v: number) => { ratio = v; },
    shadowMap: { enabled: false, type: THREE.BasicShadowMap as THREE.ShadowMapType },
    toneMapping: THREE.NoToneMapping as THREE.ToneMapping,
    outputColorSpace: THREE.LinearSRGBColorSpace as string,
  };
}
const asRenderer = (r: ReturnType<typeof fakeRenderer>) => r as unknown as THREE.WebGLRenderer;

describe("applyRendererQuality", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("tone-maps with ACES into sRGB at every quality", () => {
    for (const q of QUALITIES) {
      const r = fakeRenderer();
      applyRendererQuality(asRenderer(r), null, q);
      expect(r.toneMapping).toBe(THREE.ACESFilmicToneMapping);
      expect(r.outputColorSpace).toBe(THREE.SRGBColorSpace);
    }
  });

  it("caps the pixel ratio by both the screen and the preset", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const r = fakeRenderer(2);
    applyRendererQuality(asRenderer(r), null, "high");
    expect(r.getPixelRatio()).toBe(QUALITY.high.pixelRatio);
    applyRendererQuality(asRenderer(r), null, "low");
    expect(r.getPixelRatio()).toBe(1);
    vi.stubGlobal("devicePixelRatio", 1);
    applyRendererQuality(asRenderer(r), null, "high");
    expect(r.getPixelRatio()).toBe(1);
  });

  it("switches moon shadows off on low and sizes the shadow map per preset", () => {
    const r = fakeRenderer();
    const moon = new THREE.DirectionalLight();
    for (const q of QUALITIES) {
      applyRendererQuality(asRenderer(r), moon, q);
      expect(r.shadowMap.enabled, q).toBe(QUALITY[q].shadows);
      expect(moon.castShadow, q).toBe(QUALITY[q].shadows);
      expect(moon.shadow.mapSize.toArray(), q).toEqual([QUALITY[q].shadowMapSize, QUALITY[q].shadowMapSize]);
    }
  });

  it("keeps shadow softness the same in world units as the map grows", () => {
    const r = fakeRenderer();
    const moon = new THREE.DirectionalLight();
    const texelsPerMapSize = (q: Quality) => {
      applyRendererQuality(asRenderer(r), moon, q);
      return moon.shadow.radius / moon.shadow.mapSize.x;
    };
    expect(texelsPerMapSize("medium")).toBeCloseTo(texelsPerMapSize("high"), 9);
    expect(moon.shadow.radius).toBeGreaterThan(1);
  });

  it("uses filtered (PCF) shadows", () => {
    const r = fakeRenderer();
    applyRendererQuality(asRenderer(r), new THREE.DirectionalLight(), "high");
    expect(r.shadowMap.type).toBe(THREE.PCFShadowMap);
  });
});

describe("film grain timing", () => {
  // Stand-in for the shader's per-pixel hash: one fixed noise value per seed.
  const noise = (seed: number) => {
    const s = Math.sin(seed * 12.9898) * 43758.5453;
    return s - Math.floor(s) - 0.5;
  };
  const grainAt = (t: number) => {
    const g = grainBlend(t);
    return g.wA * noise(g.seedA) + g.wB * noise(g.seedB);
  };

  it("stays equally strong while cross-fading between noise frames", () => {
    for (let t = 0; t < 5; t += 0.0137) {
      const { wA, wB } = grainBlend(t);
      expect(wA * wA + wB * wB).toBeCloseTo(1, 9);
    }
  });

  it("drifts smoothly frame to frame instead of re-rolling (no strobing)", () => {
    let worst = 0;
    for (let t = 0; t < 30; t += 1 / 60) worst = Math.max(worst, Math.abs(grainAt(t + 1 / 60) - grainAt(t)));
    expect(worst).toBeLessThan(0.25); // a per-frame re-roll jumps by up to 1.0
  });

  it("has no jumps where one cross-fade hands over to the next", () => {
    for (let t = 0.05; t < 30; t += 0.0071) expect(Math.abs(grainAt(t + 1e-7) - grainAt(t))).toBeLessThan(1e-4);
  });

  it("keeps seeds small so the GPU hash stays precise in long sessions", () => {
    for (const t of [0, 1, 59.9, 3600, 36_000.25]) {
      const { seedA, seedB } = grainBlend(t);
      for (const s of [seedA, seedB]) {
        expect(Number.isInteger(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(256);
      }
    }
  });
});
