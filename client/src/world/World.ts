import * as THREE from "three";
import type { GameStoreApi, GameView } from "../store/gameStore";
import type { MinimapPlace, MinimapSource, PlaceState } from "../hud/minimapSource";
import { CHARACTER } from "./assets";
import { createCharacter, type Character } from "./character";
import { nextCharacter, saveCharacter, savedCharacter } from "./characters";
import { createJump } from "./jump";
import { createKeyboard, isTyping, pickGroundPoint } from "./input";
import { buildLandmark, LANDMARK_SPECS, type LandmarkId } from "./landmarks";
import { LANDMARK_SITES, PAVED, TOWN_RADIUS, VILLAGER_ROUTES, insideRect, toWorld, type Site } from "./layout";
import { createCelebration, createClickRing } from "./markers";
import { createNpc, type Npc } from "./npc";
import { createPip } from "./pip";
import { createMover } from "./player";
import { applyRendererQuality, createPostFX } from "./postfx";
import { loadQuality, QUALITY } from "./quality";
import { cameraRelative, createRpgCamera } from "./rpgCamera";
import { createSky } from "./sky";
import { dressTown } from "./townDressing";
import { createVillagers } from "./villagers";
import { createAmbience, createStepCadence } from "../audio/ambience";


const MOON_DIR = new THREE.Vector3(-0.45, 0.75, -0.5).normalize();
const GLOW = { dim: 0.18, lit: 1.25 };
const NPCS: { id: string; model: string; site: LandmarkId }[] = [{ id: "mayor", model: "Mage", site: "town-hall" }];

function createScene() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2("#141c33", 0.018);
  scene.add(new THREE.HemisphereLight("#7a8fc9", "#1c1a24", 0.9));
  const moon = new THREE.DirectionalLight("#b9c8ff", 1.6);
  moon.position.copy(MOON_DIR).multiplyScalar(40);
  moon.castShadow = true;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, far: 100 });
  scene.add(moon);
  return { scene, moon };
}

/** World-space AABB of a site's footprint, so walls block but overhangs (balconies, signs) don't. */
function footprintBox(site: Site): THREE.Box3 {
  const { width, depth } = LANDMARK_SPECS[site.id];
  const hw = width, hd = depth; // cells × 2 m / 2
  const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => toWorld({ x, z }, site));
  const box = new THREE.Box3();
  for (const c of corners) box.expandByPoint(new THREE.Vector3(c.x, 0, c.z));
  return box.expandByVector(new THREE.Vector3(-0.2, 0, -0.2)).set(box.min.setY(0), box.max.setY(12));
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

export interface World { minimap: MinimapSource; dispose(): void }

