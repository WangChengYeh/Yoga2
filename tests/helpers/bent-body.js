// The outline of the coach's joints, standing and bent, beside real women's (ChengYeh, 2026-12-29: 「姿勢都會有一段凸起」「先把 check 程式都寫好」). Used by
// scripts/bent-body.mjs, scripts/glb-ok.mjs and tests/bent-body.test.js; docs/REAL_BODY.md says where the numbers come from. Real women's outlines
// were read off photographs by the same steps as hers here: the shape as a picture of 1 mm a dot, its edge, smoothed over 2.5 mm.
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { ALL_LESSONS, coachMotionAt } from '../../src/coach/lesson/course.js';
import { drop, hump, knob, sides, thinnest } from './leg-sides.js';
import { PHOTOS } from './real-photos.js';

// mean, and the most that is let through, as she stands in the App (1.72 m with her bun). real: what each photograph measured.
export const BENDS = Object.freeze([
  { id: 'calf-bulge', part: '小腿肚', what: '站著，比膝蓋後面到腳踝後面的連線凸出多少', unit: '毫米', mean: 23, hi: 30, real: [26, 24, 24, 17], photo: 'stand-side-1', from: '4 張站姿側面照；最大的 26 再加 4 毫米判讀誤差' },
  { id: 'knee-step', part: '膝蓋前面', what: '站著，膝蓋骨下緣那一階：高 20 毫米之內往前多少', unit: '毫米', mean: 8, hi: 12, real: [10, 10, 7, 7, 5], photo: 'stand-side-1', from: '5 個膝蓋的側面照；最大的 10 再加 2 毫米判讀誤差' },
  { id: 'knee-corner', part: '膝蓋前面', what: '彎著（45 到 120 度），輪廓最尖的地方：8 毫米之內轉幾度', unit: '度', mean: 18, hi: 24, real: [21, 20, 18, 17, 15], photo: 'squat-side-1', from: '4 個人、5 個彎著的膝蓋的側面照；最大的 21 再加 3 度判讀誤差' },
  { id: 'hip-corner', part: '臀部', what: '髖彎著（60 度以上），從側面看輪廓最尖的地方：8 毫米之內轉幾度', unit: '度', mean: 11, hi: 20, real: [17, 10, 9, 7], one: true, photo: 'down-dog-side-1', from: '4 張側面照（嬰兒式、站姿前彎、深蹲、下犬式）；最大的 17 再加 3 度判讀誤差' },
  { id: 'crotch-lump', part: '大腿根', what: '兩腿往旁邊打開，從正面看大腿內側比胯下最高點到膝蓋內側的直線凸出多少', unit: '毫米', mean: 3, hi: 12, real: [8, 3, 2, 0], photo: 'triangle-front-1', from: '2 張正面照、4 條腿（三角式、戰士二式）；最大的 8 再加 4 毫米判讀誤差' },
  { id: 'hip-dent', part: '大腿根外側', what: '從正面看，大腿外側在髖旁邊最細的地方，比大腿中段細幾成', unit: '%', mean: 5, hi: 20, real: [15, 8, 3, 0, 0], photo: 'warrior-2-front-1', from: '3 張正面照、5 條腿（三角式、戰士二式、樹式）；最大的 15 再加 5 判讀誤差' },
  { id: 'hip-hump', part: '大腿根外側', what: '從正面看，髖的外側往大腿，每 63 毫米最多縮進去多少（鼓一塊再凹下去）', unit: '毫米', mean: 13, hi: 32, real: [26, 13, 13, 10, 4], photo: 'warrior-2-front-1', from: '3 張正面照、5 條腿（三角式、戰士二式、樹式）' },
  { id: 'hip-knob', part: '大腿根外側', what: '從正面看，髖關節上面 60 毫米到大腿中間，比前後各 44 毫米的連線鼓出多少', unit: '毫米', mean: 10, hi: 35, real: [31, 8, 7, 7, 5, 5], photo: 'triangle-front-1', listed: '真人側彎時腰和髖之間也鼓，只跟現在的 Luna 比', from: '3 張正面照、6 條腿（三角式、戰士二式、樹式）' },
  { id: 'knee-inside', part: '膝蓋內側', what: '腿伸直、從正面看，大腿內側到小腿之間每 63 毫米最多縮進去多少', unit: '毫米', mean: 13, hi: 25, real: [21, 14, 3], photo: 'triangle-front-1', from: '2 張正面照、3 條伸直的腿；最大的 21 再加 4 毫米判讀誤差' },
  { id: 'elbow-corner', part: '手肘', what: '彎著（60 到 110 度），輪廓最尖的地方：8 毫米之內轉幾度', unit: '度', mean: 36, hi: 40, real: [36], photo: 'elbow-side-1', listed: '真人照片只有 1 張', from: '1 張側面照' },
]);
// What the Luna of this very file is known to be outside of. Only she may wait: a new GLB is let in when every line is in range (ChengYeh, 2026-12-29:
// 「你可以拿給我，但是你要修，不是就這樣放過」), so WAITS_FOR is not moved to a new file while a line is left here.
export const WAITS_FOR = '2e3760e77a5e';
export const waitingFor = (file) => (createHash('sha256').update(file).digest('hex').startsWith(WAITS_FOR) ? BENT_WAITING : {});
export const BENT_WAITING = Object.freeze({
  'hip-corner': { right: 33, left: 33, fix: '#2949' }, 'knee-inside': { right: 32, left: 36.5, fix: '#2949' },
});

