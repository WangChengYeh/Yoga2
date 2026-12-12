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
    // A repeated object's per-copy positions (grass, trees, chairs): only the mesh's own dispose frees
    // them, not its geometry's; 看房 left 2 MB of them each visit (2026-12-12).
    if (o.isInstancedMesh) o.dispose();
    // A light's shadow map: 看房's sun kept its 4096² map on the card after the level (2026-12-12).
    if (o.isLight) o.shadow?.dispose?.();
  });
  for (const m of materials) {
    for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
    for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) textures.add(u.value);
    m.dispose?.();
  }
  for (const t of textures) t.dispose();
}
