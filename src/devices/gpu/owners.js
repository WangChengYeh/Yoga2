// 顯示卡 (docs/RULES.md 「每一段什麼要在顯示卡上」): whose is what on the graphics card now: the town, the level's place, Luna, …
// Asked of the card's own list (bytes.js), not of the scene: a thing taken out of the scene and never let go is still on the card, and it
// stays its last owner's here. That is how a leak is seen, and whose it is.
const pictures = function* (material) {
  for (const v of Object.values(material)) if (v?.isTexture) yield v;
  for (const u of Object.values(material.uniforms || {})) if (u?.value?.isTexture) yield u.value;
};
/** Whose a thing in the scene is, by the name of its outermost group; what a show brings has no name of its own: 'show'. */
export const PARTS = Object.freeze({ Yoga2PlayWorld: 'town', Yoga2CoachStage: 'luna', Yoga2PracticeMat: 'luna', Yoga2Kittens: 'hall', Yoga2Pet: 'pet' });
export const partOf = top => (/^Yoga2Venue/.test(top.name) ? 'venue' : PARTS[top.name] || (top.isLight ? 'light' : 'show'));

/**
 * card(): bytes.js's list; renderer(), scene().
 * read() → { owner: bytes, …, other: what nobody has shown yet, total }, or null where the card's list is not there.
 */
export function createOwners({ card, renderer, scene }) {
  function read() {
    const list = card(), r = renderer(), s = scene(); if (!list?.available || !r?.properties || !s) return null;
    const seen = new Set(), props = thing => r.properties.get(thing);
    const mark = (thing, owner) => { const e = list.of(thing); if (e && !seen.has(e)) { seen.add(e); e.owner = owner; } };
    const texture = (t, owner) => { if (!t?.isTexture) return; mark(props(t).__webglTexture, owner); if (t.renderTarget) target(t.renderTarget, owner, false); };
    const target = (rt, owner, own = true) => { if (!rt) return; const p = props(rt); if (own) for (const t of rt.textures || []) texture(t, owner); if (rt.depthTexture) texture(rt.depthTexture, owner); for (const b of [p.__webglDepthbuffer, p.__webglDepthRenderbuffer, p.__webglColorRenderbuffer].flat()) mark(b, owner); };
    const array = (a, owner) => mark(a?.data?.array || a?.array, owner);
    // Luna first: a level's double of her wears her own pictures.
    const tops = [...s.children].sort((a, b) => (b.name === 'Yoga2CoachStage') - (a.name === 'Yoga2CoachStage'));
    for (const top of tops) { const owner = partOf(top); top.traverse(o => {
      if (o.isLight) { target(o.shadow?.map, 'light'); return; }
      const g = o.geometry; if (g) { for (const a of Object.values(g.attributes || {})) array(a, owner); array(g.index, owner); for (const a of Object.values(g.morphAttributes || {}).flat()) array(a, owner); }
      array(o.instanceMatrix, owner); array(o.instanceColor, owner); texture(o.skeleton?.boneTexture, owner);
      for (const m of [o.material].flat()) if (m) for (const t of pictures(m)) texture(t, owner);
    }); }
    texture(s.environment, 'light'); texture(s.background, 'venue');
    const out = {}; let total = 0;
    for (const e of list.entries) { const who = e.owner || 'other'; out[who] = (out[who] || 0) + e.bytes; total += e.bytes; }
    return { ...out, total };
  }
  /** How many pictures are whose, as read() last found them: small ones that stay show here, not in MB. */
  function pictureCount() { const out = {}; for (const e of card()?.pictures || []) { const who = e.owner || 'other'; out[who] = (out[who] || 0) + 1; } return out; }
  return { read, pictureCount };
}
const MB = b => Math.round(b / 1e6);
/** One short line for the run log (letters, digits and : . - only): 「town:0.venue:70.luna:58」, the largest first, under 1 MB left out. */
export const ownersLine = by => Object.entries(by || {}).filter(([k, b]) => k !== 'total' && MB(b) >= 1).sort((a, b) => b[1] - a[1]).map(([k, b]) => `${k}:${MB(b)}`).join('.').slice(0, 80) || 'none';
