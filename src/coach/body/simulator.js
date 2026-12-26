// 身體模擬器 (issue 1498, the person, 2026-12-21: 「模擬身體的重量，每個姿勢身體的每個部位承受多少重量」「還要把肌肉的部分找出來，
// 把施力的強度估計出來」「體重是input to simulator」). Static: the pose held still, gravity only.
//   1. Where her weight is: the body cut into segments, each its share of the body's weight, its centre where it lies along the
//      segment: mass.js, the one table the rig balances her with and the gravity check reads.
//   2. What each part on the floor carries: the floor pushes up only, the pushes add up to her weight and balance it (forces and
//      moments); of the ways to share it, the one that asks least of her muscles (static optimisation: the least sum of each
//      joint's turning force against what it can hold, squared). Resting on many parts lets the bones carry, not the muscles.
//   3. What each joint holds: the turning force (N·m) of the weight beyond the joint and the floor's pushes beyond it.
//   4. Which muscles hold it, and how hard: the way the joint is pushed says the muscle group; the strength is the turning force
//      against what women's muscles there give at most (STRENGTH, where each number's source stands). 輕 < 20 %, 中 to 40 %, 重 above.
//      A muscle turns its joint only the way it pulls: a knee, elbow or ankle pushed sideways, or a straight elbow pushed straighter,
//      is held by its bones and ligaments; a hip or the waist pushed two ways at once has a muscle group for each.
//   5. (#1498 「肌肉的力量模型？」, the person chose A + B + E) A: what a muscle gives depends on its joint's angle (BY_ANGLE);
//      B: the muscles a pose pulls long, 伸展 (STRETCH); E: holding a twist, the obliques, holding a back bend, the back's muscles, and
//      what the trunk's own tissues carry when she hangs in a bend (TRUNK_STIFF). Not modelled: balance (the small sway of standing),
//      movement (inertia), muscles working against each other to steady a joint (a straight leg's thigh pulled firm), the shoulder
//      blade's muscles, a hand or foot resting on her own body.
// positions(name) → [x, y, z] in metres, y up (the rig's bones). Nothing here knows three.js.

const G = 9.81;
import { BODY_MASS, CONTACT, TOUCH, restOf } from './mass.js?v=0.20.115';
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

// The table's rounded shares add up to .9999: each part's here is of all of her, so that the parts weigh what the floor carries.
const ALL = BODY_MASS.reduce((sum, [, , share]) => sum + share, 0);
/** Each segment's centre (m) and its share of her weight (all of them: 1). */
export function centres(positions) {
  return BODY_MASS.map(([a, b, share, along]) => { const p = positions(a); return { name: partName(a), share: share / ALL, at: b ? add(p, mul(sub(positions(b), p), along)) : p }; });
}
/** Her centre of mass. */
export function massCentre(positions) {
  return centres(positions).reduce((c, s) => add(c, mul(s.at, s.share)), [0, 0, 0]);
}

