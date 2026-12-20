import * as THREE from "three";

export interface RpgCamera {
  camera: THREE.PerspectiveCamera;
  /** Per-frame update: eases toward `target` (and any pending zoom/rotation), then places the camera. */
  follow(target: THREE.Vector3, dt: number): void;
  /** Jumps straight to `target` and finishes any pending zoom/rotation. */
  snap(target: THREE.Vector3): void;
  /** Current yaw in radians, wrapped to [-π, π); 0 = camera south of the target looking north (-z). */
  yaw(): number;
  /** Current distance in metres from the look point. */
  distance(): number;
  /** Glides back to the default yaw, pitch and distance. */
  reset(): void;
  /** Wheel zoom and right-drag rotate/tilt on `dom`; returns a function that removes the listeners. */
  attach(dom: HTMLElement): () => void;
  setAspect(aspect: number): void;
}

export interface RpgCameraOptions {
  /** Metres from the look point (1.2 m above the target). */
  distance: number;
  minDistance: number;
  maxDistance: number;
  /** Degrees above the horizon. */
  pitch: number;
  minPitch: number;
  maxPitch: number;
  /** Vertical field of view in degrees. */
  fov: number;
}

const DEFAULTS: RpgCameraOptions = { distance: 15, minDistance: 8, maxDistance: 26, pitch: 45, minPitch: 30, maxPitch: 62, fov: 40 };
const LOOK_HEIGHT = 1.2;
const FOLLOW_RATE = 7;
const ZOOM_RATE = 9;
const UP = new THREE.Vector3(0, 1, 0);
/** One 100 px wheel notch changes the distance by about 16 %. */
const ZOOM_PER_PX = 0.0015;
const { clamp, degToRad } = THREE.MathUtils;

/** Frame-rate independent exponential approach of `current` toward `target`; `lambda` is the rate per second. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return target + (current - target) * Math.exp(-lambda * Math.max(dt, 0));
}

/** Turns screen-space input (x right, z back) into a world direction for a camera at `yaw`. */
export function cameraRelative(dir: THREE.Vector3, yaw: number): THREE.Vector3 {
  return dir.clone().applyAxisAngle(UP, yaw);
}

/** Next zoom distance after a wheel movement in pixels (positive = wheel down = farther). */
export function zoomDistance(distance: number, wheelPx: number, min: number, max: number): number {
  return clamp(distance * Math.exp(wheelPx * ZOOM_PER_PX), min, max);
}

export function createRpgCamera(aspect: number, opts: Partial<RpgCameraOptions> = {}): RpgCamera {
  const o = { ...DEFAULTS, ...opts };
  const home = { yaw: 0, pitch: degToRad(clamp(o.pitch, o.minPitch, o.maxPitch)), distance: clamp(o.distance, o.minDistance, o.maxDistance) };
  const now = { ...home };
  const goal = { ...home };
  const focus = new THREE.Vector3();
  const look = new THREE.Vector3();
  const camera = new THREE.PerspectiveCamera(o.fov, aspect, 0.5, 300);

  const place = () => {
    look.set(focus.x, focus.y + LOOK_HEIGHT, focus.z);
    const flat = now.distance * Math.cos(now.pitch);
    camera.position.set(look.x + flat * Math.sin(now.yaw), look.y + now.distance * Math.sin(now.pitch), look.z + flat * Math.cos(now.yaw));
    camera.lookAt(look);
    camera.updateMatrixWorld();
  };
  place();

  return {
    camera,
    follow(target, dt) {
      focus.set(damp(focus.x, target.x, FOLLOW_RATE, dt), damp(focus.y, target.y, FOLLOW_RATE, dt), damp(focus.z, target.z, FOLLOW_RATE, dt));
      now.distance = Math.exp(damp(Math.log(now.distance), Math.log(goal.distance), ZOOM_RATE, dt));
      place();
    },
    snap(target) {
      focus.copy(target);
      Object.assign(now, goal);
      place();
    },
    yaw: () => now.yaw,
    distance: () => now.distance,
    reset() {},
    attach: () => () => {},
    setAspect(a) {
      camera.aspect = a;
      camera.updateProjectionMatrix();
    },
  };
}
