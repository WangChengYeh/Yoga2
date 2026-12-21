// 身體模擬器 (issue 1498, the person, 2026-12-21: 「模擬身體的重量，每個姿勢身體的每個部位承受多少重量」「還要把肌肉的部分找出來，
// 把施力的強度估計出來」「體重是input to simulator」). Static: the pose held still, gravity only.
//   1. Where her weight is: the body cut into segments, each its share of the body's weight, its centre where it lies along the
//      segment: mass.js, the one table the rig balances her with and the gravity check reads.
//   2. What each part on the floor carries: the floor pushes up only, the pushes add up to her weight and balance it (forces and
//      moments); of the ways to share it, the one that asks least of her muscles (static optimisation: the least sum of each
//      joint's turning force against what it can hold, squared). Resting on many parts lets the bones carry, not the muscles.
//   3. What each joint holds: the turning force (N·m) of the weight beyond the joint and the floor's pushes beyond it.
//   4. Which muscles hold it, and how hard: the way the joint is pushed says the muscle group; the strength is the turning force
//      against what women's muscles there give at most (isometric, per kg of body weight; approximate values from the literature:
//      Harbo et al. 2012, Eur J Appl Physiol, 178 healthy subjects; knee extensors ≈ 2.2 N·m/kg, PMC8554160). 輕 < 20 %, 中 to 40 %, 重 above.
// positions(name) → [x, y, z] in metres, y up (the rig's bones). Nothing here knows three.js.

const G = 9.81;
import { BODY_MASS, CONTACT, TOUCH } from './mass.js?v=0.19.96';
export { CONTACT, TOUCH };
const PART = { Head: '頭頸', Spine2: '上軀幹', Spine: '中軀幹', Hips: '下軀幹', UpLeg: '大腿', Leg: '小腿', Foot: '腳', Arm: '上臂', ForeArm: '前臂', Hand: '手' };
const partName = (bone) => { const side = bone.startsWith('Left') ? '左' : bone.startsWith('Right') ? '右' : ''; return side + PART[bone.replace(/^(Left|Right)/, '')]; };
const NAMES = { LeftHand: '左手掌', RightHand: '右手掌', LeftHandMiddle1: '左手指', RightHandMiddle1: '右手指', LeftLeg: '左膝', RightLeg: '右膝',
  LeftFoot: '左腳跟', RightFoot: '右腳跟', LeftToeBase: '左腳掌', RightToeBase: '右腳掌', Hips: '臀部', Spine2: '胸口', Head: '頭' };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));

/** Each segment's centre (m). */
export function centres(positions) {
  return BODY_MASS.map(([a, b, share]) => { const p = positions(a); return { name: partName(a), share, at: b ? mul(add(p, positions(b)), .5) : p }; });
}
/** Her centre of mass. */
export function massCentre(positions) {
  let c = [0, 0, 0], total = 0;
  for (const s of centres(positions)) { c = add(c, mul(s.at, s.share)); total += s.share; }
  return mul(c, 1 / total);
}

/** The parts within TOUCH of the floor: { bone, at (the point on the floor), height }. */
export function contacts(positions, floor = 0) {
  return Object.entries(CONTACT).map(([bone, r]) => { const p = positions(bone); return { bone, name: NAMES[bone], at: [p[0], floor, p[2]], height: p[1] - r - floor }; })
    .filter((c) => c.height < TOUCH);
}