const SIDES = [['right', 'Right'], ['left', 'Left']], plain = (b) => b.name.replace(/^mixamorig:?/, ''), DEG = 180 / Math.PI;
const smooth = (a, sigma) => { const r = Math.ceil(sigma * 4), k = Array.from({ length: r + 1 }, (_, i) => Math.exp(-i * i / 2 / sigma / sigma)), n = a.length; return a.map((_, i) => { let s = 0, w = 0; for (let d = -r; d <= r; d++) { const v = a[Math.max(0, Math.min(n - 1, i + d))], q = k[Math.abs(d)]; s += v * q; w += q; } return s / w; }); };
const at = (xs, ys, x) => { let i = 1; while (i < xs.length - 1 && xs[i] < x) i++; return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); };

/** The edge of a shape given as triangles [[u, v] x 3] in millimetres, seen from one side: closed, a point every millimetre. size: half the picture's side. */
export function outline(triangles, size = 200) {
  const n = size * 2 + 1, m = new Float32Array(n * n), box = [n, n, 0, 0]; // box: the squares with anything in them, all that is looked at below
  for (const t of triangles) {
    const [a, b, c] = t, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-9) continue;
    const lo = (k) => Math.max(-size, Math.ceil(Math.min(a[k], b[k], c[k]))), hi = (k) => Math.min(size, Math.floor(Math.max(a[k], b[k], c[k])));
    const [x0, x1, y0, y1] = [lo(0), hi(0), lo(1), hi(1)]; if (x1 < x0 || y1 < y0) continue; box[0] = Math.min(box[0], x0 + size); box[1] = Math.min(box[1], y0 + size); box[2] = Math.max(box[2], x1 + size); box[3] = Math.max(box[3], y1 + size);
    const [[ax, ay], [bx, by], [cx, cy]] = t;
    for (let y = y0; y <= y1; y++) for (let x = x0, o = (y + size) * n + x + size; x <= x1; x++, o++) { if (m[o]) continue; const p = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / d; if (p < -1e-6) continue; const q = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / d; if (q >= -1e-6 && p + q <= 1 + 1e-6) m[o] = 1; }
  }
  // the same as smooth(…, 1) along the rows and then the columns, only where there is something to smooth
  const k = [0, 1, 2, 3, 4].map((d) => Math.exp(-d * d / 2)), all = k[0] + 2 * (k[1] + k[2] + k[3] + k[4]);
  for (const step of [1, n]) { const from = m.slice(); for (let y = Math.max(0, box[1] - 5); y <= Math.min(n - 1, box[3] + 5); y++) for (let i = Math.max(4 * step, y * n + Math.max(0, box[0] - 5)); i <= Math.min(m.length - 4 * step - 1, y * n + Math.min(n - 1, box[2] + 5)); i++) { const e = from[i], o = from[i - 4 * step], q = from[i + 4 * step]; if (o === q && e === o && from[i - step] === e && from[i + step] === e && from[i - 2 * step] === e && from[i + 2 * step] === e && from[i - 3 * step] === e && from[i + 3 * step] === e) continue; let s = e * k[0]; for (let d = 1; d < 5; d++) s += (from[i - d * step] + from[i + d * step]) * k[d]; m[i] = s / all; } }
  for (let i = 0; i < n; i++) m[i] = m[(n - 1) * n + i] = m[i * n] = m[i * n + n - 1] = 0;
  // the line where the picture is half full, square by square, joined end to end
  const next = new Map(), key = (p) => p[2], cross = (i, j) => { const a = m[i], b = m[j], f = (.5 - a) / (b - a), P = (q) => [q % n - size, Math.floor(q / n) - size]; const A = P(i), B = P(j); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, i < j ? i * n * n + j : j * n * n + i]; };
  for (let y = Math.max(0, box[1] - 6); y < Math.min(n - 1, box[3] + 6); y++) for (let x = Math.max(0, box[0] - 6); x < Math.min(n - 1, box[2] + 6); x++) {
    const o = y * n + x, sum = (m[o] > .5) + (m[o + 1] > .5) + (m[o + n] > .5) + (m[o + n + 1] > .5); if (!sum || sum === 4) continue;
    const q = [y * n + x, y * n + x + 1, (y + 1) * n + x + 1, (y + 1) * n + x], inside = q.map((i) => m[i] > .5);
    const into = [], out = []; for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; if (inside[k] && !inside[l]) out.push(cross(q[k], q[l])); if (!inside[k] && inside[l]) into.push(cross(q[k], q[l])); }
    for (let k = 0; k < out.length; k++) next.set(key(out[k]), { from: out[k], to: into[k] });
  }
  let best = []; while (next.size) { const first = next.keys().next().value, loop = []; let k = first; while (next.has(k)) { const s = next.get(k); next.delete(k); loop.push(s.from.slice(0, 2)); k = key(s.to); } if (loop.length > best.length) best = loop; }
  const long = [0]; const ring = [...best, best[0]]; for (let i = 1; i < ring.length; i++) long.push(long[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
  const out = []; let i = 1; for (let s = 0; s < long.at(-1); s++) { while (long[i] < s) i++; const f = (s - long[i - 1]) / (long[i] - long[i - 1] || 1); out.push([ring[i - 1][0] + (ring[i][0] - ring[i - 1][0]) * f, ring[i - 1][1] + (ring[i][1] - ring[i - 1][1]) * f]); }
  return out;
}
/** The stretch of a closed outline within reach (mm along it) of its furthest point towards u. */
export function front(ring, reach = 90, u = [1, 0]) { const far = (p) => p[0] * u[0] + p[1] * u[1]; let k = 0; ring.forEach((p, i) => { if (far(p) > far(ring[k])) k = i; }); return Array.from({ length: reach * 2 + 1 }, (_, i) => ring[(k - reach + i + ring.length * 2) % ring.length]); }
/** How sharply an outline turns: degrees within every `within` millimetres of it, the ends left out. Outwards is +. */
export function turns(line, within = 8, sigma = 2.5) {
  const x = smooth(line.map((p) => p[0]), sigma), y = smooth(line.map((p) => p[1]), sigma), a = []; let last = 0;
  for (let i = 0; i < x.length; i++) { const p = Math.max(0, i - 1), q = Math.min(x.length - 1, i + 1); let d = Math.atan2(y[q] - y[p], x[q] - x[p]) * DEG; if (i) d += 360 * Math.round((last - d) / 360); a.push(last = d); }
  const way = Math.sign(a.at(-1) - a[0]) || 1; return a.slice(within).map((v, i) => (v - a[i]) * way);
}

/** The coach stood up once for all of it: pose(id, t), then limb(side) and joints. */
export function bentCoach(model, { easeSkin = true } = {}) {
  const pose = prepareStandingCoach(model, { easeSkin }), bones = {}; model.traverse((o) => { if (o.isBone && !(plain(o) in bones)) bones[plain(o)] = o; });
  let mesh; model.traverse((o) => { if (o.isSkinnedMesh && (o.material?.name === 'Body' || !mesh)) mesh = o; });
  const names = mesh.skeleton.bones.map(plain), { skinIndex, skinWeight, position } = mesh.geometry.attributes, index = mesh.geometry.index.array, joint = (n) => bones[n].getWorldPosition(new THREE.Vector3()).multiplyScalar(1000), cache = {};
  /** The triangles of the body that belong to these bones (names that start so), as point numbers. */
  const part = (starts) => (cache[starts.join()] ||= (() => { const own = names.map((n) => starts.some((s) => n.startsWith(s))), w = new Float32Array(position.count); for (let i = 0; i < w.length; i++) for (let c = 0; c < 4; c++) if (own[skinIndex.getComponent(i, c)]) w[i] += skinWeight.getComponent(i, c); const t = []; for (let i = 0; i < index.length; i += 3) if (w[index[i]] > .5 && w[index[i + 1]] > .5 && w[index[i + 2]] > .5) t.push([index[i], index[i + 1], index[i + 2]]); return t; })());
  const skin = (tris) => { const P = new Map(); for (const i of new Set(tris.flat())) P.set(i, mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000)); return P; };
  return { joint, part, skin, stand() { pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0)); model.updateMatrixWorld(true); }, hold(id, t) { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); } };
}
/** Every different hold of every lesson: [{ id, t }]. */
export function holds() { const seen = new Set(), out = []; for (const l of Object.values(ALL_LESSONS)) for (const [a, b] of l.holds || []) { const t = (a + b) / 2, k = JSON.stringify(coachMotionAt(l.id, t)); if (!seen.has(k)) { seen.add(k); out.push({ id: l.id, t }); } } return out; }

