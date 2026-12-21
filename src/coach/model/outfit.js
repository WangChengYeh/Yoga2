// Luna's other clothes (issue 811: 「要連續按幾下…Luna 也要按好幾下」): seven quick taps on her and she has changed, seven
// more and she is back, only in the Cosplay 館 (「只有在cosplay 館點 Luna 才會切換」): room() is true there. Her clothes are painted on her body's picture, so an outfit is another picture for the material
// 'Body', nothing else of her changes. This module owns which one she wears: counting the taps, the picture, and
// remembering it on this device. Only Luna has it; another coach is left alone (coach() is null).
import * as THREE from 'three';
import { net as theNet } from '../../devices/net/index.js?v=0.19.109';
import { SPORTY, coachFile } from './coaches.js?v=0.19.109';
import { fitModelTextures } from '../../devices/gpu/textures.js?v=0.19.109';

export const TAPS = 7, GAP = 1500, OUTFIT_KEY = 'yoga2.outfit.v1'; // how many, how soon after each other (ms)
const HINT_FROM = 4, SLOTS = ['map', 'emissiveMap'], BONES = ['Head', 'Hips', 'LeftArm', 'RightArm', 'LeftFoot', 'RightFoot'];
const decodePicture = data => createImageBitmap(new Blob([data], { type: 'image/jpeg' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); // as GLTFLoader does

/** coach() → Luna's model, or null. room(): where she changes. limit(): the longest side a picture may have here. tell(text): a line for the person, '' takes it away. */
export function createOutfit({ camera, coach, room = () => true, height = () => globalThis.innerHeight || 800, limit = () => Infinity, tell = () => {}, storage = globalThis.localStorage, net = theNet, decode = decodePicture,
  now = () => performance.now(), later = setTimeout, onRuntime = () => {}, onFailure = () => {} }) {
  let count = 0, last = -Infinity, plain = null, worn = false, busy = null, line = 0;
  const say = (text, ms = 2500) => { const mine = ++line; tell(text); if (text) later(() => { if (mine === line) tell(''); }, ms); };
  const read = () => { try { return storage?.getItem(OUTFIT_KEY) === 'sporty'; } catch { return false; } };
  const keep = on => { try { if (on) storage?.setItem(OUTFIT_KEY, 'sporty'); else storage?.removeItem(OUTFIT_KEY); } catch { /* blocked: until the page closes */ } };
  const body = () => { let found = null; coach()?.traverse(o => { for (const m of [o.material].flat()) if (m?.name === 'Body') found = m; }); return found; };
  // A picture of another size needs a texture of its own: the card keeps the size of the first one.
  function paint(material, image) {
    const fresh = new Map();
    for (const slot of SLOTS) { const old = material[slot]; if (!old) continue; if (!fresh.has(old)) { const t = old.clone(); t.source = new THREE.Source(image); t.needsUpdate = true; fresh.set(old, t); } material[slot] = fresh.get(old); }
    for (const old of fresh.keys()) old.dispose();
  }
  async function change(sporty) {
    const material = body(); if (!material?.map) return false;
    if (sporty) {
      const image = await decode(await net.get(coachFile(SPORTY.file, SPORTY.sha), { bytes: SPORTY.bytes, what: 'Picture' }));
      const here = body(); if (!here?.map) return false;
      if (!worn) plain = here.map.image;
      paint(here, image); fitModelTextures({ traverse: f => f({ material: here }) }, limit());
    } else if (worn && plain) { paint(material, plain); plain = null; }
    worn = sporty; return true;
  }
  const doing = work => (busy ||= work().catch(error => { onFailure('scene', 'OUTFIT_FAILED', { stage: 'sporty', error }); return false; }).finally(() => { busy = null; }));
  async function toggle() {
    const sporty = !worn; if (sporty) say('換衣服…', 60000);
    const done = await doing(() => change(sporty)); if (done) keep(sporty);
    onRuntime('outfit', { phase: done ? 'changed' : 'failed', code: sporty ? 'sporty' : 'plain' });
    say(done ? (sporty ? '換上運動裝了！再連點 7 下就換回來。' : '換回原本的衣服了。') : '衣服沒有換成，網路好一點再試一次。', 3500); return done;
  }
  // On her: inside the box round her bones on the screen.
  function on(x, y) {
    const model = coach(); if (!model) return false; const v = new THREE.Vector3(), high = height() / 2, wide = high * camera.aspect; let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
    for (const name of BONES) { const bone = model.getObjectByName(name); if (!bone) continue; v.setFromMatrixPosition(bone.matrixWorld); if (name === 'Head') v.y += .15; v.project(camera); if (v.z > 1 || v.z < -1) return false; l = Math.min(l, v.x); r = Math.max(r, v.x); b = Math.min(b, v.y); t = Math.max(t, v.y); }
    return x > l - 14 / wide && x < r + 14 / wide && y > b - 14 / high && y < t + 14 / high;
  }
  return {
    get sporty() { return worn; },
    /** A tap at −1…1 across and up. True: it was for her clothes. The first is left to whatever else is there (a door behind her). */
    tap(x, y) {
      if (!room() || !on(x, y)) { count = 0; return false; }
      const t = now(); count = t - last > GAP ? 1 : count + 1; last = t;
      if (count >= TAPS) { count = 0; if (!busy) toggle(); return true; }
      if (count >= HINT_FROM && !busy) say(`再點 ${TAPS - count} 下，${worn ? '換回原本的衣服' : 'Luna 換運動裝'}`);
      return count > 1;
    },
    /** She has just come: in what she wore last time. */
    async arrive() { worn = false; plain = null; return read() ? doing(() => change(true)) : false; }, // a new model is in its own picture (issue 1107: changed where she is)
    /** Her pictures were read again after a lost 3D (scene.js refreshCoachTextures): those are the plain ones. */
    async refreshed() { if (!worn) return false; worn = false; return doing(() => change(true)); },
  };
}
