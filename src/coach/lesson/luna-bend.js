import * as THREE from 'three';
import { LUNA_BEND } from './luna-bend-data.js?v=0.20.140';

// Luna's legs as they bend (issue 2949). Her model is the shape she stands in; bent, her seat, her knees and the inside of her thighs have shapes of
// their own, made by ChatGPT (tools/coach-glb/body-lab/c5: standing.mjs and c5.mjs, packed by scripts/luna-bend.mjs). This is the same working as
// there, in the App: how far her legs bend and open says how much of each. In 樹式, 深蹲 and 嬰兒式, where skin lies on skin, there is more, by the lesson.
// The points themselves are moved, a few thousand of them, and not morph targets: the tree alone would have needed 22 (issue 2940, a phone's memory).
const DEG = 180 / Math.PI, SIDES = ['Left', 'Right'], SQUAT = new Set(['y1-squat', 'y1-power-squat', 'y1-squat-strength']);
/** The knee's degrees at which skin lies on skin in full; it begins this many before. */
const MEETS = { 'y1-squat': 110, 'y1-child': 159, 'y1-tree': 163 }, BEFORE = 40, TREE_FROM = 70;
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

let kept = null;
function data() {
  if (kept) return kept;
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer, points = (t) => new Uint16Array(bytes(t)), floats = (t) => new Float32Array(bytes(t)), mm = (t) => Float32Array.from(new Int16Array(bytes(t)), (n) => n / LUNA_BEND.unit / 1000);
  const whole = (o) => ({ at: points(o.at), to: floats(o.to) }), sides = (o, one) => SIDES.map((s) => one(o[s]));
  return kept = { position: whole(LUNA_BEND.position), normal: whole(LUNA_BEND.normal), bent: whole(LUNA_BEND.bent),
    contact: Object.fromEntries(Object.entries(LUNA_BEND.contact).map(([id, o]) => [id, sides(o, (c) => ({ at: points(c.at), by: mm(c.by) }))])),
    tree: sides(LUNA_BEND.tree, (t) => ({ at: points(t.at), degrees: t.degrees, by: t.by.map(mm) })) };
}

/** The mesh these shapes were made for, by the points they move: any other coach, an older Luna or a changed body has none. */
const POINTS = 18606, PRINT = '69967b9a';
export function print(position) { let h = 0x811c9dc5; const words = new Uint32Array(position.array.buffer, position.array.byteOffset, position.array.length); for (const i of data().position.at) for (let c = 0; c < 3; c++) h = Math.imul(h ^ words[i * 3 + c], 0x01000193); return (h >>> 0).toString(16); }
function bodyOf(model) {
  let body = null; model.traverse((o) => { if (!body && o.isSkinnedMesh && [o.material].flat()[0]?.name === 'Body') body = o; });
  const p = body?.geometry.attributes.position; if (!p || p.count !== POINTS || p.itemSize !== 3 || p.isInterleavedBufferAttribute || !(p.array instanceof Float32Array)) return null;
  return body.geometry.userData.lunaBend || print(p) === PRINT ? body : null;
}

/** What is needed of the mesh as loaded, once; a copy of her geometry (show-kit/twin.js) carries it along. */
function measured(geometry) {
  if (geometry.userData.lunaBend) return geometry.userData.lunaBend;
  const { position, normal, bent, contact, tree } = data(), P = geometry.attributes.position.array, N = geometry.attributes.normal.array;
  const own = (at, a) => { const o = new Float32Array(at.length * 3); at.forEach((i, k) => { for (let c = 0; c < 3; c++) o[k * 3 + c] = a[i * 3 + c]; }); return o; };
  // base: her points before any of the shapes, which were made on it; stands: from there to the shape she stands in, her model's own
  const p = P.slice(), n = N.slice(); put(p, position.at, position.to); put(n, normal.at, normal.to);
  const less = (a, b) => a.map((v, i) => v - b[i]), stands = { position: less(own(position.at, P), position.to), normal: less(own(normal.at, N), normal.to) };
  const every = (lists) => Uint16Array.from(new Set(lists.flatMap((l) => [...l]))).sort(), at = every([position.at, bent.at, ...Object.values(contact).flat().map((c) => c.at), ...tree.map((t) => t.at)]), turned = every([normal.at, bent.at]);
  const base = { position: { at, to: own(at, p) }, normal: { at: turned, to: own(turned, n) } };
  const size = bent.at.length, seat = new Float32Array(size), cap = new Float32Array(size), open = new Float32Array(size), side = new Uint8Array(size), move = new Float32Array(size * 6);
  for (let k = 0; k < size; k++) {
    const i = bent.at[k] * 3, [x, y, z] = bent.to.subarray(k * 6, k * 6 + 3), width = smooth((y - .48) / .1);
    seat[k] = smooth((-.043 - z) / .052) * smooth((y - .62) / .1) * smooth((.955 - y) / .084);
    cap[k] = smooth((y - .38) / .05) * smooth((.61 - y) / .07) * smooth((z + .06) / .055);
    open[k] = Math.max(smooth((Math.abs(x) - .04) / .05) * smooth((y - .54) / .12) * smooth((.945 - y) / .09), smooth((y - .395) / .06) * smooth((.816 - y) / .1) * smooth((.085 - Math.abs(x)) / .05));
    side[k] = x < 0 ? 1 : 0; for (let c = 0; c < 3; c++) { move[k * 6 + c] = (bent.to[k * 6 + c] - p[i + c]) * (c ? 1 : width); move[k * 6 + 3 + c] = bent.to[k * 6 + 3 + c] - n[i + c]; }
  }
  return geometry.userData.lunaBend = { base, stands, seat, cap, open, side, move };
}

