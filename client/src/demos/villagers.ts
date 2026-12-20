import "@fontsource/cinzel/600.css";
import "@fontsource/inter/400.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CHARACTER } from "../world/assets";
import { createCharacter } from "../world/character";
import { createVillagers, turnToward } from "../world/villagers";

const v3 = (x: number, z: number) => new THREE.Vector3(x, 0, z);

const ROUTES = [
  [v3(-6, -6), v3(6, -6), v3(6, 6), v3(-6, 6)], // square loop round the plaza
  [v3(-3, -2.5), v3(0, -3.8), v3(3.2, -1.8), v3(2.6, 2.6), v3(-1.2, 3.4), v3(-3.6, 1)], // market wander
  [v3(8.5, -1), v3(18, -1)], // east road, out and back
  [v3(1, 8.5), v3(1, 18)], // south road, out and back
];
const MODELS = ["Knight", "Rogue", "Barbarian", "Mage"].map(CHARACTER);
const LAMPS: [number, number][] = [[-7.6, -7.6], [7.6, -7.6], [7.6, 7.6], [-7.6, 7.6], [13, -3.2], [-1.4, 13]];

// The stand-in player blocks the south road, steps aside, and comes back, on a 16 s loop.
const ON_ROAD = v3(1, 13.6), ASIDE = v3(4.2, 13.6);
const WAITING = { yaw: Math.PI, walking: false }, LEAVING = { yaw: Math.PI / 2, walking: true };
const WATCHING = { yaw: -Math.PI / 2, walking: false }, RETURNING = { yaw: -Math.PI / 2, walking: true };

function playerScript(t: number, pos: THREE.Vector3) {
  const u = t % 16;
  if (u < 6) return (pos.copy(ON_ROAD), WAITING);
  if (u < 8) return (pos.lerpVectors(ON_ROAD, ASIDE, (u - 6) / 2), LEAVING);
  if (u < 14) return (pos.copy(ASIDE), WATCHING);
  return (pos.lerpVectors(ASIDE, ON_ROAD, (u - 14) / 2), RETURNING);
}

function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0d1428");
  scene.fog = new THREE.FogExp2("#141c33", 0.022);
  scene.add(new THREE.HemisphereLight("#7a8fc9", "#1c1a24", 0.9));
  const moon = new THREE.DirectionalLight("#b9c8ff", 1.6);
  moon.position.set(-18, 30, 12);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 90 });
  scene.add(moon);
  return scene;
}

async function pavedGround(anisotropy: number) {
  const loader = new THREE.TextureLoader();
  const load = async (name: string, srgb = false) => {
    const t = await loader.loadAsync(`/assets/village/T_UnevenBrick_${name}.png`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(32, 32);
    t.anisotropy = anisotropy;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [map, normalMap, roughnessMap] = await Promise.all([load("BaseColor", true), load("Normal"), load("Roughness")]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, color: "#d8cfc0" }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  return ground;
}

function lampPost(x: number, z: number) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8), new THREE.MeshStandardMaterial({ color: "#2a2a30", metalness: 0.6, roughness: 0.5 }));
  post.position.y = 1.6;
  post.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: "#ffcf7a", emissive: "#ffa63d", emissiveIntensity: 4 }));
  lamp.position.y = 3.35;
  const light = new THREE.PointLight("#ffb055", 22, 11, 1.7);
  light.position.y = 3.2;
  g.add(post, lamp, light);
  g.position.set(x, 0, z);
  return g;
}

function routeLines(routes: THREE.Vector3[][]) {
  const g = new THREE.Group();
  const line = new THREE.LineBasicMaterial({ color: "#9ab8ff", transparent: true, opacity: 0.35 });
  const dot = new THREE.MeshBasicMaterial({ color: "#9ab8ff", transparent: true, opacity: 0.55 });
  const dotShape = new THREE.CircleGeometry(0.14, 16).rotateX(-Math.PI / 2);
  for (const route of routes) {
    const geometry = new THREE.BufferGeometry().setFromPoints(route.map((p) => p.clone().setY(0.04)));
    g.add(route.length > 2 ? new THREE.LineLoop(geometry, line) : new THREE.Line(geometry, line));
    for (const p of route) g.add(new THREE.Mesh(dotShape, dot).translateX(p.x).translateY(0.05).translateZ(p.z));
  }
  return g;
}

function playerRing() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.68, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#9ab8ff", transparent: true, opacity: 0.8, depthWrite: false }),
  );
  ring.position.y = 0.04;
  return ring;
}

async function main() {
  const manual = new URLSearchParams(location.search).has("manual");
  const canvas = document.getElementById("world") as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: manual });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = createScene();
  scene.add(await pavedGround(renderer.capabilities.getMaxAnisotropy()), routeLines(ROUTES));
  for (const [x, z] of LAMPS) scene.add(lampPost(x, z));

  const player = await createCharacter("Rogue_Hooded");
  const playerBody = new THREE.Group().add(player.root, playerRing());
  scene.add(playerBody);
  const villagers = await createVillagers(scene, { routes: ROUTES, models: MODELS, player: () => playerBody.position });

  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(15, 13, 27);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(4, 0, 5);
  controls.maxPolarAngle = 1.35;
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  const clockLabel = document.querySelector(".clock")!;
  let t = 0;
  const step = (dt: number) => {
    t += dt;
    const pose = playerScript(t, playerBody.position);
    playerBody.rotation.y = turnToward(playerBody.rotation.y, pose.yaw, 10, dt);
    player.play(pose.walking ? "Walking_A" : "Idle");
    player.update(dt);
    villagers.update(dt);
  };
  const render = () => {
    clockLabel.textContent = `t = ${t.toFixed(1)} s`;
    controls.update();
    renderer.render(scene, camera);
  };

  if (manual) {
    // Deterministic stepping for screenshots: advance(seconds) runs the sim at 30 Hz, then draws once.
    Object.assign(window, { __demo: { advance(seconds: number) { for (let i = 0; i < Math.round(seconds * 30); i++) step(1 / 30); render(); return t; } } });
    render();
  } else {
    const timer = new THREE.Timer();
    timer.connect(document);
    renderer.setAnimationLoop((time) => {
      timer.update(time);
      step(Math.min(timer.getDelta(), 0.05));
      render();
    });
  }
  Object.assign(window, { __demoReady: true });
}

main();