/** The parts within TOUCH of the floor: { bone, at (the point on the floor), height }. */
export function contacts(positions, floor = 0) {
  // Sitting on her heels (嬰兒式) her hips press on her feet, not on the mat: that push reaches the floor under her ankles.
  const heels = onHeels(positions, floor); if (heels) return onFloor(positions, floor).filter((c) => c.bone !== 'Hips').concat({ bone: 'Hips', name: NAMES.Hips, at: [heels[0], floor, heels[2]], height: 0 });
  return onFloor(positions, floor);
}
const HEEL_SEAT = .2;
/** Where her heels are while she sits on them, or null. */
function onHeels(positions, floor) {
  const hips = positions('Hips'), heels = mul(add(positions('LeftFoot'), positions('RightFoot')), .5), high = hips[1] - heels[1];
  return heels[1] - floor < .08 && high > .05 && high < HEEL_SEAT && Math.hypot(hips[0] - heels[0], hips[2] - heels[2]) < .12 ? heels : null;
}
// A heel presses on the mat behind the ankle, not under it (about a third as far back as the toes' joint is ahead): with the weight over the ankle the ball of the foot
// carries some too, and no muscle has to hold the foot up.
const HEEL_BACK = .33;
function heelUnder(bone, p, positions) {
  const toe = bone.endsWith('Foot') && positions(bone.replace('Foot', 'ToeBase')); if (!toe) return [p[0], p[2]];
  return [p[0] - (toe[0] - p[0]) * HEEL_BACK, p[2] - (toe[2] - p[2]) * HEEL_BACK];
}
// Her hips, chest and head rest on both their sides, so on her middle line: their lowest skin point alone is one hip bone or one side of the chest, 4 to
// 8 cm off it, and one arm and one knee then carried what the other side did not (眼鏡蛇式). Lying on her side (that line upright) it stays where it is.
function middle(bone, [x, z], positions) {
  const pair = bone === 'Hips' ? 'UpLeg' : bone === 'Spine2' || bone === 'Head' ? 'Arm' : null; if (!pair) return [x, z];
  const across = unit(sub(positions(`Left${pair}`), positions(`Right${pair}`))), flat = Math.hypot(across[0], across[2]); if (flat < .8) return [x, z];
  const own = positions(bone), off = ((x - own[0]) * across[0] + (z - own[2]) * across[2]) / flat; return [x - off * across[0] / flat, z - off * across[2] / flat];
}
function onFloor(positions, floor) {
  // positions.skin(name): a part's lowest skin point, where it has one (mass.js restOf).
  const all = Object.entries(CONTACT).map(([bone, r]) => { const { p, h } = restOf(bone, r, positions, positions.skin, floor); const [x, z] = middle(bone, heelUnder(bone, p, positions), positions); return { bone, name: NAMES[bone], at: [x, floor, z], height: h }; });
  const was = positions.resting ??= new Set(), near = (c) => c.height < (was.has(c.bone) ? TOUCH + SLACK : TOUCH), touching = new Set(all.filter(near).map((c) => c.bone));
  // Left and right go together: with one knee on the mat and the other a few millimetres higher (嬰兒式), both rest there.
  const twin = (bone) => bone.replace(/^Left|^Right/, (side) => (side === 'Left' ? 'Right' : 'Left')), on = all.filter((c) => touching.has(c.bone) || touching.has(twin(c.bone)) && c.height < TOUCH + SLACK);
  was.clear(); for (const c of on) was.add(c.bone); return on;
}
const SLACK = .015; // m: a part that rests stays resting until it is this much higher, and so does its other side

// Fingertips beside the feet, the palm in the air (深前彎), only rest there: the legs carry her (Yoga Journal: the weight on the balls of the feet; Liforme: 「rest your
// fingertips」). No measured share was found, so this is an ESTIMATE: a hand on its fingers gives this part of what a whole palm would, which comes to about 1 % of her weight each.
export const FINGERTIPS = .06;
const fingertips = (on, hand) => on.some((c) => c.bone === `${hand}Middle1`) && !on.some((c) => c.bone === hand);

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

const deg = (r) => r * 180 / Math.PI, side2 = (fn) => [fn('Left', 1), fn('Right', -1)];
/** Her joints' angles (degrees), from the bones alone: [left, right] where there are two.
 *  hipFlex: the thigh forward of her pelvis (0 standing, 90 sitting; below 0 behind); along: the same toward where that foot points (三角式: the front leg, turned out, goes to the side); hipOut: out to the side; knee, elbow: bent
 *  (0 straight); ankle: the foot up toward the shin (0 as she stands, below 0 pointed); shoulder: the arm raised (0 at her side,
 *  180 overhead; below 0 behind); trunk: bent forward at the waist (below 0 back); side: bent sideways; twist: the chest turned
 *  against the pelvis. */
