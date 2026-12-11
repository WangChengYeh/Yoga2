// 沙灘's show: the beach volleyball match of the Avatar demo, she against her double (timeline only;
// the posing, ball and camera are in shows/beach.js). Ported from WangChengYeh/Avatar demo/beach.js
// @ fdd5300 lines 20–31 (time, rallies), 72–106 (poses, each player's schedule) and 152 (calls).
import * as THREE from 'three';
const V3 = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), rad = THREE.MathUtils.degToRad, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); }, mix = (a, b, u) => a + (b - a) * u;
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), axis = (v, a) => Q().setFromAxisAngle(v, a);
// The demo's 60 s → the 30 s played (cuts.json "beach").
export const CUTS = Object.freeze([[0, 4], [11, 19], [38, 52], [56, 60]]);
export const SECONDS = Math.round(CUTS.reduce((s, [a, b]) => s + b - a, 0) * 100) / 100;
export const cutAt = s => { for (const [a, b] of CUTS) { if (s < b - a) return a + s; s -= b - a; } return CUTS.at(-1)[1] - 1e-3; };
// ---------------------------------------------------------------- 時間：決勝扣球放慢（影片 45.35–48.35 秒走比賽的 0.9 秒）
const SL = [45.35, 48.35, .3], simOf = (t) => t < SL[0] ? t : t < SL[1] ? SL[0] + (t - SL[0]) * SL[2] : t - (SL[1] - SL[0]) * (1 - SL[2]);
// 每次擊球：[比賽時間, 誰（A 她、B 分身、G 落地）, 動作, x, z]；一列是一球
const RALLY = [
  [[9, 'A', 'serve', -5.6, .3], [10.35, 'B', 'dig', 4, -.4], [11.55, 'B', 'set', 2.4, -.2], [12.75, 'B', 'spike', 1.1, .3], [13.4, 'A', 'dig', -3.6, -.3], [14.75, 'A', 'set', -2.2, .2], [15.95, 'A', 'spike', -.95, .1], [16.5, 'G', '', 4.6, -.9]],
  [[22.5, 'B', 'serve', 5.6, .2], [23.85, 'A', 'dig', -3.9, .5], [25.1, 'A', 'set', -2.2, .2], [26.3, 'A', 'spike', -1, -.1], [26.95, 'B', 'dive', 3.9, .7], [28.4, 'B', 'set', 2.3, .2], [29.6, 'B', 'spike', 1.1, 0], [30.25, 'A', 'dig', -3.5, -.6], [31.6, 'A', 'set', -2.1, -.2], [32.8, 'A', 'tip', -.7, 0], [33.65, 'G', '', 1.5, -.7]],
  [[38.6, 'A', 'serve', -5.6, .3], [39.95, 'B', 'dig', 4.1, .4], [41.15, 'B', 'set', 2.4, 0], [42.35, 'B', 'spike', 1.1, -.2], [43, 'A', 'dive', -4.2, .8], [44.6, 'A', 'set', -2.3, .2], [46, 'A', 'spike', -.95, 0], [46.55, 'G', '', 5.2, .8]]];
