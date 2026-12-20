import * as THREE from "three";
import { loadModel } from "./assets";

export const CELL = 2;
export const STOREY = 3.12;
const ROOFS = ["4x4", "4x6", "4x8", "6x4", "6x6", "6x8", "6x10", "6x12", "6x14", "8x8", "8x10", "8x12", "8x14"];

export interface HouseSpec {
  width: number;   // cells along x
  depth: number;   // cells along z
  floors: number;
  material: "Plaster" | "UnevenBrick";
  chimney?: boolean;
}

const piece = (name: string) => `/assets/village/${name}.gltf`;

async function add(group: THREE.Group, name: string, x: number, y: number, z: number, rotY: number) {
  const m = await loadModel(piece(name));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  group.add(m);
}

/** Ground floor: door in the middle of the front, windows elsewhere. Upper floors: timber framing and small windows. */
function wallName(spec: HouseSpec, floor: number, side: "front" | "back" | "left" | "right", i: number, count: number) {
  const m = spec.material;
  if (floor === 0) {
    if (side === "front" && i === Math.floor(count / 2)) return `Wall_${m}_Door_Round`;
    return i % 2 === 0 ? `Wall_${m}_Window_Wide_Round` : `Wall_${m}_Straight`;
  }
  return i % 2 === 0 ? "Wall_Plaster_Window_Thin_Round" : "Wall_Plaster_WoodGrid";
}

/** Assembles a house from Medieval Village MegaKit modules; the origin is the footprint centre at ground level. */
export async function buildHouse(spec: HouseSpec): Promise<THREE.Group> {
  const group = new THREE.Group();
  const hx = (spec.width * CELL) / 2;
  const hz = (spec.depth * CELL) / 2;
  const jobs: Promise<void>[] = [];
  for (let f = 0; f < spec.floors; f++) {
    const y = f * STOREY;
    for (let i = 0; i < spec.width; i++) {
      const x = -hx + CELL / 2 + i * CELL;
      jobs.push(add(group, wallName(spec, f, "front", i, spec.width), x, y, hz, 0));
      jobs.push(add(group, wallName(spec, f, "back", i, spec.width), x, y, -hz, Math.PI));
    }
    for (let i = 0; i < spec.depth; i++) {
      const z = -hz + CELL / 2 + i * CELL;
      jobs.push(add(group, wallName(spec, f, "right", i, spec.depth), hx, y, z, Math.PI / 2));
      jobs.push(add(group, wallName(spec, f, "left", i, spec.depth), -hx, y, z, -Math.PI / 2));
    }
    for (const [cx, cz, r] of [[hx, hz, 0], [-hx, hz, -Math.PI / 2], [-hx, -hz, Math.PI], [hx, -hz, Math.PI / 2]] as const) {
      jobs.push(add(group, "Corner_Exterior_Brick", cx, y, cz, r));
    }
  }
  const roof = `${spec.width * CELL}x${spec.depth * CELL}`;
  const flipped = `${spec.depth * CELL}x${spec.width * CELL}`;
  const roofTop = spec.floors * STOREY;
  if (ROOFS.includes(roof)) jobs.push(add(group, `Roof_RoundTiles_${roof}`, 0, roofTop, 0, 0));
  else if (ROOFS.includes(flipped)) jobs.push(add(group, `Roof_RoundTiles_${flipped}`, 0, roofTop, 0, Math.PI / 2));
  if (spec.chimney) jobs.push(add(group, "Prop_Chimney", hx - CELL / 2, roofTop - 0.5, -hz / 2, 0));
  await Promise.all(jobs);
  return group;
}
