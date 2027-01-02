// Luna's Cosplay outfits. Seven quick taps toggle the sporty picture (issue 811).
// The Petal choice in the wardrobe also changes the surface under the garment (issue 3092).
// Keep her own skeleton and pose, and remember the choice on this device.
import * as THREE from 'three';
import { net as theNet } from '../../devices/net/index.js?v=0.21.42';
import { LUNA_LOOKS, PETAL, SPORTY, coachFile } from './coaches.js?v=0.21.42';
import { fitModelTextures } from '../../devices/gpu/textures.js?v=0.21.42';

export const TAPS = 7, GAP = 1500, OUTFIT_KEY = 'yoga2.outfit.v1'; // how many, how soon after each other (ms)
const HINT_FROM = 4, SLOTS = ['map', 'emissiveMap'], BONES = ['Head', 'Hips', 'LeftArm', 'RightArm', 'LeftFoot', 'RightFoot'];
const decodePicture = data => createImageBitmap(new Blob([data], { type: 'image/jpeg' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); // as GLTFLoader does

// Each row holds a Body vertex index, position and normal in bind space.
// The pose rig restores some of these points from its own copy on every frame.
// Move that copy by the same amount and save just the affected rows for undo.
function fitPetal(geometry, rows) {
  const { position, normal } = geometry.attributes;
  if (!Array.isArray(rows) || !rows.length || rows.some(row => {
    const [i, x, y, z] = row;
    return row.length !== 7 || !row.every(Number.isFinite) || !Number.isInteger(i) || i < 0 || i >= position.count ||
      Math.hypot(position.getX(i) - x, position.getY(i) - y, position.getZ(i) - z) > .035;
  })) throw new Error('Outfit does not fit this Luna');
  const undo = [];
  for (const [name, attribute, start] of [['position', position, 1], ['normal', normal, 4]]) {
    const bend = geometry.userData.lunaBend, base = bend?.base[name];
    const standing = new Map(Array.from(bend?.standAt?.[name] || [], (i, k) => [i, k * 3]));
    const slots = new Map(base ? Array.from(base.at, (i, k) => [i, k * 3]) : []);
    for (const row of rows) {
      const i = row[0], at = i * 3, k = slots.get(i);
      const old = attribute.array.slice(at, at + 3), saved = k === undefined ? null : base.to.slice(k, k + 3);
      // The seat is a standing shape. Follow the rig's transition into a
      // folded / spread hip, tapering the correction to zero at the waist.
      const j = standing.get(i), stands = bend?.stands[name];
      const t = Math.max(0, Math.min(1, (.94 - row[2]) / .035));
      const weight = j === undefined ? 0 : t * t * (3 - 2 * t);
      const rest = weight ? stands.slice(j, j + 3) : null;
      for (let c = 0; c < 3; c++) {
        const value = row[start + c];
        if (saved) base.to[k + c] += (1 - weight) * (value - old[c]);
        if (rest) stands[j + c] += weight * (value - old[c]);
        attribute.array[at + c] = value;
      }
      undo.push(() => { attribute.array.set(old, at); if (saved) base.to.set(saved, k); if (rest) stands.set(rest, j); });
    }
    attribute.needsUpdate = true;
  }
  return { rows, restore() { for (const restore of undo) restore(); position.needsUpdate = normal.needsUpdate = true; } };
}

/** coach() → Luna's model, or null. room(): where she changes. limit(): the longest side a picture may have here. tell(text): a line for the person, '' takes it away. */
export function createOutfit({ camera, coach, room = () => true, height = () => globalThis.innerHeight || 800, limit = () => Infinity, tell = () => {}, storage = globalThis.localStorage, net = theNet, decode = decodePicture,
  now = () => performance.now(), later = setTimeout, onRuntime = () => {}, onFailure = () => {} }) {
  let count = 0, last = -Infinity, plain = null, shape = null, worn = null, busy = null, line = 0;
  const say = (text, ms = 2500) => { const mine = ++line; tell(text); if (text) later(() => { if (mine === line) tell(''); }, ms); };
  const read = () => {
    try {
      const id = storage?.getItem(OUTFIT_KEY);
      // Both previous choices now wear Petal. Migrate 05 only after a successful restore.
      return id === 'luna-curve' ? PETAL : [SPORTY, ...LUNA_LOOKS].find(g => g.id === id);
    } catch { return null; }
  };
  const keep = () => { try { if (worn) storage?.setItem(OUTFIT_KEY, worn.id); else storage?.removeItem(OUTFIT_KEY); } catch { /* blocked: until the page closes */ } };
  const body = () => { let found = null; coach()?.traverse(o => { for (const m of [o.material].flat()) if (m?.name === 'Body') found = o; }); return found; };
  // A picture of another size needs a texture of its own: the card keeps the size of the first one.
  function paint(material, image) {
    const fresh = new Map();
    for (const slot of SLOTS) { const old = material[slot]; if (!old) continue; if (!fresh.has(old)) { const t = old.clone(); t.source = new THREE.Source(image); t.needsUpdate = true; fresh.set(old, t); } material[slot] = fresh.get(old); }
    for (const old of fresh.keys()) old.dispose();
  }
  // A requested outfit is committed only on the same Luna. A late download must
  // not change a coach after leaving the room, or win against a newer request.
  async function change(next, restoring = false) {
    const mesh = body(), material = [mesh?.material].flat().find(m => m?.name === 'Body'); if (!material?.map || (!restoring && !room())) return false;
    const request = {}; busy = request;
    try {
      if (next) {
        const get = asset => net.get(coachFile(asset.file, asset.sha), { bytes: asset.bytes, what: 'Picture' });
        const rows = next.shape ? JSON.parse(new TextDecoder().decode(await get(next.shape))) : null;
        const image = await decode(await get(next));
        if (busy !== request || mesh !== body() || (!restoring && !room())) { image.close?.(); return false; }
        if (next.shape) {
          // Undo the previous fit first, including vertices unique to it.
          // Invalid data must leave both the old mesh and the old picture on.
          const previous = shape;
          previous?.restore();
          try { shape = fitPetal(mesh.geometry, rows); }
          catch (error) {
            if (previous) shape = fitPetal(mesh.geometry, previous.rows);
            image.close?.();
            throw error;
          }
        }
        if (!worn) plain = material.map.image;
        paint(material, image); fitModelTextures({ traverse: f => f({ material }) }, limit());
      } else if (worn && plain) { paint(material, plain); plain = null; }
      if (!next?.shape) { shape?.restore(); shape = null; }
      worn = next;
      if (!restoring || worn === PETAL) keep();
      return true;
    } catch (error) {
      onFailure('scene', 'OUTFIT_FAILED', { stage: next?.id || 'plain', error }); return false;
    } finally { if (busy === request) busy = null; }
  }
  async function toggle() {
    const sporty = !worn; if (sporty) say('換衣服…', 60000);
    const done = await change(sporty ? SPORTY : null);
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
    get sporty() { return worn === SPORTY; },
    /** The picture on her body now (its file), or null: the one in her own GLB. */
    get picture() { return coach() ? worn : null; },
    get look() { return worn?.shape && coach() ? worn : null; },
    setLook(look) { return look === null || LUNA_LOOKS.includes(look) ? change(look) : false; },
    get petal() { return worn === PETAL && Boolean(coach()); },
    get canChoose() { return Boolean(room() && coach()); },
    setPetal(on) { return change(on ? PETAL : null); },
    /** A tap at −1…1 across and up. True: it was for her clothes. The first is left to whatever else is there (a door behind her). */
    tap(x, y) {
      if (!room() || !on(x, y)) { count = 0; return false; }
      const t = now(); count = t - last > GAP ? 1 : count + 1; last = t;
      if (count >= TAPS) { count = 0; if (!busy) toggle(); return true; }
      if (count >= HINT_FROM && !busy) say(`再點 ${TAPS - count} 下，${worn ? '換回原本的衣服' : 'Luna 換運動裝'}`);
      return count > 1;
    },
    /** She has just come: in what she wore last time. */
    async arrive() {
      shape?.restore(); shape = null; busy = null; count = 0; worn = null; plain = null;
      const saved = read(); return saved ? change(saved, true) : false;
    }, // a new model is in its own picture (issue 1107: changed where she is)
    /** Her pictures were read again after a lost 3D (scene.js refreshCoachTextures): those are the plain ones. */
    async refreshed() {
      const saved = worn || read();
      shape?.restore(); shape = null; worn = null; plain = null;
      return saved ? change(saved, true) : false;
    },
  };
}