// The joints: where, what lies beyond (its segments and floor parts), the point that moves, the point it is measured against, and
// its muscle groups by the way the muscles must turn it.
const LEG = (s, side) => [
  { joint: `${side}踝`, at: `${s}Foot`, beyond: [`${side}腳`], parts: [`${s}Foot`, `${s}ToeBase`], end: `${s}ToeBase`, from: `${s}Leg`, kind: 'ankle' },
  { joint: `${side}膝`, at: `${s}Leg`, beyond: [`${side}小腿`, `${side}腳`], parts: [`${s}Leg`, `${s}Foot`, `${s}ToeBase`], end: `${s}Foot`, from: `${s}UpLeg`, kind: 'hinge', open: '股四頭肌', close: '腿後肌群' },
  { joint: `${side}髖`, at: `${s}UpLeg`, beyond: [`${side}大腿`, `${side}小腿`, `${side}腳`], parts: [`${s}Leg`, `${s}Foot`, `${s}ToeBase`], end: `${s}Leg`, kind: 'hip', s },
];
const ARM = (s, side) => [
  { joint: `${side}腕`, at: `${s}Hand`, beyond: [`${side}手`], parts: [`${s}Hand`, `${s}HandMiddle1`], end: `${s}HandMiddle1`, from: `${s}ForeArm`, kind: 'wrist' },
  { joint: `${side}肘`, at: `${s}ForeArm`, beyond: [`${side}前臂`, `${side}手`], parts: [`${s}Hand`, `${s}HandMiddle1`], end: `${s}Hand`, from: `${s}Arm`, kind: 'hinge', open: '肱三頭肌', close: '肱二頭肌' },
  { joint: `${side}肩`, at: `${s}Arm`, beyond: [`${side}上臂`, `${side}前臂`, `${side}手`], parts: [`${s}Hand`, `${s}HandMiddle1`], end: `${s}ForeArm`, kind: 'shoulder', s },
];
export const JOINTS = Object.freeze([...LEG('Left', '左'), ...LEG('Right', '右'), ...ARM('Left', '左'), ...ARM('Right', '右'),
  { joint: '腰', at: 'Spine', beyond: ['中軀幹', '上軀幹', '頭頸', '左上臂', '左前臂', '左手', '右上臂', '右前臂', '右手'], parts: ['Spine2', 'Head', 'LeftHand', 'LeftHandMiddle1', 'RightHand', 'RightHandMiddle1'], end: 'Neck', kind: 'trunk' },
  { joint: '頸', at: 'Neck', beyond: ['頭頸'], parts: ['Head'], end: 'Head', kind: 'neck' }]);

/** Women's isometric strength at most, N·m per kg of body weight (approximate; see the top). */
export const STRENGTH = Object.freeze({ 小腿後側: 1.4, 脛前肌: .45, 股四頭肌: 2.2, 腿後肌群: 1.04, 臀大肌: 2.0, 髂腰肌: 1.6, 臀中肌: 1.2, 內收肌: 1.2,
  豎脊肌: 2.6, 腹直肌: 1.7, 腹斜肌: 1.6, 三角肌前束: .65, 背闊肌: .8, 三角肌中束: .6, 胸大肌: .9, 肱三頭肌: .5, 肱二頭肌: .6, 前臂屈肌: .15, 前臂伸肌: .15, 頸後肌群: .35, 頸前肌群: .25 });
/** How far from the joint each muscle group pulls (m, roughly; textbook moment arms): its pull is the turning force over it,
 *  and that pull presses the joint together (#1498 「膝蓋受力？」). */
export const PULL_ARM = Object.freeze({ 小腿後側: .05, 脛前肌: .04, 股四頭肌: .045, 腿後肌群: .03, 臀大肌: .06, 髂腰肌: .05, 臀中肌: .05, 內收肌: .05,
  豎脊肌: .05, 腹直肌: .1, 腹斜肌: .08, 三角肌前束: .03, 背闊肌: .04, 三角肌中束: .03, 胸大肌: .04, 肱三頭肌: .02, 肱二頭肌: .035, 前臂屈肌: .015, 前臂伸肌: .015, 頸後肌群: .03, 頸前肌群: .02 });
export const level = (percent) => (percent < 20 ? '輕' : percent < 40 ? '中' : '重');

// What each joint can hold at most, N·m per kg of body weight (its strongest way, roughly; for sharing the floor's pushes).
const HOLD = { ankle: 1.4, hinge: 2.0, hip: 1.8, wrist: .3, shoulder: .7, trunk: 2.2, neck: .3 };
const holdOf = (j) => (j.kind === 'hinge' && j.joint.endsWith('肘') ? .55 : HOLD[j.kind]);

