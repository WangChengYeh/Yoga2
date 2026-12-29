import * as THREE from 'three';

// 彎起來的皮膚 (ChengYeh, 2026-12-29 「整個外形要全部跟真人比對過」, issue 2949): plain skinning draws a point at the mean of where its bones put it,
// so a thigh lifted to the side had a lump beside the crotch and a notch at the outer hip that no real person has. What the mean gets wrong is
// put right here once, at load: the hip is bent to each of WAYS and LIFTS, the skin there is evened out (smoothed as a net, with each point's own height
// over the smoothed net at rest given back, so that a buttock stays a buttock: "delta mush"), and what that moved is kept as a morph target.
// Bent anywhere between, the targets round it share the work. Nothing is worked out while she moves but the shares.
const DEG = Math.PI / 180, LIFTS = [60, 90], NONE = 120, WAYS = [45, 90]; // degrees up from hanging; 45 between forward and out, 90 straight out
// Past level it fades, to nothing at NONE: there the thigh folds onto the belly (嬰兒式), and evened over that fold the seat fell in and stuck out at the sides.
const ROUNDS = 100, CALM = 20, HALF = .5, DIAGONAL = .58; // smoothing rounds: the skin, its own height; how much of it counts between forward and out
/** Where, over the length of the leg, from the joint: full within the first, none past the second. Across the middle both hips' shares make one. */
const DOWN = [.14, .32], UP = [.06, .25], ACROSS = [-.04, .04];
/** The skin inside the thigh, which the half joint holds back (the lump): turned with the thigh for this much of it. */
const INSIDE = [-.035, .035], INSIDE_UP = [-.09, .02], WITH_THIGH = .7;
/** Its own height is given back a little more than at rest: what the bend takes inside the thigh, outside the hip and at the seat. */
const FULLER_IN = .2, FULLER_OUT = .26, FULLER_BACK = .3, FULLER_LOW = [-.3, -.2];
/** The outer hip, from this far below the joint to this far above, is filled with the least bent skin there is; and, for each lift, how much rounder at the side and in front, most of it at MOST_AT.
 *  Lifted less, the outline is the side of the thigh and wants none (the straight leg of 戰士二式); lifted more the leg is turned out and the outline is its front. */
const OVER = [-.36, .15], ROUND = { 60: [.005, .05], 90: [.03, .02] }, MOST_AT = -.07, NONE_AT = .08, ASIDE = .5, FRONT = -.4; // round the leg: 1 is straight out, 0 straight ahead or back; further round in front, which is the outline once the leg is turned out
const CLOSE = 1e-7; // the filling is good enough: a tenth of a millimetre from the end
const step = THREE.MathUtils.smoothstep;

