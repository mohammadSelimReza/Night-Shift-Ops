import * as THREE from "three";

const SPEED = 5;
const RADIUS = 0.5;
const BOUNDS = 30;

/** Moves a body by click target or keyboard direction, sliding around obstacles. Returns whether it moved. */
export function createMover(body: THREE.Object3D, obstacles: THREE.Box3[]) {
  const pos = body.position;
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
    update(dt: number, keyDir: THREE.Vector3, frozen: boolean): boolean {
      let dir = new THREE.Vector3();
      if (!frozen && keyDir.lengthSq() > 0) { dir = keyDir.clone().normalize(); target = null; }
      else if (!frozen && target) {
        const to = target.clone().sub(pos).setY(0);
        if (to.length() < 0.15) target = null; else dir = to.normalize();
      }
      const moving = dir.lengthSq() > 0 && tryMove(dir.clone().multiplyScalar(SPEED * dt));
      if (!moving) target = null;
      if (moving) body.rotation.y = Math.atan2(dir.x, dir.z);
      return moving;
    },
  };
}