/** A hinge seen from its side, bent: its outline with the joint in the middle and the front of the joint towards +u, and how far it is bent. */
export function hinge(coach, starts, upper, middle, lower, within = [15, 180]) {
  const m = coach.joint(middle), a = coach.joint(upper).sub(m).normalize(), b = coach.joint(lower).sub(m).normalize(), bend = 180 - a.angleTo(b) * DEG, across = a.clone().cross(b).normalize(), u = a.clone().add(b).normalize().negate(), v = across.clone().cross(u);
  if (bend < within[0] || bend > within[1]) return { bend }; const tris = coach.part(starts), P = coach.skin(tris), Q = new Map([...P].map(([i, p]) => { const d = p.clone().sub(m); return [i, [d.dot(u), d.dot(v)]]; }));
  return { bend, ring: outline(tris.map((t) => t.map((i) => Q.get(i)))) };
}

/** The front and back edge of a standing leg, seen from the side, every 2 mm of height: { ys, front, back }. */
export function legEdges(coach, side) {
  const tris = coach.part([side + 'UpLeg', side + 'Leg', side + 'Foot', side + 'Toe']), P = coach.skin(tris), ys = [], f = [], b = [];
  for (let y = 100; y <= 640; y += 2) { let hi = -Infinity, lo = Infinity; for (const t of tris) for (let k = 0; k < 3; k++) { const p = P.get(t[k]), q = P.get(t[(k + 1) % 3]); if ((p.y < y) === (q.y < y)) continue; const z = p.z + (q.z - p.z) * (y - p.y) / (q.y - p.y); hi = Math.max(hi, z); lo = Math.min(lo, z); } ys.push(y); f.push(hi); b.push(lo); }
  return { ys, front: smooth(f, 3), back: smooth(b, 3) };
}
export function calfBulge({ ys, back }, k = 1) {
  let ankle = 130 * k; for (let h = ankle; h <= 190 * k; h += 2) if (at(ys, back, h) > at(ys, back, ankle)) ankle = h; const knee = 490 * k, zk = at(ys, back, knee), za = at(ys, back, ankle);
  let most = { mm: 0 }; for (let y = 200 * k; y < 480 * k; y += 2) { const mm = za + (zk - za) * (y - ankle) / (knee - ankle) - at(ys, back, y); if (mm > most.mm) most = { mm, y }; } return { ...most, knee, ankle };
}
export function kneeStep({ ys, front }, k = 1) { let most = { mm: 0 }; for (let y = 400 * k; y <= 600 * k; y += 2) { const mm = at(ys, front, y + 10) - at(ys, front, y - 10); if (mm > most.mm) most = { mm, y }; } return most; }
export function corner(ring, reach = 90, u = [1, 0]) { const r = turns(front(ring, reach, u)).slice(16, -16), deg = Math.max(...r); return { deg, i: r.indexOf(deg) }; }

