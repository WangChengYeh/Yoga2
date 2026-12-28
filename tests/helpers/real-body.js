// Every part of the coach's body beside real women: what she measures, the suggested value, the range that is let through and the difference
// (ChengYeh, 2026-12-29: 「把每一段的量測跟真人的建議值都做成這樣」「以後一個 GLB 進來就是要查這些」). Used by scripts/glb-ok.mjs,
// scripts/real-body.mjs and tests/real-body.test.js. docs/REAL_BODY.md says where the numbers come from and how far to trust them: they are a
// reference put together from body surveys and photographs, not a standard.
import * as THREE from 'three';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';

export const SOURCES = Object.freeze({
  korea: '韓國國家人體尺寸調查第 6 次（2010），20 到 29 歲女性 611 位，平均身高 160.3 公分',
  students: '韓國女大學生 150 位（小腿、膝蓋的寬和厚）',
  busan: '韓國釜山 20 到 24 歲女學生 124 位，平均身高 160.5 公分',
  japan: '日本女大學生 60 位',
  hand: '香港和日本成年女性',
  scans: '亞洲門市的女性腳掃描 10,733 份，最多人是 235 毫米；沒有公布標準差，範圍取上下 15 毫米',
  shoulder: '6 張女性側面照，換算成 Luna 的手臂粗細',
  arm: '5 張女性側面照',
  heel: '5 張女性側面照',
  hip: '髖關節位置的研究公式',
});

// mean and sd in millimetres. A survey lets through mean ± 2 sd (about 19 of 20 women); photographs their lowest to highest, 4 mm wider on each
// side for reading them. listed: shown and never judged, with the reason.
const survey = (mean, sd, from) => ({ mean, lo: Math.round(mean - 2 * sd), hi: Math.round(mean + 2 * sd), from });
const photos = (lo, hi, mean, from) => ({ mean, lo: lo - 4, hi: hi + 4, from });
export const PARTS = Object.freeze([
  { id: 'neck', part: '脖子', what: '最細一圈', ...survey(316, 20, 'japan'), listed: '資料沒寫量在脖子哪個高度' },
  { id: 'shoulder-front', part: '肩膀', what: '手臂根部比上臂前緣往前鼓多少（站姿）', ...photos(0, 6, 3, 'shoulder') },
  { id: 'shoulder-skin', part: '肩膀', what: '最前面的皮膚比上臂前緣往前多少（站姿）', ...photos(6, 37, 25, 'shoulder') },
  { id: 'shoulder-depth', part: '肩膀', what: '前後總厚（站姿）', ...photos(126, 145, 136, 'shoulder') },
  { id: 'arm-hang', part: '手臂', what: '垂下來時，上臂後緣在背的前面多少（站姿）', ...photos(0, 30, 13, 'arm') },
  { id: 'back', part: '背', what: '上背比後腰往後多少', listed: '沒有找到真人數字' },
  { id: 'upper-arm', part: '上臂', what: '中段一圈', ...survey(251, 22.2, 'korea') },
  { id: 'elbow', part: '手肘', what: '一圈（伸直）', ...survey(224.7, 13.6, 'busan') },
  { id: 'forearm', part: '前臂', what: '最粗一圈', ...survey(212, 17, 'japan') },
  { id: 'wrist', part: '手腕', what: '最細一圈', ...survey(146, 7.1, 'korea') },
  { id: 'hand', part: '手', what: '手腕關節到中指尖', ...survey(165, 9, 'hand') },
  { id: 'waist', part: '腰', what: '最細一圈', ...survey(700, 60.7, 'korea') },
  { id: 'hip-width', part: '臀', what: '左右寬', ...survey(322, 16.1, 'korea') },
  { id: 'hip-depth', part: '臀', what: '前後厚', ...survey(210, 16.4, 'korea') },
  { id: 'hip-girth', part: '臀', what: '一圈（臀部最翹的高度）', ...survey(914, 47.3, 'korea') },
  { id: 'hip-joint', part: '髖', what: '髖關節點離身體中線', mean: 80, lo: 71, hi: 89, from: 'hip', listed: '骨架的位置，現在規定不動' },
  { id: 'thigh', part: '大腿', what: '最粗一圈', ...survey(546, 38, 'korea') },
  { id: 'knee-girth', part: '膝蓋', what: '一圈', ...survey(349, 19.8, 'korea') },
  { id: 'knee-width', part: '膝蓋', what: '左右寬', ...survey(102, 7, 'students') },
  { id: 'knee-depth', part: '膝蓋', what: '前後厚', ...survey(105, 7, 'students') },
  { id: 'calf-girth', part: '小腿', what: '最粗一圈', ...survey(338, 21, 'students') },
  { id: 'calf-depth', part: '小腿', what: '前後厚', ...survey(103, 6, 'students') },
  { id: 'leg-min', part: '腳踝', what: '小腿最細一圈', ...survey(207, 12, 'korea') },
  { id: 'ankle', part: '腳踝', what: '踝骨一圈', ...survey(231, 10.8, 'korea') },
  { id: 'heel', part: '腳跟', what: '腳跟在腳踝後緣的後面多少', ...photos(0, 13, 7, 'heel') },
  { id: 'foot', part: '腳', what: '腳長', mean: 235, lo: 220, hi: 250, from: 'scans' },
]);

