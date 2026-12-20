import * as THREE from "three";
import type { Character } from "./character";

const SPEED = 5;
const RADIUS = 0.5;
const BOUNDS = 30;

/** Moves a character by click target or keyboard direction, sliding around obstacles. */
export function createMover(character: Character, obstacles: THREE.Box3[]) {
  const pos = character.root.position;
  let target: THREE.Vector3 | null = null;

  const blocked = (p: THREE.Vector3) =>
    Math.abs(p.x) > BOUNDS || Math.abs(p.z) > BOUNDS ||
    obstacles.some((b) => p.x > b.min.x - RADIUS && p.x < b.max.x + RADIUS && p.z > b.min.z - RADIUS && p.z < b.max.z + RADIUS);

  const tryMove = (delta: THREE.Vector3) => {
    for (const d of [delta, new THREE.Vector3(delta.x, 0, 0), new THREE.Vector3(0, 0, delta.z)]) {
      const next = pos.clone().add(d);
      if (d.lengthSq() > 0 && !blocked(next)) { pos.copy(next); return true; }
    }
    return false;
  };

  return {
    moveTo(point: THREE.Vector3) { target = point.clone().setY(0); },
    stop() { target = null; },
    update(dt: number, keyDir: THREE.Vector3, frozen: boolean) {
      let dir = new THREE.Vector3();
      if (!frozen && keyDir.lengthSq() > 0) { dir = keyDir.clone().normalize(); target = null; }
      else if (!frozen && target) {
        const to = target.clone().sub(pos).setY(0);
        if (to.length() < 0.15) target = null; else dir = to.normalize();
      }
      const moving = dir.lengthSq() > 0 && tryMove(dir.clone().multiplyScalar(SPEED * dt));
      if (!moving) target = null;
      if (moving) character.root.rotation.y = Math.atan2(dir.x, dir.z);
      character.play(moving ? "Walking_A" : "Idle");
      character.update(dt);
    },
  };
}
