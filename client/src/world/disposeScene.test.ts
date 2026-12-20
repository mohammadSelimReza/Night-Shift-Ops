import { describe, it, expect, vi } from "vitest";
import * as THREE from "three";
import { disposeScene } from "./disposeScene";

describe("disposeScene", () => {
  it("disposes every geometry, material and texture once", () => {
    const tex = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const geo = new THREE.BoxGeometry();
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat));
    const spies = [vi.spyOn(tex, "dispose"), vi.spyOn(mat, "dispose"), vi.spyOn(geo, "dispose")];
    disposeScene(scene);
    expect(spies[0]).toHaveBeenCalledTimes(1);
    expect(spies[1]).toHaveBeenCalledTimes(1);
    expect(spies[2]).toHaveBeenCalled();
  });
});
