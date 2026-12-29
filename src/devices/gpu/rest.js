// 顯示卡 (docs/RULES.md 「每一段什麼要在顯示卡上」): what stays in the program but is not needed now is taken off the graphics card.
// Its pictures and shapes are let go there; the page keeps them, and three.js sends them again by itself when they are next drawn, so
// nothing has to be built or fetched a second time and nothing can be missing. The shaders stay (small, and slow to make on an iPhone).
const pictures = function* (material) {
  for (const v of Object.values(material)) if (v?.isTexture) yield v;
  for (const u of Object.values(material.uniforms || {})) if (u?.value?.isTexture) yield u.value;
};

/** Everything under `root` off the card, but what keep(object) says is still seen (its pictures and shapes stay, whoever shares them). */
export function rest(root, { keep = null } = {}) {
  const stays = new Set(), goes = new Set(), copies = [];
  root?.traverse(o => {
    const to = keep?.(o) ? stays : goes;
    if (o.geometry) to.add(o.geometry);
    if (o.skeleton?.boneTexture) to.add(o.skeleton.boneTexture);
    for (const m of [o.material].flat()) if (m) for (const t of pictures(m)) to.add(t);
    if (o.isInstancedMesh && to === goes) copies.push(o); // each copy's place: only the mesh's own dispose lets go of them
  });
  for (const thing of goes) if (!stays.has(thing)) {
    // Not over, only resting: drawn.js goes on keeping what is drawn on its canvas.
    if (thing.isTexture) thing.userData.resting = true;
    try { thing.dispose(); } finally { if (thing.isTexture) delete thing.userData.resting; }
  }
  for (const o of copies) o.dispose();
}
