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
/** Right-drag sensitivity: radians per pixel for yaw and pitch. */
const TURN_PER_PX = 0.006;
const TILT_PER_PX = 0.004;
const PITCH_RATE = 9;
const YAW_RATE = 8;
/** Comfort cap: just under 5° per frame at 60 fps. */
const MAX_YAW_SPEED = (4.9 * Math.PI) / 180 * 60;
const PX_PER_LINE = 100 / 3;
const PX_PER_PAGE = 800;
const RIGHT_BUTTON = 2;
const { clamp, degToRad } = THREE.MathUtils;

const wrapAngle = (a: number): number => {
  const w = Math.atan2(Math.sin(a), Math.cos(a));
  return w >= Math.PI ? w - 2 * Math.PI : w;
};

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
      now.pitch = damp(now.pitch, goal.pitch, PITCH_RATE, dt);
      const maxStep = MAX_YAW_SPEED * Math.max(dt, 0);
      now.yaw += clamp(damp(now.yaw, goal.yaw, YAW_RATE, dt) - now.yaw, -maxStep, maxStep);
      place();
    },
    snap(target) {
      focus.copy(target);
      Object.assign(now, goal);
      place();
    },
    yaw: () => wrapAngle(now.yaw),
    distance: () => now.distance,
    reset() {
      goal.yaw = now.yaw - wrapAngle(now.yaw);
      goal.pitch = home.pitch;
      goal.distance = home.distance;
    },
    attach(dom) {
      const doc = dom.ownerDocument ?? document;
      const abort = new AbortController();
      const on = { signal: abort.signal };
      let drag: { id: number; x: number; y: number } | null = null;
      let menuPending = false;

      const endDrag = () => {
        if (drag && dom.hasPointerCapture?.(drag.id)) dom.releasePointerCapture(drag.id);
        drag = null;
      };
      dom.addEventListener("wheel", (e) => {
        const w = e as WheelEvent;
        e.preventDefault();
        const px = w.deltaY * (w.deltaMode === 1 ? PX_PER_LINE : w.deltaMode === 2 ? PX_PER_PAGE : 1);
        goal.distance = zoomDistance(goal.distance, px, o.minDistance, o.maxDistance);
      }, { ...on, passive: false });
      dom.addEventListener("pointerdown", (e) => {
        const p = e as PointerEvent;
        if (p.button !== RIGHT_BUTTON) return;
        e.preventDefault();
        menuPending = true;
        drag = { id: p.pointerId, x: p.clientX, y: p.clientY };
        dom.setPointerCapture(p.pointerId);
      }, on);
      dom.addEventListener("pointermove", (e) => {
        const p = e as PointerEvent;
        if (!drag || p.pointerId !== drag.id) return;
        if ((p.buttons & RIGHT_BUTTON) === 0) return endDrag();
        goal.yaw -= (p.clientX - drag.x) * TURN_PER_PX;
        goal.pitch = clamp(goal.pitch + (p.clientY - drag.y) * TILT_PER_PX, degToRad(o.minPitch), degToRad(o.maxPitch));
        drag.x = p.clientX;
        drag.y = p.clientY;
      }, on);
      dom.addEventListener("pointerup", (e) => { if (drag && (e as PointerEvent).pointerId === drag.id) endDrag(); }, on);
      dom.addEventListener("pointercancel", endDrag, on);
      dom.addEventListener("contextmenu", (e) => e.preventDefault(), on);
      // The menu of a right-drag released over the HUD fires elsewhere; swallow only that one.
      doc.addEventListener("pointerdown", () => { menuPending = false; }, { ...on, capture: true });
      doc.addEventListener("contextmenu", (e) => {
        if (!menuPending) return;
        menuPending = false;
        e.preventDefault();
      }, { ...on, capture: true });

      return () => {
        endDrag();
        menuPending = false;
        abort.abort();
      };
    },
    setAspect(a) {
      camera.aspect = a;
      camera.updateProjectionMatrix();
    },
  };
}
