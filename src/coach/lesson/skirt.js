import * as THREE from 'three';

// 裙子 (ChengYeh, 2027-01-01, on 大肥魚 in a dance: 「裙子底下白白的裙邊…腳在動的時候就不見了」, 「裙子就是在腿的外面啊」, 「腿跟腰，然後腰跟裙子，然後裙子跟裙邊，這些關係」).
// Each part is joined to the next and both sides of a joint fit in every pose: leg and waist, waist and skirt, skirt and lace. Held by the thighs, the
// skirt's front went wherever a thigh turned: in a turn on planted feet a hundred degrees round, and the front with its lace folded in behind itself.
// So the whole ring is joined to the waist: PANELS strips round it, each from the waist to the hem in two halves, that swing in and out and never round.
// A strip hangs (gravity, when her hips tip), lies on the legs and the floor where they are in its way, and takes its neighbours with it (cloth does not
// stand up in one place alone). Tipped far over, the whole ring turns to hang the other way, round the legs still. Everything of the skirt (cloth, apron, lace) at one place round her goes with the same strips, whichever piece of the
// model it is, so they move as one. Which coach wears one: whose model has bones named Skirt… (docs/DANCE.md 「裙子」). Once per model, at rest; hangSkirt() after each pose.
export const PANELS = 24;
const GAP = .02, WIDE = .035; // m: how far the cloth keeps from the leg; how far to each side of its middle a strip meets it
const SLOPE = .17; // radians: the most one strip stands higher than the next
const MOST = 2.1, FADE = .05; // the farthest a strip swings (a knee on her chest); m: how gently it leaves a leg that is out from under it
const HELD = .22, FOLD = [.4, .62]; // of the skirt's length: from the waist down to here it goes over from the hips to the strip; and here from the strip's upper half to its lower
const HANGS = .85, DROOPS = .6; // how much of her hips' tip the ring hangs out of; how much of the way down the lower half falls from an upper half that is pushed up
const FREE = .5; // radians: as far as it hangs anyway; farther only as her thighs do (head down, a skirt does not fall over her back: the seat holds it)
const V = (...a) => new THREE.Vector3(...a), step = THREE.MathUtils.smoothstep;

/** Every point of the skirt: what the Skirt bones hold, and all that is joined to it. By mesh: [point, x, y, z (from her hips, standing)]. */
function pointsOf(model, hips) {
  const found = new Map(), v = V();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return; const { position, skinIndex, skinWeight } = mesh.geometry.attributes, index = mesh.geometry.index, n = position.count, own = mesh.skeleton.bones.map((b) => /^Skirt/.test(b.name));
    if (!own.some(Boolean)) return; const up = Int32Array.from({ length: n }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { up[top(a)] = top(b); }, same = new Map();
    for (let i = 0; i < n; i++) { const k = `${position.getX(i).toFixed(5)},${position.getY(i).toFixed(5)},${position.getZ(i).toFixed(5)}`, o = same.get(k); if (o === undefined) same.set(k, i); else join(i, o); }
    for (let f = 0, c = index ? index.count : n; f < c; f += 3) { const [a, b, d] = [0, 1, 2].map((k) => (index ? index.getX(f + k) : f + k)); join(a, b); join(b, d); }
    const skirt = new Set(); for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) if (skinWeight.getComponent(i, s) > .01 && own[skinIndex.getComponent(i, s)]) { skirt.add(top(i)); break; }
    if (!skirt.size) return; const list = []; for (let i = 0; i < n; i++) if (skirt.has(top(i))) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); hips.worldToLocal(v); list.push([i, v.x, v.y, v.z]); } found.set(mesh, list);
  });
  return found;
}
/** How thick each leg is, in the hips' measure: the thigh, the knee, the ankle. */
function thickness(model, legs) {
  const out = [0, 0, 0], v = V(), size = V(), long = [], ends = legs.map((l) => [l.upLeg, l.leg, l.foot].map((b) => b.getWorldPosition(V()))), scale = legs[0].upLeg.parent.getWorldScale(size).x;
  model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const { position, skinIndex, skinWeight } = mesh.geometry.attributes, names = mesh.skeleton.bones;
    for (let i = 0; i < position.count; i++) { let most = 0; for (let s = 1; s < 4; s++) if (skinWeight.getComponent(i, s) > skinWeight.getComponent(i, most)) most = s; const bone = names[skinIndex.getComponent(i, most)], side = legs.findIndex((l) => bone === l.upLeg || bone === l.leg); if (side < 0) continue;
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); const [hip, knee, ankle] = ends[side], part = v.y > (hip.y + knee.y) / 2 ? 0 : v.y > (knee.y + ankle.y) / 2 ? 1 : 2, [a, b] = part === 0 ? [hip, knee] : part === 1 && v.y > knee.y ? [hip, knee] : [knee, ankle], t = THREE.MathUtils.clamp((v.y - a.y) / (b.y - a.y), 0, 1), far = Math.hypot(v.x - a.x - (b.x - a.x) * t, v.z - a.z - (b.z - a.z) * t); (long[part] ??= []).push(far); } });
  return out.map((_, p) => { const l = (long[p] || [.05]).sort((a, b) => a - b); return l[Math.floor(l.length * .95)] / scale; });
}

