import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { cameraRelative, createRpgCamera, damp, zoomDistance, type RpgCamera } from "./rpgCamera";

const DEG = Math.PI / 180;
const expectVec = (v: THREE.Vector3, [x, y, z]: [number, number, number], digits = 5) => {
  expect(v.x).toBeCloseTo(x, digits);
  expect(v.y).toBeCloseTo(y, digits);
  expect(v.z).toBeCloseTo(z, digits);
};
// Keyboard input as createKeyboard() reports it: x right, z back.
const W = () => new THREE.Vector3(0, 0, -1);
const S = () => new THREE.Vector3(0, 0, 1);
const D = () => new THREE.Vector3(1, 0, 0);

const ORIGIN = new THREE.Vector3();
/** 15 m at 45°: the camera sits 10.6066 m above the look point and 10.6066 m south of it. */
const R2 = 15 / Math.SQRT2;
const settle = (rpg: RpgCamera, seconds = 4, target = ORIGIN) => {
  for (let i = 0; i < seconds * 60; i++) rpg.follow(target, 1 / 60);
};

describe("damp", () => {
  it("does not move when no time passes", () => {
    expect(damp(2, 10, 5, 0)).toBe(2);
  });

  it("ignores a negative frame time instead of flinging past the target", () => {
    expect(damp(2, 10, 5, -1)).toBe(2);
  });

  it("closes the gap exponentially: lambda = ln 2 halves it every second", () => {
    expect(damp(0, 10, Math.LN2, 1)).toBeCloseTo(5, 10);
    expect(damp(10, 0, Math.LN2, 2)).toBeCloseTo(2.5, 10);
  });

  it("lands on the target without overshooting, however long the frame", () => {
    expect(damp(0, 10, 8, 1e6)).toBe(10);
  });

  it("gives the same result at any frame rate", () => {
    const run = (steps: number, dt: number) => {
      let x = 0;
      for (let i = 0; i < steps; i++) x = damp(x, 10, 6, dt);
      return x;
    };
    // 0.5 s at lambda 6 leaves e^-3 of the gap: 10 * (1 - e^-3) = 9.5021293
    for (const x of [run(1, 0.5), run(50, 0.01), run(30, 1 / 60)]) expect(x).toBeCloseTo(9.5021293, 6);
  });

  it("converges on the target from one side", () => {
    let x = 0;
    for (let i = 0; i < 180; i++) {
      const next = damp(x, 10, 8, 1 / 60);
      expect(next).toBeGreaterThanOrEqual(x);
      expect(next).toBeLessThanOrEqual(10);
      x = next;
    }
    expect(10 - x).toBeLessThan(1e-6);
  });
});

describe("cameraRelative", () => {
  it("leaves input as is when the camera looks north (yaw 0)", () => {
    expectVec(cameraRelative(W(), 0), [0, 0, -1]);
    expectVec(cameraRelative(D(), 0), [1, 0, 0]);
  });

  it("maps W to west, D to north and S to east when the camera looks west (yaw 90°)", () => {
    expectVec(cameraRelative(W(), 90 * DEG), [-1, 0, 0]);
    expectVec(cameraRelative(D(), 90 * DEG), [0, 0, -1]);
    expectVec(cameraRelative(S(), 90 * DEG), [1, 0, 0]);
  });

  it("maps W to south and D to west when the camera looks south (yaw 180°)", () => {
    expectVec(cameraRelative(W(), 180 * DEG), [0, 0, 1]);
    expectVec(cameraRelative(D(), 180 * DEG), [-1, 0, 0]);
  });

  it("keeps a normalised diagonal normalised (W+D at yaw 90° is north-west)", () => {
    expectVec(cameraRelative(new THREE.Vector3(1, 0, -1).normalize(), 90 * DEG), [-Math.SQRT1_2, 0, -Math.SQRT1_2]);
  });

  it("does not modify the input vector", () => {
    const d = D();
    cameraRelative(d, 90 * DEG);
    expectVec(d, [1, 0, 0]);
  });
});

