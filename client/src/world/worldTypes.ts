import type * as THREE from "three";
import type { GameStoreApi, GameView } from "../store/gameStore";
import type { MinimapPlace } from "../hud/minimapSource";
import type { Rect } from "./layout";
import type { Npc } from "./npc";
import type { Quality } from "./quality";

export type WorldId = "town" | string;

export interface Door {
  id: string;
  at: THREE.Vector3;
  label: string;
  target: WorldId;
  /** Null when the door may be used. */
  lockReason(view: GameView): string | null;
}

export interface WorldContext { store: GameStoreApi; quality: Quality }

/** One loaded world. Everything it creates is released by dispose(). */
export interface WorldInstance {
  id: WorldId;
  scene: THREE.Scene;
  shadowLight: THREE.DirectionalLight;
  obstacles: THREE.Box3[];
  npcs: Npc[];
  doors: Door[];
  paved: Rect[];
  fountain: { x: number; z: number } | null;
  bounds: number;
  /** Where the player appears; `from` is the world they came from. */
  spawn(from?: WorldId): { at: THREE.Vector3; rotY: number };
  places(view: GameView): MinimapPlace[];
  roads(): { x1: number; z1: number; x2: number; z2: number; width: number }[];
  sync(view: GameView, first: boolean): void;
  isLit(id: string): boolean;
  update(dt: number, t: number): void;
  dispose(): void;
}

export type WorldFactory = (ctx: WorldContext) => Promise<WorldInstance>;
