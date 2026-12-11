// 運動選手 (運動場's show): the floor routine of the Avatar demo, on the Yoga2 coach.
// Ported from WangChengYeh/Avatar demo/athlete.js @ fdd5300 (2026-12-11): the poses, the timeline,
// the cuts (30 s of the 60 s routine) and the shots, unchanged except where marked 「Yoga2:」.
// Not ported: the leotard (it repaints the coach's material), the coach-material lighting
// (lightUp), the slow close-ups (closeups.json) and the post-processing.
// Yoga2: the fictional meet (no Olympic rings or names), without the avatar's name line.
export const MEET = 'AVATAR GYMNASTICS CHAMPIONSHIPS 2026', EVENT = 'FLOOR EXERCISE FINAL', SCORE = '14.333';
// The routine's 60 s → the 30 s played: these parts, one after another (cuts.json "athlete").
export const CUTS = Object.freeze([[0, 4], [6, 12], [34, 38], [42, 54], [56, 60]]);
export const SECONDS = CUTS.reduce((s, [a, b]) => s + b - a, 0);
export const cutAt = s => { for (const [a, b] of CUTS) { if (s < b - a) return a + s; s -= b - a; } return CUTS.at(-1)[1] - 1e-3; };

// ---------------------------------------------------------------- Avatar demo/athlete.js lines 139–244
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const both = (bone, f) => ({ ['Left' + bone]: f(1), ['Right' + bone]: f(-1) });       // 左右對稱：f(1) 是左邊，f(-1) 是右邊
const spine = (d) => ({ Spine: [[X, d]], Spine1: [[X, d]], Spine2: [[X, d]] });
const arms = (up, fwd = 0, bend = 0, roll = 0) => ({ ...both('Arm', (g) => [[X, -roll], [Z, g * up], [X, -fwd]]), ...both('ForeArm', (g) => [[Y, -g * bend]]) });   // 手臂：抬高、往前、手肘彎
const over = (u = 60) => ({ ...both('Shoulder', (g) => [[Z, g * 28]]), ...both('Arm', (g) => [[X, -50], [Z, g * u]]) });                         // 手舉過頭：鎖骨分擔，肩膀頂才不會凹
const palms = both('Hand', (g) => [[Z, g * 70]]);                                     // 手撐地：手掌往後翻
const legs = (hip, knee = 0, foot = 30) => ({ ...both('UpLeg', () => [[X, hip]]), ...both('Leg', () => [[X, knee]]), ...both('Foot', () => [[X, foot]]) });   // 腿併攏：髖（負的往前）、膝、腳背
const split = (front, back, kf = 0, kb = 0) => ({ LeftUpLeg: [[X, front]], RightUpLeg: [[X, back]], LeftLeg: [[X, kf]], RightLeg: [[X, kb]], ...both('Foot', () => [[X, 35]]) });
const POSE = {
  down: { ...arms(-75) }, up: { ...over() }, salute: { ...arms(55), Spine2: [[X, -6]], Neck: [[X, -8]] },
  presA: { ...over(), ...spine(-9), Neck: [[X, -10]], RightUpLeg: [[X, 14]], RightFoot: [[X, 35]] },
  presB: { LeftShoulder: [[Z, 28]], LeftArm: [[X, -50], [Z, 60]], RightArm: [[Z, 12]], Spine: [[Z, -8]], Spine1: [[Z, -8]], Neck: [[Z, -8], [Y, 20]], LeftUpLeg: [[Z, 16]], LeftFoot: [[X, 35]] },
  hipL: { ...arms(-45, 0, 95), Spine: [[Z, 8]], Spine1: [[Z, 8]], Neck: [[Y, -20]], RightUpLeg: [[Z, -14]], RightFoot: [[X, 30]] },
  wave1: { ...arms(10, 40, 40), ...spine(16), Neck: [[X, 12]], ...legs(-25, 45, -20) }, wave2: { ...over(50), ...spine(-16), Neck: [[X, -16]], ...legs(-12, 24, -12) },
  runL: { ...split(-62, 24, 70, 34), LeftArm: [[Z, -72], [X, 32]], RightArm: [[Z, 72], [X, -32]], LeftForeArm: [[Y, -85]], RightForeArm: [[Y, 85]], ...spine(4) },
  hurdle: { ...split(-70, 12, 75, 5), ...over(), ...spine(-2) },
  reach: { ...split(-70, 22, 50, 5), ...over(), ...spine(8) },
  cart: { ...split(-35, 62), ...over(), ...palms }, hs: { ...over(64), ...palms, ...legs(6), ...spine(-3) },
  snap: { ...over(), ...spine(14), ...legs(-48, 12, 0) }, sit: { ...over(40), ...spine(-2), ...legs(-38, 52, -14) },
  arch: { ...over(64), ...palms, ...spine(-17), Neck: [[X, -22]], ...legs(24, 8) }, fly: { ...over(), ...spine(-13), Neck: [[X, -12]], ...legs(20, 30) },
  set: { ...over(), ...spine(-3), ...legs(2, 4) },
  tuck: { ...arms(-58, 62, 45), ...spine(20), Neck: [[X, 14]], ...legs(-112, 125) },
  pike: { ...arms(-40, 80, 5), ...spine(22), Neck: [[X, 12]], ...legs(-108, 0) },
  layout: { ...arms(-72, 6, 15), ...spine(-4), ...legs(4) }, wrap: { ...arms(-62, 38, 105), ...spine(0), ...legs(0) },
  open: { ...arms(5, 30), ...spine(6), ...legs(-28, 8, 10) },
  land: { ...arms(-8, 50), ...spine(14), ...legs(-58, 62, -14) }, absorb: { ...arms(8, 50), ...spine(20), Neck: [[X, -14]], ...legs(-82, 92, -26) },
  stick: { ...arms(60), ...spine(-5), Neck: [[X, -8]] },
  plie: { ...arms(-60, -20), ...spine(8), ...legs(-42, 70, -28) },
  leap: { ...split(-96, 82), ...arms(8), ...spine(-6), Neck: [[X, -6]] },
  straddle: { ...both('UpLeg', (g) => [[Z, g * 62], [X, -72]]), ...both('Foot', () => [[X, 35]]), ...arms(18, 10), ...spine(10) },
  passe: { RightUpLeg: [[Y, -80], [Z, -50]], RightLeg: [[X, 125]], RightFoot: [[X, 35]], ...over() },
  wolf: { LeftUpLeg: [[X, -98]], LeftLeg: [[X, 136]], LeftFoot: [[X, -38]], RightUpLeg: [[X, -84]], RightFoot: [[X, 35]], ...spine(10), ...arms(0, 10) },
  kneel: { LeftUpLeg: [[X, -88]], LeftLeg: [[X, 92]], RightUpLeg: [[X, 4]], RightLeg: [[X, 92]], RightFoot: [[X, 60]], ...arms(-20, 30, 30) },
  floorSplit: { ...split(-90, 86), ...arms(45), Neck: [[X, -8]] }, floorSplit2: { ...split(-90, 86), ...over(), ...spine(-15), Neck: [[X, -18]] },
  floorFold: { ...split(-90, 86), ...spine(24), ...over(50), Neck: [[X, 8]] },
  finale: { LeftUpLeg: [[X, -88]], LeftLeg: [[X, 92]], RightUpLeg: [[X, 8]], RightLeg: [[X, 88]], RightFoot: [[X, 60]], ...spine(-12), Neck: [[X, -14]], LeftShoulder: [[Z, 28]], LeftArm: [[X, -50], [Z, 60]], RightArm: [[Z, -20]] },
};
function mirrored(p) {                              // 左右對調：繞 y、z 的角度變號
  const o = {};
  for (const [k, v] of Object.entries(p)) {
    const k2 = k.startsWith('Left') ? 'Right' + k.slice(4) : k.startsWith('Right') ? 'Left' + k.slice(5) : k;
    o[k2] = v.map(([ax, d]) => [ax, ax === X ? d : -d]);
  }
  return o;
}
for (const [a, b] of [['runL', 'runR'], ['presB', 'presC'], ['hipL', 'hipR'], ['leap', 'leapR']]) POSE[b] = mirrored(POSE[a]);

