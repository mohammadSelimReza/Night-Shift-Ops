import * as THREE from "three";
import type { GameStoreApi } from "../store/gameStore";
import type { MinimapSource } from "../hud/minimapSource";
import { createAmbience, createStepCadence } from "../audio/ambience";
import { clearModelCache } from "./assets";
import { createCharacter, type Character } from "./character";
import { nextCharacter, saveCharacter, savedCharacter } from "./characters";
import { createJump } from "./jump";
import { createKeyboard, isTyping, pickGroundPoint } from "./input";
import { insideRect } from "./layout";
import { createCelebration, createClickRing } from "./markers";
import { createPip } from "./pip";
import { createMover } from "./player";
import { applyRendererQuality, createPostFX, type PostFX } from "./postfx";
import { loadQuality } from "./quality";
import { cameraRelative, createRpgCamera } from "./rpgCamera";
import { createTownWorld } from "./worlds/town";
import { guildById } from "./guilds";
import type { Door, WorldFactory, WorldId, WorldInstance } from "./worldTypes";

/** Guild interiors are separate chunks, downloaded only when entered. */
const GUILD_WORLDS: Record<string, () => Promise<WorldFactory>> = {
  sysadmin: () => import("./guilds/sysadmin/world").then((m) => m.createSysadminWorld),
};
const FADE_MS = 350;
const DOOR_RANGE = 2.2;

function createPrompt() {
  const el = document.createElement("div");
  el.className = "talk-prompt";
  document.body.appendChild(el);
  return {
    show(text: string, at: THREE.Vector3, camera: THREE.Camera) {
      const p = at.clone().setY(2.6).project(camera);
      el.textContent = text;
      el.style.display = "block";
      el.style.left = `${(p.x * 0.5 + 0.5) * innerWidth}px`;
      el.style.top = `${(-p.y * 0.5 + 0.5) * innerHeight}px`;
    },
    hide: () => (el.style.display = "none"),
    dispose: () => el.remove(),
  };
}

function createFade() {
  const el = document.createElement("div");
  el.className = "world-fade";
  el.innerHTML = '<p class="world-fade-label"></p><div class="world-fade-bar"><span></span></div>';
  document.body.appendChild(el);
  const label = el.querySelector("p")!;
  const to = (opacity: number) => new Promise<void>((resolve) => {
    el.style.opacity = String(opacity);
    setTimeout(resolve, FADE_MS);
  });
  return {
    out: (text: string) => { label.textContent = text; return to(1); },
    in: () => to(0),
    dispose: () => el.remove(),
  };
}

/** The world the player was in last time; waits briefly for the server's first state. */
async function savedWorld(store: GameStoreApi): Promise<WorldId> {
  for (let i = 0; i < 20 && store.getState().quests.length === 0; i++) await new Promise((r) => setTimeout(r, 100));
  return store.getState().save.world ?? "town";
}

const savedVolume = () => { try { return Number(localStorage.getItem("dq.volume") ?? 0.7); } catch { return 0.7; } };

export interface World { minimap: MinimapSource; dispose(): void }