export function jointAngles(P) {
  const hipsLeft = unit(sub(P('LeftUpLeg'), P('RightUpLeg'))), pelvisUp = unit(sub(P('Spine'), P('Hips'))), pelvisFront = unit(cross(hipsLeft, pelvisUp));
  const chestLeft = unit(sub(P('LeftArm'), P('RightArm'))), chestUp = unit(sub(P('Neck'), P('Spine2'))), chestFront = unit(cross(chestLeft, chestUp));
  const bend = (a, b, c) => 180 - deg(angle(sub(P(a), P(b)), sub(P(c), P(b))));
  const flat = (v) => sub(v, mul(pelvisUp, dot(v, pelvisUp)));
  const cl = flat(chestLeft);
  return {
    hipFlex: side2((s) => { const t = sub(P(`${s}Leg`), P(`${s}UpLeg`)); return deg(Math.atan2(dot(t, pelvisFront), -dot(t, pelvisUp))); }),
    along: side2((s) => { const t = unit(sub(P(`${s}Leg`), P(`${s}UpLeg`))), foot = sub(P(`${s}ToeBase`), P(`${s}Foot`)), f = flat(foot), to = len(f) > len(foot) * .5 ? unit(f) : pelvisFront; return deg(Math.atan2(dot(t, to), -dot(t, pelvisUp))); }),
    hipOut: side2((s, k) => { const t = unit(sub(P(`${s}Leg`), P(`${s}UpLeg`))); return deg(Math.asin(Math.max(-1, Math.min(1, k * dot(t, hipsLeft))))); }),
    knee: side2((s) => bend(`${s}UpLeg`, `${s}Leg`, `${s}Foot`)),
    ankle: side2((s) => ANKLE_REST - deg(angle(sub(P(`${s}Leg`), P(`${s}Foot`)), sub(P(`${s}ToeBase`), P(`${s}Foot`))))),
    shoulder: side2((s) => { const u = sub(P(`${s}ForeArm`), P(`${s}Arm`)), up = deg(angle(u, mul(chestUp, -1))); return dot(u, chestFront) < -.02 * len(u) && up < 90 ? -up : up; }),
    elbow: side2((s) => bend(`${s}Arm`, `${s}ForeArm`, `${s}Hand`)),
    trunk: deg(Math.atan2(dot(chestUp, pelvisFront), dot(chestUp, pelvisUp))),
    side: deg(Math.asin(Math.max(-1, Math.min(1, dot(chestUp, hipsLeft))))),
    twist: deg(Math.atan2(dot(cross(unit(flat(hipsLeft)), unit(cl)), pelvisUp), dot(unit(flat(hipsLeft)), unit(cl)))),
  };
}
// Her shin to her foot as she stands (the rig's ankle to the ball of the foot), so ankle reads 0 standing; her chest to her pelvis.
const ANKLE_REST = 108, TRUNK_REST = -5;

/** Women's isometric strength at most, N·m per kg of body weight, and where each number is from.
 *  Measured: 股四頭肌 (about 2.2, PMC8554160); 臀中肌 (all that move the thigh out; 1.28 lying on the side, Daun and Kibele 2019, PMC6405087, and 86 N·m at 59 kg = 1.45,
 *  Whiler et al. 2017, PMC5963550: with BY_ANGLE 1.33 at the leg straight down); 內收肌 (1.18, Daun and Kibele); 前臂屈肌 and 前臂伸肌 (8.2 and 6.3 N·m at 64 kg, Decostre et al. 2015, PMC4322806).
 *  ESTIMATES, chosen beside the sizes such tests give, with no table read for them: all the others. */
export const STRENGTH = Object.freeze({ 小腿後側: 1.4, 脛前肌: .45, 股四頭肌: 2.2, 腿後肌群: 1.04, 臀大肌: 2.0, 髂腰肌: 1.6, 臀中肌: 1.4, 內收肌: 1.2,
  豎脊肌: 2.6, 腹直肌: 1.7, 腹斜肌: 1.6, 三角肌前束: .65, 背闊肌: .8, 三角肌中束: .6, 胸大肌: .9, 肱三頭肌: .5, 肱二頭肌: .6, 前臂屈肌: .13, 前臂伸肌: .1, 頸後肌群: .35, 頸前肌群: .25 });
/** How far from the joint each muscle group pulls (m, roughly; textbook moment arms): its pull is the turning force over it,
 *  and that pull presses the joint together (#1498 「膝蓋受力？」). */
export const PULL_ARM = Object.freeze({ 小腿後側: .05, 脛前肌: .04, 股四頭肌: .045, 腿後肌群: .03, 臀大肌: .06, 髂腰肌: .05, 臀中肌: .05, 內收肌: .05,
  豎脊肌: .05, 腹直肌: .1, 腹斜肌: .08, 三角肌前束: .03, 背闊肌: .04, 三角肌中束: .03, 胸大肌: .04, 肱三頭肌: .02, 肱二頭肌: .035, 前臂屈肌: .015, 前臂伸肌: .015, 頸後肌群: .03, 頸前肌群: .02 });
