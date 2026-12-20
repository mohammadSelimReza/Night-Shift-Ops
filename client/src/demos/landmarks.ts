import * as THREE from "three";
import { LANDMARK_IDS, buildLandmark } from "../world/landmarks";

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("c") as HTMLCanvasElement ?? undefined, antialias: true, preserveDrawingBuffer: true });
if (!renderer.domElement.parentElement) document.body.appendChild(renderer.domElement);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#0d1428");
scene.add(new THREE.HemisphereLight("#7a8fc9", "#1c1a24", 1.1));
const moon = new THREE.DirectionalLight("#b9c8ff", 1.6);
moon.position.set(-20, 30, 25);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -60, right: 60, top: 30, bottom: -30, far: 120 });
scene.add(moon);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), new THREE.MeshStandardMaterial({ color: "#2b3a2a" }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 400);
const focus = new URLSearchParams(location.search).get("focus");
let x = -48;
for (const id of LANDMARK_IDS) {
  const lm = await buildLandmark(id);
  lm.object.position.x = x;
  scene.add(lm.object);
  for (const p of lm.lanterns) {
    const l = new THREE.PointLight("#ffb055", 10, 8, 1.8);
    l.position.copy(p).add(lm.object.position);
    scene.add(l);
  }
  if (id === focus) { camera.position.set(x + 4, 7, 16); camera.lookAt(x, 4, 0); }
  x += 16;
}
if (!focus) { camera.position.set(0, 26, 62); camera.lookAt(0, 4, 0); }
renderer.render(scene, camera);
(window as unknown as { __ready: boolean }).__ready = true;
