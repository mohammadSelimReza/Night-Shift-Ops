import * as THREE from "three";
import type { GameStoreApi, GameView } from "../store/gameStore";
import { createFollowCamera } from "./camera";
import { createCharacter } from "./character";
import { createKeyboard, isTyping, pickGroundPoint } from "./input";
import { createNpc } from "./npc";
import { createPip } from "./pip";
import { createMover } from "./player";
import { createTown } from "./town";

const SPAWNS: Record<string, [number, number]> = { default: [0, 4.5], mayor: [3, -3.4] };

function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#07090f");
  scene.fog = new THREE.Fog("#07090f", 28, 60);
  scene.add(new THREE.HemisphereLight("#5a6f9e", "#141a26", 1.6));
  const moon = new THREE.DirectionalLight("#a9bcff", 1.4);
  moon.position.set(-12, 24, 10);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32 });
  scene.add(moon);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: "#243042", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.MeshStandardMaterial({ color: "#3a3f4a", roughness: 1 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.01;
  plaza.receiveShadow = true;
  scene.add(ground, plaza);
  return scene;
}

function createTalkPrompt() {
  const el = document.createElement("div");
  el.className = "talk-prompt";
  el.textContent = "E — Talk";
  document.body.appendChild(el);
  return {
    show(world: THREE.Vector3, camera: THREE.Camera) {
      const p = world.clone().setY(2.6).project(camera);
      el.style.display = "block";
      el.style.left = `${(p.x * 0.5 + 0.5) * innerWidth}px`;
      el.style.top = `${(-p.y * 0.5 + 0.5) * innerHeight}px`;
    },
    hide: () => (el.style.display = "none"),
    dispose: () => el.remove(),
  };
}

export async function createWorld(canvas: HTMLCanvasElement, store: GameStoreApi): Promise<{ dispose(): void }> {
  const params = new URLSearchParams(location.search);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: params.has("test") });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = createScene();
  const { camera, follow, snap } = createFollowCamera(innerWidth / innerHeight);
  const town = await createTown(scene);
  const player = await createCharacter("Rogue_Hooded");
  const spawn = SPAWNS[params.get("spawn") ?? "default"] ?? SPAWNS.default;
  player.root.position.set(spawn[0], 0, spawn[1]);
  player.root.rotation.y = Math.PI;
  const mayor = await createNpc("mayor", "Mage", [3, -5.5]);
  const npcs = [mayor];
  const pip = createPip();
  scene.add(player.root, pip.orb, ...npcs.flatMap((n) => [n.root, n.marker]));

  const mover = createMover(player, [...town.obstacles, ...npcs.map((n) => new THREE.Box3().setFromCenterAndSize(n.root.position, new THREE.Vector3(0.8, 2, 0.8)))]);
  const keyboard = createKeyboard();
  const prompt = createTalkPrompt();
  snap(player.root.position);

  let firstState = true;
  const syncWorld = (view: GameView) => {
    if (!view.quests.length) return;
    for (const q of view.quests) {
      const status = view.save.quests[q.id]?.status;
      town.setLit(q.building, status === "done", firstState);
      npcs.find((n) => n.id === q.giver.id)?.setMarker(status !== undefined && status !== "done");
    }
    firstState = false;
  };
  syncWorld(store.getState());
  const unsubscribe = store.subscribe(syncWorld);

  const nearbyNpc = () => npcs.find((n) => n.inRange(player.root.position));
  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== "e" || isTyping() || store.getState().dialogue) return;
    const npc = nearbyNpc();
    if (npc) { mover.stop(); store.talkTo(npc.id); }
  };
  const ndc = (e: MouseEvent) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
  const onClick = (e: MouseEvent) => {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndc(e).x, ndc(e).y), camera);
    if (raycaster.intersectObject(pip.orb).length) return store.requestHint();
    const point = pickGroundPoint(ndc(e), camera);
    if (point) mover.moveTo(point);
  };
  const onResize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("keydown", onKey);
  canvas.addEventListener("click", onClick);
  window.addEventListener("resize", onResize);
  onResize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const view = store.getState();
    mover.update(dt, keyboard.direction(), view.dialogue !== null);
    npcs.forEach((n) => n.update(dt));
    pip.update(dt, player.root.position);
    town.update(dt);
    follow(player.root.position);
    const npc = nearbyNpc();
    if (npc && !view.dialogue) prompt.show(npc.root.position, camera); else prompt.hide();
    renderer.render(scene, camera);
  });

  if (params.has("test")) (window as any).__dq = { ready: true, isLit: town.isLit, talk: (id: string) => store.talkTo(id) };

  return {
    dispose() {
      renderer.setAnimationLoop(null);
      unsubscribe();
      keyboard.dispose();
      prompt.dispose();
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    },
  };
}
