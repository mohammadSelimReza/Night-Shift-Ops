import * as THREE from "three";
import { createCharacter } from "./character";

const TALK_RANGE = 2.5;

/** A standing NPC with an optional floating quest marker. */
export async function createNpc(id: string, model: string, at: [number, number], faceY = 0) {
  const character = await createCharacter(model);
  character.root.position.set(at[0], 0, at[1]);
  character.root.rotation.y = faceY;
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28),
    new THREE.MeshStandardMaterial({ color: "#f2c14e", emissive: "#f2c14e", emissiveIntensity: 1.2 }),
  );
  marker.position.set(at[0], 3.1, at[1]);
  let t = 0;
  return {
    id,
    root: character.root,
    marker,
    inRange: (p: THREE.Vector3) => p.distanceTo(character.root.position) < TALK_RANGE,
    setMarker: (on: boolean) => (marker.visible = on),
    update(dt: number) {
      t += dt;
      marker.rotation.y += dt * 1.5;
      marker.position.y = 3.1 + Math.sin(t * 2) * 0.12;
      character.update(dt);
    },
  };
}