const CUT = [0, 20.2, 36.4, 99], END = 50.4;                // 每一球的開始（鏡頭切換時換位置）；END：比賽時間，收尾走到鏡頭前
// ---------------------------------------------------------------- 姿勢：手的位置是離脖子多遠（x 左右往外、y 往上、z 往前），腳、蹲、前傾、轉身都是數字，用反向運動學擺出來
const arm = (x, y, z, px = 0, py = -.4, pz = 0, ex = .5, ey = -.8, ez = -.5) => [x, y, z, px, py, pz, ex, ey, ez];
const POSE = {
  rest: { L: arm(.25, -.37, .05, -1, 0, 0, .3, -.3, -1) }, hold: { L: arm(.14, -.17, .27, 0, 1, 0), R: arm(.25, -.36, .05, -1, 0, 0, .3, -.3, -1), drop: .03 },
  ready: { L: arm(.17, -.20, .27, -.4, .6, .5), drop: .16, lean: 22, w: .24, hb: .07, fl: .06, fr: -.06 }, dig: { L: arm(.032, -.20, .315, -.35, 1, .1, .2, -1, 0), drop: .25, lean: 26, w: .27, hb: .10, fl: .12, fr: -.10 }, digUp: { L: arm(.032, -.06, .345, -.35, 1, 0, .2, -1, 0), drop: .10, lean: 12, w: .25, hb: .05, fl: .12, fr: -.10 },
  setPre: { L: arm(.12, .13, .15, -.3, .5, .7, 1, -.5, .2), drop: .16, lean: 0, w: .2, fl: .08, fr: -.08, look: 1 }, set: { L: arm(.115, .25, .15, -.3, .4, .8, 1, -.2, .2), drop: .0, lean: -4, w: .17, fl: .08, fr: -.08, toe: 25 }, setUp: { L: arm(.10, .31, .17, -.2, 0, 1, 1, 0, .2), drop: -.0, lean: -2, w: .17, fl: .08, fr: -.08, toe: 30 },
  crouch: { L: arm(.26, -.30, -.22, -1, 0, 0, .4, 0, -1), drop: .24, lean: 34, w: .2, hb: .1, fl: .16, fr: -.12 }, load: { L: arm(.15, .32, .18, 0, 0, 1, 1, 0, 0), R: arm(.26, .10, -.13, 0, .3, 1, 1, .4, -.3), lean: -14, twist: -32, w: .12, fl: -.05, fr: -.28, tuck: .22, toe: 55 },
  spike: { L: arm(.20, -.18, .16, -.6, 0, .4), R: arm(.145, .345, .11, 0, -.1, 1, 1, .2, 0), lean: 6, twist: 20, w: .12, fl: .04, fr: -.08, tuck: .06, toe: 55 }, follow: { L: arm(.24, -.28, -.04, -1, 0, 0), R: arm(.02, -.22, .27, 0, -1, 0, 1, 0, 0), lean: 30, twist: 22, w: .16, fl: .05, fr: -.05, toe: 25, drop: .05 }, land: { L: arm(.28, -.25, .12, -.5, -.5, 0), drop: .24, lean: 30, w: .24, hb: .08 },
  sload: { L: arm(.12, .30, .20, 0, 0, 1, 1, 0, 0), R: arm(.26, .10, -.13, 0, .3, 1, 1, .4, -.3), lean: -8, twist: -30, w: .14, fl: .20, fr: -.16 }, toss: { L: arm(.12, .10, .30, 0, 1, 0), R: arm(.24, -.2, -.08, 0, 0, 1, 1, 0, -.4), drop: .06, lean: -2, twist: -15, w: .14, fl: .20, fr: -.16 }, serve: { L: arm(.20, -.16, .18, -.6, 0, .4), R: arm(.145, .345, .12, 0, -.1, 1, 1, .2, 0), lean: 6, twist: 18, w: .14, fl: .24, fr: -.16, toe: 0 }, sfollow: { L: arm(.24, -.28, 0, -1, 0, 0), R: arm(.04, -.20, .27, 0, -1, 0, 1, 0, 0), lean: 20, twist: 22, w: .14, fl: .2, fr: 0 },
  dive: { L: arm(.032, -.24, .30, -.35, 1, .2, .2, -1, 0), drop: .44, lean: 50, w: .24, hb: .0, fl: .36, fr: -.42, rtoe: 60 }, dsad: { L: arm(.22, -.34, .08, -.8, 0, -.3, 1, .1, -.5), drop: .04, lean: 22, nod: 22, w: .16 },
  cheer: { L: arm(.24, .31, .05, -1, 0, .3, 1, 0, -.1), w: .16, lean: -6 }, fist: { L: arm(.22, -.33, .07, -.8, 0, -.3, 1, .1, -.5), R: arm(.17, .32, .10, -1, 0, 0, 1, 0, .2), w: .16, lean: -3 }, hips: { L: arm(.235, -.40, .03, -1, 0, 0, 1, .1, -.6), w: .13 }, wave: { L: arm(.235, -.40, .03, -1, 0, 0, 1, .1, -.6), R: arm(.30, .15, .12, 0, 0, 1, 1, -.5, 0), w: .12, lean: -2 }, clap: { L: arm(.03, -.10, .28, -1, 0, 0, 1, -.6, 0), w: .13 } };
POSE.tip = { ...POSE.spike }; const DEF = { drop: .015, lean: 0, twist: 0, w: .115, hb: 0, fl: 0, fr: 0, tuck: 0, toe: 0, rtoe: 0, nod: 0 };
for (const p of Object.values(POSE)) { p.R = p.R || p.L; for (const [k, v] of Object.entries(DEF)) p[k] ??= v; }
const blend = (a, b, u) => { const o = {}; for (const k of Object.keys(DEF)) o[k] = mix(a[k], b[k], u); for (const s of ['L', 'R']) o[s] = a[s].map((v, i) => mix(v, b[s][i], u)); return o; };