// Least squares with every unknown ≥ 0: rows [a, d] for a·u ≈ d; drop the most negative and solve again.
function leastSquares(rows, n) {
  let live = [...Array(n).keys()];
  for (;;) {
    const m = live.length, M = Array.from({ length: m }, () => new Array(m + 1).fill(0));
    for (const [a, d] of rows) for (let r = 0; r < m; r++) { const ar = a[live[r]]; if (!ar) continue; for (let c = 0; c < m; c++) M[r][c] += ar * a[live[c]]; M[r][m] += ar * d; }
    const x = gauss(M), u = new Array(n).fill(0); live.forEach((k, r) => { u[k] = x[r]; });
    const low = live.reduce((w, k) => (u[k] < u[w] ? k : w), live[0]);
    if (u[low] >= 0 || live.length === 1) return u.map((v) => Math.max(0, v));
    live = live.filter((k) => k !== low);
  }
}
// A part's push stays within what the mat's grip allows (μ): it is made of pushes along the edges of that cone (a pyramid),
// each ≥ 0. A yoga mat holds about 0.6–0.8.
export const GRIP = .7;
const EDGES = [0, 1, 2, 3, 4, 5].map((i) => [GRIP * Math.cos(i * Math.PI / 3), 1, GRIP * Math.sin(i * Math.PI / 3)]);
function gauss(a) {
  const n = a.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]]; if (Math.abs(a[c][c]) < 1e-12) continue;
    for (let r = 0; r < n; r++) if (r !== c) { const k = a[r][c] / a[c][c]; if (k) for (let j = c; j <= n; j++) a[r][j] -= k * a[c][j]; }
  }
  return a.map((r, i) => (Math.abs(r[i]) < 1e-12 ? 0 : r[n] / r[i]));
}

/** The floor's pushes (N, kg, % of her weight) and every joint's turning force, the muscle group holding it and how hard.
 *  unbalanced: how far (m, seen from above) the pushes' centre lies from her weight's; carried: the pushes against her weight;
 *  grip: a part's push along the mat against its push down (at most GRIP). */