/** The mesh as a net: points at the same place are one. takes: which of the mesh's points take part. */
function net(mesh, at, takes) {
  const key = new Map(), of = new Int32Array(at.length / 3).fill(-1), first = [];
  for (let i = 0; i < of.length; i++) { if (!takes(i)) continue; const k = `${Math.round(at[i * 3] * 1e5)},${Math.round(at[i * 3 + 1] * 1e5)},${Math.round(at[i * 3 + 2] * 1e5)}`; let n = key.get(k); if (n === undefined) { key.set(k, n = first.length); first.push(i); } of[i] = n; }
  const index = mesh.geometry.index, faces = [], beside = first.map(() => new Set()), edge = new Uint8Array(first.length), count = index ? index.count : of.length;
  for (let f = 0; f < count; f += 3) {
    const t = [0, 1, 2].map((c) => of[index ? index.getX(f + c) : f + c]), out = t.some((n) => n < 0);
    for (let c = 0; c < 3; c++) { if (t[c] < 0) continue; if (out) edge[t[c]] = 1; for (const n of [t[(c + 1) % 3], t[(c + 2) % 3]]) if (n >= 0 && n !== t[c]) beside[t[c]].add(n); }
    if (!out && t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) faces.push(...t);
  }
  const from = new Int32Array(first.length + 1), to = []; beside.forEach((s, i) => { from[i] = to.length; to.push(...s); }); from[first.length] = to.length;
  return { of, first, faces: Int32Array.from(faces), from, to: Int32Array.from(to), edge };
}
/** The net smoothed so many rounds: each round every point goes HALF of the way to the mean of those beside it. */
function evened(n, at, rounds) {
  let a = Float64Array.from(at), b = a.slice(); const { from, to, edge } = n, size = n.first.length;
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < size; i++) {
      const p = from[i], q = from[i + 1]; if (edge[i] || q === p) continue;
      let x = 0, y = 0, z = 0; for (let k = p; k < q; k++) { const o = to[k] * 3; x += a[o]; y += a[o + 1]; z += a[o + 2]; }
      const j = i * 3, w = HALF / (q - p); b[j] = a[j] * (1 - HALF) + x * w; b[j + 1] = a[j + 1] * (1 - HALF) + y * w; b[j + 2] = a[j + 2] * (1 - HALF) + z * w;
    }
    [a, b] = [b, a]; // points at an edge never move, and both hold them
  }
  return a;
}
const normals = (n, at) => { const o = new Float64Array(at.length); for (let f = 0; f < n.faces.length; f += 3) { const [a, b, c] = [n.faces[f] * 3, n.faces[f + 1] * 3, n.faces[f + 2] * 3], ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { o[k] += x; o[k + 1] += y; o[k + 2] += z; } } for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]) || 1; o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; } return o; };
/** The net's edges with the share each has in a point's way of leaning (cotangents of the net at rest: points slide nowhere along the skin), and each point's area. */
function stiff(n, at) {
  const w = new Float64Array(n.to.length), area = new Float64Array(n.first.length), add = (i, j, c) => { for (let k = n.from[i]; k < n.from[i + 1]; k++) if (n.to[k] === j) { w[k] += c; return; } };
  for (let f = 0; f < n.faces.length; f += 3) for (let c = 0; c < 3; c++) {
    const [a, b, o] = [n.faces[f + c], n.faces[f + (c + 1) % 3], n.faces[f + (c + 2) % 3]], u = [0, 1, 2].map((q) => at[a * 3 + q] - at[o * 3 + q]), v = [0, 1, 2].map((q) => at[b * 3 + q] - at[o * 3 + q]), cr = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) || 1e-12, cot = Math.max(.02, Math.min(8, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / cr)) / 2;
    add(a, b, cot); add(b, a, cot); area[o] += cr / 6;
  }
  return { w, area };
}
/** The net round the points in free alone (they and two rings more, numbered anew: the free first), once for every way she bends. */
function around(n, { w, area }, free) {
  const list = [], no = new Int32Array(n.first.length).fill(-1), take = (i) => { if (no[i] < 0) { no[i] = list.length; list.push(i); } }, ring = (a, b) => { for (let k = a; k < b; k++) for (let e = n.from[list[k]]; e < n.from[list[k] + 1]; e++) take(n.to[e]); };
  free.forEach((f, i) => { if (f) take(i); }); const inner = list.length; ring(0, inner); const near = list.length; ring(inner, near);
  const from = new Int32Array(near + 1), to = [], share = [], own = new Float64Array(near), per = new Float64Array(near), diag = new Float64Array(inner);
  for (let i = 0; i < near; i++) { from[i] = to.length; const o = list[i]; per[i] = 1 / Math.max(area[o], 1e-9); if (!n.edge[o]) for (let e = n.from[o]; e < n.from[o + 1]; e++) { to.push(no[n.to[e]]); share.push(w[e]); own[i] += w[e]; } } from[near] = to.length;
  for (let i = 0; i < inner; i++) { diag[i] = own[i] ** 2 * per[i]; for (let e = from[i]; e < from[i + 1]; e++) diag[i] += share[e] ** 2 * per[to[e]]; }
  return { list, inner, near, from, to: Int32Array.from(to), share: Float64Array.from(share), own, per, diag };
}
/** The free points moved to the smoothest skin there is between the others (least bending), which stay: conjugate gradients, x, y and z by themselves. */
function faired({ list, inner, near, from, to, share, own, per, diag }, at) {
  const x = new Float64Array(list.length), t = new Float64Array(near), r = new Float64Array(inner), p = new Float64Array(list.length), q = new Float64Array(inner), out = Float64Array.from(at);
  const bend = (v, y) => { // how the bending of v pulls at each free point
    for (let i = 0; i < near; i++) { let s = -own[i] * v[i]; for (let e = from[i]; e < from[i + 1]; e++) s += share[e] * v[to[e]]; t[i] = s * per[i]; }
    for (let i = 0; i < inner; i++) { let s = -own[i] * t[i]; for (let e = from[i]; e < from[i + 1]; e++) s += share[e] * t[to[e]]; y[i] = s; }
  };
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < list.length; i++) x[i] = at[list[i] * 3 + c]; bend(x, r); p.fill(0); let rz = 0; for (let i = 0; i < inner; i++) { r[i] = -r[i]; p[i] = r[i] / diag[i]; rz += r[i] * p[i]; } const small = rz * CLOSE;
    for (let k = 0; k < 200 && rz > small; k++) { bend(p, q); let pq = 0; for (let i = 0; i < inner; i++) pq += p[i] * q[i]; const a = rz / pq; let next = 0; for (let i = 0; i < inner; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; next += r[i] * r[i] / diag[i]; } const b = next / rz; rz = next; for (let i = 0; i < inner; i++) p[i] = r[i] / diag[i] + b * p[i]; }
    for (let i = 0; i < inner; i++) out[list[i] * 3 + c] = x[i];
  }
  return out;
}
/** Each point's own three directions on the evened net: along the skin, across, out. */
function frame(n, at, out, i, m) {
  const k = n.to[n.from[i]] * 3, j = i * 3, N = [out[j], out[j + 1], out[j + 2]], T = [at[k] - at[j], at[k + 1] - at[j + 1], at[k + 2] - at[j + 2]], d = T[0] * N[0] + T[1] * N[1] + T[2] * N[2];
  for (let c = 0; c < 3; c++) T[c] -= N[c] * d; const l = Math.hypot(...T) || 1; for (let c = 0; c < 3; c++) T[c] /= l;
  m[0] = T[0]; m[1] = T[1]; m[2] = T[2]; m[3] = N[1] * T[2] - N[2] * T[1]; m[4] = N[2] * T[0] - N[0] * T[2]; m[5] = N[0] * T[1] - N[1] * T[0]; m[6] = N[0]; m[7] = N[1]; m[8] = N[2];
}

