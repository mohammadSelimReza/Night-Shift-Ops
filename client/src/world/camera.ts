import * as THREE from "three";

const OFFSET = new THREE.Vector3(0, 19, 17);
const LOOK_AHEAD = new THREE.Vector3(0, 0, -2.5);

/** Fixed-angle follow camera (Torchlight style): no rotation, no zoom. */
export function createFollowCamera(aspect: number) {
  const camera = new THREE.PerspectiveCamera(35, aspect, 0.1, 200);
  const focus = new THREE.Vector3();
  const follow = (target: THREE.Vector3, smoothing = 0.1) => {
    focus.lerp(target, smoothing);
    const look = focus.clone().add(LOOK_AHEAD);
    camera.position.copy(look).add(OFFSET);
    camera.lookAt(look);
  };
  return { camera, follow, snap: (target: THREE.Vector3) => { focus.copy(target); follow(target, 1); } };
}
