import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

/** Drops cached models so a world that was left can be garbage-collected. */
export const clearModelCache = (): void => cache.clear();

const load = (url: string) => {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  return cache.get(url)!;
};

const enableShadows = (root: THREE.Object3D) =>
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });

/** A fresh copy of a static model (buildings, props). */
export async function loadModel(url: string): Promise<THREE.Object3D> {
  const root = (await load(url)).scene.clone(true);
  enableShadows(root);
  return root;
}

/** A fresh copy of an animated character plus its clips. */
export async function loadCharacter(url: string): Promise<{ root: THREE.Object3D; clips: THREE.AnimationClip[] }> {
  const gltf = await load(url);
  const root = cloneSkinned(gltf.scene);
  enableShadows(root);
  return { root, clips: gltf.animations };
}

/** Optimized copies made by scripts/optimize-assets.mjs (same file names as the raw packs). */
export const ASSET_ROOT = "/assets/opt";
export const VILLAGE = (name: string) => `${ASSET_ROOT}/village/${name}.gltf`;
export const PROP = (name: string) => `${ASSET_ROOT}/props/${name}.gltf`;
export const TOWN = (name: string) => `${ASSET_ROOT}/kaykit/town/${name}.gltf`;
export const CHARACTER = (name: string) => `${ASSET_ROOT}/kaykit/characters/${name}.glb`;