// The heights below are Luna's, off the floor; another coach's follow the height of her knee joint.
const LUNA_KNEE = 453.7;

// Not yet fixed on the Luna in the app: { right, left } as she measures now. A GLB that is outside the range there and no further from it than this
// waits for the fix and is let through; one that is further out fails. Take a line out, or bring it closer, in the PR that fixes it: scripts/real-body.mjs
// says when a line is no longer needed.
export const WAITING = Object.freeze({
  'shoulder-front': { right: 17.4, left: 25, fix: '#2941' },
  'shoulder-skin': { right: 29, left: 42, fix: '#2941' },
  'shoulder-depth': { right: 169, left: 174, fix: '#2941' },
  'arm-hang': { right: 37, left: 29, fix: 'App 的站姿，#2943' },
  'calf-girth': { right: 387, left: 387, fix: '#2945' },
  'calf-depth': { right: 132, left: 132, fix: '#2945' },
  'knee-depth': { right: 131, left: 131, fix: '#2945' },
  heel: { right: -9.3, left: -8.5, fix: '#2945' },
  foot: { right: 209, left: 209, fix: '#2945' },
});

/** The numbers are of women: 阿中 (a man) and 阿橘 (a cat) are measured by none of them. */
export const comparable = (path) => !/(^|[\\/])coaches[\\/](man|orange)\.glb$/.test(path);

const SIDES = [['right', 'Right', -1], ['left', 'Left', 1]];
const span = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
/** The length of a tape pulled tight round these points of a plane, [u, v]. */
export function tape(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const hull = [...half(p), ...half(p.reverse())];
  return hull.reduce((sum, q, i) => sum + Math.hypot(q[0] - hull[(i + 1) % hull.length][0], q[1] - hull[(i + 1) % hull.length][1]), 0);
}

function bodyOf(model) {
  let named, most;
  model.traverse((o) => { if (!o.isSkinnedMesh) return; if (o.material?.name === 'Body') named = o; if (!most || o.geometry.attributes.position.count > most.geometry.attributes.position.count) most = o; });
  return named || most;
}
/** Body's points in the world, in millimetres, as the model stands now. */
function skin(model, mesh) {
  model.updateMatrixWorld(true); const n = mesh.geometry.attributes.position.count, P = new Float64Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000).toArray(P, i * 3);
  return P;
}
const jointAt = (model, name) => { let b; model.traverse((o) => { if (o.isBone && !b && o.name.replace(/^mixamorig:?/, '') === name) b = o; }); if (!b) throw new Error('missing bone: ' + name); return b.getWorldPosition(new THREE.Vector3()).multiplyScalar(1000); };

/** Where the mesh's edges cross the plane axis = at (axis 0 x, 1 y, 2 z): the points of the section. */
function sections(P, index) {
  const seen = new Set(), E = [], n = P.length / 3;
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const a = index[t + k], b = index[t + (k + 1) % 3], key = a < b ? a * n + b : b * n + a; if (!seen.has(key)) { seen.add(key); E.push(a, b); } }
  return (axis, at, keep = () => true) => {
    const out = [];
    for (let e = 0; e < E.length; e += 2) {
      const a = E[e] * 3, b = E[e + 1] * 3, da = P[a + axis] - at, db = P[b + axis] - at; if ((da < 0) === (db < 0)) continue;
      const k = da / (da - db), q = [0, 1, 2].map((c) => P[a + c] + (P[b + c] - P[a + c]) * k); if (keep(q)) out.push(q);
    }
    if (out.length < 3) return null;
    const [u, v] = [0, 1, 2].filter((c) => c !== axis), U = span(out.map((q) => q[u])), V = span(out.map((q) => q[v]));
    return { at, u: U[1] - U[0], v: V[1] - V[0], back: V[0], girth: tape(out.map((q) => [q[u], q[v]])) };
  };
}
const every = (from, to, step, f) => { const out = []; for (let x = from; x <= to + 1e-6; x += step) { const q = f(x); if (q) out.push(q); } return out; };
const most = (list, key) => list.reduce((a, b) => (b[key] > a[key] ? b : a)), least = (list, key) => list.reduce((a, b) => (b[key] < a[key] ? b : a));

