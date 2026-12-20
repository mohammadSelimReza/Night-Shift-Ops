import * as THREE from "three";
import { loadCharacter, CHARACTER } from "./assets";

const PROPS = /Sword|Shield|Staff|Wand|Spellbook|Crossbow|Axe|Dagger|Mug|Quiver|Arrow|Knife|Throwable/i;

/** An animated KayKit character with weapons hidden and simple clip switching. */
export async function createCharacter(model: string) {
  const { root, clips } = await loadCharacter(CHARACTER(model));
  root.traverse((o) => { if (PROPS.test(o.name)) o.visible = false; });
  const mixer = new THREE.AnimationMixer(root);
  let current: THREE.AnimationAction | null = null;

  const play = (name: string, fade = 0.2) => {
    const clip = clips.find((c) => c.name === name);
    if (!clip) return;
    const next = mixer.clipAction(clip);
    if (next === current) return;
    next.reset().fadeIn(fade).play();
    current?.fadeOut(fade);
    current = next;
  };
  play("Idle", 0);

  return { root, play, update: (dt: number) => mixer.update(dt) };
}

export type Character = Awaited<ReturnType<typeof createCharacter>>;