function put(array, at, values) { for (let k = 0, j = 0; k < at.length; k++) { const i = at[k] * 3; array[i] = values[j++]; array[i + 1] = values[j++]; array[i + 2] = values[j++]; } }
function add(array, at, by, gain) { if (!gain) return; for (let k = 0, j = 0; k < at.length; k++) { const i = at[k] * 3; array[i] += by[j++] * gain; array[i + 1] += by[j++] * gain; array[i + 2] += by[j++] * gain; } }

const bodies = new WeakMap(), down = new THREE.Vector3(), turned = new THREE.Quaternion();
function partsOf(model) {
  if (bodies.has(model)) return bodies.get(model);
  const body = bodyOf(model), bones = {}; if (body) model.traverse((o) => { if (o.isBone) bones[o.name] ??= o; });
  const legs = SIDES.map((s) => ({ thigh: bones[`${s}UpLeg`], shin: bones[`${s}Leg`], foot: bones[`${s}Foot`], way: new THREE.Vector3(), low: new THREE.Vector3(), bend: 0, cap: 0 }));
  const parts = body && bones.Spine && legs.every((l) => l.thigh && l.shin && l.foot) ? { body, bones, legs, last: '' } : null;
  if (parts) measured(body.geometry); bodies.set(model, parts); return parts;
}

/** Her skin for the pose her bones stand in. lesson: its id; none in a show. bare: her points are the plain ones just now (withLunaBend). */
export function bendSkin(model, lesson = '', bare = false) {
  const parts = partsOf(model); if (!parts) return;
  const { legs, body, bones } = parts, { base, stands, seat, cap, open, side, move } = measured(body.geometry), { position, normal, bent, contact, tree } = data();
  // all in the frame of the pelvis, which both thighs and the spine hang from
  down.copy(bones.Spine.position).negate(); let lift = 0;
  for (const l of legs) {
    l.way.copy(l.shin.position).applyQuaternion(l.thigh.quaternion); l.low.copy(l.foot.position).applyQuaternion(turned.copy(l.thigh.quaternion).multiply(l.shin.quaternion));
    lift = Math.max(lift, l.way.angleTo(down) * DEG); l.bend = l.way.angleTo(l.low) * DEG; l.cap = smooth((l.bend - 25) / 34) * (1 - smooth((l.bend - 89) / 19));
  }
  const sits = smooth((lift - 20) / 62), wide = smooth((legs[0].way.angleTo(legs[1].way) * DEG - 45) / 16), stood = (1 - wide) * (1 - smooth((Math.max(legs[0].bend, legs[1].bend, lift) - 16) / 32));
  const id = SQUAT.has(lesson) ? 'y1-squat' : lesson, meets = legs.map((l) => (contact[id] ? smooth((l.bend - MEETS[id] + BEFORE) / BEFORE) : 0)), folds = legs.map((l) => (id === 'y1-tree' && l.bend > TREE_FROM ? l.bend : 0));
  const now = [sits, wide, stood, legs[0].cap, legs[1].cap, contact[id] ? id : '', ...meets, ...folds].join(), same = now === parts.last; if (same && !bare) return; parts.last = now;
  const P = body.geometry.attributes.position, N = body.geometry.attributes.normal, p = P.array, n = N.array;
  put(p, base.position.at, base.position.to); put(n, base.normal.at, base.normal.to);
  if (sits || wide || legs[0].cap || legs[1].cap) for (let k = 0; k < bent.at.length; k++) {
    const much = Math.max(seat[k] * sits, cap[k] * legs[side[k]].cap, open[k] * wide); if (!much) continue; const i = bent.at[k] * 3, j = k * 6; // the most of the three, never their sum
    for (let c = 0; c < 3; c++) { p[i + c] += much * move[j + c]; n[i + c] += much * move[j + 3 + c]; }
  }
  legs.forEach((l, s) => {
    if (meets[s]) add(p, contact[id][s].at, contact[id][s].by, meets[s]);
    if (folds[s]) { const t = tree[s], angle = Math.min(l.bend, t.degrees.at(-1)), k = t.degrees.findIndex((d) => d >= angle), low = k ? t.degrees[k - 1] : TREE_FROM, share = (angle - low) / (t.degrees[k] - low); if (k) add(p, t.at, t.by[k - 1], 1 - share); add(p, t.at, t.by[k], share); }
  });
  add(p, position.at, stands.position, stood); add(n, normal.at, stands.normal, stood);
  if (!same) P.needsUpdate = N.needsUpdate = true; // she holds still: nothing goes to the graphics card
}

