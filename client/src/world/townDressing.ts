import * as THREE from "three";
import { ASSET_ROOT, loadModel, PROP, TOWN, VILLAGE } from "./assets";
import { CELL } from "./houseBuilder";
import { LAMP_POSTS, PAVED, TOWN_RADIUS } from "./layout";

export interface TownDressing { obstacles: THREE.Box3[]; lights: THREE.PointLight[]; update(t: number): void }

const textures = new THREE.TextureLoader();
const place = (scene: THREE.Object3D, o: THREE.Object3D, x: number, z: number, rotY = 0, y = 0) => {
  o.position.set(x, y, z);
  o.rotation.y = rotY;
  scene.add(o);
  return o;
};
const boxAround = (o: THREE.Object3D, shrink = 0.1) => new THREE.Box3().setFromObject(o).expandByScalar(-shrink);

function grassTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#3d5a2c";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `hsl(${85 + Math.random() * 25}, 38%, ${(40 + Math.random() * 50) * 0.45}%)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 30);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function paving(scene: THREE.Scene) {
  const tile = await loadModel(VILLAGE("Floor_UnevenBrick"));
  const seen = new Set<string>();
  for (const r of PAVED) {
    for (let x = r.x1 + CELL / 2; x < r.x2; x += CELL) {
      for (let z = r.z1 + CELL / 2; z < r.z2; z += CELL) {
        const key = `${x},${z}`;
        if (seen.has(key)) continue;
        seen.add(key);
        place(scene, tile.clone(), x, z, 0, 0.02);
      }
    }
  }
}

function stoneMaterial(): THREE.MeshStandardMaterial {
  const load = (name: string, srgb = false) => {
    const t = textures.load(`${ASSET_ROOT}/village/${name}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: load("T_UnevenBrick_BaseColor.jpg", true), normalMap: load("T_UnevenBrick_Normal.jpg"), color: "#d8cfc0", side: THREE.DoubleSide,
  });
}

function fountain(): { object: THREE.Group; light: THREE.PointLight; water: THREE.MeshStandardMaterial } {
  const stone = stoneMaterial();
  const lathe = (pts: [number, number][], seg = 16) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), stone);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const water = new THREE.MeshStandardMaterial({ color: "#3b8fc4", emissive: "#2a6fb0", emissiveIntensity: 1, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 });
  const disc = (r: number, y: number) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), water);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    return m;
  };
  const light = new THREE.PointLight("#5fb0ff", 14, 8, 2);
  light.position.y = 1.2;
  const object = new THREE.Group();
  object.add(
    lathe([[0, 0.12], [2.3, 0.12], [2.35, 0.75], [2.8, 0.75], [2.85, 0], [0, 0]]),
    lathe([[0.5, 0], [0.32, 0.4], [0.3, 2.1], [0.45, 2.3], [0, 2.3]], 10),
    lathe([[0.2, 2.25], [1.15, 2.55], [1.2, 2.75], [1.0, 2.75], [0.3, 2.5], [0, 2.5]]),
    disc(2.32, 0.55), disc(1.0, 2.68), light,
  );
  return { object, light, water };
}

function lampPost(): { object: THREE.Group; light: THREE.PointLight } {
  const iron = new THREE.MeshStandardMaterial({ color: "#2a2a30", metalness: 0.6, roughness: 0.5 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8), iron);
  post.position.y = 1.6;
  post.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: "#ffcf7a", emissive: "#ffa63d", emissiveIntensity: 4 }));
  lamp.position.y = 3.35;
  const light = new THREE.PointLight("#ffb055", 22, 11, 1.7);
  light.position.y = 3.2;
  const object = new THREE.Group();
  object.add(post, lamp, light);
  return { object, light };
}

const PROPS: [string, number, number, number?][] = [
  ["Stall_Empty", 6, -3, -Math.PI / 2], ["Stall_Cart_Empty", -6, 3, Math.PI / 2], ["Barrel", 5, -6.5], ["Barrel_Apples", 6.2, -6],
  ["Crate_Wooden", -5.5, -6.2, 0.4], ["FarmCrate_Apple", -6.5, -5], ["Bench", -3, 5.5, Math.PI], ["Bench", 3, 5.5, Math.PI],
];
const TREES: [number, number][] = [
  [-22, -4], [22, 3], [-21, 19], [21, 20], [-25, -21], [25, -20], [-6, 27], [6, 28], [-17, -26], [16, -27], [-28, 8], [28, -8], [-27, -12], [27, 13],
];

/** Ground, paving, fountain, lamp posts, props and trees around the landmarks. */
export async function dressTown(scene: THREE.Scene): Promise<TownDressing> {
  const ground = new THREE.Mesh(new THREE.CircleGeometry(TOWN_RADIUS + 40, 64), new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  await paving(scene);

  const obstacles: THREE.Box3[] = [];
  const lights: THREE.PointLight[] = [];
  const f = fountain();
  place(scene, f.object, 0, 0);
  lights.push(f.light);
  obstacles.push(new THREE.Box3(new THREE.Vector3(-2.9, 0, -2.9), new THREE.Vector3(2.9, 3, 2.9)));

  for (const [x, z] of LAMP_POSTS) {
    const lamp = lampPost();
    place(scene, lamp.object, x, z);
    lights.push(lamp.light);
    obstacles.push(new THREE.Box3(new THREE.Vector3(x - 0.2, 0, z - 0.2), new THREE.Vector3(x + 0.2, 3, z + 0.2)));
  }
  const props = await Promise.all(PROPS.map(async ([name, x, z, r]) => place(scene, await loadModel(PROP(name)), x, z, r ?? 0)));
  obstacles.push(...props.map((o) => boxAround(o)));
  const treeModels = ["tree_single_A", "tree_single_B", "trees_A_medium"];
  await Promise.all(TREES.map(async ([x, z], i) => {
    const t = await loadModel(TOWN(treeModels[i % 3]));
    t.scale.setScalar(3.4 + (i % 3) * 0.4);
    place(scene, t, x, z, i * 1.3);
  }));

  return {
    obstacles,
    lights,
    update(t) { f.water.emissiveIntensity = 0.9 + Math.sin(t * 1.3) * 0.12; },
  };
}