/** Hangs the coach's skirt on strips of its own, if she wears one. legs: [{ upLeg, leg, foot, toe }]. */
export function makeSkirt(model, hips, legs) {
  model.updateMatrixWorld(true); const pieces = pointsOf(model, hips); if (!pieces.size || [...pieces.keys()].some((m) => m.geometry.userData.skirt)) return;
  let high = -Infinity, low = Infinity; for (const list of pieces.values()) for (const [, , y] of list) { high = Math.max(high, y); low = Math.min(low, y); }
  const unit = 1 / hips.getWorldScale(V()).x, tall = high - low, turn = 2 * Math.PI / PANELS, around = (x, z) => (Math.atan2(x, z) / turn + PANELS) % PANELS;
  // The outline at the waist and at the hem, strip by strip.
  const waist = new Float32Array(PANELS), hem = new Float32Array(PANELS);
  for (const list of pieces.values()) for (const [, x, y, z] of list) { const k = Math.round(around(x, z)) % PANELS, r = Math.hypot(x, z); if (y > high - tall * .1) waist[k] = Math.max(waist[k], r); if (y < low + tall * .25) hem[k] = Math.max(hem[k], r); }
  for (const line of [waist, hem]) { const known = [...line]; for (let k = 0; k < PANELS; k++) if (!known[k]) { let a = 1; while (a < PANELS && !known[(k + a) % PANELS]) a++; let b = 1; while (b < PANELS && !known[(k - b + PANELS) % PANELS]) b++; line[k] = (known[(k + a) % PANELS] * b + known[(k - b + PANELS) % PANELS] * a) / (a + b); } }
  const thick = thickness(model, legs), strips = Array.from({ length: PANELS }, (_, k) => {
    const bone = new THREE.Bone(), a = k * turn, top = high - tall * .05; bone.name = `Skirt${k}Strip`; bone.position.set(Math.sin(a) * waist[k], top, Math.cos(a) * waist[k]);
    const lower = new THREE.Bone(), far = Math.hypot(hem[k] - waist[k], top - low) / 2, out = Math.atan2(hem[k] - waist[k], top - low); lower.name = `Skirt${k}Hem`; lower.position.set(Math.sin(a) * Math.sin(out) * far, -Math.cos(out) * far, Math.cos(a) * Math.sin(out) * far); bone.add(lower);
    bone.userData.strip = { way: a, rest: Math.atan2(hem[k] - waist[k], top - low), half: far, thick, unit, legs: legs.map((l) => [l.upLeg, l.leg, l.foot, l.toe].map((b) => b.name)) };
    hips.add(bone); bone.updateMatrixWorld(true); return bone;
  }), hems = strips.map((b) => b.children[0]), made = [...strips, ...hems];
  const rebuilt = new Map(), shift = new THREE.Matrix4();
  for (const [mesh, list] of pieces) {
    let skeleton = rebuilt.get(mesh.skeleton), from = mesh.skeleton.bones.length;
    if (!skeleton) { const at = mesh.skeleton.bones.indexOf(hips), inverses = mesh.skeleton.boneInverses.map((m) => m.clone()); skeleton = new THREE.Skeleton([...mesh.skeleton.bones, ...made], [...inverses, ...made.map((b) => { V0.copy(b.position); if (b.parent !== hips) V0.add(b.parent.position); return shift.makeTranslation(-V0.x, -V0.y, -V0.z).clone().multiply(inverses[at]); })]); rebuilt.set(mesh.skeleton, skeleton); }
    const pelvis = skeleton.bones.indexOf(hips), { skinIndex, skinWeight } = mesh.geometry.attributes; mesh.bind(skeleton, mesh.bindMatrix);
    for (const [i, x, y, z] of list) {
      const at = around(x, z), k = Math.floor(at), part = at - k, edge = (waist[k % PANELS] + (hem[k % PANELS] - waist[k % PANELS]) * (high - y) / tall) || 1;
      // The underside of a closed skirt goes in to the middle, where it stays with her hips.
      const held = step(high - y, tall * .04, tall * HELD) * step(Math.hypot(x, z) / edge, .15, .6), lower = step(high - y, tall * FOLD[0], tall * FOLD[1]), next = (k + 1) % PANELS;
      const want = [[pelvis, 1 - held], [from + k % PANELS, held * (1 - part) * (1 - lower)], [from + next, held * part * (1 - lower)], [from + PANELS + k % PANELS, held * (1 - part) * lower], [from + PANELS + next, held * part * lower]].sort((a, b) => b[1] - a[1]).slice(0, 4), all = want.reduce((n, [, w]) => n + w, 0);
      want.forEach(([b, w], s) => { skinIndex.setComponent(i, s, b); skinWeight.setComponent(i, s, w / all); });
    }
    skinIndex.needsUpdate = skinWeight.needsUpdate = true; mesh.geometry.userData.skirt = true;
  }
  skirts.set(model, null); hangSkirt(model);
}