export async function createWorld(canvas: HTMLCanvasElement, store: GameStoreApi): Promise<World> {
  const params = new URLSearchParams(location.search);
  const quality = params.has("test") ? "low" : loadQuality();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: params.has("test") });
  const { scene, moon } = createScene();
  applyRendererQuality(renderer, moon, quality);
  const sky = createSky(MOON_DIR);
  scene.add(sky.object);

  const dressing = await dressTown(scene);
  const landmarks = new Map<LandmarkId, { site: Site; glow: THREE.MeshStandardMaterial; level: number; target: number }>();
  const lanternLights: THREE.Vector3[] = [];
  await Promise.all(LANDMARK_SITES.map(async (site) => {
    const lm = await buildLandmark(site.id);
    lm.object.position.set(site.x, 0, site.z);
    lm.object.rotation.y = site.rotY;
    scene.add(lm.object);
    lm.object.updateMatrixWorld(true);
    for (const p of lm.lanterns) lanternLights.push(p.clone().applyMatrix4(lm.object.matrixWorld));
    landmarks.set(site.id, { site, glow: lm.object.userData.windowGlow, level: GLOW.dim, target: GLOW.dim });
  }));
  const budget = Math.max(0, QUALITY[quality].maxPointLights - dressing.lights.length);
  for (const p of lanternLights.slice(0, budget)) {
    const light = new THREE.PointLight("#ffb055", 9, 7, 1.8);
    light.position.copy(p);
    scene.add(light);
  }

  const npcs: Npc[] = await Promise.all(NPCS.map(async ({ id, model, site }) => {
    const s = LANDMARK_SITES.find((x) => x.id === site)!;
    const spot = toWorld({ x: 0, z: LANDMARK_SPECS[site].depth + LANDMARK_SPECS[site].stoop + 1.2 }, s);
    const npc = await createNpc(id, model, new THREE.Vector3(spot.x, 0, spot.z), s.rotY);
    scene.add(npc.root, npc.marker);
    return npc;
  }));

  const body = new THREE.Group();
  const mayor = npcs[0].root.position;
  const spawn = params.get("spawn") === "mayor" ? mayor.clone().add(new THREE.Vector3(0, 0, 2.1)) : new THREE.Vector3(0, 0, 5.5);
  body.position.copy(spawn);
  body.rotation.y = Math.PI;
  let playerModel = savedCharacter();
  let player: Character = await createCharacter(playerModel);
  body.add(player.root);
  const swapCharacter = async () => {
    playerModel = nextCharacter(playerModel);
    saveCharacter(playerModel);
    const next = await createCharacter(playerModel);
    body.remove(player.root);
    body.add(next.root);
    player = next;
  };
  const jump = createJump();
  const pip = createPip();
  const ring = createClickRing();
  const celebration = createCelebration();
  scene.add(body, pip.orb, ring.object, celebration.object);

  const obstacles = [
    ...LANDMARK_SITES.map(footprintBox), ...dressing.obstacles,
    ...npcs.map((n) => new THREE.Box3().setFromCenterAndSize(n.root.position, new THREE.Vector3(0.8, 2, 0.8))),
  ];
  const mover = createMover(body, obstacles);
  const villagers = await createVillagers(scene, {
    routes: VILLAGER_ROUTES.map((r) => r.map(([x, z]) => new THREE.Vector3(x, 0, z))),
    models: ["Knight", "Rogue", "Barbarian", "Rogue_Hooded"].map(CHARACTER),
    player: () => body.position,
  });

  const rpg = createRpgCamera(innerWidth / innerHeight);
  const detachCamera = rpg.attach(canvas);
  rpg.snap(body.position);
  const postfx = createPostFX(renderer, scene, rpg.camera, quality);
  const keyboard = createKeyboard();
  const ambience = createAmbience();
  const cadence = createStepCadence(0.42);
  const savedVolume = (() => { try { return Number(localStorage.getItem("dq.volume") ?? 0.7); } catch { return 0.7; } })();
  ambience.setVolume(savedVolume);
  ambience.setFountain(0, 0);
  const startAudio = () => { ambience.start(); };
  const onVolume = (e: Event) => ambience.setVolume((e as CustomEvent<number>).detail);
  window.addEventListener("pointerdown", startAudio, { once: true });
  window.addEventListener("keydown", startAudio, { once: true });
  window.addEventListener("dq-volume", onVolume);
  const prompt = createTalkPrompt();

  const questFor = (view: GameView, building: string) => view.quests.find((q) => q.building === building);
  let firstSync = true;
  const syncWorld = (view: GameView) => {
    if (!view.quests.length) return;
    for (const [id, lm] of landmarks) {
      const done = view.save.quests[questFor(view, id)?.id ?? ""]?.status === "done";
      const target = done ? GLOW.lit : GLOW.dim;
      if (!firstSync && target === GLOW.lit && lm.target !== GLOW.lit) celebration.burst(new THREE.Vector3(lm.site.x, 3, lm.site.z));
      lm.target = target;
      if (firstSync) lm.level = target;
    }
    for (const npc of npcs) {
      const q = view.quests.find((x) => x.giver.id === npc.id);
      const status = q ? view.save.quests[q.id]?.status : undefined;
      npc.setMarker(status === "available" || status === "teaching" ? "available" : status === "active" ? "active" : null);
    }
    firstSync = false;
  };
  syncWorld(store.getState());
  const unsubscribe = store.subscribe(syncWorld);

  const nearbyNpc = () => npcs.find((n) => n.inRange(body.position));
  const onKey = (e: KeyboardEvent) => {
    if (isTyping() || store.getState().dialogue || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === "e") {
      const npc = nearbyNpc();
      if (npc) { mover.stop(); store.talkTo(npc.id); }
    }
    if (key === " " && jump.start()) { e.preventDefault(); player.play("Jump_Full_Short", { once: true, fade: 0.1 }); }
    if (key === "c") swapCharacter();
    if (key === "r") rpg.reset();
  };
  const ndc = (e: MouseEvent) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0) return;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndc(e).x, ndc(e).y), rpg.camera);
    if (raycaster.intersectObject(pip.orb).length) return store.toggleHints();
    const point = pickGroundPoint(ndc(e), rpg.camera);
    if (!point) return;
    mover.moveTo(point);
    ring.show(point);
  };
  const onResize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    rpg.setAspect(innerWidth / innerHeight);
    postfx.setSize(innerWidth, innerHeight);
  };
  window.addEventListener("keydown", onKey);
  canvas.addEventListener("click", onClick);
  window.addEventListener("resize", onResize);
  onResize();

  const minimap: MinimapSource = {
    bounds: TOWN_RADIUS,
    player: () => ({ x: body.position.x, z: body.position.z, heading: body.rotation.y + Math.PI }),
    places: (): MinimapPlace[] => {
      const view = store.getState();
      return LANDMARK_SITES.map((s) => {
        const q = questFor(view, s.id);
        const status = q ? view.save.quests[q.id]?.status : undefined;
        const state: PlaceState = !q || !status ? "locked" : status === "done" ? "done" : status === "active" ? "active" : "available";
        return { id: s.id, label: q?.title ?? s.id.replace(/-/g, " "), x: s.x, z: s.z, state };
      });
    },
    roads: () => PAVED.slice(1).map((r) => {
      const alongX = r.x2 - r.x1 > r.z2 - r.z1;
      const mid = alongX ? (r.z1 + r.z2) / 2 : (r.x1 + r.x2) / 2;
      return alongX
        ? { x1: r.x1, z1: mid, x2: r.x2, z2: mid, width: r.z2 - r.z1 }
        : { x1: mid, z1: r.z1, x2: mid, z2: r.z2, width: r.x2 - r.x1 };
    }),
  };

  let postfxOk = true;
  const clock = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsed();
    const view = store.getState();
    const dir = cameraRelative(keyboard.direction(), rpg.yaw());
    const moving = mover.update(dt, dir, view.dialogue !== null);
    body.position.y = jump.update(dt);
    if (!jump.airborne()) player.play(moving ? "Walking_A" : "Idle");
    ambience.setListener(body.position.x, body.position.z);
    if (cadence.update(dt, moving && !jump.airborne())) {
      ambience.step(PAVED.some((r) => insideRect(body.position.x, body.position.z, r)) ? "stone" : "grass");
    }
    player.update(dt);
    npcs.forEach((n) => n.update(dt));
    villagers.update(dt);
    pip.update(dt, body.position);
    ring.update(dt);
    celebration.update(dt);
    sky.update(t);
    dressing.update(t);
    for (const lm of landmarks.values()) {
      lm.level += (lm.target - lm.level) * Math.min(1, dt * 1.5);
      lm.glow.emissiveIntensity = lm.level;
    }
    rpg.follow(new THREE.Vector3(body.position.x, 0, body.position.z), dt);
    const npc = nearbyNpc();
    if (npc && !view.dialogue) prompt.show(npc.root.position, rpg.camera); else prompt.hide();
    if (postfxOk) {
      try { postfx.render(); } catch (err) { postfxOk = false; console.error("Post-processing failed; using plain rendering", err); }
    } else renderer.render(scene, rpg.camera);
  });

  if (params.has("test")) {
    (window as any).__dq = {
      ready: true,
      isLit: (id: LandmarkId) => (landmarks.get(id)?.target ?? 0) === GLOW.lit,
      talk: (id: string) => store.talkTo(id),
      playerHeight: () => body.position.y,
      character: () => playerModel,
    };
  }

  return {
    minimap,
    dispose() {
      renderer.setAnimationLoop(null);
      unsubscribe();
      detachCamera();
      keyboard.dispose();
      prompt.dispose();
      villagers.dispose();
      ambience.dispose();
      window.removeEventListener("dq-volume", onVolume);
      postfx.dispose();
      sky.dispose();
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    },
  };
}