// A. What a muscle gives depends on how bent its joint is (its length: the force–length curve of the Hill muscle model OpenSim
// uses). Each group's share of its most (STRENGTH) along the angle that sets its length, from torque–angle measurements (shapes,
// roughly: knee extensors strongest about 60–70° bent, knee flexors near straight, hip extensors deep in flexion, …).
export const BY_ANGLE = Object.freeze({
  股四頭肌: ['knee', [[0, .6], [30, .8], [65, 1], [90, .9], [120, .65], [160, .5]]], 腿後肌群: ['knee', [[0, 1], [30, .95], [60, .8], [90, .6], [130, .45]]],
  臀大肌: ['hipFlex', [[-20, .55], [0, .7], [45, .9], [90, 1], [130, .95]]], 髂腰肌: ['hipFlex', [[-20, 1], [0, 1], [45, .85], [90, .65], [130, .5]]],
  臀中肌: ['hipOut', [[-10, 1], [0, .95], [30, .7], [60, .5]]], 內收肌: ['hipOut', [[0, .85], [30, 1], [60, .85]]],
  小腿後側: ['ankle', [[-40, .5], [0, .85], [15, 1], [40, 1]]], 脛前肌: ['ankle', [[-40, 1], [0, .9], [25, .7]]],
  肱二頭肌: ['elbow', [[0, .6], [60, .9], [90, 1], [120, .85], [160, .6]]], 肱三頭肌: ['elbow', [[0, .7], [45, .9], [90, 1], [150, .8]]],
  三角肌前束: ['shoulder', [[0, 1], [90, .8], [180, .55]]], 三角肌中束: ['shoulder', [[0, 1], [90, .8], [180, .6]]],
  豎脊肌: ['trunk', [[0, .8], [30, .95], [60, 1]]] });
const along = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + (q - p) * (x - a) / (b - a); } return pts.at(-1)[1]; };
const sideOf = (joint) => (joint.startsWith('左') ? 0 : joint.startsWith('右') ? 1 : -1);
const pick = (v, i) => (Array.isArray(v) ? v[Math.max(0, i)] : v);
/** The share of its most a muscle group gives at these angles (1 where not known). */
export function byAngle(muscle, a, i) { const f = BY_ANGLE[muscle]; return f ? along(f[1], pick(a[f[0]], i)) : 1; }

// B. Stretched: a muscle pulled long gives a pull without being asked (the passive force–length curve): 伸展. How far each group
// is past where it starts to be pulled long, to the end of an ordinary range (0–100 %), from the angles that set its length
// (the two-joint ones, both: the hamstrings by the hip bent with the knee straight, the calf by the foot up with the knee straight).
export const STRETCH = Object.freeze({
  腿後肌群: [(a, i) => Math.max(a.hipFlex[i], Math.min(a.along[i], 110)) - a.knee[i], 50, 100], 小腿後側: [(a, i) => a.ankle[i] - a.knee[i] / 3, 5, 25],
  髂腰肌: [(a, i) => -a.hipFlex[i], 5, 25], 股四頭肌: [(a, i) => a.knee[i] - a.hipFlex[i], 100, 150], 臀大肌: [(a, i) => a.hipFlex[i], 90, 130],
  內收肌: [(a, i) => a.hipOut[i], 25, 55], 脛前肌: [(a, i) => -a.ankle[i], 20, 50], 背闊肌: [(a, i) => a.shoulder[i], 140, 180],
  胸大肌: [(a, i) => -a.shoulder[i], 10, 40], 腹斜肌: [(a) => Math.max(Math.abs(a.twist), Math.abs(a.side)), 10, 45],
  腹直肌: [(a) => -a.trunk, 10, 30], 豎脊肌: [(a) => a.trunk, 20, 60] });
const TWO = new Set(['腿後肌群', '小腿後側', '髂腰肌', '股四頭肌', '臀大肌', '內收肌', '脛前肌', '背闊肌', '胸大肌']);
/** How stretched each group is: [{ muscle, side, percent }], the ones pulled long at all. */
export function stretches(a) {
  const out = [];
  for (const [muscle, [fn, from, to]] of Object.entries(STRETCH))
    for (const [i, side] of TWO.has(muscle) ? [[0, '左'], [1, '右']] : [[0, '']]) {
      const percent = Math.max(0, Math.min(100, 100 * (fn(a, i) - from) / (to - from)));
      if (percent > 0) out.push({ muscle, side, percent });
    }
  return out.sort((x, y) => y.percent - x.percent);
}