function measureAtRest(model) {
  const mesh = bodyOf(model), P = skin(model, mesh), cut = sections(P, mesh.geometry.index.array), J = (n) => jointAt(model, n), out = {};
  const knee = (J('LeftLeg').y + J('RightLeg').y) / 2, hip = (J('LeftUpLeg').y + J('RightUpLeg').y) / 2, neck = J('Neck').y, head = J('Head').y, k = knee / LUNA_KNEE;
  const trunk = (q) => Math.abs(q[0]) < 200;
  let crotch = Infinity; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < 11) crotch = Math.min(crotch, P[i + 1]);
  // below the jaw: higher up the skin of the neck is part of the head's mesh
  out.neck = least(every(neck, neck + (head - neck) * .4, 3, (y) => cut(1, y, (q) => Math.abs(q[0]) < 90)), 'girth').girth;
  const waist = least(every(hip + 60, hip + 260, 5, (y) => cut(1, y, trunk)), 'girth'), hips = most(every(crotch, hip + 60, 5, (y) => cut(1, y, trunk)), 'v');   // where the buttocks stand out furthest
  Object.assign(out, { waist: waist.girth, 'hip-width': hips.u, 'hip-depth': hips.v, 'hip-girth': hips.girth });
  const middle = (q) => Math.abs(q[0]) < 50;
  out.back = Math.max(...every(waist.at - 60, waist.at + 40, 5, (y) => cut(1, y, middle)).map((q) => q.back)) - Math.min(...every(waist.at + 100, neck - 80, 5, (y) => cut(1, y, middle)).map((q) => q.back));
  for (const [side, bone, s] of SIDES) {
    const set = (id, v) => { (out[id] ||= {})[side] = v; }, leg = (y) => cut(1, y, (q) => q[0] * s > 5);
    const a = J(bone + 'Arm'), e = J(bone + 'ForeArm'), h = J(bone + 'Hand'), arm = (x) => cut(0, x, (q) => Math.abs(q[1] - e.y) < 110), L = Math.abs(h.x - e.x);
    set('upper-arm', arm((a.x + e.x) / 2).girth); set('elbow', arm(e.x).girth);
    const fore = every(.1, 1.12, .02, (f) => arm(e.x + s * L * f)); set('forearm', most(fore.slice(0, 26), 'girth').girth); set('wrist', least(fore.slice(26), 'girth').girth);
    let tip = 0; for (let i = 0; i < P.length; i += 3) if (P[i] * s > Math.abs(h.x)) tip = Math.max(tip, Math.hypot(P[i] - h.x, P[i + 1] - h.y, P[i + 2] - h.z)); set('hand', tip);
    set('hip-joint', Math.abs(J(bone + 'UpLeg').x));
    set('thigh', most(every(crotch - 120 * k, crotch - 10, 5, leg), 'girth').girth);
    const kn = leg(444 * k), calf = most(every(250 * k, 400 * k, 3, leg), 'girth'); set('knee-girth', kn.girth); set('knee-width', kn.u); set('knee-depth', kn.v); set('calf-girth', calf.girth); set('calf-depth', calf.v);
    set('leg-min', least(every(110 * k, 170 * k, 3, leg), 'girth').girth); set('ankle', leg(J(bone + 'Foot').y).girth);
    set('heel', Math.max(...every(85 * k, 150 * k, 5, leg).map((q) => q.back)) - Math.min(...every(12 * k, 45 * k, 3, leg).map((q) => q.back)));
    const foot = []; for (let i = 0; i < P.length; i += 3) if (P[i] * s > 40 * k && P[i + 1] < 45 * k) foot.push(P[i + 2]); const f = span(foot); set('foot', f[1] - f[0]);
  }
  return out;
}

