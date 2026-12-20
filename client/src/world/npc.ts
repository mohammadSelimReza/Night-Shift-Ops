import * as THREE from "three";
import { createCharacter } from "./character";
import { createQuestMarker, type MarkerKind } from "./markers";

const TALK_RANGE = 2.5;

/** A standing NPC with a floating quest marker ("!" available, "?" active, hidden when null). */
export async function createNpc(id: string, model: string, at: THREE.Vector3, faceY = 0) {
  const character = await createCharacter(model);
  character.root.position.copy(at);
  character.root.rotation.y = faceY;
  const marker = createQuestMarker("available");
  marker.object.position.copy(at);
  let t = 0;
  return {
    id,
    root: character.root,
    marker: marker.object,
    inRange: (p: THREE.Vector3) => p.distanceTo(character.root.position) < TALK_RANGE,
    setMarker(kind: MarkerKind | null) {
      marker.object.visible = kind !== null;
      if (kind) marker.setKind(kind);
    },
    update(dt: number) {
      t += dt;
      marker.update(dt, t);
      character.update(dt);
    },
  };
}

export type Npc = Awaited<ReturnType<typeof createNpc>>;
