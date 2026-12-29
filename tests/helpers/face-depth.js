// How deep Luna's face is, mm behind the tip of her nose, mouth closed, beside real women's numbers (ChengYeh, 2026-12-29: 「Luna 的頭和臉太平」, issues 2949, 2953,
// 2954). Until then tools/coach-glb/face_depth.py only drew the depth and nothing said yes or no. The places are Luna's own: x from her middle, y the height in the
// GLB, mm; her features stay where they are, only their depth changes. Where the numbers come from: docs/REAL_BODY.md. Used by scripts/glb-ok.mjs and tests/face-depth.test.js.
import { createHash } from 'node:crypto';
import * as THREE from 'three';

const MIDDLE = .9;   // her own mirror line, mm: left and right are then .4 mm apart on average (face_depth.py's own is 2 mm off)
export const FACE = Object.freeze([
  { id: 'nose-side', part: '鼻子旁邊', x: 20, y: [1474, 1474], east: '21', west: '29', goal: 25, lo: 22, hi: 29 },
  { id: 'cheek', part: '臉頰（瞳孔下方）', x: 30, y: [1478, 1478], east: '28', west: '31', goal: 28, lo: 26, hi: 31 },
  { id: 'under-eye', part: '眼睛下面', x: 30, y: [1489, 1489], east: '沒有', west: '35', goal: 29, lo: 27.5, hi: 35 },
  { id: 'cheekbone', part: '顴骨', x: 47, y: [1480, 1480], east: '沒有', west: '37', goal: 35, lo: 33.5, hi: 38 },
  { id: 'nose-root', part: '鼻根', x: 0, y: [1508, 1524], deepest: true, east: '24', west: '沒有', goal: 24, lo: 22.5, hi: 27 },
  { id: 'upper-lip', part: '上唇', x: 0, y: [1436, 1446], east: '10', west: '12', goal: 15, lo: 9, hi: 16 },
  { id: 'chin', part: '下巴', x: 0, y: [1402, 1408], east: '19', west: '19', goal: 23, lo: 16, hi: 24.5 },
  { id: 'lip-groove', part: '唇下凹，比下巴更凹多少', x: 0, y: [1414, 1424], deepest: true, than: 'chin', east: '2', west: '3', goal: 2, lo: .5, hi: 5 },
  { id: 'light', part: '臉上記的方向和真的表面差幾度', goal: 0, lo: 0, hi: 8, unit: '度', east: '—', west: '—' },
]);
// As in bent-body.js: only the Luna of this very file may wait for what is known.
export const FACE_WAITS_FOR = '2e3760e77a5e', FACE_WAITING = Object.freeze({ 'nose-side': '#2949', cheek: '#2949', 'under-eye': '#2949', cheekbone: '#2949', 'nose-root': '#2949', 'upper-lip': '#2949', chin: '#2949', 'lip-groove': '#2949', light: '#2949' });
export const faceWaiting = (file) => (createHash('sha256').update(file).digest('hex').startsWith(FACE_WAITS_FOR) ? FACE_WAITING : {});