/** Her seat from the side: the outline of the whole body without hands and feet, and the way out from the hip (between back and thigh, turned round). */
function seat(coach) {
  const hips = coach.joint('LeftUpLeg').add(coach.joint('RightUpLeg')).multiplyScalar(.5), across = coach.joint('LeftUpLeg').sub(coach.joint('RightUpLeg')).normalize(), to = (n) => (Array.isArray(n) ? coach.joint(n[0]).add(coach.joint(n[1])).multiplyScalar(.5) : coach.joint(n)).sub(hips).normalize();
  const back = to('Neck'), legs = ['Left', 'Right'].map((s) => coach.joint(s + 'Leg').sub(coach.joint(s + 'UpLeg')).normalize()), bend = 180 - Math.max(...legs.map((l) => l.angleTo(back))) * DEG; if (bend < 60 || legs[0].angleTo(legs[1]) * DEG > 70) return null;
  const thigh = to(['LeftLeg', 'RightLeg']), u = across.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), v = u.clone().cross(across).normalize(), tris = coach.part(['Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg']), P = coach.skin(tris), flat = (p) => [p.dot(u), p.dot(v)], Q = new Map([...P].map(([i, p]) => [i, flat(p.clone().sub(hips))])), w = flat(back.add(thigh).negate().normalize());
  return { bend, u: w, ring: outline(tris.map((t) => t.map((i) => Q.get(i))), 330) };
}

