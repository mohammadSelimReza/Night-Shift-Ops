import * as THREE from "three";

/** Frees GPU memory held by everything in `root` (geometries, materials, textures). */
export function disposeScene(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const m = mesh.material;
    if (Array.isArray(m)) m.forEach((x) => materials.add(x)); else if (m) materials.add(m);
    (o as THREE.Light).dispose?.();
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
    m.dispose();
  }
}
