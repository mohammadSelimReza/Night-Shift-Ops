import * as THREE from "three";

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();

/** Where a screen point (normalized device coords) hits the ground plane y = 0. */
export function pickGroundPoint(ndc: { x: number; y: number }, camera: THREE.Camera): THREE.Vector3 | null {
  raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
  return raycaster.ray.intersectPlane(GROUND, new THREE.Vector3());
}

export const isTyping = () => {
  const el = document.activeElement;
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement || el?.closest(".term-panel") != null;
};

/** Live WASD/arrow state as a movement direction on the ground (x, z). */
export function createKeyboard() {
  const down = new Set<string>();
  const onDown = (e: KeyboardEvent) => { if (!isTyping()) down.add(e.key.toLowerCase()); };
  const onUp = (e: KeyboardEvent) => down.delete(e.key.toLowerCase());
  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  window.addEventListener("blur", () => down.clear());
  const axis = (pos: string[], neg: string[]) => (pos.some((k) => down.has(k)) ? 1 : 0) - (neg.some((k) => down.has(k)) ? 1 : 0);
  return {
    direction: () => new THREE.Vector3(axis(["d", "arrowright"], ["a", "arrowleft"]), 0, axis(["s", "arrowdown"], ["w", "arrowup"])),
    dispose() {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    },
  };
}