const MOST = 30000;
function onThighs(mesh, legs) { const { skinIndex, skinWeight } = mesh.geometry.attributes, thighs = legs.map((l) => mesh.skeleton.bones.indexOf(l.upLeg)); let n = 0; for (let i = 0; i < skinIndex.count && n < 50; i++) for (let c = 0; c < 4; c++) if (skinWeight.getComponent(i, c) > .1 && thighs.includes(skinIndex.getComponent(i, c))) n++; return n >= 50; }
/** Once per model, at rest, after the half joints: legs [{ upLeg, leg, foot, sign }], halfway() sets the half joints. */
export function easeHips(model, hips, legs, halfway) {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Quaternion(), m = new THREE.Matrix4(), whole = new THREE.Matrix4(), back = new THREE.Matrix3();
  const joints = legs.map((l) => ({ ...l, at: l.upLeg.getWorldPosition(new THREE.Vector3()), rest: l.upLeg.quaternion.clone(), frame: l.upLeg.parent.getWorldQuaternion(new THREE.Quaternion()) })), long = joints[0].at.y - legs[0].foot.getWorldPosition(v).y;
  // Only a coach whose skin and clothes are one net (Luna): 阿中's shirt, shorts and legs are three, and each evened by itself they came through one
  // another; 阿橘's fur, more than twice the points, hardly changed for 18 MB of targets.
  const skins = []; model.traverse((o) => { if (o.isSkinnedMesh && onThighs(o, legs)) skins.push(o); });
  if (skins.length !== 1 || skins[0].geometry.attributes.position.count > MOST) return;
  for (const mesh of skins) {
    const g = mesh.geometry;
    if (g.userData.eased) continue;
    if (g.morphAttributes.position?.length && !g.morphTargetsRelative) continue;
    const { skinIndex, skinWeight, position } = g.attributes;
    const rest = new Float64Array(position.count * 3); for (let i = 0; i < position.count; i++) mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(rest, i * 3);
    // the unit tests stand the same coach up in many processes and keep this between them (tests/helpers/ease-shelf.js); the App works it out
    const kept = model.userData.easeShelf?.get(mesh, legs), targets = kept?.targets ?? [], leans = kept?.leans ?? [];
    if (!kept) for (const l of joints) {
      const height = (i) => (rest[i * 3 + 1] - l.at.y) / long, inward = (i) => -rest[i * 3] * l.sign / long;
      const n = net(mesh, rest, (i) => height(i) < UP[1] + .06 && height(i) > -DOWN[1] - .06 && Math.abs(rest[i * 3] - joints[0].at.x / 2 - joints[1].at.x / 2) < .2 * long * 1.6);
      const outer = Float64Array.from(n.first, (i) => { const x = -inward(i) - l.at.x * l.sign / long, z = (rest[i * 3 + 2] - l.at.z) / long; return step(x / Math.max(1e-6, Math.hypot(x, z)), z > 0 ? FRONT : ASIDE, .9); });
      const much = Float64Array.from(n.first, (i) => (1 - step(height(i), ...UP)) * (1 - step(-height(i), ...DOWN)) * (1 - step(inward(i), ...ACROSS)));
      const inner = Float64Array.from(n.first, (i) => step(inward(i) + l.at.x * l.sign / long, ...INSIDE) * (1 - step(height(i), ...INSIDE_UP)));
      const fuller = Float64Array.from(n.first, (i) => (FULLER_IN * step(inward(i) + l.at.x * l.sign / long, 0, .06) + FULLER_OUT * step(-inward(i) - l.at.x * l.sign / long, 0, .05) + FULLER_BACK * step((l.at.z - rest[i * 3 + 2]) / long, 0, .05) * (1 - step(inward(i) + l.at.x * l.sign / long, -.02, .05))) * step(height(i), ...FULLER_LOW));
      const at = Float64Array.from({ length: n.first.length * 3 }, (_, k) => rest[n.first[k / 3 | 0] * 3 + k % 3]), f = new Float64Array(9);
      const side = Uint8Array.from(n.first, (i, k) => { const x = -inward(i) - l.at.x * l.sign / long, z = (rest[i * 3 + 2] - l.at.z) / long; return !n.edge[k] && x / Math.max(1e-6, Math.hypot(x, z)) > (z > 0 ? FRONT : ASIDE) && height(i) > OVER[0] && height(i) < OVER[1] ? 1 : 0; }), bends = around(n, stiff(n, at), side);
      const ahead = Float64Array.from(n.first, (i) => { const x = -inward(i) - l.at.x * l.sign / long, z = (rest[i * 3 + 2] - l.at.z) / long; return z > 0 ? step(z / Math.max(1e-6, Math.hypot(x, z)), .3, .8) : 0; });
      // each point's own height over the evened net, as at rest
      const flat = evened(n, at, ROUNDS), own = normals(n, flat), over = new Float64Array(at.length); for (let i = 0; i < n.first.length; i++) { frame(n, flat, own, i, f); const d = [0, 1, 2].map((c) => at[i * 3 + c] - flat[i * 3 + c]); for (let r = 0; r < 3; r++) over[i * 3 + r] = f[r * 3] * d[0] + f[r * 3 + 1] * d[1] + f[r * 3 + 2] * d[2]; }
      const calm = evened(n, over, CALM).filter((_, k) => k % 3 === 2);
      for (const way of WAYS) for (const lift of LIFTS) {
        // the leg hangs: lifted by turning about the level line square to the way it goes (0 forward, 90 out to its own side)
        q.setFromAxisAngle(v.set(-Math.cos(way * DEG), 0, l.sign * Math.sin(way * DEG)), lift * DEG); l.upLeg.parent.getWorldQuaternion(p); l.upLeg.quaternion.copy(l.rest).premultiply(p.clone().invert().multiply(q).multiply(p)); halfway(); model.updateMatrixWorld(true);
        const bones = mesh.skeleton.bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[k])), now = new Float64Array(at.length), was = new Float64Array(at.length), delta = new Float32Array(position.count * 3), undo = new Float64Array(n.first.length * 9), goal = new Float64Array(at.length), thigh = mesh.skeleton.bones.indexOf(l.upLeg), half = mesh.skeleton.bones.findIndex((b) => b.userData.half?.of === l.upLeg.name);
        const bent = (a, more) => { const e = whole.elements.fill(0); let given = 0; for (let c = 0; c < 4; c++) { let w = skinWeight.getComponent(a, c); const k = skinIndex.getComponent(a, c); if (!w) continue; if (more && k === half) { const g = w * more * WITH_THIGH; w -= g; given += g; } const b = bones[k].elements; for (let j = 0; j < 16; j++) e[j] += b[j] * w; } if (given) { const b = bones[thigh].elements; for (let j = 0; j < 16; j++) e[j] += b[j] * given; } };
        for (let i = 0; i < n.first.length; i++) {
          const a = n.first[i]; bent(a, 0); m.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(whole).multiply(mesh.bindMatrix); v.fromBufferAttribute(position, a).applyMatrix4(m).toArray(was, i * 3); back.setFromMatrix4(m).invert().toArray(undo, i * 9); bent(a, way / 90 * inner[i]);
          m.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(whole).multiply(mesh.bindMatrix); v.fromBufferAttribute(position, a).applyMatrix4(m).toArray(now, i * 3);
        }
        const open = Math.sin(way * DEG) * Math.min(1, lift / 60), sum = new Float64Array(at.length), even = evened(n, now, ROUNDS), out = normals(n, even);
        for (let i = 0; i < n.first.length; i++) { if (!much[i]) continue; frame(n, even, out, i, f); const o = [over[i * 3], over[i * 3 + 1], (over[i * 3 + 2] + open * (calm[i] - over[i * 3 + 2])) * (1 + open * fuller[i])]; for (let c = 0; c < 3; c++) sum[i * 3 + c] = even[i * 3 + c] + f[c] * o[0] + f[3 + c] * o[1] + f[6 + c] * o[2]; }
        for (let i = 0; i < n.first.length; i++) { if (!much[i]) continue; for (let c = 0; c < 3; c++) goal[i * 3 + c] = was[i * 3 + c] + (sum[i * 3 + c] - was[i * 3 + c]) * much[i] * (way < 90 ? DIAGONAL : 1); }
        for (let i = 0; i < n.first.length; i++) if (!much[i]) for (let c = 0; c < 3; c++) goal[i * 3 + c] = was[i * 3 + c];
        // over the outer hip: the smoothest skin between the waist and the thigh, and a little rounder than that where it would sink in
        const smooth = faired(bends, goal), d = way < 90 ? DIAGONAL : 1; for (let i = 0; i < goal.length; i++) goal[i] += (smooth[i] - goal[i]) * d;
        const round = normals(n, goal); for (let i = 0; i < n.first.length; i++) if (side[i]) { const h = height(n.first[i]), w = step(h, OVER[0], MOST_AT) * (1 - step(h, MOST_AT, NONE_AT)) * outer[i] * THREE.MathUtils.lerp(...ROUND[lift], ahead[i]) * long * open * d; for (let c = 0; c < 3; c++) goal[i * 3 + c] += round[i * 3 + c] * w; }
        const before = normals(n, was), after = normals(n, goal), lean = new Float32Array(position.count * 3), moved = new Float32Array(at.length), turned = new Float32Array(at.length);
        for (let i = 0; i < n.first.length; i++) { if (!much[i] && !side[i]) continue; const j = i * 3; back.fromArray(undo, i * 9); v.set(goal[j] - was[j], goal[j + 1] - was[j + 1], goal[j + 2] - was[j + 2]).applyMatrix3(back).toArray(moved, j); v.set(after[j] - before[j], after[j + 1] - before[j + 1], after[j + 2] - before[j + 2]).applyMatrix3(back).toArray(turned, j); }
        for (let i = 0; i < n.of.length; i++) { const j = n.of[i] * 3; if (j >= 0) for (let c = 0; c < 3; c++) { delta[i * 3 + c] = moved[j + c]; lean[i * 3 + c] = turned[j + c]; } }
        targets.push(new THREE.BufferAttribute(delta, 3)); leans.push(new THREE.BufferAttribute(lean, 3));
      }
      l.upLeg.quaternion.copy(l.rest); halfway(); model.updateMatrixWorld(true);
    }
    if (!kept) model.userData.easeShelf?.put(mesh, legs, { targets, leans }); delete model.userData.easeShelf;
    const had = g.morphAttributes.position ?? [];
    g.morphTargetsRelative = true; const flatNormals = () => new THREE.BufferAttribute(new Float32Array(position.count * 3), 3); g.morphAttributes.position = [...had, ...targets]; g.morphAttributes.normal = [...(g.morphAttributes.normal ?? had.map(flatNormals)), ...leans]; g.userData.eased = { from: had.length };
    const now = mesh.morphTargetInfluences ?? []; mesh.morphTargetInfluences = [...had.map((_, i) => now[i] ?? 0), ...targets.map(() => 0)]; mesh.morphTargetDictionary ??= {};
  }
  model.userData.ease = { hips: hips.name, joints: joints.map((l) => ({ bone: l.upLeg.name, sign: l.sign, rest: l.rest.toArray(), frame: l.frame.toArray() })) };
}