// 時間表。每一格：t 秒、pose 姿勢、x z 髖在地板上的位置、yaw 面向、p 翻了幾度（往前進的方向翻是正的）、tw 繞身體的長軸轉了幾度、
// fly 從前一格到這一格騰空（照重力算高度）。after：從這一格出發時的 yaw、p、tw（落地後歸零）
const KEYS = [], CAPS = [];
let now = { t: 0, pose: 'down', x: -4.5, z: 4.5, yaw: 0, p: 0, tw: 0 };
function put(t, pose, o = {}) { now = { ...now, fly: false, smooth: false, after: null, ...o, t, pose }; KEYS.push(now); }
function at(t, pose, o = {}) {                       // 站著的動作：面向走近的那一邊，spin 另外多轉幾度
  const want = o.yaw ?? now.yaw, d = ((want - now.yaw + 540) % 360 + 360) % 360 - 180;
  put(t, pose, { ...o, yaw: now.yaw + d + (o.spin || 0), smooth: !o.fly });
}
function cap(t0, t1, text) { CAPS.push([t0, t1, text]); }
const rad = Math.PI / 180;
// 一趟翻騰：從現在的位置往 (x, z) 的方向助跑。list 的每一個是 [過了幾秒, 前進幾公尺, 姿勢, 翻到幾度, 轉到幾度, 騰空嗎]
const RUN = (n) => Array.from({ length: n }, (_, i) => [0.2, 0.55 + 0.12 * i, i % 2 ? 'runL' : 'runR', 4, 0, true]);
const HURDLE = [[0.16, 0.6, 'hurdle', 0, 0, true], [0.18, 0.7, 'reach', 22, 0, true]];
const ROUNDOFF = [[0.15, 0.5, 'cart', 115, 50, true], [0.12, 0.45, 'hs', 178, 110, true], [0.08, 0.25, 'hs', 212, 150], [0.19, 0.8, 'snap', 330, 180, true]];
const FLICK = [[0.1, 0.2, 'sit', 380, 180], [0.1, 0.5, 'arch', 450, 180, true], [0.1, 0.5, 'arch', 518, 180, true], [0.1, 0.3, 'hs', 572, 180], [0.18, 0.75, 'snap', 690, 180, true]];
const PUNCH = [[0.09, 0.2, 'set', 712, 180]];
const LAND = (p, tw) => [[0.2, 0.1, 'absorb', p, tw]];
function salto(T, d, p0, p1, tw0, tw1, mid) {        // 空翻：mid 是 [比例, 姿勢] 的清單
  const o = []; let u0 = 0; for (const [u, pose] of mid) { o.push([T * (u - u0), d * (u - u0), pose, p0 + (p1 - p0) * u, tw0 + (tw1 - tw0) * u, true]); u0 = u; } return o;
}
function pass(t0, x, z, list, face) {
  const yaw = Math.atan2(x - now.x, z - now.z) / rad, sx = Math.sin(yaw * rad), sz = Math.cos(yaw * rad);
  at(t0, 'presA', { yaw }); at(t0 + 0.45, 'plie', { yaw }); let t = t0 + 0.45, marks = [];
  for (const [dt, d, pose, p, tw, fly] of list) { t += dt; put(t, pose, { x: now.x + sx * d, z: now.z + sz * d, yaw: now.yaw, p, tw, fly: !!fly }); marks.push(t); }
  const l = KEYS[KEYS.length - 1]; l.after = { yaw: l.yaw + l.tw, p: 0, tw: 0 }; now = { ...l, ...l.after, after: null };
  at(t + 0.75, 'stick', {}); at(t + 1.35, 'stick', {}); return [t, marks];
}
// 0 秒：左前角，向裁判示意、開場的編排（規則：不可以一開始就翻）
at(0, 'down'); at(1.2, 'salute'); at(2.4, 'salute'); at(3.0, 'hipL', { yaw: 30 }); at(3.6, 'hipR', { yaw: -20 }); at(4.2, 'wave1', { yaw: 20 }); at(4.9, 'wave2', { yaw: 40 }); at(5.5, 'presB', { yaw: 60 });
// 第一趟：側手翻內轉、後手翻、直體兩周加轉體 360 度
const P1 = pass(6.0, 5, -5, [...RUN(5), ...HURDLE, ...ROUNDOFF, ...FLICK, ...PUNCH, ...salto(1.12, 2.3, 712, 1425, 180, 540, [[0.14, 'set'], [0.3, 'layout'], [0.45, 'wrap'], [0.72, 'layout'], [0.9, 'open'], [1, 'land']]), ...LAND(1440, 540)]);
const t1 = P1[0]; cap(t1 - 3.2, t1 - 1.3, '側手翻內轉、後手翻'); cap(t1 - 1.3, t1 + 0.9, '直體後空翻兩周，轉體 360°');
// 角落：編排，蹲姿單腳旋轉兩圈
at(t1 + 2.0, 'presC', { yaw: 0 }); at(t1 + 2.6, 'plie', { yaw: -30 }); at(t1 + 3.1, 'wolf', { yaw: 0 }); at(t1 + 5.1, 'wolf', { spin: 720 }); at(t1 + 5.8, 'wave2', {}); cap(t1 + 2.9, t1 + 5.4, '蹲姿單腳旋轉，兩圈');
// 沿後邊跑：大跨跳（劈腿 180 度）接分腿跳
let t2 = t1 + 6.2; at(t2, 'presA', { yaw: -90 });
for (let i = 0; i < 4; i++) at(t2 += 0.22, i % 2 ? 'runL' : 'runR', { x: now.x - 0.8, fly: true });
at(t2 += 0.12, 'plie', { x: now.x - 0.3 }); at(t2 += 0.3, 'leap', { x: now.x - 1.0, fly: true }); at(t2 += 0.3, 'plie', { x: now.x - 1.0, fly: true }); cap(t2 - 0.8, t2 + 0.1, '大跨跳，劈腿 180°');
at(t2 += 0.2, 'runL', { x: now.x - 0.6, fly: true }); at(t2 += 0.2, 'plie', { x: now.x - 0.5, fly: true });
at(t2 += 0.32, 'straddle', { x: now.x - 0.5, fly: true }); at(t2 += 0.32, 'plie', { x: now.x - 0.4, fly: true, yaw: 0 }); cap(t2 - 0.65, t2 + 0.3, '分腿跳');
at(t2 += 0.5, 'up', { yaw: 0 }); at(t2 += 0.7, 'presB', { x: -4.6, z: -4.6 }); at(t2 += 0.5, 'hipR', { yaw: 45 });
// 第二趟：前手翻、直體前空翻轉體 360 度、接團身前空翻
const P2 = pass(t2 + 0.4, 5, 5, [...RUN(5), ...HURDLE, [0.14, 0.5, 'cart', 125, 0, true], [0.11, 0.35, 'hs', 188, 0, true], [0.16, 0.6, 'fly', 275, 0, true], [0.16, 0.6, 'fly', 345, 0, true], [0.09, 0.2, 'set', 372, 0],
  ...salto(0.82, 1.7, 372, 704, 0, 360, [[0.15, 'set'], [0.4, 'wrap'], [0.7, 'layout'], [1, 'fly']]), [0.1, 0.2, 'set', 735, 360], ...salto(0.78, 1.5, 735, 1070, 360, 360, [[0.18, 'set'], [0.4, 'tuck'], [0.68, 'tuck'], [0.88, 'open'], [1, 'land']]), ...LAND(1080, 360)]);
