import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { loadModel } from "../world/assets";
import { buildHouse, type HouseSpec } from "../world/houseBuilder";

const canvas = document.getElementById("world") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = sky();
scene.fog = new THREE.FogExp2("#141c33", 0.022);

function sky() {
  const c = document.createElement("canvas");
  c.width = 2048; c.height = 1024;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, "#03050c"); grad.addColorStop(0.45, "#0e1733"); grad.addColorStop(0.62, "#28305a"); grad.addColorStop(1, "#141c33");
  g.fillStyle = grad; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`;
    g.fillRect(Math.random() * 2048, Math.random() * 520, Math.random() < 0.1 ? 2 : 1, Math.random() < 0.1 ? 2 : 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 300);
const view = new URLSearchParams(location.search).get("view");
camera.position.set(...((view === "wide" ? [0, 24, 34] : view === "low" ? [4, 3.2, 10] : [0, 11, 17]) as [number, number, number]));
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1, 0);
controls.maxPolarAngle = 1.25;
controls.minDistance = 6;
controls.maxDistance = 40;

// Moonlight + sky fill.
scene.add(new THREE.HemisphereLight("#7a8fc9", "#1c1a24", 0.9));
const moon = new THREE.DirectionalLight("#b9c8ff", 1.6);
moon.position.set(-18, 30, 12);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.bias = -0.0004;
moon.shadow.normalBias = 0.03;
Object.assign(moon.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 90 });
scene.add(moon);
const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: "#e8eeff", fog: false }));
moonDisc.position.set(-60, 70, -120);
moonDisc.lookAt(0, 0, 0);
scene.add(moonDisc);

const tex = new THREE.TextureLoader();
function grassTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#3d5a2c";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const shade = 40 + Math.random() * 50;
    g.fillStyle = `hsl(${85 + Math.random() * 25}, 38%, ${shade * 0.45}%)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 30);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 64), new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const place = (o: THREE.Object3D, x: number, z: number, rotY = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = rotY; scene.add(o); return o; };

async function tiles(cells: [number, number][]) {
  const proto = await loadModel("/assets/village/Floor_UnevenBrick.gltf");
  for (const [x, z] of cells) place(proto.clone(), x, z, 0, 0.02);
}

// Town square 16x16 m and four roads.
const square: [number, number][] = [];
for (let x = -7; x <= 7; x += 2) for (let z = -7; z <= 7; z += 2) square.push([x, z]);
for (let i = 9; i <= 25; i += 2) square.push([-1, i], [1, i], [-1, -i], [1, -i], [i, -1], [i, 1], [-i, -1], [-i, 1]);