/** 三角式: how far her lower arm goes out, radians. standing.mjs has .09: it held the hand 1.5 cm off the shin, which is to be under 1.2 (tests/pose-knowledge.test.js); at .06 it is on the shin, no point of it in the leg. */
const TRIANGLE = .06, ARMS = new Set(['y1-fold', 'y1-triangle', 'y1-cobra']);
const ease = smooth, axis = new THREE.Vector3(), all = new THREE.Quaternion(), own = new THREE.Quaternion();
/** Her arms where her new legs are: off the shin in 前彎 and 三角式, the elbows low in 眼鏡蛇式. Laid on the pose last. */
function bendArms(model, bones, lesson, motion) {
  if (!ARMS.has(lesson) || motion?.dance) return;
  const at = (o) => model.worldToLocal(o.getWorldPosition(new THREE.Vector3())), about = (o, x, y, z, by) => {
    model.getWorldQuaternion(all); o.parent.getWorldQuaternion(own).invert().multiply(all); o.quaternion.premultiply(all.setFromAxisAngle(axis.set(x, y, z).applyQuaternion(own), by)); o.updateMatrixWorld(true); };
  for (const side of ['Right', 'Left']) {
    const upper = bones[`${side}Arm`], lower = bones[`${side}ForeArm`], wrist = bones[`${side}Hand`], shoulder = at(upper), elbow = at(lower), hand = at(wrist), hip = at(bones[`${side}UpLeg`]);
    if (lesson === 'y1-fold') about(lower, 1, 0, 0, -.156 * (ease((hip.y + .15 - hand.y) / .19) * ease((hand.y - hip.y + .59) / .16) + .38 * ease((hip.y - hand.y - .46) / .12)));
    else if (lesson === 'y1-triangle') about(upper, 1, 0, 0, -TRIANGLE * ease((hip.y + .11 - hand.y) / .16) * ease((hand.y - hip.y + .33) / .16));
    else {
      const across = elbow.clone().sub(shoulder).normalize().cross(new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0)).normalize(); about(upper, across.x, across.y, across.z, .28 * ease((.33 - shoulder.y) / .105));
      const now = at(lower), before = at(wrist).sub(now).normalize(), to = hand.sub(now).normalize(), round = before.clone().cross(to); if (round.lengthSq() > 1e-10) { round.normalize(); about(lower, round.x, round.y, round.z, before.angleTo(to) * .72); }
    }
  }
}

/** prepare() makes her pose function (rig.js). Hers with these shapes; any other coach's as it is. */
export function withLunaBend(model, prepare) {
  const parts = partsOf(model); if (!parts) return prepare();
  const { base } = measured(parts.body.geometry), { bent } = data(), g = parts.body.geometry, p = g.attributes.position.array, n = g.attributes.normal.array;
  const plain = () => { put(p, base.position.at, base.position.to); put(n, base.normal.at, base.normal.to); };
  for (const a of [g.attributes.position, g.attributes.normal]) a.setUsage(THREE.DynamicDrawUsage);
  // what rig.js works out once (the skin at the hips, the knees' weights, her size) was measured by ChatGPT on the bent surface
  plain(); for (let k = 0; k < bent.at.length; k++) if (bent.to[k * 6 + 1] < .97) p.set(bent.to.subarray(k * 6, k * 6 + 3), bent.at[k] * 3);
  let pose; try { pose = prepare(); } finally { plain(); parts.last = ''; bendSkin(model); }
  const bending = (time, lesson = 'reach', motion = null) => {
    plain(); // rig.js reads her skin as it poses her: without the shapes of the frame before
    pose(time, lesson, motion); model.updateMatrixWorld(true); bendSkin(model, lesson, true); bendArms(model, parts.bones, lesson, motion);
  };
  return Object.assign(bending, pose);
}
/** The same arms for her frame (watch/luna-frame.js), which has her bones and not her skin. */
export function lunaArms(root) { const bones = {}; root.traverse((o) => { if (o.isBone) bones[o.name] ??= o; }); return (lesson, motion) => { root.updateMatrixWorld(true); bendArms(root, bones, lesson, motion); }; }
