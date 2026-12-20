import * as THREE from "three";
import { loadModel } from "./assets";
import { CELL, STOREY } from "./houseBuilder";

export { CELL, STOREY };

/** A local position [x, y, z] in metres. */
export type At = readonly [number, number, number];
export type Side = "front" | "back" | "left" | "right";
export interface WallSlot { floor: number; side: Side; index: number; count: number; x: number; y: number; z: number; rotY: number }
export interface RoofFit { name: string; rotY: number; gable: string | null; span: number; length: number }
export interface Infill { name: string; dx: number }

const VILLAGE = (name: string) => `/assets/village/${name}.gltf`;
const PROPS = (name: string) => `/assets/props/${name}.gltf`;
const ROOFS = new Set(["4x4", "4x6", "4x8", "6x6", "6x8", "6x10", "6x12", "6x14", "8x8", "8x10", "8x12"]);
const GABLES = new Set([4, 6, 8]);
/** Door leaves are hinged at their left edge; this shifts one into the middle of a door wall. */
const DOOR_HALF = 0.51;

/** Every wall cell of a width×depth-cell box, `floors` storeys high. Origin is the footprint centre at ground level,
 *  the front faces +z, and `index` counts along +x (front/back) or +z (sides). */
export function wallSlots(width: number, depth: number, floors: number): WallSlot[] {
  const hx = (width * CELL) / 2;
  const hz = (depth * CELL) / 2;
  const slots: WallSlot[] = [];
  for (let floor = 0; floor < floors; floor++) {
    const y = floor * STOREY;
    for (let i = 0; i < width; i++) {
      const x = -hx + CELL / 2 + i * CELL;
      slots.push({ floor, side: "front", index: i, count: width, x, y, z: hz, rotY: 0 });
      slots.push({ floor, side: "back", index: i, count: width, x, y, z: -hz, rotY: Math.PI });
    }
    for (let i = 0; i < depth; i++) {
      const z = -hz + CELL / 2 + i * CELL;
      slots.push({ floor, side: "right", index: i, count: depth, x: hx, y, z, rotY: Math.PI / 2 });
      slots.push({ floor, side: "left", index: i, count: depth, x: -hx, y, z, rotY: -Math.PI / 2 });
    }
  }
  return slots;
}

/** The tile roof that covers a width×depth-cell box (ridge along the longer side unless told), plus its gable infill. */
export function roofFor(width: number, depth: number, ridge: "x" | "z" = width > depth ? "x" : "z"): RoofFit | null {
  const [span, length] = ridge === "z" ? [width * CELL, depth * CELL] : [depth * CELL, width * CELL];
  const size = `${span}x${length}`;
  if (!ROOFS.has(size)) return null;
  const gable = GABLES.has(span) ? `Roof_Front_Brick${span}` : null;
  return { name: `Roof_RoundTiles_${size}`, rotY: ridge === "z" ? 0 : Math.PI / 2, gable, span, length };
}

/** What fills a wall piece's opening: window glass for window walls, a door leaf for door walls. */
export function infillFor(wall: string): Infill | null {
  const window = /_Window_(Wide|Thin)_(Round|Flat)$/.exec(wall);
  if (window) return { name: `Window_${window[1]}_${window[2]}1`, dx: 0 };
  const door = /_Door_(Round|Flat)$/.exec(wall);
  if (door) return { name: `Door_1_${door[1]}`, dx: -DOOR_HALF };
  return null;
}

/** Board size in metres for a hanging sign; the text is fitted to it when painted. */
export function signBoardSize(text: string): { w: number; h: number } {
  return { w: Math.max(1.1, 0.3 + text.length * 0.11), h: 0.6 };
}