/** The picture painted on the body, or null when nothing here can decode it. decode(jpeg bytes) -> { width, height, data: RGBA }. */
function painted(file, decode) {
  if (!file || !decode) return null;
  const n = file.readUInt32LE(12), j = JSON.parse(file.subarray(20, 20 + n).toString()), bin = file.subarray(28 + n), m = j.materials.find((q) => q.name === 'Body'), t = m?.pbrMetallicRoughness?.baseColorTexture;
  if (!t) return null; const v = j.bufferViews[j.images[j.textures[t.index].source].bufferView];
  return decode(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
}

/** The shoulder and the hanging arm, in the App's standing pose, seen from the side (the way of issue 2941's ab.py). */
function measureStanding(model, rest, picture) {
  prepareStandingCoach(model)(0, 'y1-mountain', coachMotionAt('y1-mountain', 0));
  const mesh = bodyOf(model), P = skin(model, mesh), { skinIndex, skinWeight, uv } = mesh.geometry.attributes, index = mesh.geometry.index.array, out = {};
  const armBone = mesh.skeleton.bones.map((b) => { const m = /^(?:mixamorig:?)?(Left|Right)(?:Arm|Fore|Hand)/.exec(b.name); return m ? m[1] : null; }), share = { Left: new Float32Array(P.length / 3), Right: new Float32Array(P.length / 3) };
  for (let i = 0; i < P.length / 3; i++) for (let c = 0; c < 4; c++) { const side = armBone[skinIndex.getComponent(i, c)]; if (side) share[side][i] += skinWeight.getComponent(i, c); }
  // the crossing of one triangle with a height: its two ends, each [x, z, u, v]
  const ends = (t, y) => { const r = []; for (let k = 0; k < 3; k++) { const a = index[t + k], b = index[t + (k + 1) % 3], da = P[a * 3 + 1] - y, db = P[b * 3 + 1] - y; if ((da < 0) === (db < 0)) continue; const f = da / (da - db), at = (x, w) => x + (w - x) * f; r.push([at(P[a * 3], P[b * 3]), at(P[a * 3 + 2], P[b * 3 + 2]), at(uv.getX(a), uv.getX(b)), at(uv.getY(a), uv.getY(b))]); } return r; };
  const depth = (tris, y) => span(tris.flatMap((t) => ends(t, y)).map((q) => q[1]));
  const line = (xs, ys) => { const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n, m = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0); return (x) => my + m * (x - mx); };
  for (const [side, bone, s] of SIDES) {
    const set = (id, v) => { (out[id] ||= {})[side] = v; }, a = jointAt(model, bone + 'Arm'), arm = [], trunk = [];
    for (let t = 0; t < index.length; t += 3) {
      const q = [index[t], index[t + 1], index[t + 2]], mine = q.map((i) => share[bone][i]), any = q.map((i) => share.Left[i] + share.Right[i]);
      if ((mine[0] + mine[1] + mine[2]) / 3 > .45 && q.every((i) => rest[i * 3] * s > 100)) arm.push(t);
      if (Math.max(...any) < .3) trunk.push(t);
    }
    const mid = [-150, -155, -160, -165, -170, -175, -180, -185, -190, -195, -200, -205], edge = line(mid, mid.map((o) => depth(arm, a.y + o)[1]));   // the front of the upper arm, carried on upwards
    set('arm-hang', depth(arm, a.y - 150)[0] - depth(trunk, a.y - 150)[0]);
    const step = .5, wide = 500, from = a.z - 125, front = [], own = []; let first = -Infinity, last = Infinity;
    for (let o = 5; o >= -60; o -= 5) {
      const y = a.y + o, far = new Float32Array(wide).fill(-Infinity), ink = new Array(wide);      // what the side view shows at this height, every half millimetre
      for (let t = 0; t < index.length; t += 3) {
        const r = ends(t, y); if (r.length < 2 || Math.max(r[0][0] * s, r[1][0] * s) <= 0) continue; const [p, q] = r[0][1] < r[1][1] ? r : [r[1], r[0]];
        for (let i = Math.max(0, Math.ceil((p[1] - from) / step)); i < wide && from + i * step <= q[1]; i++) { const f = q[1] === p[1] ? 0 : (from + i * step - p[1]) / (q[1] - p[1]), x = (p[0] + (q[0] - p[0]) * f) * s; if (x > far[i]) { far[i] = x; ink[i] = [p[2] + (q[2] - p[2]) * f, p[3] + (q[3] - p[3]) * f]; } }
      }
      const seen = (i) => i < wide && far[i] > -Infinity, start = Math.round((a.z - from) / step);
      const cloth = (i) => { if (!picture) return false; const { width: w, height: h, data } = picture, wrap = (x) => x - Math.floor(x), k = 4 * (Math.min(h - 1, Math.floor(wrap(ink[i][1]) * h)) * w + Math.min(w - 1, Math.floor(wrap(ink[i][0]) * w))); return data[k + 2] - data[k] > -8; };
      let bare = start; while (seen(bare) && !cloth(bare)) bare++;                                 // forward to the top's edge, or to where the body ends
      let round = start; while (seen(round + 1) && Math.abs(far[round + 1] - far[round]) < 5) round++;   // forward as long as it is still the arm's own surface
      let rear = 0; while (!seen(rear)) rear++;
      const skinAt = from + bare * step, armAt = from + Math.min(round, bare) * step; front.push(skinAt - edge(o)); if (o <= -20 && o >= -40) own.push(armAt - edge(o)); first = Math.max(first, skinAt); last = Math.min(last, from + rear * step);
    }
    set('shoulder-front', own.reduce((x, y) => x + y) / own.length);
    if (picture) { set('shoulder-skin', Math.max(...front)); set('shoulder-depth', first - last); }
  }
  return out;
}