/** Her thighs from the front, the legs open to the sides: how far the inside of each reaches into the gap past the straight line from the highest point of the gap to the inside of the knee. Not with a foot up on the other thigh (樹式): there the gap is not between two thighs. */
function gap(coach) {
  const hips = coach.joint('LeftUpLeg').add(coach.joint('RightUpLeg')).multiplyScalar(.5), knees = ['Right', 'Left'].map((s) => coach.joint(s + 'Leg')), thighs = knees.map((k, i) => k.clone().sub(coach.joint(['Right', 'Left'][i] + 'UpLeg')).normalize()), shins = knees.map((k, i) => coach.joint(['Right', 'Left'][i] + 'Foot').sub(k).normalize());
  if (thighs[0].angleTo(thighs[1]) * DEG < 50 || thighs.some((d, i) => Math.abs(d.z) > .6 || d.angleTo(shins[i]) * DEG > 110)) return null;
  const tris = coach.part(['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']), P = coach.skin(tris), Q = new Map([...P].map(([i, p]) => [i, [p.x - hips.x, p.y - hips.y]])), ring = outline(tris.map((t) => t.map((i) => Q.get(i))), 600);
  return inThigh(ring, knees.map((k) => [k.x - hips.x, k.y - hips.y]));
}
/** Each thigh from the front, where it moves in that plane: { right, left } of { dent, inside }. The whole outline of trunk and legs, no arms. */
function thighs(coach) {
  const J = (n) => coach.joint(n), hips = J('LeftUpLeg').add(J('RightUpLeg')).multiplyScalar(.5), way = SIDES.map(([, S]) => J(S + 'Leg').sub(J(S + 'UpLeg')).normalize()); if (way[0].angleTo(way[1]) * DEG < 50 || way.some((d) => Math.abs(d.z) > .6)) return null;
  const tris = coach.part(['Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']), P = coach.skin(tris), flat = (p) => [p.x - hips.x, p.y - hips.y], Q = new Map([...P].map(([i, p]) => [i, flat(p)])), ring = outline(tris.map((t) => t.map((i) => Q.get(i))), 700);
  return legLines(ring, SIDES.map(([, S]) => ['UpLeg', 'Leg', 'Foot'].map((n) => flat(J(S + n)))));
}
/** The same of any outline: legs [[hip, knee, ankle] x 2] in its millimetres. dent: how much thinner outside, by the hip, than halfway down, %. inside: the steepest step in from the thigh to the shin, only of a straight leg. */
export function legLines(ring, legs) {
  const mid = [(legs[0][1][0] + legs[1][1][0]) / 2, (legs[0][1][1] + legs[1][1][1]) / 2];
  const bends = legs.map(([hip, knee, ankle]) => { const a = Math.atan2(knee[1] - hip[1], knee[0] - hip[0]), b = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]); return Math.abs(((a - b) * DEG + 540) % 360 - 180); });
  return legs.map(([hip, knee, ankle], i) => { const thigh = sides(ring, hip, knee, mid), shin = sides(ring, knee, ankle, mid);
    // a foot up on this leg (樹式) hides its inside
    return { dent: thinnest(thigh.out), hump: hump(thigh.out), knob: knob(ring, hip, knee, mid), inside: bends[i] < 30 && bends[1 - i] < 110 ? drop([...thigh.in.slice(12), ...shin.in.slice(0, 4)]).mm : undefined }; });
}
/** The same of any outline (points in millimetres, up is more): the way from knee to knee through the gap, its highest point, and what stands past the straight line down each thigh. */
export function inThigh(ring, knees) {
  const n = ring.length, mid = [(knees[0][0] + knees[1][0]) / 2, (knees[0][1] + knees[1][1]) / 2 - 60], near = (q) => { let j = 0, d = Infinity; ring.forEach((p, i) => { const e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < d) { d = e; j = i; } }); return j; };
  // the inside of a knee: from the joint toward the middle of the gap, where the outline is
  const ends = knees.map((k) => { const l = Math.hypot(mid[0] - k[0], mid[1] - k[1]); let best = 0, d = Infinity; ring.forEach((p, i) => { const along = ((p[0] - k[0]) * (mid[0] - k[0]) + (p[1] - k[1]) * (mid[1] - k[1])) / l, off = Math.abs((p[0] - k[0]) * (mid[1] - k[1]) - (p[1] - k[1]) * (mid[0] - k[0])) / l; if (along > 0 && off < 4 && along < d) { d = along; best = i; } }); return best; });
  // of the two ways round, the one nearer the middle of the gap: the other goes over the hips
  const way = (from, step) => { const out = []; for (let i = from; i !== ends[1]; i = (i + step + n) % n) out.push(ring[i]); return [...out, ring[ends[1]]]; }, ways = [way(ends[0], 1), way(ends[0], -1)], far = (line) => line.reduce((s, p) => s + Math.hypot(p[0] - mid[0], p[1] - mid[1]), 0) / line.length, path = far(ways[0]) < far(ways[1]) ? ways[0] : ways[1];

  let top = 0; path.forEach((p, i) => { if (p[1] > path[top][1]) top = i; });
  return [path.slice(0, top + 1).reverse(), path.slice(top)].map((line) => {
    const a = line[0], b = line.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let q = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; if ((mid[0] - a[0]) * q[0] + (mid[1] - a[1]) * q[1] < 0) q = [-q[0], -q[1]];
    return Math.max(...line.map((p) => (p[0] - a[0]) * q[0] + (p[1] - a[1]) * q[1]));
  });
}