const skirts = new WeakMap(), M = new THREE.Matrix4(), V0 = V(), D = V(), R = V(), T = V(), thighs = V(), q = new THREE.Quaternion(), ring = new THREE.Quaternion(), axis = V(), swings = new Float32Array(PANELS), upper = new Float32Array(PANELS), lower = new Float32Array(PANELS);
/** The strips of a model (her double in a show is a copy: found by their names) and the legs they hang over. */
function stripsOf(model) {
  let skirt = skirts.get(model); if (skirt !== undefined && skirt !== null) return skirt;
  const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] ??= o; }); const strips = Array.from({ length: PANELS }, (_, k) => bones[`Skirt${k}Strip`]);
  skirt = strips.every((b) => b?.userData.strip) ? { strips, hems: strips.map((_, k) => bones[`Skirt${k}Hem`]), hips: strips[0].parent, tail: bones.WhaleTail, legs: strips[0].userData.strip.legs.map((l) => l.map((n) => bones[n])), points: [] } : false; skirts.set(model, skirt); return skirt;
}
/** No strip more than SLOPE lower than the next. */
function tented(from, to) { for (let k = 0; k < PANELS; k++) { let s = -Infinity; for (let d = -PANELS / 2; d < PANELS / 2; d++) s = Math.max(s, from[(k + d + PANELS) % PANELS] - SLOPE * Math.abs(d)); to[k] = s; } }
/** Each strip where it hangs, outside her legs as they are now. */
export function hangSkirt(model) {
  const skirt = stripsOf(model); if (!skirt) return; const { strips, hems, hips, legs, points } = skirt, { thick, unit } = strips[0].userData.strip, [thigh, knee, ankle] = thick, gap = GAP * unit; let n = 0;
  // Her legs as a row of balls, in the hips' frame.
  const ball = (a, b, t, r) => { const p = points[n] ??= V(); n++; p.lerpVectors(a, b, t); p.r = r + gap; };
  for (const [upLeg, leg, foot, toe] of legs) {
    for (const b of [upLeg, leg, foot, toe]) b.updateMatrix(); const at = [V().setFromMatrixPosition(upLeg.matrix)]; M.copy(upLeg.matrix); for (const b of [leg, foot, toe]) { M.multiply(b.matrix); at.push(V().setFromMatrixPosition(M)); }
    for (let i = 1; i <= 6; i++) ball(at[0], at[1], i / 6, thigh + (knee - thigh) * i / 6); for (let i = 1; i <= 6; i++) ball(at[1], at[2], i / 6, knee + (ankle - knee) * i / 6); ball(at[2], at[3], .5, ankle); ball(at[2], at[3], 1.2, ankle * .7);
  }
  const ground = n; for (const [upLeg] of legs) for (const low of [0, 1]) { V0.set(upLeg.position.x * .8, upLeg.position.y - low * thigh, upLeg.position.z - .35 * thigh); ball(V0, V0, 0, thigh * 1.1); } // her seat
  // Which way is down, and where the floor is (under the lowest of her legs), in the same frame.
  hips.updateWorldMatrix(true, false); const e = hips.matrixWorld.elements, size = Math.hypot(e[1], e[5], e[9]), up = [e[1] / size, e[5] / size, e[9] / size], height = (x, y, z) => x * up[0] + y * up[1] + z * up[2]; let floor = Infinity; for (let i = 0; i < ground; i++) floor = Math.min(floor, height(points[i].x, points[i].y, points[i].z) - points[i].r + gap);
  // The ring as a whole: from the hips' own down toward the real one.
  thighs.set(0, 0, 0); for (const [upLeg, leg] of legs) thighs.add(V0.copy(leg.position).applyMatrix4(upLeg.matrix).sub(upLeg.position).normalize()); const tipped = Math.acos(THREE.MathUtils.clamp(up[1], -1, 1)), by = Math.min(HANGS * tipped, Math.max(FREE, Math.acos(THREE.MathUtils.clamp(-thighs.y / Math.max(1e-6, thighs.length()), -1, 1))));
  axis.set(up[2], 0, -up[0]); if (axis.lengthSq() < 1e-10) ring.identity(); else ring.setFromAxisAngle(axis.normalize(), by); // turns (0, -1, 0) toward the way down
  D.set(0, -1, 0).applyQuaternion(ring); const below = -height(D.x, D.y, D.z);
  /** How far out from the ring's own down a piece so long stands that hangs from `at`, out along R (T across), if it would stand at `start`. */
  const stands = (at, long, start) => {
    let a = start; const out = -height(R.x, R.y, R.z), share = Math.hypot(out, below), room = height(at.x, at.y, at.z) - floor - gap / 2;
    if (room < long * share) { const way = Math.atan2(out, below), off = Math.acos(THREE.MathUtils.clamp(room / (long * share), -1, 1)); if (Math.abs(a - way) < off) a = way + off; }
    for (let i = 0; i < n; i++) {
      const p = points[i], x = p.x - at.x, y = p.y - at.y, z = p.z - at.z, aside = Math.max(0, Math.abs(x * T.x + y * T.y + z * T.z) - WIDE * unit); if (aside >= p.r) continue;
      const o = x * R.x + y * R.y + z * R.z, d = x * D.x + y * D.y + z * D.z, r2 = p.r * p.r - aside * aside, far = Math.max(1e-6, Math.hypot(o, d)), r = Math.sqrt(r2), angle = Math.atan2(o, d); if (Math.abs(angle) > 2.6 || far - r >= long) continue;
      const touch = Math.sqrt(Math.max(0, far * far - r2)), lift = angle + (touch <= long ? Math.asin(Math.min(1, r / far)) : Math.acos(THREE.MathUtils.clamp((long * long + far * far - r2) / (2 * long * far), -1, 1)));
      if (lift > a) a += (lift - a) * step(long + r - far, 0, FADE * unit);
    }
    return a;
  };
  const faces = (way) => { R.set(Math.sin(way), 0, Math.cos(way)).applyQuaternion(ring); T.crossVectors(D, R); };
  strips.forEach((strip, k) => { const { way, rest, half } = strip.userData.strip; faces(way); swings[k] = Math.min(MOST, stands(strip.position, half, rest) - rest); });
  tented(swings, upper);
  strips.forEach((strip, k) => { const { way, rest, half } = strip.userData.strip, a = rest + upper[k]; faces(way); V0.copy(strip.position).addScaledVector(D, Math.cos(a) * half).addScaledVector(R, Math.sin(a) * half); swings[k] = Math.min(MOST, stands(V0, half, a - Math.max(0, upper[k]) * DROOPS) - rest); });
  tented(swings, lower);
  strips.forEach((strip, k) => { const { way } = strip.userData.strip; axis.set(-Math.cos(way), 0, Math.sin(way)); strip.quaternion.copy(ring).multiply(q.setFromAxisAngle(axis, upper[k])); hems[k].quaternion.copy(q.setFromAxisAngle(axis, lower[k] - upper[k])); strip.updateMatrixWorld(true); });
  // The whale tail emerges below the bow. Follow the back panel at the
  // pelvis, keeping the root in place and the arc and both flukes together.
  if (skirt.tail) {
    skirt.tail.quaternion.copy(strips[PANELS / 2].quaternion);
    skirt.tail.updateMatrixWorld(true);
  }
}