// Same-named kit materials are identical in every file, so one instance each saves a 2048² texture upload per glTF file.
const sharedMaterials = new Map<string, THREE.Material>();
function shareMaterials(root: THREE.Object3D) {
  const swap = (m: THREE.Material) => {
    const std = m as THREE.MeshStandardMaterial;
    const key = `${m.name}|${std.vertexColors}|${std.map?.channel ?? 0}`;
    if (!sharedMaterials.has(key)) sharedMaterials.set(key, m);
    return sharedMaterials.get(key)!;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}

async function addPiece(group: THREE.Object3D, url: string, at: At, rotY: number, scale: number | At) {
  const piece = await loadModel(url);
  shareMaterials(piece);
  piece.position.set(...at);
  piece.rotation.y = rotY;
  if (typeof scale === "number") piece.scale.setScalar(scale);
  else piece.scale.set(...scale);
  group.add(piece);
  return piece;
}

/** A Medieval Village MegaKit piece (`/assets/village`). */
export const addKit = (group: THREE.Object3D, name: string, at: At, rotY = 0, scale: number | At = 1) =>
  addPiece(group, VILLAGE(name), at, rotY, scale);

/** A Fantasy Props piece (`/assets/props`). */
export const addProp = (group: THREE.Object3D, name: string, at: At, rotY = 0, scale: number | At = 1) =>
  addPiece(group, PROPS(name), at, rotY, scale);

/** Rotates a local offset (dx, dz) by rotY, matching Object3D.rotation.y. */
export function turn(dx: number, dz: number, rotY: number): [number, number] {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [dx * c + dz * s, -dx * s + dz * c];
}

export interface ShellSpec {
  width: number;
  depth: number;
  floors: number;
  /** Wall piece for a slot, or null to leave it open. */
  wall: (slot: WallSlot) => string | null;
  /** Corner post per storey; defaults to stone on the ground floor and timber above. */
  corner?: (floor: number) => string | null;
  /** Lifts the whole shell, e.g. onto a plinth. */
  base?: number;
}

const defaultCorner = (floor: number) => (floor === 0 ? "Corner_Exterior_Brick" : "Corner_Exterior_Wood");

/** Walls (with their glass and door leaves) and corner posts for a box of kit cells. */
export async function buildShell(group: THREE.Object3D, spec: ShellSpec): Promise<void> {
  const base = spec.base ?? 0;
  const jobs: Promise<unknown>[] = [];
  for (const slot of wallSlots(spec.width, spec.depth, spec.floors)) {
    const name = spec.wall(slot);
    if (!name) continue;
    jobs.push(addKit(group, name, [slot.x, base + slot.y, slot.z], slot.rotY));
    const fill = infillFor(name);
    if (!fill) continue;
    const [dx, dz] = turn(fill.dx, 0, slot.rotY);
    jobs.push(addKit(group, fill.name, [slot.x + dx, base + slot.y, slot.z + dz], slot.rotY));
  }
  const hx = (spec.width * CELL) / 2;
  const hz = (spec.depth * CELL) / 2;
  const corners = [[hx, hz, 0], [-hx, hz, -Math.PI / 2], [-hx, -hz, Math.PI], [hx, -hz, Math.PI / 2]] as const;
  for (let floor = 0; floor < spec.floors; floor++) {
    const name = (spec.corner ?? defaultCorner)(floor);
    if (name) for (const [x, z, r] of corners) jobs.push(addKit(group, name, [x, base + floor * STOREY, z], r));
  }
  await Promise.all(jobs);
}

/** Tile roof plus plaster gables, sitting on walls that end at height `y`. */
export async function addRoof(group: THREE.Object3D, width: number, depth: number, y: number, ridge?: "x" | "z"): Promise<RoofFit> {
  const fit = roofFor(width, depth, ridge);
  if (!fit) throw new Error(`no kit roof for ${width}x${depth} cells`);
  const jobs: Promise<unknown>[] = [addKit(group, fit.name, [0, y, 0], fit.rotY)];
  if (fit.gable) {
    for (const end of [1, -1]) {
      const [x, z] = turn(0, (end * fit.length) / 2, fit.rotY);
      jobs.push(addKit(group, fit.gable, [x, y, z], fit.rotY + (end === 1 ? 0 : Math.PI)));
    }
  }
  await Promise.all(jobs);
  return fit;
}

/** Floor tiles over a width×depth-cell area, for interiors that show through open fronts. */
export async function addFloor(group: THREE.Object3D, width: number, depth: number, y: number, tile = "Floor_Brick"): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  for (let i = 0; i < width; i++) {
    for (let j = 0; j < depth; j++) {
      jobs.push(addKit(group, tile, [(i - (width - 1) / 2) * CELL, y, (j - (depth - 1) / 2) * CELL]));
    }
  }
  await Promise.all(jobs);
}

/** A 2×2-cell tower with the round tower roof; returns the height of the roof's base. */
export async function buildTower(group: THREE.Object3D, spec: Omit<ShellSpec, "width" | "depth">): Promise<number> {
  const top = (spec.base ?? 0) + spec.floors * STOREY;
  await Promise.all([buildShell(group, { ...spec, width: 2, depth: 2 }), addKit(group, "Roof_Tower_RoundTiles", [0, top, 0])]);
  return top;
}