describe("zoomDistance", () => {
  it("zooms out on wheel down and in on wheel up", () => {
    expect(zoomDistance(15, 100, 8, 26)).toBeGreaterThan(15);
    expect(zoomDistance(15, -100, 8, 26)).toBeLessThan(15);
  });

  it("scales by the same ratio near and far, so every notch feels alike", () => {
    expect(zoomDistance(10, 100, 1, 100) / 10).toBeCloseTo(zoomDistance(20, 100, 1, 100) / 20, 10);
  });

  it("is undone by the opposite wheel step", () => {
    expect(zoomDistance(zoomDistance(15, 120, 8, 26), -120, 8, 26)).toBeCloseTo(15, 10);
  });

  it("clamps to the zoom range", () => {
    expect(zoomDistance(25, 1000, 8, 26)).toBe(26);
    expect(zoomDistance(9, -1000, 8, 26)).toBe(8);
  });

  it("crosses the whole 26 → 8 m range in 5–12 wheel notches", () => {
    let d = 26;
    let notches = 0;
    while (d > 8 && notches < 100) {
      d = zoomDistance(d, -100, 8, 26);
      notches++;
    }
    expect(notches).toBeGreaterThanOrEqual(5);
    expect(notches).toBeLessThanOrEqual(12);
  });
});

describe("createRpgCamera", () => {
  it("frames the target from the south, 15 m away at 45°, looking at chest height", () => {
    const rpg = createRpgCamera(16 / 9);
    rpg.snap(ORIGIN);
    expectVec(rpg.camera.position, [0, 1.2 + R2, R2]);
    expectVec(rpg.camera.getWorldDirection(new THREE.Vector3()), [0, -Math.SQRT1_2, -Math.SQRT1_2]);
    expect(rpg.camera.fov).toBe(40);
    expect(rpg.distance()).toBe(15);
    expect(rpg.yaw()).toBe(0);
  });

  it("snap jumps straight to a new target", () => {
    const rpg = createRpgCamera(1);
    rpg.snap(new THREE.Vector3(10, 0, -4));
    expectVec(rpg.camera.position, [10, 1.2 + R2, -4 + R2]);
  });

  it("follow glides toward a moved target without jumping or overshooting", () => {
    const rpg = createRpgCamera(1);
    const target = new THREE.Vector3(10, 0, 0);
    rpg.follow(target, 1 / 60);
    expect(rpg.camera.position.x).toBeGreaterThan(0);
    expect(rpg.camera.position.x).toBeLessThan(2);
    settle(rpg, 5, target);
    expect(rpg.camera.position.x).toBeCloseTo(10, 2);
    expect(rpg.camera.position.x).toBeLessThanOrEqual(10);
  });

  it("follow covers the same ground in one second at 30 fps and at 144 fps", () => {
    const after1s = (fps: number) => {
      const rpg = createRpgCamera(1);
      for (let i = 0; i < fps; i++) rpg.follow(new THREE.Vector3(10, 0, 0), 1 / fps);
      return rpg.camera.position.x;
    };
    expect(after1s(30)).toBeCloseTo(after1s(144), 6);
  });

  it("reads the pitch option in degrees", () => {
    const rpg = createRpgCamera(1, { pitch: 60 });
    rpg.snap(ORIGIN);
    expectVec(rpg.camera.position, [0, 1.2 + 15 * Math.sin(60 * DEG), 7.5]);
  });

  it("keeps the starting distance and pitch inside their ranges", () => {
    expect(createRpgCamera(1, { distance: 40 }).distance()).toBe(26);
    expect(createRpgCamera(1, { distance: 3 }).distance()).toBe(8);
    const steep = createRpgCamera(1, { pitch: 80 });
    steep.snap(ORIGIN);
    expect(steep.camera.position.y).toBeCloseTo(1.2 + 15 * Math.sin(62 * DEG), 5);
  });

  it("setAspect refreshes the projection", () => {
    const rpg = createRpgCamera(1);
    rpg.setAspect(2);
    expect(rpg.camera.projectionMatrix.elements[0]).toBeCloseTo(1 / (2 * Math.tan(20 * DEG)), 5);
  });
});

type Init = Partial<Record<"button" | "buttons" | "clientX" | "clientY" | "deltaY" | "deltaMode", number>>;
const event = (type: string, init: Init = {}) =>
  Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, button: 0, buttons: 0, clientX: 0, clientY: 0, deltaY: 0, deltaMode: 0, ...init });

/** Canvas stand-in. An event aimed at it passes the document first, as the browser's capture phase does. */
function fakeCanvas() {
  const doc = new EventTarget();
  const captured = new Set<number>();
  const el = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    setPointerCapture: (id: number) => void captured.add(id),
    releasePointerCapture: (id: number) => void captured.delete(id),
    hasPointerCapture: (id: number) => captured.has(id),
  });
  const onCanvas = (type: string, init?: Init) => {
    const atDocument = event(type, init);
    doc.dispatchEvent(atDocument);
    const atCanvas = event(type, init);
    el.dispatchEvent(atCanvas);
    return atDocument.defaultPrevented || atCanvas.defaultPrevented;
  };
  /** An event aimed at some other element (HUD, terminal): only the document sees it. */
  const elsewhere = (type: string, init?: Init) => {
    const e = event(type, init);
    doc.dispatchEvent(e);
    return e.defaultPrevented;
  };
  return { el: el as unknown as HTMLElement, captured, onCanvas, elsewhere };
}
type FakeCanvas = ReturnType<typeof fakeCanvas>;