// E. The trunk's own tissues pull it back to straight, about 0.5 N·m a degree at 55 kg (roughly; measured 0.2–1.3 in turning, 0.3–2.4 in
// bending forward, 0.3–5 sideways, less near straight, more at the end: Watt et al. 2022, 13 studies, PMC9293810). Gravity does not
// turn her about her own long axis: she turns herself, and her obliques hold the turn against them. Nor does it bend her back
// (眼鏡蛇式): her back's muscles hold her up in it. Where gravity bends her, forward or sideways, they carry part of her, and hanging
// all the way down the back's muscles rest (the flexion–relaxation phenomenon: PMC8783426, PubMed 11415651). How hard she rounds
// her back herself (貓式) is not known; the weight alone is shown.
export const TRUNK_STIFF = .5 / 55; // N·m a degree, per kg of her

// A straight elbow stands on its own bones (the olecranon in its socket: Fornalski 2003; people without triceps hold themselves up on
// locked elbows): its muscles come in as it bends, all of them from about 15° on (sine).
const LOCK = Math.sin(15 * Math.PI / 180);

// A shoulder's push is held by the group on its side; between two both hold a part, or the two took turns with her breathing.
function shoulder(out, bend, nm) {
  const x = Math.min(1, Math.max(0, (Math.abs(out) / (Math.abs(out) + Math.abs(bend) || 1) - .25) / .5)), k = x * x * (3 - 2 * x);
  return [[out > 0 ? '三角肌中束' : '胸大肌', nm * k], [bend > 0 ? '三角肌前束' : '背闊肌', nm * (1 - k)]].filter(([, t]) => t);
}

export const level = (percent) => (percent < 20 ? '輕' : percent < 40 ? '中' : '重');

// What each joint can hold at most, N·m per kg of body weight (its strongest way, roughly; for sharing the floor's pushes).
const HOLD = { ankle: 1.4, hinge: 2.0, hip: 1.8, wrist: .1 /* the weaker of its two muscle groups (STRENGTH): with more, the push stayed at the wrist and the forearm came first in 下犬式 (issue 2633) */, shoulder: .7, trunk: 2.2, neck: .3 };
const holdOf = (j) => (j.kind === 'hinge' && j.joint.endsWith('肘') ? .55 : HOLD[j.kind]);