/** A plank balcony `cells` wide sticking out one cell from a wall; `at` is the middle of its wall edge at floor level. */
export async function addBalcony(group: THREE.Object3D, at: At, cells: number, rotY = 0): Promise<THREE.Group> {
  const balcony = new THREE.Group();
  balcony.position.set(...at);
  balcony.rotation.y = rotY;
  group.add(balcony);
  const jobs: Promise<unknown>[] = [];
  for (let i = 0; i < cells; i++) {
    const x = (i - (cells - 1) / 2) * CELL;
    jobs.push(
      addKit(balcony, "Floor_WoodDark", [x, 0, CELL / 2]),
      addKit(balcony, "HoleCover_Straight", [x, 0, CELL / 2], Math.PI),
      addKit(balcony, "Balcony_Simple_Straight", [x, 0, CELL / 2]),
    );
  }
  const edge = (cells * CELL) / 2;
  for (const side of [-1, 1]) {
    const x = side * (edge - CELL / 2);
    jobs.push(
      addKit(balcony, "Balcony_Simple_Straight", [x, 0, CELL / 2], (side * Math.PI) / 2),
      addKit(balcony, "HoleCover_Straight", [x, 0, CELL / 2], (-side * Math.PI) / 2),
      addKit(balcony, "Prop_Support", [side * (edge - 0.25), -3.02, 0]),
    );
  }
  await Promise.all(jobs);
  return balcony;
}

/** Stone steps `cells` wide climbing to `height`; `at` is the middle of the top edge, and they run down towards +z. */
export async function addSteps(group: THREE.Object3D, at: At, cells: number, height: number, rotY = 0): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  for (let i = 0; i < cells; i++) {
    const name = cells === 1 ? "Stairs_Exterior_Straight" : i === 0 ? "Stairs_Exterior_Straight_L" : i === cells - 1 ? "Stairs_Exterior_Straight_R" : "Stairs_Exterior_Straight_Center";
    const [dx, dz] = turn((i - (cells - 1) / 2) * CELL, CELL / 2, rotY);
    jobs.push(addKit(group, name, [at[0] + dx, at[1], at[2] + dz], rotY, [1, height, 1]));
  }
  await Promise.all(jobs);
}

/** A stone plinth under a width×depth-cell area (plus `margin` cells around it), `height` tall. */
export async function addPlinth(group: THREE.Object3D, width: number, depth: number, height: number, margin = 0): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  const w = width + margin * 2;
  const d = depth + margin * 2;
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < d; j++) {
      jobs.push(addKit(group, "Stairs_Exterior_Platform", [(i - (w - 1) / 2) * CELL, 0, (j - (d - 1) / 2) * CELL], 0, [1, height, 1]));
    }
  }
  await Promise.all(jobs);
}

/** A cloth banner hanging flat against a wall from `at` (its top). */
export const addBanner = (group: THREE.Object3D, at: At, rotY = 0, scale = 1) => {
  const [dx, dz] = turn(0, 0.14, rotY);
  return addProp(group, "Banner_1_Cloth", [at[0] + dx, at[1], at[2] + dz], rotY, scale);
};

const flameMaterial = new THREE.MeshStandardMaterial({ color: "#ffcf8a", emissive: "#ffa040", emissiveIntensity: 3.2, roughness: 1 });
const flameGeometry = new THREE.SphereGeometry(0.075, 10, 8);

/** A glowing flame blob; bloom turns it into the lantern's light source. */
export function addFlame(group: THREE.Object3D, at: At, scale = 1): THREE.Mesh {
  const flame = new THREE.Mesh(flameGeometry, flameMaterial);
  flame.position.set(...at);
  flame.scale.set(scale, scale * 1.35, scale);
  flame.castShadow = false;
  group.add(flame);
  return flame;
}

/** Wall lantern on a bracket, `at` on the wall face; returns where its flame (and any point light) sits. */
export async function addLantern(group: THREE.Object3D, at: At, rotY = 0, scale = 0.7): Promise<THREE.Vector3> {
  await addProp(group, "Lantern_Wall", at, rotY, scale);
  const [dx, dz] = turn(0, 0.86 * scale, rotY);
  const flame: At = [at[0] + dx, at[1] + 0.27 * scale, at[2] + dz];
  addFlame(group, flame, scale * 0.8);
  return new THREE.Vector3(...flame);
}

/** A brick chimney standing at `at`; returns the point its smoke rises from. */
export async function addChimney(group: THREE.Object3D, at: At, scale = 1, name = "Prop_Chimney"): Promise<THREE.Vector3> {
  await addKit(group, name, at, 0, scale);
  return new THREE.Vector3(at[0], at[1] + 3.25 * scale, at[2]);
}