/** Her skin with the mouth closed as in the App at rest: [{ P: Float32Array mm, N, index }]. null: not a Luna this was measured on. */
function skinOf(model) {
  const out = []; let lip = false; model.traverse((o) => { if (!o.isMesh || !/^(Head|LipPatch|)$/.test(o.material.name) || !o.geometry.index) return; lip ||= o.material.name === 'LipPatch';
    const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, m = o.geometry.morphAttributes.position?.[o.morphTargetDictionary?.mouthClosed ?? -1], P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { P[i * 3] = (p.getX(i) + (m ? m.getX(i) : 0)) * 1000 - MIDDLE; P[i * 3 + 1] = (p.getY(i) + (m ? m.getY(i) : 0)) * 1000; P[i * 3 + 2] = (p.getZ(i) + (m ? m.getZ(i) : 0)) * 1000; N.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); }
    out.push({ P, N, index: o.geometry.index.array }); });
  return lip ? out : null;
}
/** The nearest skin seen straight from the front at x, y. */
function nearest(skin, x, y) {
  let z = -Infinity; for (const { P, index } of skin) for (let t = 0; t < index.length; t += 3) { const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ax = P[a] - x, ay = P[a + 1] - y, bx = P[b] - x, by = P[b + 1] - y, cx = P[c] - x, cy = P[c + 1] - y;
    if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0) || (ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0)) continue; const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(d) < 1e-9) continue;
    const u = (bx * cy - cx * by) / d, v = (cx * ay - ax * cy) / d, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue; z = Math.max(z, u * P[a + 2] + v * P[b + 2] + w * P[c + 2]); }
  return z;
}
/** How far the way each point is said to face (its normal: all the light has to go by) is from the surface it lies on: the middle one of the front of the face from the lip up, degrees. */
function facing(skin) {
  const sum = new Map(), key = (P, i) => `${Math.round(P[i] * 200)},${Math.round(P[i + 1] * 200)},${Math.round(P[i + 2] * 200)}`, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = (P, i, v) => v.set(P[i], P[i + 1], P[i + 2]);
  for (const { P, index } of skin) for (let t = 0; t < index.length; t += 3) { const i = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]; if (P[i[0] + 1] < 1440 || P[i[0] + 1] > 1510 || P[i[0] + 2] < 30) continue; at(P, i[0], a); at(P, i[1], b).sub(a); at(P, i[2], c).sub(a); b.cross(c); for (const j of i) { const k = key(P, j), s = sum.get(k); if (s) s.add(b); else sum.set(k, b.clone()); } }
  const off = []; for (const { P, N } of skin) for (let i = 0; i < P.length; i += 3) { const x = Math.abs(P[i]), y = P[i + 1]; if (y < 1455 || y > 1498 || x > 50 || x < 6 || P[i + 2] < 40) continue; const s = sum.get(key(P, i)); if (s?.lengthSq() > 0) off.push(at(N, i, a).angleTo(s) * 180 / Math.PI); }
  off.sort((p, q) => p - q); return off[off.length >> 1];
}
/** Every line of FACE: { …, right, left, state }. right: her own. Empty for a coach it was not measured on. */
export function faceDepth(model, waiting = {}) {
  const skin = skinOf(model); if (!skin) return [];
  let tip = -Infinity; for (let y = 1462; y <= 1482; y += 2) for (let x = -4; x <= 4; x += 2) tip = Math.max(tip, nearest(skin, x, y));
  const got = {}, one = (r, x) => { const all = []; for (let y = r.y[0]; y <= r.y[1]; y += 2) all.push(tip - nearest(skin, x, y)); return (r.deepest ? Math.max : Math.min)(...all) - (r.than ? got[r.than].left : 0); };
  return FACE.map((r) => { const v = r.y ? { right: one(r, -r.x), left: one(r, r.x) } : { right: facing(skin) }; v.left ??= v.right; got[r.id] = v; const ok = (n) => n >= r.lo && n <= r.hi, state = ok(v.right) && ok(v.left) ? 'ok' : waiting[r.id] ? 'wait' : 'FAIL'; return { unit: '毫米', ...r, ...v, state, fix: waiting[r.id] }; });
}
export const FACE_HEAD = Object.freeze(['臉的深度，比鼻尖後面', '量到（右／左）', '東亞女性', '西方女性', '目標', '放行範圍', '判斷']);
export const faceCells = (r) => [r.part, r.x ? `${r.right.toFixed(1)}／${r.left.toFixed(1)} ${r.unit}` : `${r.left.toFixed(1)} ${r.unit}`, r.east, r.west, String(r.goal), `${r.lo} 到 ${r.hi}`, { ok: '在範圍內', wait: `不在範圍，已知，等修（${r.fix}）`, FAIL: '沒過' }[r.state]];
