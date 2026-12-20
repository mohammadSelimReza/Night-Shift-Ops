import * as THREE from "three";
import type { GameView } from "../../../store/gameStore";
import { addBanner, addFlame, addProp, addSign, buildShell, CELL, addFloor } from "../../buildingKit";
import { disposeScene } from "../../disposeScene";
import { createNpc, type Npc } from "../../npc";
import { nightScene } from "../../worlds/town";
import type { Door, WorldFactory, WorldInstance } from "../../worldTypes";

const W = 12;
const D = 9;
const HX = (W * CELL) / 2;
const HZ = (D * CELL) / 2;
const NPC_MODEL: Record<string, string> = { mayor: "Mage" };

export const STATIONS: { id: string; label: string; x: number; z: number; rotY: number }[] = [
  { id: "users-groups", label: "Users & Groups", x: 0, z: -HZ + 2.2, rotY: 0 },
  { id: "skel", label: "/etc/skel", x: -6, z: -HZ + 2.2, rotY: 0 },
  { id: "usermod", label: "usermod", x: 6, z: -HZ + 2.2, rotY: 0 },
  { id: "sudo", label: "sudo", x: -HX + 2.2, z: -2, rotY: Math.PI / 2 },
  { id: "permissions", label: "Permissions", x: HX - 2.2, z: -2, rotY: -Math.PI / 2 },
  { id: "performance", label: "Performance", x: -HX + 2.2, z: 4, rotY: Math.PI / 2 },
  { id: "logs", label: "Logs", x: HX - 2.2, z: 4, rotY: -Math.PI / 2 },
];

const local = (s: { x: number; z: number; rotY: number }, dx: number, dz: number) =>
  new THREE.Vector3(s.x + dx * Math.cos(s.rotY) + dz * Math.sin(s.rotY), 0, s.z - dx * Math.sin(s.rotY) + dz * Math.cos(s.rotY));

export const createSysadminWorld: WorldFactory = async ({ store }) => {
  const { scene, moon } = nightScene("#1a130c", 0.012);
  moon.intensity = 0.5;
  const hall = new THREE.Group();
  scene.add(hall);
  await buildShell(hall, {
    width: W, depth: D, floors: 1,
    wall: (slot) => (slot.side === "front" && slot.index === Math.floor(W / 2) ? "Wall_UnevenBrick_Door_Round" : slot.index % 3 === 1 ? "Wall_UnevenBrick_Window_Wide_Round" : "Wall_UnevenBrick_Straight"),
  });
  await addFloor(hall, W, D, 0, "Floor_Brick");

  const view = store.getState();
  const braziers = new Map<string, { flame: THREE.Mesh; light: THREE.PointLight }>();
  const obstacles: THREE.Box3[] = [];
  for (const s of STATIONS) {
    const table = local(s, 0, -0.6);
    await addProp(hall, "Table_Large", [table.x, 0, table.z], s.rotY);
    obstacles.push(new THREE.Box3().setFromCenterAndSize(table.clone().setY(1), new THREE.Vector3(2.2, 2, 2.2)));
    const wall = local(s, 0, -1.9);
    await addBanner(hall, [wall.x, 2.6, wall.z], s.rotY);
    const sign = local(s, 1.8, -1.2);
    addSign(hall, s.label, [sign.x, 2.4, sign.z], s.rotY);
    const fire = local(s, -1.6, -0.9);
    const flame = addFlame(hall, [fire.x, 1.1, fire.z], 1.1);
    flame.visible = false;
    const light = new THREE.PointLight("#ff9a3c", 4, 7, 1.8);
    light.position.set(fire.x, 1.8, fire.z);
    scene.add(light);
    braziers.set(s.id, { flame, light });
  }
  for (const [name, x, z, r] of [["Chest_Wood", -9, 7], ["Barrel", 9.5, 7.2], ["Cauldron", -3, 2], ["Stool", 2.5, 1.5, 0.5], ["WeaponStand", 10, -7]] as [string, number, number, number?][]) {
    await addProp(hall, name, [x, 0, z], r ?? 0);
  }

  const npcs: Npc[] = await Promise.all(view.quests.filter((q) => q.guild === "sysadmin").map(async (q) => {
    const s = STATIONS.find((x) => x.id === q.building) ?? STATIONS[0];
    const npc = await createNpc(q.giver.id, NPC_MODEL[q.giver.id] ?? "Knight", local(s, 0, 1.4), s.rotY);
    scene.add(npc.root, npc.marker);
    return npc;
  }));
  const exit = new THREE.Vector3(CELL / 2, 0, HZ - 1.3);
  const doors: Door[] = [{ id: "exit", at: exit, label: "Return to town", target: "town", lockReason: () => null }];
  const statusOf = (v: GameView, station: string) => {
    const q = v.quests.find((x) => x.guild === "sysadmin" && x.building === station);
    return q ? v.save.quests[q.id]?.status : undefined;
  };
  const shell = 0.35;
  obstacles.push(
    new THREE.Box3(new THREE.Vector3(-HX - 1, 0, -HZ - 1), new THREE.Vector3(HX + 1, 3, -HZ + shell)),
    new THREE.Box3(new THREE.Vector3(-HX - 1, 0, HZ - shell), new THREE.Vector3(-0.4, 3, HZ + 1)),
    new THREE.Box3(new THREE.Vector3(2.4, 0, HZ - shell), new THREE.Vector3(HX + 1, 3, HZ + 1)),
    new THREE.Box3(new THREE.Vector3(-HX - 1, 0, -HZ - 1), new THREE.Vector3(-HX + shell, 3, HZ + 1)),
    new THREE.Box3(new THREE.Vector3(HX - shell, 0, -HZ - 1), new THREE.Vector3(HX + 1, 3, HZ + 1)),
    ...npcs.map((n) => new THREE.Box3().setFromCenterAndSize(n.root.position, new THREE.Vector3(0.8, 2, 0.8))),
  );

  const world: WorldInstance = {
    id: "sysadmin",
    scene,
    shadowLight: moon,
    obstacles,
    npcs,
    doors,
    paved: [{ x1: -HX, z1: -HZ, x2: HX, z2: HZ }],
    fountain: null,
    bounds: 14,
    spawn: () => ({ at: new THREE.Vector3(CELL / 2, 0, HZ - 2.6), rotY: Math.PI }),
    places: (v) => STATIONS.map((s) => {
      const st = statusOf(v, s.id);
      return { id: s.id, label: s.label, x: s.x, z: s.z, state: !st ? "locked" : st === "done" ? "done" : st === "active" ? "active" : "available" };
    }),
    roads: () => [],
    sync(v) {
      for (const [id, b] of braziers) {
        const done = statusOf(v, id) === "done";
        b.flame.visible = done;
        b.light.intensity = done ? 16 : 4;
      }
      for (const npc of npcs) {
        const q = v.quests.find((x) => x.giver.id === npc.id);
        const st = q ? v.save.quests[q.id]?.status : undefined;
        npc.setMarker(st === "available" || st === "teaching" ? "available" : st === "active" ? "active" : null);
      }
    },
    isLit: (id) => braziers.get(id)?.flame.visible ?? false,
    update(dt) { npcs.forEach((n) => n.update(dt)); },
    dispose() { disposeScene(scene); },
  };
  world.sync(view, true);
  return world;
};