/** Warm "lit room" glass; one per building so a quest can brighten just that building's windows. */
export function windowGlow(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ name: "WindowGlow", color: "#3a2513", emissive: "#ffab52", emissiveIntensity: 0.85, roughness: 0.5 });
}

/** Swaps the kit's clear window glass for `glow` everywhere under `root`. */
export function lightWindows(root: THREE.Object3D, glow: THREE.Material): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && (mesh.material as THREE.Material).name === "MI_WindowGlass") {
      mesh.material = glow;
      mesh.castShadow = false;
    }
  });
}

// ---------- hanging sign ----------

const SIGN_FONT = '"Cinzel", Georgia, "Times New Roman", serif';
const iron = new THREE.MeshStandardMaterial({ color: "#26262b", metalness: 0.7, roughness: 0.45 });
const signWood = new THREE.MeshStandardMaterial({ color: "#3b2616", roughness: 0.85 });

function paintSign(canvas: HTMLCanvasElement, text: string) {
  const g = canvas.getContext("2d")!;
  const { width: W, height: H } = canvas;
  g.fillStyle = "#6a4427";
  g.fillRect(0, 0, W, H);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(${rand() < 0.5 ? "40,22,10" : "150,105,60"},${0.08 + rand() * 0.14})`;
    g.lineWidth = 1 + rand() * 3;
    const y = rand() * H;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(W * 0.3, y + (rand() - 0.5) * 14, W * 0.7, y + (rand() - 0.5) * 14, W, y + (rand() - 0.5) * 10);
    g.stroke();
  }
  g.strokeStyle = "#2a180b";
  g.lineWidth = H * 0.09;
  g.strokeRect(0, 0, W, H);
  g.strokeStyle = "#c9974a";
  g.lineWidth = H * 0.014;
  g.strokeRect(H * 0.11, H * 0.11, W - H * 0.22, H - H * 0.22);
  g.fillStyle = "#1d1209";
  for (const [x, y] of [[0.07, 0.07], [0.93, 0.07], [0.07, 0.93], [0.93, 0.93]]) {
    g.beginPath();
    g.arc(x * W, y * H, H * 0.025, 0, Math.PI * 2);
    g.fill();
  }
  let size = H * 0.46;
  g.font = `600 ${size}px ${SIGN_FONT}`;
  while (g.measureText(text).width > W * 0.82 && size > 8) {
    size *= 0.94;
    g.font = `600 ${size}px ${SIGN_FONT}`;
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#1a0f06";
  g.fillText(text, W / 2 + size * 0.05, H * 0.53 + size * 0.06);
  g.fillStyle = "#f0d394";
  g.fillText(text, W / 2, H * 0.53);
}

function signTexture(text: string, aspect: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(1024 / aspect);
  paintSign(canvas, text);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // Cinzel may still be downloading; repaint once it is ready instead of keeping the fallback serif.
  document.fonts?.load(`600 64px "Cinzel"`).then(() => {
    paintSign(canvas, text);
    texture.needsUpdate = true;
  }, () => undefined);
  return texture;
}

/** A wooden board with carved, painted lettering hanging on chains from an iron rail, parallel to the wall.
 *  `at` is where the rail meets the wall; the board faces rotY. */
export function addSign(group: THREE.Object3D, text: string, at: At, rotY = 0): THREE.Group {
  const { w, h } = signBoardSize(text);
  const out = 0.34;
  const drop = 0.26;
  const face = signTexture(text, w / h);
  const faceMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.8, emissive: "#ffffff", emissiveMap: face, emissiveIntensity: 0.06 });
  const sign = new THREE.Group();
  sign.name = `sign:${text}`;
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), [signWood, signWood, signWood, signWood, faceMat, faceMat]);
  board.position.set(0, -drop - h / 2, out);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.05, 0.05), iron);
  rail.position.set(0, 0, out);
  sign.add(board, rail);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, out), iron);
    arm.position.set(side * (w / 2 + 0.1), 0, out / 2);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, out * 1.25), iron);
    strut.position.set(side * (w / 2 + 0.1), -out * 0.36, out * 0.5);
    strut.rotation.x = Math.PI / 4;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, drop, 5), iron);
    chain.position.set(side * (w / 2 - 0.14), -drop / 2, out);
    sign.add(arm, strut, chain);
  }
  sign.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
  sign.position.set(...at);
  sign.rotation.y = rotY;
  group.add(sign);
  return sign;
}
