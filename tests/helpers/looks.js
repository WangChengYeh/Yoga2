import * as THREE from 'three';
import { bodyThrough } from './body-through.js';
import { loadCharacter } from './character.js';
import { skirtOn } from './skirt-check.js';
import { createShowRig, captureRest } from '../../src/coach/show/show-rig.js';
import { followHalves, prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';
import { danceAt } from '../../src/coach/roam/dance/choreo.js';
import { songDanceAt } from '../../src/show-kit/dance-party.js';

// 外型 (docs/RULES.md 「基本檢查」): the one measure of how a coach looks in a pose, whichever mode the pose is of. Each mode says which poses (`keyPoses` of a song or a
// show, `checkAt` of a lesson); this puts the coach in them and measures. looksOf(path) → { lesson(lesson), song(song), show(show) }: each [{ name, t, head, skirt }]:
//   head: how deep (cm) an arm lies in the head; skirt: what skirt-check.js measures, null for a coach who wears none.
/** Canvas pictures of a show (words on a screen, sand) are not what is looked at here: a canvas that draws nothing. */
export const page = () => { const on = { measureText: () => ({ width: 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), createPattern: () => null };
  const ctx = new Proxy(on, { get: (o, k) => o[k] ?? (() => {}), set: () => true }); return { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => ctx, addEventListener() {} }), documentElement: { dataset: {}, lang: 'zh-Hant' } }; };
export async function looksOf(path) {
  const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
  const rest = captureRest(model), pose = prepareStandingCoach(model); pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0)); const through = bodyThrough(model), skirt = skirtOn(model, { pose });
  const look = (name, t) => { world.updateMatrixWorld(true); return { name, t, head: through.head(), skirt: skirt?.measure() ?? null }; }, danced = (d) => { stage.rotation.y = d.yaw; world.updateMatrixWorld(true); pose(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance: d }); };
  const home = () => { stage.position.set(0, 0, 0); stage.rotation.set(0, 0, 0); };
  return {
    skirted: Boolean(skirt), lesson: (l) => l.checkAt.map((t) => { home(); world.updateMatrixWorld(true); pose(t, l.id, coachMotionAt(l.id, t)); return look(l.id, t); }),
    song: (s, who) => s.keyPoses.map(([name, t]) => { home(); danced(songDanceAt(s, t, who).d); return look(name, t); }),
    dance: (style, seconds, times, who) => times.map((t) => { home(); danced(danceAt(style, seconds, t, who)); return look(style, t); }),
    async show(show) {
      if (show.play) { const all = []; for (const act of Object.keys(show.play.acts)) all.push(...(await this.show(show.actAsShow(act))).map((r) => ({ ...r, name: `${act} ${r.name}` }))); return all; }
      const had = globalThis.document; globalThis.document ??= page(); home(); const rig = createShowRig({ model, stage, rest }); rig.begin(); const out = [];
      try { const player = await show.build({ THREE, rig }); for (const [name, t] of show.keyPoses) { player.frame(t, .5); world.updateMatrixWorld(true); followHalves(model); out.push(look(name, t)); } player.dispose(); } finally { rig.end(); if (!had) delete globalThis.document; home(); }
      return out;
    },
  };
}
/** Where a thing that a show's coach holds is (the object of that name), and the coach's head, at each of the times. */
export async function heldIn(path, show, name, times) {
  const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
  const rest = captureRest(model); prepareStandingCoach(model); const had = globalThis.document; globalThis.document ??= page(); const rig = createShowRig({ model, stage, rest }); rig.begin();
  try { const player = await show.build({ THREE, rig }), thing = world.getObjectByName(name), out = times.map((t) => { player.frame(t, .5); world.updateMatrixWorld(true); return { thing: thing.getWorldPosition(new THREE.Vector3()), head: rig.where('Head', new THREE.Vector3()) }; }); player.dispose(); return out; } finally { rig.end(); if (!had) delete globalThis.document; }
}