const found = new WeakMap(), way = new THREE.Quaternion(), rested = new THREE.Quaternion(), down = new THREE.Vector3();
/** Each pose, once the bones stand: how much of each target. Works on a copy of her too (show-kit/twin.js). */
export function setEase(model) {
  const ease = model.userData.ease; if (!ease) return;
  let list = found.get(model);
  if (!list) { const bones = {}, meshes = []; model.traverse((o) => { if (o.isBone) bones[o.name] ??= o; if (o.isSkinnedMesh && o.geometry.userData.eased) meshes.push(o); }); found.set(model, list = { meshes, joints: ease.joints.map((j) => ({ sign: j.sign, bone: bones[j.bone], rest: new THREE.Quaternion().fromArray(j.rest), frame: new THREE.Quaternion().fromArray(j.frame) })) }); }
  list.joints.forEach((j, side) => {
    const share = shares(j);
    for (const mesh of list.meshes) for (let k = 0; k < share.length; k++) mesh.morphTargetInfluences[mesh.geometry.userData.eased.from + side * share.length + k] = share[k];
  });
}
const share = new Float64Array(WAYS.length * LIFTS.length);
function shares({ bone, rest, sign, frame: f }) {
  share.fill(0);
  // where the thigh points now, in the frame the pelvis has at rest: down is 0, -1, 0
  way.copy(bone.quaternion).multiply(rested.copy(rest).invert()); down.set(0, -1, 0).applyQuaternion(rested.copy(f).invert()).applyQuaternion(way).applyQuaternion(f);
  const lift = Math.acos(THREE.MathUtils.clamp(-down.y, -1, 1)) / DEG, side = Math.atan2(down.x * sign, down.z) / DEG; if (lift < .5) return share;
  const toward = (1 - THREE.MathUtils.smoothstep(lift, LIFTS.at(-1) + 5, NONE)) * (side < 0 ? Math.max(0, 1 + side / 60) : side > 90 ? Math.max(0, 1 - (side - 90) / 60) : 1), w = THREE.MathUtils.clamp(side, 0, 90) / 45, a = Math.min(1, Math.floor(w)), b = w - a;
  let c = 0; while (c < LIFTS.length - 1 && lift > LIFTS[c]) c++; const low = c ? LIFTS[c - 1] : 0, d = Math.min(1, (lift - low) / (LIFTS[c] - low)); // c 0: between hanging and the first
  for (const [at, s] of [[a - 1, 1 - b], [a, b]]) { if (at < 0) continue; if (c > 0) share[at * LIFTS.length + c - 1] += s * (1 - d) * toward; share[at * LIFTS.length + c] += s * d * toward; }
  return share;
}