const LUNA_KNEE = 493;    // the height of her knee joint standing in the App, mm: the heights above follow it on another coach
/** Every line of BENDS for this coach. bent: false measures her standing only. */
export function bentBody(model, { waiting = {}, bent = true, easeSkin = true, places = {} } = {}) {
  const coach = bentCoach(model, { easeSkin }), got = {}, set = (id, side, value, where) => { places[`${id}｜${side}｜${where.split('，')[0]}`] = +value.toFixed(1); const g = (got[id] ||= {}); if (g[side] === undefined || value > g[side]) { g[side] = value; (g.where ||= {})[side] = where; } };
  coach.stand(); for (const [s, S] of SIDES) { const e = legEdges(coach, S), k = coach.joint(S + 'Leg').y / LUNA_KNEE; set('calf-bulge', s, calfBulge(e, k).mm, '站姿'); set('knee-step', s, kneeStep(e, k).mm, '站姿'); }
  if (bent) for (const { id, t } of holds()) { coach.hold(id, t); for (const [s, S] of SIDES) { const h = hinge(coach, [S + 'UpLeg', S + 'Leg', S + 'Foot', S + 'Toe'], S + 'UpLeg', S + 'Leg', S + 'Foot', [45, 120]); if (h.ring) set('knee-corner', s, corner(h.ring).deg, `${id} ${t} 秒，彎 ${Math.round(h.bend)} 度`);
      const e = hinge(coach, [S + 'Arm', S + 'ForeArm'], S + 'Arm', S + 'ForeArm', S + 'Hand', [60, 110]); if (e.ring) set('elbow-corner', s, corner(e.ring, 60).deg, `${id} ${t} 秒，彎 ${Math.round(e.bend)} 度`); }
    const g = gap(coach); if (g) SIDES.forEach(([s], i) => set('crotch-lump', s, g[i], `${id} ${t} 秒`));
    const l = thighs(coach); if (l) SIDES.forEach(([s], i) => { if (l[i].dent !== undefined) set('hip-dent', s, l[i].dent, `${id} ${t} 秒`); if (l[i].hump !== undefined) set('hip-hump', s, l[i].hump, `${id} ${t} 秒`); set('hip-knob', s, l[i].knob, `${id} ${t} 秒`); if (l[i].inside !== undefined) set('knee-inside', s, l[i].inside, `${id} ${t} 秒`); });
    const h = seat(coach); if (h) for (const [s] of SIDES) set('hip-corner', s, corner(h.ring, 130, h.u).deg, `${id} ${t} 秒，彎 ${Math.round(h.bend)} 度`); }
  return BENDS.map((b) => { const g = got[b.id] || {}, w = waiting[b.id], one = (v, side) => (v === undefined ? 'none' : v <= b.hi ? 'ok' : w && v <= w[side] + 1 ? 'wait' : 'FAIL'), states = [one(g.right, 'right'), one(g.left, 'left')];
    const state = b.listed ? 'list' : ['FAIL', 'wait', 'none', 'ok'].find((q) => states.includes(q)); return { ...b, ...g, state, fix: state === 'wait' ? w.fix : undefined, done: state === 'ok' && !!w }; });
}