export function solve(positions, { weightKg = 55, floor = 0 } = {}) {
  const W = weightKg * G, on = contacts(positions, floor), c = massCentre(positions), n = on.length;
  const seg = Object.fromEntries(centres(positions).map((x) => [x.name, x]));
  const per = JOINTS.map((j) => {
    const J = positions(j.at); let t = [0, 0, 0];
    for (const name of j.beyond) t = add(t, cross(sub(seg[name].at, J), [0, -seg[name].share * W, 0]));
    return { j, J, t, parts: j.parts, hold: holdOf(j) * weightKg };
  });
  // Unknowns: each part's push along each edge of its grip cone, u[k * E + e].
  const E = EDGES.length;
  let u = [];
  if (n) {
    const rows = [], K = 1e3, row = (fn) => on.flatMap((x) => EDGES.map((e) => fn(x, e)));
    for (const q of per) for (let i = 0; i < 3; i++) rows.push([row((x, e) => q.parts.includes(x.bone) ? cross(sub(x.at, q.J), e)[i] / q.hold : 0), -q.t[i] / q.hold]);
    for (let i = 0; i < 3; i++) {
      rows.push([row((x, e) => K * e[i] / W), i === 1 ? K : 0]);                       // the pushes carry her weight
      rows.push([row((x, e) => K * cross(sub(x.at, c), e)[i] / (W * .01)), 0]);        // and do not turn her (cm)
    }
    for (let k = 0; k < E * n; k++) { const a = new Array(E * n).fill(0); a[k] = .01 / W; rows.push([a, 0]); }
    u = leastSquares(rows, E * n);
  }
  const push = on.map((_, k) => EDGES.reduce((s, e, i) => add(s, mul(e, u[k * E + i])), [0, 0, 0]));
  const F = push.map((p) => p[1]), grip = push.map((p) => Math.hypot(p[0], p[2]));
  const total = F.reduce((a, b) => a + b, 0), got = F.reduce((s, f, k) => add(s, mul(on[k].at, f)), [0, 0, 0]);
  const unbalanced = total ? Math.hypot(got[0] / total - c[0], got[2] / total - c[2]) : null;
  const P = positions, hipsLeft = unit(sub(P('LeftUpLeg'), P('RightUpLeg'))), chestLeft = unit(sub(P('LeftArm'), P('RightArm')));
  const pelvisFront = unit(cross(hipsLeft, unit(sub(P('Spine'), P('Hips'))))), chestFront = unit(cross(chestLeft, unit(sub(P('Neck'), P('Spine2')))));
  const joints = per.map(({ j, J, t }) => {
    const held = on.reduce((s, x, k) => (j.parts.includes(x.bone) ? add(s, cross(sub(x.at, J), push[k])) : s), t), nm = len(held), E = P(j.end), v = cross(mul(held, -1), sub(E, J));
    let muscle;
    if (j.kind === 'hinge' || j.kind === 'ankle' || j.kind === 'wrist') {
      const before = angle(sub(P(j.from), J), sub(E, J)), opens = angle(sub(P(j.from), J), add(sub(E, J), mul(unit(v), 1e-3))) > before;
      muscle = j.kind === 'hinge' ? (opens ? j.open : j.close) : j.kind === 'ankle' ? (opens ? '小腿後側' : '脛前肌') : (opens ? '前臂伸肌' : '前臂屈肌');
    } else {
      // Which way the muscles turn the part beyond, about the body's own axes (not where its end goes: bent forward, the pelvis's
      // front points down, and a knee pressed down read as forward, the hips' extensors as their flexors, #1498 「有沒有match」).
      // About the left–right axis: bending (a leg or an arm forward, the trunk or the head forward: legs and arms hang down, the
      // trunk and head stand up, so the same bend is the other sign); about the front–back axis: out to the side or in.
      const arm = j.kind === 'shoulder' || j.kind === 'neck', left = arm ? chestLeft : hipsLeft, front = arm ? chestFront : pelvisFront;
      const turn = unit(mul(held, -1)), bend = dot(turn, left) * (j.kind === 'trunk' || j.kind === 'neck' ? 1 : -1), out = dot(turn, front) * (j.s === 'Right' ? -1 : 1);
      if (j.kind === 'hip') muscle = Math.abs(out) > Math.abs(bend) ? (out > 0 ? '臀中肌' : '內收肌') : (bend > 0 ? '髂腰肌' : '臀大肌');
      else if (j.kind === 'shoulder') muscle = Math.abs(out) > Math.abs(bend) ? (out > 0 ? '三角肌中束' : '胸大肌') : (bend > 0 ? '三角肌前束' : '背闊肌');
      else if (j.kind === 'trunk') muscle = Math.abs(out) > Math.abs(bend) ? '腹斜肌' : (bend > 0 ? '腹直肌' : '豎脊肌');
      else muscle = bend > 0 ? '頸前肌群' : '頸後肌群';
    }
    const percent = 100 * nm / (STRENGTH[muscle] * weightKg);
    // What presses on the joint (kg): what passes through it from the body beyond (its weight, the floor's pushes) and the
    // muscle's pull holding it (a static, simplified estimate: the textbook way, pull = turning force / moment arm).
    let through = [0, 0, 0];
    for (const name of j.beyond) through = add(through, [0, -seg[name].share * W, 0]);
    on.forEach((x, k) => { if (j.parts.includes(x.bone)) through = add(through, push[k]); });
    const pull = nm / PULL_ARM[muscle], kg = (len(through) + pull) / G;
    return { joint: j.joint, nm, muscle, percent, level: level(percent), kg, times: kg / weightKg };
  });
  return { weightKg, off: !n, unbalanced, carried: total / W,
    contacts: on.map((x, k) => ({ ...x, newton: F[k], kg: F[k] / G, percent: 100 * F[k] / W, grip: F[k] > 0 ? grip[k] / F[k] : 0 })).filter((x) => x.newton > W * 1e-3), joints };
}

/** One moment of a pose: pushes, joints, and the muscles most at work (strongest first). */
export function simulate(positions, options = {}) {
  const r = solve(positions, options);
  return { ...r, muscles: r.joints.filter((j) => j.percent >= 5).sort((a, b) => b.percent - a.percent) };
}
