// 教練層・表演: a walk aside in the middle of a show (issue 1298, the person: 「點位置就是移動」; 2026-12-20 「The show stops
// and she walks over (the show continues after she arrives)」). The show stands still (flow/show-walk.js holds the one
// pause); she walks to the floor the person tapped, stands there a moment and walks back to where the show left her, so the
// show goes on from that spot with nothing jumping (its keys say where she is: it cannot go on from another place).
// Her steps are the shows' own (show-kit/perform.js): one way of walking everywhere. Where she may go is the physical world
// only: a floor under the finger about as high as she stands, no wall or thing between, stopping short of it.
import { performer } from '../../show-kit/perform.js?v=0.19.156';
import { POSES } from '../../show-kit/poses.js?v=0.19.156';
import { fillKeys, at } from '../../show-kit/story.js?v=0.19.156';

export const WALK = Object.freeze({ speed: 1.1, turn: .5, look: 1.2, clear: .35, step: .35, least: .4 });
const UP = .7; // a face this upright is a floor
export const MOST_STEP = .5; // s: the most her walk moves on in one frame (a page drawing 2 frames a second still walks at her pace)

/** The keys of the walk: turn to it, walk there, stand, turn back, walk back, turn as she stood. x, z, face in the show's own metres and degrees. */
export function asideKeys(from, to, { speed, turn, look } = WALK) {
  const d = Math.hypot(to.x - from.x, to.z - from.z), go = Math.atan2(to.x - from.x, to.z - from.z) * 180 / Math.PI, walk = d / speed;
  let t = 0; const k = [at(t, 'stand', { x: from.x, z: from.z, face: from.face, on: from.on })];
  for (const [dt, where] of [[turn, { face: go }], [walk, { x: to.x, z: to.z, on: to.on }], [look, {}], [turn, { face: go + 180 }], [walk, { x: from.x, z: from.z, on: from.on }], [turn, { face: from.face }]]) k.push(at(t += dt, 'stand', where));
  return fillKeys(k);
}

/**
 * Where a tap reaches: the floor under the finger and how far toward it she can go.
 * hits: the meshes the finger's line meets, nearest first ({ point, normal (world) }); path(from, to): the distance to the first thing
 * between (Infinity: none). from, the floor point: in the same metres. → { x, z, on } or null.
 */
export function reach(from, hits, path, { clear, step, least } = WALK) {
  const floor = hits[0];
  if (!floor || floor.normal.y < UP || Math.abs(floor.point.y - from.on) > step) return null; // a wall, a thing, another floor: not hers to walk on
  const to = { x: floor.point.x, z: floor.point.z }, d = Math.hypot(to.x - from.x, to.z - from.z);
  const go = Math.min(d, path(from, to) - clear);
  if (go < least) return null;
  return { x: from.x + (to.x - from.x) * go / d, z: from.z + (to.z - from.z) * go / d, on: floor.point.y };
}

/** The walk itself on her rig: frame() each frame after the show's own; hold(true) while something else pauses everything. */
export function createWalkAside({ THREE, rig, from, to, now = () => performance.now() }) {
  const keys = asideKeys(from, to), on = performer({ THREE, rig, POSE: POSES }), moves = on.moves({ KEYS: keys, PARTS: [{ from: 0, camera: { at: [0, 1.5, 4.6], eyes: true } }] });
  const lasts = keys.at(-1).t;
  // Her walk's own clock: each frame moves it on by the time since the last, but never more than MOST_STEP. A page that stood
  // still for seconds (a slow phone, the software-drawn full test: one frame took 5 s) would otherwise have found her whole
  // walk over at its first frame: it ended before she moved, the pause let go and the show ran on (issue 1298, 0.19.150 run).
  let walked = 0, last = null, held = false, done = false, resolve;
  const finished = new Promise(r => { resolve = r; });
  const t = () => { const n = now(); if (!held && last != null) walked += Math.min(MOST_STEP, Math.max(0, n - last) / 1000); last = n; return Math.min(lasts, walked); };
  const end = () => { if (done) return; done = true; on.dispose(); resolve(); };
  return {
    keys, done: finished,
    get over() { return done; },
    /** → her look from her eyes this frame ({ camera }), or null when the walk is over. */
    frame(aspect = 1) { if (done) return null; const s = t(), f = moves(s, aspect); if (s >= lasts && !held) end(); return f; },
    hold(on) { if (done) return; t(); held = Boolean(on); },
    cancel: end,
  };
}