/** Whose each line out of range is: the same lines with the GLB's own skin, bent plainly (easeSkin false). Out there too: the model's shape or its joints; only in the App: this program's. */
export function whose(rows, plainRows) { return rows.filter((r) => r.state === 'FAIL' || r.state === 'wait').map((r) => { const p = plainRows.find((q) => q.id === r.id), most = (q) => Math.max(q.right, q.left); return { id: r.id, part: r.part, what: r.what, app: most(r), plain: most(p), by: most(p) > r.hi ? 'model' : 'program' }; }); }
export const whoseText = (w) => `${w.part}（${w.id}）：${w.by === 'model' ? '模型的問題' : '我們的程式造成的'}（App 裡 ${w.app.toFixed(1)}，模型自己彎 ${w.plain.toFixed(1)}）`;

export const BENT_HEAD = Object.freeze(['部位', '量什麼', '量到（右／左）', '真人（平均）', '最多放行', '判斷', '真人照片']);
const two = (r) => (r.right === undefined ? '沒量到' : r.one ? `${r.right.toFixed(1)} ${r.unit}` : `${r.right.toFixed(1)}／${r.left.toFixed(1)} ${r.unit}`);
export const bentCells = (r) => [r.part, r.what, two(r), `${r.mean}（${r.from.split('；')[0]}：${r.real.join('、')}）`, r.listed ? '—' : String(r.hi), { ok: '在範圍內', wait: `不在範圍，已知，等修（${r.fix}）`, FAIL: '沒過', none: '沒量到', list: `只列出：${r.listed}` }[r.state], `[照片](${PHOTOS[r.photo].drive})，[來源](${PHOTOS[r.photo].page})`];
export const bentMarkdown = (rows) => [BENT_HEAD, BENT_HEAD.map(() => '---'), ...rows.map(bentCells)].map((c) => `| ${c.join(' | ')} |`).join('\n');

// The range of real women says whether a place could be a person's; it does not say that a new GLB is no worse than the one it replaces (ChengYeh, 2026-12-29: 「why check do not work?」:
// one with a new corner on her hip was within every range). So every place at every hold is also held against the Luna of today, tests/helpers/luna-now.json:
// marked where it is WORSE by this much (in the line's own unit) and further out than the mean of real women (a line with no range of its own: wherever it is). Under it is what the measuring itself moves.
export const WORSE = Object.freeze({ 'calf-bulge': 3, 'knee-step': 2, 'knee-corner': 4, 'hip-corner': 4, 'crotch-lump': 3, 'hip-dent': 3, 'hip-hump': 4, 'hip-knob': 2, 'knee-inside': 4 });
/** What got clearly worse from one Luna's places to another's, the worst first: { id, side, where, was, is, unit, part, what }. */
export function worse(was, is) {
  const out = []; for (const [key, v] of Object.entries(is)) { const [id, side, where] = key.split('｜'), b = BENDS.find((q) => q.id === id), old = was[key]; if (old === undefined || !WORSE[id] || v - old < WORSE[id] || (!b.listed && v <= b.mean)) continue; out.push({ id, side, where, was: old, is: v, unit: b.unit, part: b.part, what: b.what, times: (v - old) / WORSE[id] }); }
  return out.sort((a, b) => b.times - a.times);
}
export const worseText = (w) => `${w.part}（${w.id}）${w.side === 'right' ? '右' : '左'}，${w.where}：${w.was} → ${w.is} ${w.unit}`;
