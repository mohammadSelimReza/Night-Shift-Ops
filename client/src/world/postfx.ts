import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { QUALITY, type Quality } from "./quality";
import { GradeShader, grainBlend } from "./gradeShader";

export interface PostFX { render(): void; setSize(w: number, h: number): void; setQuality(q: Quality): void; dispose(): void }
export interface PassPlan { ao: boolean; bloom: boolean; smaa: boolean; grade: true }

/** Contact shadows at wall bases, eaves and props: radius ≈ 0.4 of a 2 m grid cell, computed at half resolution. */
const AO = { radius: 0.8, distanceExponent: 2, thickness: 1.2, distanceFallOff: 1, scale: 1, samples: 16, intensity: 0.7, resolution: 0.5 };
/** HDR luminance threshold above anything moon- or lamp-lit, so only emissives (lanterns, windows) glow. */
const BLOOM = { strength: 0.6, radius: 0.55, threshold: 1.0, knee: 0.5 };
/** Shadow-filter radius in texels for a 1024 map; scaled with map size so the penumbra stays the same in metres. */
const SHADOW_SOFTNESS = 1.5;

export function passPlan(q: Quality): PassPlan {
  const { ao, bloom, smaa } = QUALITY[q];
  return { ao, bloom, smaa, grade: true };
}

/** GTAO at reduced resolution (a quarter of the pixels; the result is upsampled when blended). */
class HalfResGTAOPass extends GTAOPass {
  override setSize(width: number, height: number): void {
    super.setSize(Math.max(1, Math.round(width * AO.resolution)), Math.max(1, Math.round(height * AO.resolution)));
  }

  override dispose(): void {
    super.dispose();
    // three r187's GTAOPass.dispose() leaves these two behind.
    this.gtaoMaterial.dispose();
    this.blendMaterial.dispose();
  }
}

class LeakFreeBloomPass extends UnrealBloomPass {
  override dispose(): void {
    super.dispose();
    this.materialHighPassFilter.dispose(); // not freed by three r187's UnrealBloomPass.dispose()
  }
}

/**
 * The pass chain for a plan. Tone mapping (OutputPass) runs before SMAA and the grade: SMAA's edge
 * threshold and the grade's shadow/highlight split assume display-referred colour, and in linear
 * HDR most edges of a night scene fall below SMAA's threshold.
 */
export function buildPasses(scene: THREE.Scene, camera: THREE.Camera, plan: PassPlan): Pass[] {
  const passes: Pass[] = [new RenderPass(scene, camera)];
  if (plan.ao) {
    const ao = new HalfResGTAOPass(scene, camera);
    ao.updateGtaoMaterial(AO);
    ao.blendIntensity = AO.intensity;
    passes.push(ao);
  }
  if (plan.bloom) {
    const bloom = new LeakFreeBloomPass(new THREE.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    bloom.materialHighPassFilter.uniforms.smoothWidth.value = BLOOM.knee;
    passes.push(bloom);
  }
  passes.push(new OutputPass());
  if (plan.smaa) passes.push(new SMAAPass());
  passes.push(new ShaderPass(GradeShader));
  return passes;
}

export function createPostFX(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: Quality): PostFX {
  const composer = new EffectComposer(renderer);
  let passes: Pass[] = [];
  let grade: ShaderPass;
  let pixelRatio = renderer.getPixelRatio();
  const start = performance.now();

  const build = (q: Quality) => {
    for (const p of passes) { composer.removePass(p); p.dispose(); }
    passes = buildPasses(scene, camera, passPlan(q));
    passes.forEach((p) => composer.addPass(p));
    grade = passes.at(-1) as ShaderPass;
  };
  build(quality);

  return {
    render() {
      // applyRendererQuality may change the ratio before or after setQuality; follow it either way.
      if (renderer.getPixelRatio() !== pixelRatio) {
        pixelRatio = renderer.getPixelRatio();
        composer.setPixelRatio(pixelRatio);
      }
      const g = grainBlend((performance.now() - start) / 1000);
      grade.uniforms.grainMix.value.set(g.seedA, g.seedB, g.wA, g.wB);
      composer.render();
    },
    setSize: (w, h) => composer.setSize(w, h),
    setQuality: build,
    dispose() {
      passes.forEach((p) => p.dispose());
      passes = [];
      composer.dispose();
    },
  };
}

/** Renderer-level quality: pixel-ratio cap, moon shadows (on/off, map size, softness), ACES tone mapping into sRGB. */
export function applyRendererQuality(renderer: THREE.WebGLRenderer, shadowLight: THREE.DirectionalLight | null, q: Quality): void {
  const s = QUALITY[q];
  const ratio = Math.min(globalThis.devicePixelRatio || 1, s.pixelRatio);
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = s.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (!shadowLight) return;
  // Flipping castShadow changes three's light-state hash, which is what recompiles materials with/without shadow lookups.
  shadowLight.castShadow = s.shadows;
  shadowLight.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize);
  shadowLight.shadow.radius = (SHADOW_SOFTNESS * s.shadowMapSize) / 1024;
}