// Least squares with every unknown ≥ 0 (Lawson and Hanson): rows [a, d] for a·u ≈ d. One unknown at a time is let in, the one that
// helps most, and one that would go under 0 is taken out again, until none left out would help.
function leastSquares(rows, n) {
  const M = Array.from({ length: n }, () => new Array(n).fill(0)), D = new Array(n).fill(0), live = new Set(); let u = new Array(n).fill(0);
  for (const [a, d] of rows) for (let r = 0; r < n; r++) if (a[r]) { for (let c = 0; c < n; c++) M[r][c] += a[r] * a[c]; D[r] += a[r] * d; }
  const least = 1e-10 * Math.max(...D.map(Math.abs)), tried = new Set(); // tried: let in and at once out again, so not until something else moved
  for (let round = 0; round < 5 * n; round++) {
    let next = -1, most = least;
    for (let k = 0; k < n; k++) if (!live.has(k) && !tried.has(k)) { let g = D[k]; for (const c of live) g -= M[k][c] * u[c]; if (g > most) { most = g; next = k; } }
    if (next < 0) break; live.add(next);
    while (live.size) {
      const on = [...live], x = gauss(on.map((r) => [...on.map((c) => M[r][c]), D[r]])), z = new Array(n).fill(0); on.forEach((k, r) => { z[k] = x[r]; });
      const under = on.filter((k) => z[k] <= 0); if (!under.length) { u = z; break; }
      const part = Math.min(...under.map((k) => u[k] / (u[k] - z[k] || 1))); // as far toward z as none goes under 0
      u = u.map((v, k) => v + part * (z[k] - v)); for (const k of under) if (u[k] <= 1e-9) { u[k] = 0; live.delete(k); }
    }
    if (live.has(next)) tried.clear(); else tried.add(next);
  }
  return u;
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

/** Lying on her front, the leg straight and the foot pointed (眼鏡蛇式), knee and foot say nothing of where the thigh faces: under this it is taken from the pelvis (issue 2692: her 臀大肌 was called 臀中肌). */
const FACES = .06;
/** The middle of a hip joint. A model's thighs turn 22 cm apart (Luna, 阿中); a person's hip joints are about 18 cm apart, and the standing leg's work is as that distance (issue 2060). */
const HIP_IN = .2;
function hipCentre(positions, s) { const mine = positions(`${s}UpLeg`), other = positions(`${s === 'Left' ? 'Right' : 'Left'}UpLeg`); return mine.map((x, i) => x + (other[i] - x) * HIP_IN / 2); }

/** A hip she stands on alone rests in part on its own tissue. The turning force is that of people (Wang et al. 2013, .97 N·m/kg in 樹式), over half of what the muscles give at most; yet their
 *  臀中肌 works at 11.5 % of its most (MVIC; Lehecka et al. 2021, PMC8168988, who think their hips leant on it) and 20 % standing on one leg (Krause et al. 2009, as others cite it; the
 *  paper itself was not read). Wang's older people: 25 % of the highest signal while walking, another measure, not to be set beside those. How much the tissue takes was not measured: this share is an ESTIMATE, which brings 樹式 to 中. It comes in as the other foot gives up its load. */
export const HIP_RESTS = .55;
const alone = (own, other) => { const x = Math.max(0, Math.min(1, ((own - other) / (own + other || 1) - .5) / .4)); return own + other ? x * x * (3 - 2 * x) : 0; };
/** The way a palm faces: across the hand from its little finger to its forefinger, and along it. A model without those bones: down, as on the mat. */
function palmWay(P, hand, way) {
  let across; try { across = sub(P(`${hand}Index1`), P(`${hand}Pinky1`)); } catch { return [0, -1, 0]; }
  return unit(mul(cross(way, across), hand.startsWith('Left') ? 1 : -1));
}

/** The floor's pushes (N, kg, % of her weight) and every joint's turning force, the muscle group holding it and how hard.
 *  unbalanced: how far (m, seen from above) the pushes' centre lies from her weight's; carried: the pushes against her weight;
 *  grip: a part's push along the mat against its push down (at most GRIP). */
export function solve(positions, { weightKg = 55, floor = 0 } = {}) {
  const W = weightKg * G, on = contacts(positions, floor), c = massCentre(positions), n = on.length;
  const seg = Object.fromEntries(centres(positions).map((x) => [x.name, x]));
  const per = JOINTS.map((j) => {
    const J = j.kind === 'hip' ? hipCentre(positions, j.s) : positions(j.at); let t = [0, 0, 0];
    for (const name of j.beyond) t = add(t, cross(sub(seg[name].at, J), [0, -seg[name].share * W, 0]));
    return { j, J, t, parts: j.parts, hold: holdOf(j) * weightKg * (j.kind === 'wrist' && fingertips(on, j.at) ? FINGERTIPS : 1) };
  });
  // Unknowns: each part's push along each edge of its grip cone, u[k * E + e].
  const E = EDGES.length;
  // An ankle holds the foot up (脛前肌) with a third of what it pushes down with (小腿後側): a push asked at the heel alone would cost her that,
  // so where the first answer has the foot held up, the pushes are shared again with that strength, and they come forward under the foot.
  let u = []; const share = () => {
    const rows = [], K = 1e3, row = (fn) => on.flatMap((x) => EDGES.map((e) => fn(x, e)));
    for (const q of per) for (let i = 0; i < 3; i++) rows.push([row((x, e) => q.parts.includes(x.bone) ? cross(sub(x.at, q.J), e)[i] / q.hold : 0), -q.t[i] / q.hold]);
    for (let i = 0; i < 3; i++) {
      rows.push([row((x, e) => K * e[i] / W), i === 1 ? K : 0]);                       // the pushes carry her weight
      rows.push([row((x, e) => K * cross(sub(x.at, c), e)[i] / (W * .01)), 0]);        // and do not turn her (cm)
    }
    for (let k = 0; k < E * n; k++) { const a = new Array(E * n).fill(0); a[k] = .01 / W; rows.push([a, 0]); }
    return leastSquares(rows, E * n);
  };
  const pushes = () => on.map((_, k) => EDGES.reduce((s, e, i) => add(s, mul(e, u[k * E + i])), [0, 0, 0]));
  if (n) {
    u = share(); let again = false; const first = pushes();
    for (const q of per) if (q.j.kind === 'ankle') {
      const held = on.reduce((t, x, k) => (q.parts.includes(x.bone) ? add(t, cross(sub(x.at, q.J), first[k])) : t), q.t), up = dot(held, unit(cross(sub(positions(q.j.end), q.J), sub(q.J, positions(q.j.from)))));
      const k = Math.max(0, Math.min(1, (up / q.hold - .008) / .012)); if (k) { q.hold *= 1 + (STRENGTH.脛前肌 / HOLD.ankle - 1) * k; again = true; } // by degrees: at one limit her breathing moved a third of the foot's load to and fro
    }
    if (again) u = share();
  }
  const push = pushes();
  const F = push.map((p) => p[1]), grip = push.map((p) => Math.hypot(p[0], p[2]));
  const total = F.reduce((a, b) => a + b, 0), got = F.reduce((s, f, k) => add(s, mul(on[k].at, f)), [0, 0, 0]);
  const unbalanced = total ? Math.hypot(got[0] / total - c[0], got[2] / total - c[2]) : null;
  const P = positions, hipsLeft = unit(sub(P('LeftUpLeg'), P('RightUpLeg'))), chestLeft = unit(sub(P('LeftArm'), P('RightArm')));
  const pelvisFront = unit(cross(hipsLeft, unit(sub(P('Spine'), P('Hips'))))), chestFront = unit(cross(chestLeft, unit(sub(P('Neck'), P('Spine2')))));
  const ang = jointAngles(P), tissue = TRUNK_STIFF * weightKg;
  const joints = per.map(({ j, J, t }) => {
    const held = on.reduce((s, x, k) => (j.parts.includes(x.bone) ? add(s, cross(sub(x.at, J), push[k])) : s), t), nm = len(held), E = P(j.end);
    // Which way the muscles must turn the part beyond, and how much of it is theirs: turns = [[muscle, N·m]], the harder first.
    const turn = mul(held, -1), way = sub(E, J), i = sideOf(j.joint), straight = (a, b) => cross(unit(a), unit(b)); let turns, eased = 0;
    if (j.kind === 'hinge') {
      // About the hinge alone. A bent joint's hinge stands square to the bend; a straight knee's, square to the shin and the foot.
      const from = sub(J, P(j.from)), knee = j.joint.endsWith('膝'), foot = knee && sub(P(j.end.replace('Foot', 'ToeBase')), E);
      const bent = straight(from, way), hinge = knee ? unit(add(bent, mul(straight(foot, way), .1))) : mul(bent, 1 / Math.max(LOCK, len(bent)));
      const push = dot(held, hinge); turns = [[push > 0 ? j.open : j.close, Math.abs(push)]];
    } else if (j.kind === 'ankle') {
      const push = dot(held, unit(cross(way, sub(J, P(j.from))))); turns = [[push > 0 ? '脛前肌' : '小腿後側', Math.abs(push)]];
    } else if (j.kind === 'wrist') {
      turns = [[dot(turn, cross(way, palmWay(P, j.at, way))) > 0 ? '前臂屈肌' : '前臂伸肌', nm]];
    } else if (j.kind === 'hip') {
      // About the thigh's own two ways: out or in, and forward or back; what is left turns the thigh about its own length. Its front is where the
      // knee and the foot face, not where the pelvis does: a leg turned out and to the side (三角式, 戰士二式) is bent at the hip, and the muscles behind it hold her.
      const thigh = unit(way), foot = P(`${j.s}Foot`), shin = sub(foot, E), faces = add(straight(sub(E, P(j.at)), shin) /* the bone's own way, not from hipCentre: a straight leg looked bent sideways */, mul(straight(sub(P(`${j.s}ToeBase`), foot), shin), .3)), knee = unit(add(faces, mul(hipsLeft, Math.max(0, FACES - len(faces))))), outward = unit(cross(thigh, knee)), forward = cross(thigh, outward), out = dot(turn, outward) * (j.s === 'Right' ? -1 : 1), bend = dot(turn, forward);
      const legLoad = (s) => on.reduce((n, x, k) => (x.bone.startsWith(s) && /Foot|ToeBase|Leg/.test(x.bone) ? n + F[k] : n), 0);
      turns = [[out > 0 ? '臀中肌' : '內收肌', Math.abs(out)], [bend > 0 ? '髂腰肌' : '臀大肌', Math.abs(bend)]];
      if (out > 0) eased = HIP_RESTS * alone(legLoad(j.s), legLoad(j.s === 'Left' ? 'Right' : 'Left')) * (total ? legLoad(j.s) / total : 0);
    } else if (j.kind === 'trunk') {
      // About the left–right axis (the trunk stands up, so the same bend is the other sign), and sideways: the obliques of the side
      // that is pulled long hold her. The trunk's tissues (E): hanging forward or sideways they carry a part, bent back she holds against them.
      const round = ang.trunk - TRUNK_REST, forward = dot(turn, hipsLeft) + Math.min(0, round) * tissue, side = dot(turn, pelvisFront);
      turns = [[forward > 0 ? '腹直肌' : '豎脊肌', Math.max(0, Math.abs(forward) - (forward < 0 ? Math.max(0, round) * tissue : 0))],
        ['腹斜肌', Math.max(0, Math.abs(side) - Math.abs(ang.side) * tissue), side > 0 ? '右' : '左']];
    } else {
      // About the body's own axes (not where its end goes): arms hang down, the head stands up, so the same bend is the other sign.
      const bend = dot(turn, chestLeft) * (j.kind === 'neck' ? 1 : -1), out = dot(turn, chestFront) * (j.s === 'Right' ? -1 : 1);
      // The neck held sideways (三角式) is held by its front and its back together, half each: named by the sign of a bend near none, the two took turns (issue 2043).
      turns = j.kind === 'neck' ? [['頸前肌群', Math.max(0, bend) + Math.abs(out) / 2], ['頸後肌群', Math.max(0, -bend) + Math.abs(out) / 2]]
        : shoulder(out, bend, nm);
    }
    turns.sort((a, b) => b[1] - a[1]);
    // Folded deep (kneeling on her heels, a deep squat), the thigh lies on the calf and carries what the knee's muscles would
    // (thigh–calf contact takes most of it from about 130° bent on: Zelle et al. 2007, J Biomech): they hold only what is left.
    const rests = j.kind === 'hinge' && j.joint.endsWith('膝') ? Math.max(0, Math.min(.9, (pick(ang.knee, i) - 130) / 25 * .9)) : 0;
    // What presses on the joint (kg): what passes through it from the body beyond (its weight, the floor's pushes) and the
    // muscles' pull holding it (a static, simplified estimate: the textbook way, pull = turning force / moment arm).
    let through = [0, 0, 0];
    for (const name of j.beyond) through = add(through, [0, -seg[name].share * W, 0]);
    on.forEach((x, k) => { if (j.parts.includes(x.bone)) through = add(through, push[k]); });
    const pull = turns.reduce((s, [muscle, t]) => s + t * (1 - rests) / PULL_ARM[muscle], 0), kg = (len(through) + pull) / G;
    return turns.map(([muscle, turned, side = '']) => {
      const percent = 100 * turned * (1 - rests) * (muscle === '臀中肌' ? 1 - eased : 1) / (STRENGTH[muscle] * weightKg * byAngle(muscle, ang, i));
      return { joint: side + j.joint, nm: turned, muscle, percent, level: level(percent), kg, times: kg / weightKg };
    });
  }).flat();
  const tw = tissue * Math.abs(ang.twist), twp = 100 * tw / (STRENGTH.腹斜肌 * weightKg);
  if (tw > .5) joints.push({ joint: '轉身', nm: tw, muscle: '腹斜肌', percent: twp, level: level(twp), kg: 0, times: 0 });
  return { weightKg, off: !n, unbalanced, carried: total / W, angles: ang, stretched: stretches(ang),
    contacts: on.map((x, k) => ({ ...x, newton: F[k], kg: F[k] / G, percent: 100 * F[k] / W, grip: F[k] > 0 ? grip[k] / F[k] : 0 })).filter((x) => x.newton > W * 1e-3), joints };
}

/** One moment of a pose: pushes, joints, and the muscles most at work (strongest first). */
export function simulate(positions, options = {}) {
  // Folded up on her own legs (嬰兒式) her trunk lies on her thighs and her seat on her heels. How much each of them takes is not known (no measured share was
  // found), and the mat's share under her chest, head and knees hangs on it: worked out without it, the chest took 55 % of it with Luna, 22 % with 阿中 and nothing with 阿橘. So none is told.
  const r = solve(positions, options); if (onHeels(positions, options.floor ?? 0)) return { ...r, folded: true, muscles: [], stretch: r.stretched.filter((x) => x.percent >= 30) };
  return { ...r, muscles: r.joints.filter((j) => j.percent >= 5).sort((a, b) => b.percent - a.percent), stretch: r.stretched.filter((x) => x.percent >= 30) };
}