const RIGHT = { button: 2, buttons: 2 };
const rightDrag = (c: FakeCanvas, dx: number, dy: number, steps = 1) => {
  c.onCanvas("pointerdown", { ...RIGHT, clientX: 500, clientY: 400 });
  for (let i = 1; i <= steps; i++) c.onCanvas("pointermove", { button: -1, buttons: 2, clientX: 500 + (dx * i) / steps, clientY: 400 + (dy * i) / steps });
  c.onCanvas("pointerup", { button: 2, buttons: 0, clientX: 500 + dx, clientY: 400 + dy });
};
const wrapped = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

describe("RpgCamera.attach", () => {
  const setup = () => {
    const rpg = createRpgCamera(1);
    const c = fakeCanvas();
    const detach = rpg.attach(c.el);
    rpg.snap(ORIGIN);
    return { rpg, c, detach };
  };

  it("zooms in on wheel up without letting the page scroll", () => {
    const { rpg, c } = setup();
    expect(c.onCanvas("wheel", { deltaY: -100 })).toBe(true);
    settle(rpg);
    expect(rpg.distance()).toBeLessThan(15);
  });

  it("glides to a new zoom instead of jumping", () => {
    const { rpg, c } = setup();
    c.onCanvas("wheel", { deltaY: -300 });
    rpg.follow(ORIGIN, 1 / 60);
    const firstFrame = rpg.distance();
    expect(firstFrame).toBeLessThan(15);
    settle(rpg);
    expect(rpg.distance()).toBeLessThan(firstFrame - 1);
  });

  it("stops zooming at 8 m and 26 m", () => {
    const { rpg, c } = setup();
    for (let i = 0; i < 40; i++) c.onCanvas("wheel", { deltaY: -100 });
    settle(rpg);
    expect(rpg.distance()).toBeCloseTo(8, 3);
    for (let i = 0; i < 40; i++) c.onCanvas("wheel", { deltaY: 100 });
    settle(rpg);
    expect(rpg.distance()).toBeCloseTo(26, 3);
  });

  it("treats a line-mode wheel notch like a pixel-mode one", () => {
    const lines = setup();
    const pixels = setup();
    lines.c.onCanvas("wheel", { deltaY: 3, deltaMode: 1 });
    pixels.c.onCanvas("wheel", { deltaY: 100, deltaMode: 0 });
    settle(lines.rpg);
    settle(pixels.rpg);
    expect(lines.rpg.distance()).toBeGreaterThan(15.5);
    expect(lines.rpg.distance()).toBeCloseTo(pixels.rpg.distance(), 1);
  });

  it("snap finishes a zoom that is still gliding", () => {
    const { rpg, c } = setup();
    for (let i = 0; i < 40; i++) c.onCanvas("wheel", { deltaY: -100 });
    rpg.snap(ORIGIN);
    expect(rpg.distance()).toBe(8);
  });

  it("right-drag to the left swings the camera round to the east of the target", () => {
    const { rpg, c } = setup();
    rightDrag(c, -100, 0);
    settle(rpg);
    expect(rpg.yaw()).toBeGreaterThan(0);
    expect(rpg.camera.position.x).toBeGreaterThan(0);
  });

  it("reports the yaw the camera is actually at, wrapped into [-π, π)", () => {
    const { rpg, c } = setup();
    rightDrag(c, -1400, 0, 20);
    settle(rpg, 8);
    const { x, z } = rpg.camera.position;
    expect(rpg.yaw()).toBeGreaterThanOrEqual(-Math.PI);
    expect(rpg.yaw()).toBeLessThan(Math.PI);
    expect(wrapped(rpg.yaw() - Math.atan2(x, z))).toBeCloseTo(0, 6);
  });

  it("counts each pixel of a multi-step drag once", () => {
    const one = setup();
    const many = setup();
    rightDrag(one.c, -100, 0, 1);
    rightDrag(many.c, -100, 0, 10);
    settle(one.rpg);
    settle(many.rpg);
    expect(many.rpg.yaw()).toBeCloseTo(one.rpg.yaw(), 10);
  });

  it("tilts with vertical drag, between 30° and 62°", () => {
    const down = setup();
    rightDrag(down.c, 0, 1000, 10);
    settle(down.rpg);
    expect(down.rpg.camera.position.y).toBeCloseTo(1.2 + 15 * Math.sin(62 * DEG), 4);
    const up = setup();
    rightDrag(up.c, 0, -1000, 10);
    settle(up.rpg);
    expect(up.rpg.camera.position.y).toBeCloseTo(1.2 + 15 * Math.sin(30 * DEG), 4);
  });

  it("stops rotating once the right button is up, even without a pointerup", () => {
    const { rpg, c } = setup();
    c.onCanvas("pointerdown", { ...RIGHT, clientX: 500, clientY: 400 });
    c.onCanvas("pointermove", { button: -1, buttons: 1, clientX: 200, clientY: 400 });
    settle(rpg);
    expect(rpg.yaw()).toBe(0);
    expect(c.captured.size).toBe(0);
  });

  it("leaves the left button alone for click-to-move", () => {
    const { rpg, c } = setup();
    expect(c.onCanvas("pointerdown", { button: 0, buttons: 1, clientX: 500, clientY: 400 })).toBe(false);
    c.onCanvas("pointermove", { button: -1, buttons: 1, clientX: 300, clientY: 200 });
    expect(c.onCanvas("pointerup", { button: 0, buttons: 0, clientX: 300, clientY: 200 })).toBe(false);
    expect(c.captured.size).toBe(0);
    settle(rpg);
    expect(rpg.yaw()).toBe(0);
    expectVec(rpg.camera.position, [0, 1.2 + R2, R2]);
  });

  it("turns at a comfortable pace after a fast flick: never more than 5° per 60 fps frame", () => {
    const { rpg, c } = setup();
    rightDrag(c, -2000, 0);
    let prev = rpg.yaw();
    let fastest = 0;
    for (let i = 0; i < 120; i++) {
      rpg.follow(ORIGIN, 1 / 60);
      fastest = Math.max(fastest, Math.abs(wrapped(rpg.yaw() - prev)));
      prev = rpg.yaw();
    }
    expect(fastest).toBeGreaterThan(1 * DEG);
    expect(fastest).toBeLessThanOrEqual(5 * DEG);
  });

  it("reset glides back to the default view the short way round", () => {
    const { rpg, c } = setup();
    rightDrag(c, -1100, 300, 10);
    for (let i = 0; i < 40; i++) c.onCanvas("wheel", { deltaY: -100 });
    settle(rpg, 6);
    const before = rpg.yaw();
    rpg.reset();
    let travel = 0;
    let prev = before;
    for (let i = 0; i < 360; i++) {
      rpg.follow(ORIGIN, 1 / 60);
      travel += Math.abs(wrapped(rpg.yaw() - prev));
      prev = rpg.yaw();
    }
    expect(Math.abs(before)).toBeGreaterThan(10 * DEG);
    expect(travel).toBeCloseTo(Math.abs(before), 3);
    expect(rpg.yaw()).toBeCloseTo(0, 4);
    expect(rpg.distance()).toBeCloseTo(15, 3);
    expectVec(rpg.camera.position, [0, 1.2 + R2, R2], 3);
  });

  it("suppresses the context menu on the canvas", () => {
    const { c } = setup();
    expect(c.onCanvas("contextmenu", { button: 2 })).toBe(true);
  });

  it("suppresses the menu of a canvas right-drag that is released over the HUD", () => {
    const { c } = setup();
    rightDrag(c, -200, 0);
    expect(c.elsewhere("contextmenu", { button: 2 })).toBe(true);
  });

  it("leaves right-clicks elsewhere alone, even after a canvas drag whose menu never came", () => {
    const { c } = setup();
    expect(c.elsewhere("pointerdown", RIGHT)).toBe(false);
    expect(c.elsewhere("contextmenu", { button: 2 })).toBe(false);
    rightDrag(c, -50, 0);
    c.elsewhere("pointerdown", RIGHT);
    expect(c.elsewhere("contextmenu", { button: 2 })).toBe(false);
  });

  it("detach removes every listener and lets go of the pointer", () => {
    const { rpg, c, detach } = setup();
    c.onCanvas("pointerdown", { ...RIGHT, clientX: 500, clientY: 400 });
    expect(c.captured.size).toBe(1);
    detach();
    expect(c.captured.size).toBe(0);
    c.onCanvas("pointermove", { button: -1, buttons: 2, clientX: 100, clientY: 400 });
    expect(c.onCanvas("wheel", { deltaY: -100 })).toBe(false);
    expect(c.onCanvas("contextmenu", { button: 2 })).toBe(false);
    expect(c.elsewhere("contextmenu", { button: 2 })).toBe(false);
    settle(rpg);
    expect(rpg.yaw()).toBe(0);
    expect(rpg.distance()).toBeCloseTo(15, 10);
  });
});
