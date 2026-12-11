// Frees everything a venue or show put on the graphics card: every geometry, every material and
// every picture a material holds (map, normalMap, roughnessMap, aoMap, … and shader uniforms), each
// once. Freeing only m.map left the scanned venues' normal, roughness and AO pictures behind at
// every level; on the iPhone they piled up (6 levels twice: 100 → 360 MB) until iOS dropped the 3D
// (the person, 2026-12-12: 「3D 畫面已暫停」).
export function disposeTree(root) {
  if (!root) return;
  const materials = new Set(), textures = new Set();
  root.traverse(o => {
    o.geometry?.dispose?.();
    for (const m of [o.material].flat()) if (m) materials.add(m);
    o.skeleton?.boneTexture?.dispose?.();
  });
  for (const m of materials) {
    for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
    for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) textures.add(u.value);
    m.dispose?.();
  }
  for (const t of textures) t.dispose();
}