const t3 = P2[0]; cap(t3 - 3.1, t3 - 2.0, '前手翻'); cap(t3 - 2.0, t3 - 1.05, '直體前空翻，轉體 360°'); cap(t3 - 1.05, t3 + 0.9, '接團身前空翻');
// 地板上的動作
at(t3 + 1.9, 'presC', { yaw: 0 }); at(t3 + 2.5, 'kneel', { yaw: -60 }); at(t3 + 3.2, 'floorSplit', { yaw: -70 }); at(t3 + 4.0, 'floorFold', {}); at(t3 + 4.8, 'floorSplit2', {}); at(t3 + 5.5, 'floorSplit', {}); at(t3 + 6.2, 'kneel', { yaw: -40 }); at(t3 + 6.8, 'presA', { yaw: -90 }); cap(t3 + 2.8, t3 + 5.7, '地板劈腿');
// 第三趟：團身兩周加轉體 360 度
const P3 = pass(t3 + 7.1, -5, -5, [...RUN(5), ...HURDLE, ...ROUNDOFF, ...FLICK, ...PUNCH, ...salto(1.02, 2.0, 712, 1425, 180, 540, [[0.14, 'set'], [0.28, 'wrap'], [0.46, 'tuck'], [0.8, 'tuck'], [0.92, 'open'], [1, 'land']]), ...LAND(1440, 540)]);
const t4 = P3[0]; cap(t4 - 1.25, t4 + 0.9, '團身後空翻兩周，轉體 360°');
at(t4 + 1.9, 'plie', { yaw: 0 }); at(t4 + 2.3, 'passe', {}); at(t4 + 3.6, 'passe', { spin: 720 }); at(t4 + 4.1, 'wave2', { yaw: 30 }); cap(t4 + 2.1, t4 + 3.9, '單腳旋轉，兩圈');
// 第四趟：結束技，屈體兩周
const P4 = pass(t4 + 4.5, 5, 5, [...RUN(5), ...HURDLE, ...ROUNDOFF, ...FLICK, ...PUNCH, ...salto(1.04, 2.1, 712, 1425, 180, 180, [[0.15, 'set'], [0.32, 'pike'], [0.78, 'pike'], [0.9, 'open'], [1, 'land']]), ...LAND(1440, 180)]);
const t5 = P4[0]; cap(t5 - 1.25, t5 + 0.9, '屈體後空翻兩周');
at(t5 + 1.8, 'wave1', { yaw: 10 }); at(t5 + 2.5, 'finale', { yaw: 0 }); at(t5 + 3.8, 'finale', {}); const END = t5 + 3.8; at(END + 0.8, 'up', {}); at(END + 1.5, 'salute', {}); at(200, 'salute', {});
// 片子的 60 秒：動作到 END，接第一趟的慢動作重播，再回來看分數
const REPLAY0 = END, SLOW = 0.4, REPLAY1 = Math.min(57.2, END + 1.9 / SLOW);
const routine = (t) => t < REPLAY0 ? t : t < REPLAY1 ? t1 - 1.75 + (t - REPLAY0) * SLOW : END + (t - REPLAY1);

