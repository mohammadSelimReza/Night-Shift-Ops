import * as THREE from "three";
import type { GameView } from "../../store/gameStore";
import type { MinimapPlace } from "../../hud/minimapSource";
import { CHARACTER } from "../assets";
import { disposeScene } from "../disposeScene";
import { GUILDS, guildProgress, lockReason, type Guild } from "../guilds";
import { buildLandmark, landmarkLayout, LANDMARK_SPECS } from "../landmarks";
import { LANDMARK_SITES, PAVED, TOWN_RADIUS, VILLAGER_ROUTES, toWorld, type Site } from "../layout";
import { QUALITY } from "../quality";
import { createSky } from "../sky";
import { dressTown } from "../townDressing";
import { createVillagers } from "../villagers";
import type { Door, WorldFactory, WorldInstance } from "../worldTypes";

const MOON_DIR = new THREE.Vector3(-0.45, 0.75, -0.5).normalize();
const GLOW = { locked: 0.04, open: 0.35, complete: 1.25 };

export function nightScene(fog = "#141c33", density = 0.018) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(fog, density);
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

/** Footprint AABB in the world: walls block, overhangs (balconies, signs) don't. */
export function footprintBox(site: Site): THREE.Box3 {
  const { width: hw, depth: hd } = LANDMARK_SPECS[site.id];
  const box = new THREE.Box3();
  for (const [x, z] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    const c = toWorld({ x, z }, site);
    box.expandByPoint(new THREE.Vector3(c.x, 0, c.z));
  }
  box.expandByVector(new THREE.Vector3(-0.2, 0, -0.2));
  box.min.y = 0;
  box.max.y = 12;
  return box;
}

interface Tower { guild: Guild; site: Site; glow: THREE.MeshStandardMaterial; level: number; target: number; door: THREE.Vector3 }

export const createTownWorld: WorldFactory = async ({ store, quality }) => {
  const { scene, moon } = nightScene();
  const sky = createSky(MOON_DIR);
  scene.add(sky.object);
  const dressing = await dressTown(scene);
  const lanterns: THREE.Vector3[] = [];
  const towers: Tower[] = await Promise.all(GUILDS.map(async (guild, i) => {
    const site: Site = { ...LANDMARK_SITES[i], id: guild.tower };
    const lm = await buildLandmark(guild.tower, guild.name);
    lm.object.position.set(site.x, 0, site.z);
    lm.object.rotation.y = site.rotY;
    scene.add(lm.object);
    lm.object.updateMatrixWorld(true);
    for (const p of lm.lanterns) lanterns.push(p.clone().applyMatrix4(lm.object.matrixWorld));
    const d = landmarkLayout(guild.tower).door;
    const out = toWorld({ x: d.x, z: d.z + 1.4 }, site);
    return { guild, site, glow: lm.object.userData.windowGlow, level: GLOW.locked, target: GLOW.locked, door: new THREE.Vector3(out.x, 0, out.z) };
  }));
  for (const p of lanterns.slice(0, Math.max(0, QUALITY[quality].maxPointLights - dressing.lights.length))) {
    const light = new THREE.PointLight("#ffb055", 9, 7, 1.8);
    light.position.copy(p);
    scene.add(light);
  }
  const villagers = await createVillagers(scene, {
    routes: VILLAGER_ROUTES.map((r) => r.map(([x, z]) => new THREE.Vector3(x, 0, z))),
    models: ["Knight", "Rogue", "Barbarian", "Rogue_Hooded"].map(CHARACTER),
  });

  const state = (view: GameView, t: Tower): MinimapPlace["state"] => {
    if (lockReason(view.quests, view.save, t.guild.id)) return "locked";
    const p = guildProgress(view.quests, view.save, t.guild.id);
    if (p.total && p.done === p.total) return "done";
    const active = view.quests.some((q) => q.guild === t.guild.id && view.save.quests[q.id]?.status === "active");
    return active ? "active" : "available";
  };
  const doors: Door[] = towers.map((t) => ({
    id: t.guild.id,
    at: t.door,
    label: `Enter ${t.guild.name}`,
    target: t.guild.id,
    lockReason: (view) => lockReason(view.quests, view.save, t.guild.id),
  }));

  const world: WorldInstance = {
    id: "town",
    scene,
    shadowLight: moon,
    obstacles: [...towers.map((t) => footprintBox(t.site)), ...dressing.obstacles],
    npcs: [],
    doors,
    paved: PAVED,
    fountain: { x: 0, z: 0 },
    bounds: TOWN_RADIUS,
    spawn(from) {
      const t = towers.find((x) => x.guild.id === from);
      if (!t) return { at: new THREE.Vector3(0, 0, 5.5), rotY: Math.PI };
      return { at: t.door.clone().add(new THREE.Vector3(0, 0, 0).sub(t.door).setY(0).normalize().multiplyScalar(1.5)), rotY: t.site.rotY };
    },
    places: (view) => towers.map((t) => ({ id: t.guild.id, label: t.guild.name, x: t.site.x, z: t.site.z, state: state(view, t) })),
    roads: () => PAVED.slice(1).map((r) => {
      const alongX = r.x2 - r.x1 > r.z2 - r.z1;
      const mid = alongX ? (r.z1 + r.z2) / 2 : (r.x1 + r.x2) / 2;
      return alongX ? { x1: r.x1, z1: mid, x2: r.x2, z2: mid, width: r.z2 - r.z1 } : { x1: mid, z1: r.z1, x2: mid, z2: r.z2, width: r.x2 - r.x1 };
    }),
    sync(view, first) {
      for (const t of towers) {
        const s = state(view, t);
        const p = guildProgress(view.quests, view.save, t.guild.id);
        t.target = s === "locked" ? GLOW.locked : GLOW.open + (GLOW.complete - GLOW.open) * p.ratio;
        if (first) t.level = t.target;
      }
    },
    isLit: (id) => (towers.find((t) => t.guild.id === id)?.target ?? 0) >= GLOW.complete,
    update(dt, t) {
      villagers.update(dt);
      sky.update(t);
      dressing.update(t);
      for (const tw of towers) {
        tw.level += (tw.target - tw.level) * Math.min(1, dt * 1.5);
        tw.glow.emissiveIntensity = tw.level;
      }
    },
    dispose() {
      villagers.dispose();
      sky.dispose();
      disposeScene(scene);
    },
  };
  world.sync(store.getState(), true);
  return world;
};
