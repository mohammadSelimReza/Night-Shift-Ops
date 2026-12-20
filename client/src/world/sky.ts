import * as THREE from "three";

/** Sky colour at the horizon. Use it as the scene fog colour so distant ground melts into the sky. */
export const SKY_HORIZON = "#2a3158";

export interface Sky { object: THREE.Object3D; update(t: number): void; dispose(): void }

const PALETTE = {
  zenith: "#04060f", navy: "#0b1431", indigo: "#1b1f4e", horizon: SKY_HORIZON, band: "#3c3a6c",
  moon: "#f4f1ff", halo: "#8ea6e6", cloudDark: "#121a33", cloudLit: "#6e7fae", milky: "#26305c",
};

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  // Rotation only, so the dome stays centred on the camera; xyww pins it to the far plane.
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}`;

const NOISE = /* glsl */ `
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec4 hash43(vec3 p) {
  vec4 q = fract(vec4(p.xyzx) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(1.0, 0.0);
  return mix(
    mix(mix(hash13(i), hash13(i + e.xyy), u.x), mix(hash13(i + e.yxy), hash13(i + e.xxy), u.x), u.y),
    mix(mix(hash13(i + e.yyx), hash13(i + e.xyx), u.x), mix(hash13(i + e.yxx), hash13(i + e.xxx), u.x), u.y), u.z);
}
float fbm2(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise2(p); p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.97;
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * noise3(p); p = p * 2.07 + 5.3; a *= 0.5; }
  return s / 0.875;
}`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uMoonDir;
uniform vec3 uZenith, uNavy, uIndigo, uHorizon, uBand, uMoon, uHalo, uCloudDark, uCloudLit, uMilky;
varying vec3 vDir;
${NOISE}

const vec3 MILKY_AXIS = vec3(0.42, 0.52, -0.74);
const float MOON_RADIUS = 0.042;

// One star per occupied grid cell, kept away from the cell walls so it is never clipped.
// Its glow is never narrower than a pixel (no shimmer) and is rescaled to keep the same total light.
vec3 starLayer(vec3 dir, float scale, float density, float radius, float px) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec4 h = hash43(cell);
  if (h.w > density) return vec3(0.0);
  vec3 d = p - (cell + 0.35 + 0.3 * h.xyz);
  float sigma = max(radius, px * scale * 0.6);
  float glow = exp(-dot(d, d) / (2.0 * sigma * sigma)) * (radius * radius) / (sigma * sigma);
  float period = 3.0 + 4.0 * fract(h.x * 13.7 + h.w * 7.3);
  float twinkle = 0.72 + 0.28 * sin(uTime * 6.2831853 / period + h.y * 31.0);
  float magnitude = 0.12 + 0.88 * pow(fract(h.z * 11.3 + h.y * 5.1), 5.0);
  vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.88, 0.76), fract(h.x * 5.7 + h.z * 2.3));
  return tint * glow * twinkle * magnitude;
}

void main() {
  vec3 dir = normalize(vDir);
  float px = max(length(dFdx(dir)), length(dFdy(dir)));
  float y = dir.y;
  float e = max(y, 0.0);

  vec3 col = mix(uHorizon, uIndigo, smoothstep(0.0, 0.2, e));
  col = mix(col, uNavy, smoothstep(0.1, 0.5, e));
  col = mix(col, uZenith, smoothstep(0.4, 1.0, e));
  col += uBand * exp(-e * 16.0) * smoothstep(-0.03, 0.0, y);

  vec3 moonDir = normalize(uMoonDir);
  float toMoon = length(dir - moonDir);

  vec2 cloudUv = dir.xz / (e + 0.16) * 1.4 + uTime * vec2(0.011, 0.004);
  float cloud = smoothstep(0.5, 0.8, fbm2(cloudUv)) * smoothstep(-0.01, 0.2, y) * 0.85;

  float milky = exp(-pow(dot(dir, normalize(MILKY_AXIS)) / 0.2, 2.0)) * fbm3(dir * 5.0);
  float skyOpen = smoothstep(0.0, 0.35, y) * (1.0 - smoothstep(0.05, 0.6, cloud));
  vec3 stars = starLayer(dir, 330.0, 0.22 + 0.5 * milky, 0.05, px) * 1.6
    + starLayer(dir, 110.0, 0.2, 0.06, px) * 4.0;
  col += (uMilky * milky + stars * smoothstep(0.06, 0.45, toMoon)) * skyOpen;

  float halo = 0.22 * exp(-toMoon * 15.0) + 0.05 * exp(-toMoon * 3.2);
  col += uHalo * halo * (1.0 - 0.5 * cloud);
  float disc = 1.0 - smoothstep(MOON_RADIUS - px, MOON_RADIUS + px, toMoon);
  if (disc > 0.0) {
    vec3 ax = normalize(cross(abs(moonDir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), moonDir));
    vec2 q = vec2(dot(dir - moonDir, ax), dot(dir - moonDir, cross(moonDir, ax))) / MOON_RADIUS;
    float maria = smoothstep(0.42, 0.72, fbm2(q * 1.7 + 4.0));
    float limb = mix(0.72, 1.0, sqrt(max(1.0 - dot(q, q), 0.0)));
    col = mix(col, uMoon * limb * (1.0 - 0.22 * maria), disc * (1.0 - 0.5 * cloud));
  }

  vec3 cloudCol = mix(uCloudDark, uCloudLit, clamp(0.12 + 1.1 * exp(-toMoon * 2.4), 0.0, 1.0));
  col = mix(col, cloudCol, cloud);
  col = mix(col, uHorizon, smoothstep(0.0, -0.05, y));

  // Static dither (about one 8-bit step in display space) so the dark gradient never bands.
  vec3 s = pow(max(col, 0.0), vec3(1.0 / 2.2)) + (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(pow(max(s, 0.0), vec3(2.2)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Night sky dome: navy-to-indigo gradient with a soft twilight band, twinkling stars, a faint
 * milky band, a moon (with halo) in `moonDir` and slow drifting clouds. Call update(t) with seconds.
 */
export function createSky(moonDir: THREE.Vector3): Sky {
  const c = (hex: string) => ({ value: new THREE.Color(hex) });
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uMoonDir: { value: moonDir.clone().normalize() },
      uZenith: c(PALETTE.zenith), uNavy: c(PALETTE.navy), uIndigo: c(PALETTE.indigo), uHorizon: c(PALETTE.horizon),
      uBand: c(PALETTE.band), uMoon: c(PALETTE.moon), uHalo: c(PALETTE.halo),
      uCloudDark: c(PALETTE.cloudDark), uCloudLit: c(PALETTE.cloudLit), uMilky: c(PALETTE.milky),
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  // Large radius: override passes (GTAO normals, etc.) see only back faces from inside and cull it.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), material);
  mesh.name = "sky";
  mesh.frustumCulled = false;
  mesh.renderOrder = 1e6; // last among opaques, so early-z skips every pixel already covered
  return {
    object: mesh,
    update(t: number) { material.uniforms.uTime.value = t; },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