function fountain() {
  const load = (name: string, srgb = false) => {
    const t = tex.load(`/assets/village/${name}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const stone = new THREE.MeshStandardMaterial({
    map: load("T_UnevenBrick_BaseColor.png", true), normalMap: load("T_UnevenBrick_Normal.png"),
    roughnessMap: load("T_UnevenBrick_Roughness.png"), color: "#d8cfc0",
  });
  const g = new THREE.Group();
  const lathe = (pts: [number, number][], seg = 16) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), stone);
  const basin = lathe([[0, 0.12], [2.3, 0.12], [2.35, 0.75], [2.8, 0.75], [2.85, 0], [0, 0]]);
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.32, 32), new THREE.MeshStandardMaterial({ color: "#3b8fc4", emissive: "#2a6fb0", emissiveIntensity: 1.1, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.55;
  const pillar = lathe([[0.5, 0], [0.32, 0.4], [0.3, 2.1], [0.45, 2.3], [0, 2.3]], 10);
  const bowl = lathe([[0.2, 2.25], [1.15, 2.55], [1.2, 2.75], [1.0, 2.75], [0.3, 2.5], [0, 2.5]]);
  const upper = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), water.material);
  upper.rotation.x = -Math.PI / 2;
  upper.position.y = 2.68;
  g.add(upper);
  const glow = new THREE.PointLight("#5fb0ff", 14, 8, 2);
  glow.position.y = 1.2;
  [basin, pillar, bowl].forEach((m) => { m.castShadow = true; m.receiveShadow = true; (m.material as THREE.Material).side = THREE.DoubleSide; });
  g.add(basin, water, pillar, bowl, glow);
  return g;
}

function lampPost(x: number, z: number) {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: "#2a2a30", metalness: 0.6, roughness: 0.5 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8), iron);
  post.position.y = 1.6;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: "#ffcf7a", emissive: "#ffa63d", emissiveIntensity: 4 }));
  lamp.position.y = 3.35;
  const light = new THREE.PointLight("#ffb055", 22, 11, 1.7);
  light.position.y = 3.2;
  post.castShadow = true;
  g.add(post, lamp, light);
  return place(g, x, z);
}

async function prop(name: string, x: number, z: number, rotY = 0, scale = 1) {
  const m = await loadModel(`/assets/props/${name}.gltf`);
  m.scale.setScalar(scale);
  return place(m, x, z, rotY);
}

const HOUSES: [HouseSpec, number, number, number][] = [
  [{ width: 4, depth: 3, floors: 2, material: "UnevenBrick", chimney: true }, 0, -14, 0],
  [{ width: 3, depth: 3, floors: 2, material: "Plaster", chimney: true }, -13, -9, Math.PI / 2],
  [{ width: 3, depth: 2, floors: 1, material: "Plaster" }, 13, -9, -Math.PI / 2],
  [{ width: 3, depth: 3, floors: 2, material: "UnevenBrick" }, -13, 9, Math.PI / 2],
  [{ width: 4, depth: 3, floors: 1, material: "Plaster", chimney: true }, 13, 9, -Math.PI / 2],
];

async function build() {
  await tiles(square);
  place(fountain(), 0, 0);
  for (const [spec, x, z, r] of HOUSES) {
    place(await buildHouse(spec), x, z, r);
    const inside = new THREE.PointLight("#ff9a3c", 18, 9, 1.8);
    inside.position.set(x, 1.6, z);
    scene.add(inside);
  }
  const trees = ["tree_single_A", "tree_single_B", "trees_A_medium"];
  const spots = [[-22, -4], [22, 3], [-20, 17], [19, 18], [-24, -20], [24, -19], [-8, 22], [8, 23], [-17, -24], [16, -25], [-27, 8], [28, -8], [0, -26]];
  await Promise.all(spots.map(async ([x, z], i) => {
    const t = await loadModel(`/assets/kaykit/town/${trees[i % 3]}.gltf`);
    t.scale.setScalar(3.4 + (i % 3) * 0.4);
    place(t, x, z, i * 1.3);
  }));
  const fence = await loadModel("/assets/village/Prop_WoodenFence_Single.gltf");
  for (let i = 0; i < 6; i++) { place(fence.clone(), -9 + i * 2, 17, 0); place(fence.clone(), 9 + i * 2, -17, 0); }
  [[-6, -6], [6, -6], [-6, 6], [6, 6], [-2.5, 12], [2.5, -10]].forEach(([x, z]) => lampPost(x, z));
  await Promise.all([
    prop("Stall_Empty", 6, -3, -Math.PI / 2, 1), prop("Stall_Cart_Empty", -6, 3, Math.PI / 2, 1),
    prop("Barrel", 5, -6.5), prop("Barrel_Apples", 6.2, -6), prop("Crate_Wooden", -5.5, -6.2, 0.4),
    prop("FarmCrate_Apple", -6.5, -5), prop("Bench", -3, 5.5, Math.PI), prop("Bench", 3, 5.5, Math.PI),
    prop("Banner_1", -2.6, -8.2), prop("Banner_1", 2.6, -8.2), prop("WeaponStand", 8.5, 4), prop("Anvil", 9.5, 5.5),
  ]);
  const hero = await loadModel("/assets/apprentice_test.glb");
  hero.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m) { m.metalness = 0; m.roughness = 0.8; } });
  const box = new THREE.Box3().setFromObject(hero);
  const scale = 1.75 / (box.max.y - box.min.y);
  hero.scale.setScalar(scale);
  place(hero, 0.5, 4.5, Math.PI + 0.3, -box.min.y * scale);
  const rim = new THREE.PointLight("#9ab8ff", 4, 5, 2);
  rim.position.set(0.5, 2.6, 2.6);
  scene.add(rim);
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
ao.blendIntensity = 0.9;
composer.addPass(ao);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float d = distance(vUv, vec2(0.5)); c.rgb *= smoothstep(0.85, 0.35, d) * 0.35 + 0.65; gl_FragColor = c; }",
}));

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

await build();
(window as any).__spikeReady = true;
renderer.setAnimationLoop(() => { controls.update(); composer.render(); });
