// 衣服和褲子 (docs/MODULES.md; the person, 2026-12-18: 「Cosplay 館需要換衣服換褲子」): which top and which trousers the coach has on, each
// changed for itself, kept on this device for each coach by name and put on again when that coach comes. (Till 2026-12-26 they went to whoever came: 阿中's
// striped top was on Luna.) The garments are src/outfits/*.json
// (made from a photo: npm run outfit-photo, src/outfits/README.md); how cloth lies on a body is wear.js's. null: what she came in.
import * as THREE from 'three';
import { net as theNet } from '../../devices/net/index.js?v=0.21.43';
import { versioned } from '../../versioned.js?v=0.21.43';
import { OUTFITS } from '../../outfits/index.js?v=0.21.43';
import { LUNA_LOOKS } from './coaches.js?v=0.21.43';
import { createWear } from './wear.js?v=0.21.43';

export const CLOTHES_KEY = 'yoga2.clothes.v1', KINDS = Object.freeze(['top', 'bottom']);
/** Where public/outfits/ is: beside the models, on the website and in the apps. */
export const outfitFile = (g, document = globalThis.document) => versioned(new URL(`../outfits/${g.id}.webp`, new URL(document?.documentElement?.dataset?.modelUrl || './models/luna-v2.glb', globalThis.location?.href || 'http://localhost/')).href, `h-${g.sha}`);
// An <img>, not an ImageBitmap: after a lost 3D it is read again by itself.
const decodePicture = async data => {
  const url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }));
  try { const image = new Image(); image.src = url; await image.decode(); const map = new THREE.Texture(image); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true; return map; } finally { URL.revokeObjectURL(url); }
};

export function createClothes({ outfits = OUTFITS, lunaOutfit = () => null, storage = globalThis.localStorage, net = theNet, decode = decodePicture, dress = createWear, onRuntime = () => {}, onFailure = () => {} } = {}) {
  let body = null, own = { top: null, bottom: null }; const on = { top: null, bottom: null }, maps = { top: null, bottom: null }, asked = { top: 0, bottom: 0 };
  const find = (kind, id) => outfits.find(g => g.kind === kind && g.id === id) || null;
  let who = '';
  // Each coach's own: { by: { name: { top, bottom } } }. One choice for all of them, as it was kept before, is that of the coach who comes first.
  const read = () => { try { const kept = JSON.parse(storage?.getItem(CLOTHES_KEY)) || {}; return kept.by ? kept : { by: kept.top || kept.bottom ? { [who]: kept } : {} }; } catch { return { by: {} }; } };
  const keep = () => { try { storage?.setItem(CLOTHES_KEY, JSON.stringify({ by: { ...read().by, [who]: { top: on.top?.id || null, bottom: on.bottom?.id || null } } })); } catch { /* blocked: until the page closes */ } };
  // What is seen: the garment chosen, or what her own file brought (a coach in clothes of the person's own, scripts/coach/glb-wear.mjs).
  const put = (kind, g, map) => { maps[kind]?.dispose?.(); maps[kind] = map; on[kind] = g; const seen = g ? { ...g, map } : own[kind]; body?.wear(kind, seen || null); };
  const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  // These looks include their own Body texture. Never pass them to the
  // generic fabric shader, which would cover it with the old top.
  const special = kind => kind === 'top' && who === 'Luna' ? lunaOutfit() : null;
  const worn = kind => special(kind)?.look || on[kind];
  async function change(kind, g) {
    const mine = ++asked[kind];
    try {
      const look = LUNA_LOOKS.includes(g) ? g : null;
      const map = g && !look ? await decode(await net.get(outfitFile(g), { bytes: g.bytes, what: 'Picture' })) : null;
      if (mine !== asked[kind]) { map?.dispose?.(); return false; }
      const outfit = special(kind);
      if (look || outfit?.look) {
        if (!await outfit?.setLook(look) || mine !== asked[kind]) { map?.dispose?.(); return false; }
      }
      put(kind, look ? null : g, map);
      onRuntime('clothes', { phase: 'changed', code: `${kind}:${g?.id || 'own'}` }); return true;
    }
    catch (error) { onFailure('scene', 'CLOTHES_FAILED', { stage: g?.id || kind, error }); return false; }
  }
  function available(kind) {
    const list = outfits.filter(g => g.kind === kind);
    if (special(kind)?.canChoose) list.push(...LUNA_LOOKS);
    return list;
  }
  return {
    all: available,
    worn,
    /** The garment's id, or null for her own. False: it would not come, and she keeps what she has on. */
    async wear(kind, id = null) {
      const g = id ? available(kind).find(item => item.id === id) : null;
      if (id && !g) return false;
      if (g === worn(kind)) return true;
      const done = await change(kind, g); if (done) keep(); return done;
    },
    /** What was chosen in the Cosplay 館 is put away: she is to be seen in what her own file brings (a new 我的造型, issue 1013: it was there, under the top and the trousers chosen before). name: that coach's
     *  choice alone, the others keep theirs. */
    forget(name = who) { try { const { [name]: gone, ...by } = read().by; if (Object.keys(by).length) storage?.setItem(CLOTHES_KEY, JSON.stringify({ by })); else storage?.removeItem(CLOTHES_KEY); } catch { /* blocked */ } for (const kind of KINDS) { asked[kind]++; if (on[kind]) put(kind, null, null); } }, // what she has on too: the page stays when the coach is changed (issue 1107)
    /** A coach has come, before she is drawn (her materials are made ready once, so changing clothes compiles nothing): in what this coach wore last time. */
    async arrive(model, name = '') {
      for (const kind of KINDS) asked[kind]++;
      who = name || 'Luna'; const last = read().by[who] || {}; if (Object.keys(last).length) try { storage?.setItem(CLOTHES_KEY, JSON.stringify(read())); } catch { /* blocked */ }
      const brought = model?.userData?.yoga2Wear; own = { top: null, bottom: null }; for (const kind of KINDS) on[kind] = null; // nothing of the coach before is on this one till it is here: with a bad network the button said 「穿著」, and could not be pressed
      for (const kind of KINDS) if (brought?.[kind]?.picture) { try { const { picture, ...g } = brought[kind]; own[kind] = { ...g, map: await decode(bytes(picture)) }; } catch (error) { onFailure('scene', 'CLOTHES_FAILED', { stage: `own ${kind}`, error }); } }
      const began = performance.now(); body = dress(model); onRuntime('clothes', { phase: 'measured', code: `${Math.round(performance.now() - began)}ms` }); for (const kind of KINDS) if (own[kind] && !find(kind, last[kind])) body.wear(kind, own[kind]); return Promise.all(KINDS.map(kind => { const g = find(kind, last[kind]); return g ? change(kind, g) : false; })); },
  };
}