export { POSE, KEYS, CAPS, routine };
export const TIMES = Object.freeze({ t1, t2, t3, t4, t5, END, REPLAY0, REPLAY1 });

// ---------------------------------------------------------------- Avatar demo/athlete.js lines 294–309 (head: Yoga2's name for HEAD)
export function makeShots(head) {
const near = (dx, dy, dz, fov = 30) => (s, p) => ({ pos: [p.x + dx - 0.1 * s, dy, p.z + dz], look: [p.x, Math.max(0.75, p.y + 0.1), p.z], fov });
const side = (x, y, z, fov) => (s, p) => ({ pos: [x, y, z], look: [p.x, Math.max(0.9, p.y), p.z], fov });          // 場邊的長鏡頭，跟著轉
const follow = (ox, oz, y, fov) => (s, p) => ({ pos: [p.x * 0.82 + ox, y, p.z * 0.82 + oz], look: [p.x, Math.max(0.95, p.y), p.z], fov });   // 軌道車：跟著平移
const SHOTS = [
  [0, (s, p) => ({ pos: [4 - s * 1.0, 6.5 - s * 1.1, 14 - s * 1.0], look: [p.x * 0.7, 1.2, p.z * 0.7], fov: 34 })],
  [1.3, (s, p) => ({ pos: [head.x + 0.55 - 0.05 * s, head.y + 0.05, head.z + 1.9 - 0.08 * s], look: [head.x, head.y, head.z], fov: 20 })],   // 頭部的鏡頭：向裁判示意
  [2.7, near(1.2, 1.3, 4.6)],
  [5.9, side(6.4, 1.3, 6.4, 18)], [t1 - 1.9, follow(4.4, 4.4, 1.0, 29)], [t1 + 0.7, near(0.8, 1.4, 4.4)],
  [t1 + 2.8, near(1.6, 0.8, 4.2, 32)], [t1 + 6.2, follow(0, 5.2, 0.9, 27)], [t2 - 0.9, near(1.0, 1.4, 4.4)],
  [t2 + 0.5, side(-6.4, 1.3, 6.4, 18)], [t3 - 2.9, follow(-4.4, 4.4, 1.0, 29)], [t3 + 0.7, near(-0.8, 1.4, 4.4)],
  [t3 + 2.3, near(0.6, 0.8, 4.2, 34)], [t3 + 7.0, side(-6.6, 1.8, 6.6, 18)], [t4 - 1.9, follow(-4.4, 4.4, 0.9, 29)], [t4 + 0.7, near(0.8, 1.4, 4.6)],
  [t4 + 4.4, side(6.6, 1.3, -6.6, 18)], [t5 - 1.9, follow(-4.4, 4.4, 0.9, 29)], [t5 + 0.6, near(0.9, 1.4, 4.6)], [t5 + 2.3, near(0.5, 1.0, 4.2, 30)],
  [REPLAY0, (s, p) => ({ pos: [p.x * 0.9 + 3.2, 0.5, p.z * 0.9 + 3.2], look: [p.x, p.y, p.z], fov: 40 })],                          // 慢動作重播：低角度
  [REPLAY1, (s, p) => ({ pos: [head.x - 0.45 + 0.06 * s, head.y + 0.25, head.z + 2.2 - 0.1 * s], look: [head.x, head.y, head.z], fov: 24 })],
  [58.2, (s, p) => ({ pos: [2 + s * 1.2, 4.5 + s * 1.8, 13 + s * 2.2], look: [0, 3.6, -5], fov: 40 })],                      // 拉遠：大螢幕上的分數和彩帶
];
  return SHOTS;
}
