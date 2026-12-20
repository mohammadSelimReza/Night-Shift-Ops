import * as THREE from "three";
import { loadModel } from "../world/assets";

// TEMP gallery for inspecting kit pieces; replaced by the real demo.
const canvas = document.getElementById("world") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#8899aa");
scene.add(new THREE.HemisphereLight("#ffffff", "#555555", 2));
const sun = new THREE.DirectionalLight("#ffffff", 2);
sun.position.set(5, 10, 8);
scene.add(sun);
const q = new URLSearchParams(location.search);
const pieces = (q.get("pieces") ?? "").split(",").filter(Boolean);
const gap = Number(q.get("gap") ?? 3);
const cam = (q.get("cam") ?? "0,4,12").split(",").map(Number);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
const cx = ((pieces.length - 1) * gap) / 2;
const fit = (cx + gap * 0.7) / Math.tan(Math.atan(Math.tan((20 * Math.PI) / 180) * camera.aspect));
camera.position.set(cx + cam[0], cam[1], Math.max(cam[2], fit) * Math.sign(cam[2] || 1));
camera.lookAt(cx, Number(q.get("ty") ?? 1.5), 0);
scene.add(new THREE.GridHelper(80, 40, "#333", "#666"));
const axes = new THREE.AxesHelper(1.5);
scene.add(axes);
await Promise.all(pieces.map(async (p, i) => {
  const url = p.startsWith("p:") ? `/assets/props/${p.slice(2)}.gltf` : `/assets/village/${p}.gltf`;
  const m = await loadModel(url);
  m.position.x = i * gap;
  m.rotation.y = Number(q.get("rot") ?? 0);
  scene.add(m);
  const ax = new THREE.AxesHelper(0.7);
  ax.position.x = i * gap;
  scene.add(ax);
}));
renderer.render(scene, camera);
(window as unknown as { __ready: boolean }).__ready = true;
