import * as THREE from "three";
import { loadModel, TOWN } from "./assets";

export interface BuildingSpec { id: string; model: string; at: [number, number]; rotY?: number; scale?: number }

export const BUILDINGS: BuildingSpec[] = [
  { id: "town-hall", model: "building_castle_yellow", at: [0, -9], scale: 3 },
  { id: "welcome-inn", model: "building_tavern_yellow", at: [-10, -5], rotY: 0.5, scale: 3.2 },
  { id: "records-office", model: "building_market_yellow", at: [10, -5], rotY: -0.5, scale: 3.2 },
  { id: "keymakers-guild", model: "building_blacksmith_yellow", at: [-12, 5], rotY: 1.2, scale: 3.2 },
  { id: "archives", model: "building_tower_A_yellow", at: [12, 5], rotY: -1.2, scale: 3 },
  { id: "power-station", model: "building_windmill_yellow", at: [-7, 13], rotY: 2.6, scale: 3 },
  { id: "watchtower", model: "building_tower_B_yellow", at: [7, 13], rotY: -2.6, scale: 3 },
];

const TREES = [[-20, 0], [20, 2], [-16, 16], [16, 17], [-20, -14], [20, -15], [0, 21], [-12, -16], [12, -17], [-24, 8], [24, -6]];

const DECOR: { model: string; at: [number, number]; rotY?: number; scale?: number }[] = [
  { model: "building_well_yellow", at: [-3.5, 1.5], scale: 2.4 },
  { model: "building_home_A_yellow", at: [-17, -9], rotY: 0.8, scale: 3 },
  { model: "building_home_B_yellow", at: [17, -9], rotY: -0.8, scale: 3 },
  { model: "barrel", at: [5.5, -5], scale: 3 }, { model: "crate_A_big", at: [6.3, -4.2], rotY: 0.4, scale: 3 },
  { model: "sack", at: [-5.5, -5], scale: 3 }, { model: "wheelbarrow", at: [-8, 8], rotY: 1, scale: 3 },
  { model: "flag_yellow", at: [-3.2, -5.6], scale: 3 }, { model: "flag_yellow", at: [3.2, -5.6], scale: 3 },
  ...TREES.map(([x, z], i) => ({ model: ["tree_single_A", "tree_single_B", "trees_A_medium"][i % 3], at: [x, z] as [number, number], rotY: i, scale: 3.2 })),
];

export const LANTERNS: [number, number][] = [[-4, -4], [4, -4], [-6, 4], [6, 4], [-3, 9.5], [3, 9.5], [-8.5, 0], [8.5, 0]];

const LIT_COLOR = new THREE.Color("#ffb347");

/** A building that starts dark and warms up (light + glowing materials) when its quest is done. */
class Building {
  readonly box: THREE.Box3;
  private target = 0;
  private level = 0;
  private readonly light = new THREE.PointLight(LIT_COLOR, 0, 18, 1.6);
  private readonly materials: THREE.MeshStandardMaterial[] = [];

  constructor(readonly spec: BuildingSpec, readonly root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.emissive = LIT_COLOR.clone();
      mat.emissiveIntensity = 0;
      mesh.material = mat;
      this.materials.push(mat);
    });
    this.box = new THREE.Box3().setFromObject(root).expandByScalar(-0.3);
    this.light.position.set(spec.at[0], 4, spec.at[1] + 3);
    root.parent?.add(this.light);
  }

  setLit(lit: boolean, instant = false) {
    this.target = lit ? 1 : 0;
    if (instant) this.level = this.target;
    this.apply();
  }

  get lit() { return this.target === 1; }

  update(dt: number) {
    if (this.level === this.target) return;
    const step = dt / 1.5;
    this.level = this.target > this.level ? Math.min(this.target, this.level + step) : Math.max(this.target, this.level - step);
    this.apply();
  }

  private apply() {
    this.light.intensity = this.level * 40;
    this.materials.forEach((m) => (m.emissiveIntensity = this.level * 0.12));
  }
}

function place(obj: THREE.Object3D, at: [number, number], rotY = 0, scale = 1) {
  obj.position.set(at[0], 0, at[1]);
  obj.rotation.y = rotY;
  obj.scale.setScalar(scale);
  obj.updateMatrixWorld(true);
}

function createLantern(at: [number, number]): THREE.Object3D {
  const group = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.9), new THREE.MeshStandardMaterial({ color: "#5b5f6a" }));
  post.position.y = 0.95;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 0.35), new THREE.MeshStandardMaterial({ color: "#ffd27a", emissive: "#ffb347", emissiveIntensity: 1.6 }));
  lamp.position.y = 2.1;
  const light = new THREE.PointLight("#ffb347", 14, 9, 1.8);
  light.position.y = 2;
  group.add(post, lamp, light);
  group.position.set(at[0], 0, at[1]);
  return group;
}

export async function createTown(scene: THREE.Scene) {
  const buildings = await Promise.all(BUILDINGS.map(async (spec) => {
    const root = await loadModel(TOWN(spec.model));
    place(root, spec.at, spec.rotY, spec.scale);
    scene.add(root);
    return new Building(spec, root);
  }));
  const decor = await Promise.all(DECOR.map(async (d) => {
    const root = await loadModel(TOWN(d.model));
    place(root, d.at, d.rotY, d.scale);
    scene.add(root);
    return new THREE.Box3().setFromObject(root).expandByScalar(-0.2);
  }));
  LANTERNS.forEach((at) => scene.add(createLantern(at)));

  const byId = new Map(buildings.map((b) => [b.spec.id, b]));
  return {
    obstacles: [...buildings.map((b) => b.box), ...decor],
    setLit: (id: string, lit: boolean, instant = false) => byId.get(id)?.setLit(lit, instant),
    isLit: (id: string) => byId.get(id)?.lit ?? false,
    update: (dt: number) => buildings.forEach((b) => b.update(dt)),
  };
}
