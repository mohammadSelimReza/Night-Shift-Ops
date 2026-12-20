import * as THREE from "three";

/** Pip, the lantern spirit: a soft glowing orb that floats beside the player. */
export function createPip() {
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12),
    new THREE.MeshStandardMaterial({ color: "#bfe3ff", emissive: "#7aa7e0", emissiveIntensity: 2 }),
  );
  const light = new THREE.PointLight("#7aa7e0", 6, 6, 2);
  orb.add(light);
  orb.name = "pip";
  let t = 0;
  return {
    orb,
    update(dt: number, player: THREE.Vector3) {
      t += dt;
      const goal = player.clone().add(new THREE.Vector3(0.9, 2 + Math.sin(t * 2.2) * 0.15, 0.4));
      orb.position.lerp(goal, Math.min(1, dt * 4));
    },
  };
}