/** What one value is beside a part's numbers: 'ok', 'wait' (a known one, no worse than before), 'FAIL', or 'list' (shown only). */
export function judge(part, side, value, waiting = WAITING) {
  if (part.listed) return 'list'; if (value === undefined) return 'none';
  const off = Math.max(part.lo - value, value - part.hi, 0); if (off === 0) return 'ok';
  const known = waiting[part.id]?.[side]; if (known === undefined) return 'FAIL';
  const before = Math.max(part.lo - known, known - part.hi, 0), same = (value < part.lo) === (known < part.lo);
  return same && off <= before + 1 ? 'wait' : 'FAIL';      // 1 mm: what the same body measures differently in another export
}

/** Every part, measured: [{ ...part, right, left, diff, state: 'ok' | 'wait' | 'FAIL' | 'list' | 'none', fix }]. A part with one value for the whole
 *  body has it in both. The model is stood up here (standing: false leaves the shoulder and the hanging arm out): load another to go on with. file and decode: for the three that need the painted top's edge. */
export function realBody(model, file = null, decode = null, { waiting = WAITING, standing = true } = {}) {
  const mesh = bodyOf(model), rest = skin(model, mesh), got = measureAtRest(model); if (standing) Object.assign(got, measureStanding(model, rest, painted(file, decode)));
  return PARTS.map((part) => {
    const g = got[part.id], one = typeof g === 'number', right = one ? g : g?.right, left = one ? g : g?.left, states = [judge(part, 'right', right, waiting), judge(part, 'left', left, waiting)];
    const state = ['FAIL', 'wait', 'none', 'list', 'ok'].find((q) => states.includes(q)), off = (v) => (v === undefined || part.mean === undefined ? undefined : v - part.mean);
    return { ...part, one, right, left, diff: { right: off(right), left: off(left) }, state, fix: state === 'wait' ? waiting[part.id].fix : undefined, done: state === 'ok' && !!waiting[part.id] };
  });
}

const mm = (v) => (v === undefined ? '沒量' : (Math.abs(v) < 60 && v % 1 ? v.toFixed(1) : String(Math.round(v))).replace('-', '−')), plus = (v) => (v === undefined ? '—' : (Math.round(v) > 0 ? '+' : '') + String(Math.round(v)).replace('-', '−'));
const WORD = { ok: '在範圍內', FAIL: '**沒過**', list: '只列出', none: '沒量到' };
/** A row as words: [part, what, right, left, suggested, range, difference, verdict]. */
export const cells = (r) => [r.part, r.what, r.one ? mm(r.right) : `${mm(r.right)}／${mm(r.left)}`, r.mean === undefined ? '—' : mm(r.mean), r.mean === undefined ? '—' : `${mm(r.lo)} 到 ${mm(r.hi)}`, r.one ? plus(r.diff.right) : `${plus(r.diff.right)}／${plus(r.diff.left)}`, r.state === 'wait' ? `不在範圍，已知，等修（${r.fix}）` : r.state === 'list' ? `只列出：${r.listed}` : WORD[r.state]];
export const HEAD = ['部位', '量什麼', '量到（右／左）', '真人建議值', '放行範圍', '差多少（右／左）', '判斷'];
export const markdown = (rows) => [HEAD, HEAD.map(() => '---'), ...rows.map(cells)].map((c) => `| ${c.join(' | ')} |`).join('\n');