export async function createWorld(canvas: HTMLCanvasElement, store: GameStoreApi): Promise<World> {
  const params = new URLSearchParams(location.search);
  const quality = params.has("test") ? "low" : loadQuality();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: params.has("test") });
  const rpg = createRpgCamera(innerWidth / innerHeight);
  const detachCamera = rpg.attach(canvas);
  const keyboard = createKeyboard();
  const prompt = createPrompt();
  const fade = createFade();
  const body = new THREE.Group();
  let playerModel = savedCharacter();
  let player: Character = await createCharacter(playerModel);
  body.add(player.root);
  const jump = createJump();
  const pip = createPip();
  const ring = createClickRing();
  const celebration = createCelebration();
  const ambience = createAmbience();
  const cadence = createStepCadence(0.42);
  ambience.setVolume(savedVolume());

  let world!: WorldInstance;
  let postfx: PostFX | null = null;
  let postfxOk = true;
  let mover = createMover(body, []);
  let switching = false;

  const load = async (id: WorldId): Promise<WorldInstance> => {
    const factory = id === "town" ? createTownWorld : await GUILD_WORLDS[id]?.();
    return (factory ?? createTownWorld)({ store, quality });
  };

  /** Fade out, free the current world completely, load the next one, fade in. */
  const enter = async (id: WorldId) => {
    switching = true;
    if (world) await fade.out(id === "town" ? "Returning to Linux Town…" : `Entering ${guildById(id)?.name ?? id}…`);
    const from = world?.id;
    if (world) {
      world.scene.remove(body, pip.orb, ring.object, celebration.object);
      world.dispose();
      postfx?.dispose();
      clearModelCache();
    }
    world = await load(id);
    world.scene.add(body, pip.orb, ring.object, celebration.object);
    mover = createMover(body, world.obstacles);
    const spawn = world.spawn(from);
    body.position.copy(spawn.at);
    body.rotation.y = spawn.rotY;
    rpg.snap(body.position);
    applyRendererQuality(renderer, world.shadowLight, quality);
    postfx = createPostFX(renderer, world.scene, rpg.camera, quality);
    postfx.setSize(innerWidth, innerHeight);
    postfxOk = true;
    const f = world.fountain ?? { x: 1e4, z: 1e4 };
    ambience.setFountain(f.x, f.z);
    if (store.getState().save.world !== world.id) store.enterWorld(world.id);
    world.sync(store.getState(), true);
    switching = false;
    await fade.in();
  };

  const swapCharacter = async () => {
    playerModel = nextCharacter(playerModel);
    saveCharacter(playerModel);
    const next = await createCharacter(playerModel);
    body.remove(player.root);
    body.add(next.root);
    player = next;
  };
  const nearbyNpc = () => world.npcs.find((n) => n.inRange(body.position));
  const nearbyDoor = (): Door | undefined => world.doors.find((d) => d.at.distanceTo(body.position) < DOOR_RANGE);
  const useDoor = (door: Door) => {
    const reason = door.lockReason(store.getState());
    if (reason) return store.notify(`${door.label.replace(/^Enter /, "")}: ${reason}`);
    mover.stop();
    enter(door.target);
  };

  const onKey = (e: KeyboardEvent) => {
    if (switching || isTyping() || store.getState().dialogue || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === "e") {
      const npc = nearbyNpc();
      if (npc) { mover.stop(); store.talkTo(npc.id); return; }
      const door = nearbyDoor();
      if (door) useDoor(door);
    }
    if (key === " " && jump.start()) { e.preventDefault(); player.play("Jump_Full_Short", { once: true, fade: 0.1 }); }
    if (key === "c") swapCharacter();
    if (key === "r") rpg.reset();
  };
  const ndc = (e: MouseEvent) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 });
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || switching) return;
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
    postfx?.setSize(innerWidth, innerHeight);
  };
  const startAudio = () => { ambience.start(); };
  const onVolume = (e: Event) => ambience.setVolume((e as CustomEvent<number>).detail);
  window.addEventListener("keydown", onKey);
  window.addEventListener("pointerdown", startAudio, { once: true });
  window.addEventListener("keydown", startAudio, { once: true });
  window.addEventListener("dq-volume", onVolume);
  canvas.addEventListener("click", onClick);
  window.addEventListener("resize", onResize);
  onResize();
  const unsubscribe = store.subscribe((view) => { if (!switching && world) world.sync(view, false); });

  const spawnAtMayor = params.get("spawn") === "mayor";
  await enter(params.get("world") ?? (spawnAtMayor ? "sysadmin" : await savedWorld(store)));
  const mayor = spawnAtMayor ? world.npcs.find((n) => n.id === "mayor") : undefined;
  if (mayor) {
    body.position.copy(mayor.root.position).add(new THREE.Vector3(0, 0, 2.1));
    rpg.snap(body.position);
  }

  const clock = new THREE.Timer();
  renderer.setAnimationLoop(() => {
    clock.update();
    if (switching) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const view = store.getState();
    const moving = mover.update(dt, cameraRelative(keyboard.direction(), rpg.yaw()), view.dialogue !== null);
    body.position.y = jump.update(dt);
    if (!jump.airborne()) player.play(moving ? "Walking_A" : "Idle");
    player.update(dt);
    ambience.setListener(body.position.x, body.position.z);
    if (cadence.update(dt, moving && !jump.airborne())) {
      ambience.step(world.paved.some((r) => insideRect(body.position.x, body.position.z, r)) ? "stone" : "grass");
    }
    world.update(dt, clock.getElapsed());
    pip.update(dt, body.position);
    ring.update(dt);
    celebration.update(dt);
    rpg.follow(new THREE.Vector3(body.position.x, 0, body.position.z), dt);
    const npc = nearbyNpc();
    const door = npc ? undefined : nearbyDoor();
    if (view.dialogue) prompt.hide();
    else if (npc) prompt.show("E — Talk", npc.root.position, rpg.camera);
    else if (door) prompt.show(door.lockReason(view) ? `Locked — ${door.label.replace(/^Enter /, "")}` : `E — ${door.label}`, door.at, rpg.camera);
    else prompt.hide();
    if (postfxOk && postfx) {
      try { postfx.render(); } catch (err) { postfxOk = false; console.error("Post-processing failed; using plain rendering", err); }
    } else renderer.render(world.scene, rpg.camera);
  });

  if (params.has("test")) {
    (window as any).__dq = {
      ready: true,
      world: () => world.id,
      isLit: (id: string) => world.isLit(id),
      enter: (id: string) => enter(id),
      tryDoor: (id: string) => { const d = world.doors.find((x) => x.id === id); if (d) useDoor(d); },
      playerHeight: () => body.position.y,
      character: () => playerModel,
    };
  }

  const minimap: MinimapSource = {
    get bounds() { return world.bounds; },
    player: () => ({ x: body.position.x, z: body.position.z, heading: body.rotation.y + Math.PI }),
    places: () => world.places(store.getState()),
    roads: () => world.roads(),
  };

  return {
    minimap,
    dispose() {
      renderer.setAnimationLoop(null);
      unsubscribe();
      detachCamera();
      keyboard.dispose();
      prompt.dispose();
      fade.dispose();
      ambience.dispose();
      postfx?.dispose();
      world.dispose();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("dq-volume", onVolume);
      canvas.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    },
  };
}