// 每個人的時間表：姿勢 [時間, 姿勢]、站的位置 [時間, x, z]、面向 [時間, 角度]、跳 [頂點時間, 高度, 半長]
function player(id) {
  const sgn = id === 'A' ? -1 : 1, face = id === 'A' ? 90 : -90, P = { id, sgn, face, K: [], W: [], F: [], J: [], B: {} }, k = (t, n) => P.K.push([t, n]), w = (t, x, z) => P.W.push([t, x, z]), f = (t, a) => P.F.push([t, a]);
  RALLY.forEach((R, r) => { const t0 = CUT[r], srv = R[0][1] === id; let last = t0 + .01; w(t0, sgn * (srv ? 5.6 : 3.7), srv ? .3 : 0); f(t0, face); k(t0, srv ? 'hold' : 'ready');
    R.forEach(([t, who, kind, x, z], i) => { if (who !== id) return; const off = { dig: .42, dive: .46, set: .20, spike: .18, tip: .18, serve: .12 }[kind], px = x + sgn * off, hit = kind === 'spike' || kind === 'tip';
      const next = R.slice(i + 1).find((c) => c[1] === id), prevT = R.slice(0, i).reverse().find((c) => c[1] === id)?.[0] ?? t0; 
      if (kind === 'serve') { k(t - 1.3, 'hold'); k(t - .92, 'toss'); k(t - .25, 'sload'); k(t, 'serve'); k(t + .2, 'sfollow'); k(t + .7, 'ready'); w(t + .25, px, z); w(t + 1.1, sgn * 3.8, 0); }
      else if (kind === 'dig' || kind === 'dive') { if (t - prevT > 1.6) { w(t - 1.15, sgn * 3.7, 0); k(t - .6, 'ready'); } w(t - .12, px, z); k(t - .16, kind); k(t, kind === 'dig' ? 'dig' : 'dive'); k(t + .16, kind === 'dig' ? 'digUp' : 'dive'); w(t + (kind === 'dive' ? .45 : .2), px, z); k(t + (kind === 'dive' ? .75 : .5), 'ready'); }
      else if (kind === 'set') { w(t - .2, px, z); k(t - .3, 'setPre'); k(t, 'set'); k(t + .12, 'setUp'); w(t + .18, px, z); k(t + .42, 'ready'); }
      else { w(t - .5, px + sgn * .55, z); k(t - .48, 'crouch'); w(t, px, z); k(t - .16, 'load'); k(t, kind); k(t + .17, 'follow'); k(t + .40, 'land'); k(t + .75, 'ready'); w(t + .34, px + -sgn * -.02, z); P.J.push([t, .46, .32]); if (next) w(t + 1.0, sgn * 3.2, 0); }
      last = t; });
    const g = R.at(-1), won = R.at(-2)[1] === id, [x, z] = P.W.at(-1).slice(1), e = r === 2 ? END : CUT[r + 1]; 
    if (won) { k(g[0] + .15, 'ready'); k(g[0] + .55, 'cheer'); k(g[0] + 1.7, 'cheer'); k(g[0] + 2.1, 'fist'); w(g[0] + .2, x, z); w(g[0] + 1.0, x - .45, z + .5); f(g[0] + .1, face); f(g[0] + .75, 8); for (let q = 0; q < 2; q++) P.J.push([g[0] + .85 + q * .62, .20, .24]); k(e - .02, 'fist'); f(e - .02, 8); w(e - .02, x - .45, z + .5); }
    else { if (R.at(-1)[0] === 33.65) { w(g[0] - .5, sgn * 3.2, 0); w(g[0], 2.2, -.6); k(g[0] - .4, 'ready'); k(g[0], 'dive'); k(g[0] + .6, 'dive'); } k(g[0] + 1.1, 'dsad'); k(e - .02, 'dsad'); const l = P.W.at(-1).slice(1); w(e - .02, ...l); f(e - .02, face); } });
  w(END, -2.2 + sgn * .95, 5.0); w(END + 1.6, -2.2 + sgn * .42, 5.3); f(END, 0); k(END, 'clap'); k(END + 1.8, 'hips'); k(END + 3, 'wave'); k(END + 5.6, 'wave'); k(END + 6.2, 'cheer'); k(80, 'cheer'); w(80, -2.2 + sgn * .42, 5.3); P.J.push([END + 6.7, .24, .26]); f(80, -sgn * 4);
  for (const n of ['K', 'W', 'F']) P[n].sort((a, b) => a[0] - b[0]); return P;
}
const A = player('A'), B = player('B'), PL = { A, B };
const seg = (T, t) => { let i = 0; while (i < T.length - 2 && t >= T[i + 1][0]) i++; const a = T[i], b = T[i + 1]; return [a, b, clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]))]; }, es = (u) => u * u * (3 - 2 * u);
const rootAt = (P, t) => { const [a, b, u] = seg(P.W, t), cut = CUT.some((c) => c > a[0] && c <= b[0]) || (a[0] < END && b[0] >= END); const e = cut ? 0 : es(u); return [mix(a[1], b[1], e), mix(a[2], b[2], e)]; };
const jumpAt = (P, t) => { let y = 0; for (const [c, hh, d] of P.J) { const u = (t - c) / d; if (Math.abs(u) < 1) y = Math.max(y, hh * (1 - u * u)); } return y; };
const POINTS = RALLY.map((R) => R.at(-1)[0] + (R.at(-1)[0] > 46 ? (SL[1] - SL[0]) * (1 - SL[2]) : 0)), CALL = ['漂亮的扣球！', '輕輕一吊，得分！', '比賽結束！'];
export { V3, Q, rad, clamp, smooth, mix, X, Y, Z, axis, SL, simOf, RALLY, CUT, END, POSE, DEF, blend, player, seg, es, rootAt, jumpAt, POINTS, CALL };
