import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { loadModel } from "../world/assets";
import { createCharacter } from "../world/character";
import { CELL, buildHouse } from "../world/houseBuilder";
import { pickGroundPoint } from "../world/input";
import { createCelebration, createClickRing, createQuestMarker, type MarkerKind } from "../world/markers";
import { QUALITY, loadQuality, type Quality } from "../world/quality";

// Demo for the quest markers, click ring and celebration. `?manual` stops the clock so a script can step it
// through window.__demo; `?q=low|medium|high` overrides the saved quality; `?view=game|close|low` picks a camera.
const params = new URLSearchParams(location.search);
const quality = (params.get("q") as Quality | null) ?? loadQuality();
const settings = QUALITY[quality] ?? QUALITY.high;

const canvas = document.getElementById("world") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.pixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = settings.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b1124");
scene.fog = new THREE.FogExp2("#141c33", 0.02);
scene.add(new THREE.HemisphereLight("#7a8fc9", "#1c1a24", 0.9));
const moon = new THREE.DirectionalLight("#b9c8ff", 1.6);
moon.position.set(-18, 30, 12);
moon.castShadow = settings.shadows;
moon.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
moon.shadow.bias = -0.0004;
moon.shadow.normalBias = 0.03;
Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 80 });
scene.add(moon);

const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: "#26331f", roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const VIEWS: Record<string, { at: [number, number, number]; look: [number, number, number] }> = {
  game: { at: [0, 19, 14.5], look: [0, 0, -2.5] },
  close: { at: [0, 3.6, 5.4], look: [0, 3, 0] },
  low: { at: [0, 4.6, 13], look: [0, 2.4, -3] },
};
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
let view = params.get("view") ?? "game";
const setView = (name: string) => {
  view = VIEWS[name] ? name : "game";
  camera.position.set(...VIEWS[view].at);
  camera.lookAt(...VIEWS[view].look);
};
setView(view);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
if (settings.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82));
composer.addPass(new OutputPass());

const NPCS: { model: string; x: number; kind: MarkerKind }[] = [
  { model: "Mage", x: -3, kind: "available" },
  { model: "Knight", x: 0, kind: "active" },
  { model: "Rogue", x: 3, kind: "done" },
];
const HOUSE_AT = new THREE.Vector3(0, 0, -8.5);
const HOUSE = { width: 3, depth: 3, floors: 2, material: "Plaster" as const, chimney: true };

const markers = NPCS.map((n) => {
  const marker = createQuestMarker(n.kind);
  marker.object.position.set(n.x, 0, 0);
  scene.add(marker.object);
  return marker;
});
const ring = createClickRing();
const celebration = createCelebration();
scene.add(ring.object, celebration.object);
const burst = () => celebration.burst(HOUSE_AT, (Math.max(HOUSE.width, HOUSE.depth) * CELL) / 2 + 1);

const labels = NPCS.map((n) => {
  const el = document.createElement("div");
  el.className = "label";
  el.textContent = n.kind;
  document.body.appendChild(el);
  return el;
});
const placeLabels = () => NPCS.forEach((n, i) => {
  const p = new THREE.Vector3(n.x, 0, 0.6).project(camera);
  labels[i].style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth}px, ${(-p.y * 0.5 + 0.5) * innerHeight + 6}px) translateX(-50%)`;
});

async function build() {
  const tile = await loadModel("/assets/village/Floor_UnevenBrick.gltf");
  for (let x = -7; x <= 7; x += 2) for (let z = -5; z <= 5; z += 2) {
    const t = tile.clone();
    t.position.set(x, 0.02, z);
    scene.add(t);
  }
  const house = await buildHouse(HOUSE);
  house.position.copy(HOUSE_AT);
  scene.add(house);
  const windowGlow = new THREE.PointLight("#ff9a3c", 14, 9, 1.8);
  windowGlow.position.set(HOUSE_AT.x, 1.6, HOUSE_AT.z + 3.6);
  const lantern = new THREE.PointLight("#ffb055", 16, 10, 1.7);
  lantern.position.set(-5.5, 3, 2.5);
  scene.add(windowGlow, lantern);
  return Promise.all(NPCS.map(async (n) => {
    const c = await createCharacter(n.model);
    c.root.position.set(n.x, 0, 0);
    scene.add(c.root);
    return c;
  }));
}

const characters = await build();
let time = 0;
const tick = (dt: number) => {
  time += dt;
  markers.forEach((m) => m.update(dt, time));
  ring.update(dt);
  celebration.update(dt);
  characters.forEach((c) => c.update(dt));
};
const render = () => {
  placeLabels();
  composer.render();
};

const kinds: MarkerKind[] = ["available", "active", "done"];
const setKinds = (next: MarkerKind[]) => next.forEach((k, i) => { markers[i].setKind(k); labels[i].textContent = k; });
const cycleKinds = () => setKinds(NPCS.map((_, i) => kinds[(kinds.indexOf(labels[i].textContent as MarkerKind) + 1) % kinds.length]));

canvas.addEventListener("click", (e) => {
  const point = pickGroundPoint({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, camera);
  if (point) ring.show(point);
});
addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (key === "b") burst();
  if (key === "k") cycleKinds();
  if (key === "v") setView(Object.keys(VIEWS)[(Object.keys(VIEWS).indexOf(view) + 1) % Object.keys(VIEWS).length]);
});
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

(window as unknown as { __demo: object }).__demo = {
  ready: true,
  advance(seconds: number) {
    for (let i = 0; i < Math.round(seconds * 60); i++) tick(1 / 60);
    render();
  },
  ring: (x: number, z: number) => ring.show(new THREE.Vector3(x, 0, z)),
  burst,
  kinds: setKinds,
  view: (name: string) => { setView(name); render(); },
};

if (!params.has("manual")) {
  const clock = new THREE.Clock();
  let nextRing = 0.4;
  let nextBurst = 1;
  renderer.setAnimationLoop(() => {
    tick(Math.min(clock.getDelta(), 0.05));
    if (time > nextRing) { ring.show(new THREE.Vector3(1.6 + Math.sin(time) * 1.2, 0, 3.2)); nextRing = time + 1.4; }
    if (time > nextBurst) { burst(); nextBurst = time + 3.2; }
    render();
  });
} else {
  render();
}
