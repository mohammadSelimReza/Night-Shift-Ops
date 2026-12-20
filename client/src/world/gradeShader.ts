import { Vector3, Vector4, type Texture } from "three";

const GRAIN_HZ = 8;
const GRAIN_SEEDS = 64;

/**
 * Film-grain timing: the shader cross-fades between two noise frames instead of re-rolling noise
 * every rendered frame, so grain drifts slowly rather than flickering. Weights are normalised
 * (wA² + wB² = 1) so the grain keeps the same strength mid-fade.
 */
export function grainBlend(seconds: number): { seedA: number; seedB: number; wA: number; wB: number } {
  const t = Math.max(0, seconds) * GRAIN_HZ;
  const frame = Math.floor(t);
  const f = t - frame;
  const norm = Math.hypot(1 - f, f);
  return { seedA: frame % GRAIN_SEEDS, seedB: (frame + 1) % GRAIN_SEEDS, wA: (1 - f) / norm, wB: f / norm };
}

/**
 * Night grade on display-referred colour (it runs after tone mapping, so "shadow" and
 * "highlight" mean what the eye sees): teal-blue shadows, warm highlights, a small saturation
 * lift, a soft vignette and fine monochrome grain that doubles as dither against banding.
 */
export const GradeShader = {
  name: "GradeShader",
  uniforms: {
    tDiffuse: { value: null as Texture | null },
    shadowTint: { value: new Vector3(0.86, 1.0, 1.2) },
    highlightTint: { value: new Vector3(1.1, 1.0, 0.84) },
    shadowLift: { value: new Vector3(0.0, 0.006, 0.012) },
    saturation: { value: 1.1 },
    vignette: { value: 0.3 },
    grain: { value: 0.035 },
    grainMix: { value: new Vector4(0, 1, 1, 0) }, // seedA, seedB, wA, wB
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 shadowTint;
    uniform vec3 highlightTint;
    uniform vec3 shadowLift;
    uniform float saturation;
    uniform float vignette;
    uniform float grain;
    uniform vec4 grainMix;
    varying vec2 vUv;

    const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

    float hash13(vec3 p3) {
      p3 = fract(p3 * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, LUMA);
      float shadows = 1.0 - smoothstep(0.0, 0.45, l);
      float highlights = smoothstep(0.4, 0.9, l);
      c *= mix(vec3(1.0), shadowTint / dot(shadowTint, LUMA), shadows);
      c *= mix(vec3(1.0), highlightTint / dot(highlightTint, LUMA), highlights);
      c += shadowLift * shadows;
      c = mix(vec3(dot(c, LUMA)), c, saturation);

      float edge = length(vUv - 0.5) * 1.41421356;
      c *= 1.0 - vignette * smoothstep(0.35, 1.05, edge);

      vec2 px = gl_FragCoord.xy;
      float n = grainMix.z * (hash13(vec3(px, grainMix.x)) - 0.5) + grainMix.w * (hash13(vec3(px, grainMix.y)) - 0.5);
      c += n * grain * (0.4 + 0.6 * (1.0 - abs(2.0 * l - 1.0)));

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
