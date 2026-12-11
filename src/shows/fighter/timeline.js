// 夜市's show: the street fight of the Avatar fighter demo, she (A) against NOVA (B), timeline only;
// the posing, hits and camera are in shows/fighter.js. Ported from WangChengYeh/Avatar
// demo/fighter.js @ fdd5300, lines 50–189 (poses, the scripted fight, cuts, health), 231–232
// (moments with the body's lag), 319–321 (duel camera) and 359–361 (hit stops, the slowed K.O.).
// Poses turn each bone about the room's axes in a T-pose: x her left, y up, z forward.
const ease = (u) => u * u * u * (u * (u * 6 - 15) + 10), fast = (u) => 1 - (1 - u) ** 3;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const arm = (s, up, fwd, bend, twist = 60) => { const g = s === 'Left' ? 1 : -1; return { [s + 'Arm']: [[X, -twist], [Z, g * up], [Y, -g * fwd]], [s + 'ForeArm']: [[Y, -g * bend]] }; };   // up 抬高、fwd 往前、bend 手肘
const leg = (s, fwd, knee, o = {}) => { const g = s === 'Left' ? 1 : -1; return { [s + 'UpLeg']: [[X, -fwd], [Z, g * (o.out || 0)], [Y, g * (o.turn || 0)]], [s + 'Leg']: [[X, knee]], [s + 'Foot']: [[X, o.foot ?? Math.max(-35, Math.min(35, fwd - knee - (o.lean || 0)))]] }; };
const L = 'Left', R = 'Right';
const STAND = { ...leg(L, 46, 60, { out: 7 }), ...leg(R, -26, 14, { out: 10, foot: -12 }) };
const GUARD = { ...STAND, Spine: [[X, 6]], Spine1: [[Y, 12]], ...arm(L, -28, 72, 55), ...arm(R, -52, 48, 105), Neck: [[Y, -10]] };
const POSE = {
  rest: { ...arm(L, -76, 4, 8, 0), ...arm(R, -76, 4, 8, 0), open: 1 },
  bow: { ...arm(L, -22, 80, 82), ...arm(R, -22, 80, 82), Spine: [[X, 14]], Neck: [[X, 10]] },
  guard: GUARD, guard2: { ...GUARD, ...leg(L, 42, 60, { out: 6 }), ...leg(R, -8, 46, { out: 8, foot: -20 }), ...arm(L, -20, 74, 62), ...arm(R, -48, 50, 112) },
  walk: { ...GUARD, ...leg(L, 18, 20, { out: 4 }), ...leg(R, 14, 34, { out: 4 }) },
  jab: { ...STAND, Spine: [[X, 8]], Spine1: [[Y, -14]], Spine2: [[Y, -14]], ...arm(L, 4, 84, 4), ...arm(R, -55, 40, 115), Neck: [[Y, 20]] },
  cross: { ...STAND, Spine: [[X, 10]], Spine1: [[Y, 22]], Spine2: [[Y, 22]], ...arm(R, 5, 100, 4), ...arm(L, -50, 45, 110), Neck: [[Y, -34]] },
  chamber: { Hips: [[X, -20]], Spine: [[X, -2]], ...leg(L, 82, 110), ...leg(R, -20, 12, { foot: 6 }), ...arm(L, -33, 14, 66), ...arm(R, -10, -16, 50), Neck: [[X, 15]] },
  kickMid: { Hips: [[X, -18], [Y, -26]], Spine: [[X, 4]], Spine1: [[Y, 22]], ...leg(L, 74, 3, { foot: 18 }), ...leg(R, -10, 30, { foot: 0 }), ...arm(L, -35, 10, 60), ...arm(R, -8, -20, 45), Neck: [[X, 18]] },
  kickLow: { Hips: [[X, -4], [Y, -20]], Spine: [[X, 16]], Spine1: [[Y, 26]], ...leg(L, 44, 6, { foot: 18 }), ...leg(R, 14, 44, { foot: -20 }), ...arm(L, -30, 20, 70), ...arm(R, -10, -15, 50), Neck: [[X, 10]] },
  kickHigh: { Hips: [[X, -30], [Y, -34]], Spine: [[X, -4]], Spine1: [[Y, 18]], ...leg(L, 88, 2, { foot: 20 }), ...leg(R, -34, 6, { foot: 0 }), ...arm(L, -45, 0, 40), ...arm(R, -10, -25, 35), Neck: [[X, 26]] },
  axe: { Hips: [[X, -24]], ...leg(L, 122, 0, { foot: 20 }), ...leg(R, -24, 4, { foot: 0 }), ...arm(L, -40, 0, 30), ...arm(R, 10, -10, 20), Neck: [[X, 18]] },
  sweep: { Hips: [[X, 10]], Spine: [[X, 25]], ...leg(R, 96, 138, { foot: 30 }), ...leg(L, 74, 6, { out: 22, foot: -10 }), ...arm(R, -60, 40, 20), ...arm(L, -10, 30, 60), Neck: [[X, -20]] },
  low: { Spine: [[X, 22]], ...leg(L, 92, 122, { out: 12 }), ...leg(R, 70, 122, { out: 14, foot: -30 }), ...arm(L, -30, 60, 70), ...arm(R, -45, 40, 100), Neck: [[X, -16]] },
  charge: { Spine: [[X, 8]], Spine1: [[Y, -26]], Spine2: [[Y, -18]], ...leg(L, 28, 52, { out: 10 }), ...leg(R, 4, 50, { out: 12, foot: -30 }), ...arm(R, -48, -20, 95), ...arm(L, -42, 96, 95), Neck: [[Y, 34]], open: 1 },
  palm: { Spine: [[X, 12]], ...leg(L, 56, 72, { out: 6 }), ...leg(R, -34, 18, { out: 6, foot: -10 }), ...arm(L, 2, 84, 8), ...arm(R, 2, 84, 8), LeftHand: [[Z, 62]], RightHand: [[Z, -62]], Neck: [[X, -8]], open: 1 },
  jump: { ...leg(L, 58, 92), ...leg(R, 30, 78), ...arm(L, 20, 30, 50), ...arm(R, 20, 30, 50) },
  flip1: { Hips: [[X, 90]], ...leg(L, 50, 60), ...leg(R, 50, 60), ...arm(L, 50, 20, 20), ...arm(R, 50, 20, 20) },
  bird: { Hips: [[X, 179]], LeftUpLeg: [[Z, 84]], RightUpLeg: [[Z, -84]], LeftFoot: [[X, 30]], RightFoot: [[X, 30]], ...arm(L, 25, 10, 25), ...arm(R, 25, 10, 25), Neck: [[X, -15]], open: 1 },
  flip2: { Hips: [[X, -90]], ...leg(L, 70, 80), ...leg(R, 60, 80), ...arm(L, 30, 30, 40), ...arm(R, 30, 30, 40) },
  stompUp: { ...leg(L, 104, 120), ...leg(R, 12, 24, { foot: 25 }), ...arm(L, 25, 20, 30), ...arm(R, 25, 20, 30), Neck: [[X, 18]] },
  stomp: { Spine: [[X, 8]], ...leg(L, 36, 40, { foot: 12 }), ...leg(R, 40, 110), ...arm(L, 40, 10, 20), ...arm(R, 40, 10, 20), Neck: [[X, 24]] },
  rise1: { Hips: [[X, -38]], ...leg(L, 84, 4, { foot: 20 }), ...leg(R, 20, 80), ...arm(L, -30, 0, 40), ...arm(R, -20, 0, 40), Neck: [[X, 24]] },
  rise2: { Hips: [[X, -44]], ...leg(R, 80, 4, { foot: 20 }), ...leg(L, 20, 80), ...arm(L, -30, 0, 40), ...arm(R, -20, 0, 40), Neck: [[X, 24]] },
  dash: { Hips: [[X, 22]], Spine: [[X, 14]], ...leg(L, 74, 62), ...leg(R, -44, 24, { foot: 20 }), ...arm(L, -50, -50, 30), ...arm(R, -50, -50, 30), Neck: [[X, -26]] },
  side: { Hips: [[Z, 34]], Spine: [[Z, 6]], ...leg(L, 6, 3, { out: 54, foot: 0 }), ...leg(R, 0, 8, { out: 34, foot: 0 }), ...arm(L, -38, 20, 60), ...arm(R, -48, 40, 95), Neck: [[Z, -22], [Y, 60]] },
  sideCh: { Hips: [[Z, 20]], ...leg(L, 62, 118, { out: 38 }), ...leg(R, 4, 18, { out: 20 }), ...arm(L, -40, 50, 80), ...arm(R, -48, 50, 105), Neck: [[Z, -12], [Y, 50]] },
  block: { ...STAND, Spine: [[X, 12]], ...arm(L, -6, 82, 112), ...arm(R, -8, 80, 116), Neck: [[X, 12]] },
  hurtHi: { Hips: [[X, -8]], Spine: [[X, -14]], Spine1: [[X, -10], [Y, 22]], ...leg(L, 22, 18, { out: 6 }), ...leg(R, -22, 34, { out: 8, foot: -14 }), ...arm(L, -38, 40, 40), ...arm(R, -18, 10, 34), Neck: [[X, -22], [Y, 34]], open: 1 },
  hurtHi2: { Hips: [[X, -6]], Spine: [[X, -10]], Spine1: [[X, -8], [Y, -24]], ...leg(L, 16, 24, { out: 6 }), ...leg(R, -18, 40, { out: 8, foot: -18 }), ...arm(L, -22, 10, 30), ...arm(R, -40, 45, 50), Neck: [[X, -16], [Y, -38]], open: 1 },
  hurtMid: { Hips: [[X, 10]], Spine: [[X, 30]], Spine1: [[X, 18]], ...leg(L, 40, 44, { out: 8 }), ...leg(R, 14, 42, { out: 8, foot: -20 }), ...arm(L, -48, 62, 92), ...arm(R, -50, 62, 96), Neck: [[X, 16]] },
  hurtLow: { Hips: [[X, 4]], Spine: [[X, 22], [Y, 14]], ...leg(L, 58, 84, { out: 10 }), ...leg(R, -2, 52, { out: 10, foot: -28 }), ...arm(L, -24, 30, 30), ...arm(R, -30, 10, 30), Neck: [[X, -8]], open: 1 },
  daze: { Spine: [[X, 14]], Spine1: [[Y, 8]], ...leg(L, 28, 44, { out: 8 }), ...leg(R, -8, 40, { out: 10, foot: -18 }), ...arm(L, -58, 30, 50), ...arm(R, -64, 18, 40), Neck: [[X, 18]], open: 1 },
  fly: { Hips: [[X, -52]], Spine: [[X, 20]], ...leg(L, 52, 24), ...leg(R, 34, 34), ...arm(L, -8, 72, 12), ...arm(R, -2, 66, 18), Neck: [[X, 14]], open: 1 },
  fall: { Hips: [[X, -84]], Spine: [[X, 10]], ...leg(L, 58, 40), ...leg(R, 40, 50), ...arm(L, 30, 12, 20), ...arm(R, 24, 18, 26), Neck: [[X, 18]], open: 1 },
  lowPunch: { Hips: [[X, 16]], Spine: [[X, 20]], Spine1: [[Y, 26]], Spine2: [[Y, 16]], ...leg(L, 90, 92, { out: 8 }), ...leg(R, -36, 4, { out: 6, foot: -24 }), ...arm(R, -2, 104, 4), ...arm(L, -50, -20, 90), Neck: [[X, -20], [Y, -34]] },
  coil: { Spine: [[X, 26]], Spine1: [[Y, -28]], Spine2: [[Y, -14]], ...leg(L, 70, 90, { out: 10 }), ...leg(R, 34, 92, { out: 12, foot: -30 }), ...arm(R, -58, -10, 100), ...arm(L, -30, 70, 80), Neck: [[X, -14], [Y, 30]] },
  upper: { Hips: [[X, -8]], Spine: [[X, -14]], Spine1: [[Y, 26]], Spine2: [[Y, 12]], ...leg(L, 18, 12, { out: 4 }), ...leg(R, -14, 8, { foot: 24 }), ...arm(R, 34, 88, 56), ...arm(L, -60, 10, 70), Neck: [[X, -10], [Y, -24]] },
  hook: { ...STAND, Spine: [[X, 12]], Spine1: [[Y, -32]], Spine2: [[Y, -28]], ...arm(L, 2, 96, 46), ...arm(R, -50, 40, 115), Neck: [[Y, 44]] },
  hookCh: { ...STAND, Spine: [[X, 12]], Spine1: [[Y, 30]], Spine2: [[Y, 16]], ...arm(L, -24, 14, 100), ...arm(R, -44, 60, 110), Neck: [[Y, -34]] },
  elbow: { Spine: [[X, 14]], Spine1: [[Y, 34]], Spine2: [[Y, 26]], ...leg(L, 70, 74, { out: 6 }), ...leg(R, -40, 22, { out: 6, foot: -15 }), ...arm(R, 0, 96, 138), ...arm(L, -50, 10, 80), Neck: [[Y, -42]] },
  knee: { Hips: [[X, -14]], Spine: [[X, 12]], ...leg(L, 114, 130), ...leg(R, -14, 8, { foot: 24 }), ...arm(L, -18, 84, 50), ...arm(R, -18, 84, 50), Neck: [[X, 8]] },
  land: { Hips: [[X, 14]], Spine: [[X, 34]], Spine1: [[Y, 14]], ...leg(L, 100, 132, { out: 16 }), ...leg(R, 26, 104, { out: 30, foot: -40 }), ...arm(R, -62, 60, 8), ...arm(L, 0, -46, 16), Neck: [[X, -30], [Y, -10]], open: 1 },
  hurtUp: { Hips: [[X, -18]], Spine: [[X, -18]], Spine1: [[X, -10]], ...leg(L, 14, 22, { out: 6 }), ...leg(R, 4, 34, { out: 8, foot: 20 }), ...arm(L, -46, -24, 20), ...arm(R, -40, -30, 24), Neck: [[X, -34]], open: 1 },
  bent: { Hips: [[X, 20]], Spine: [[X, 42]], Spine1: [[X, 24]], ...leg(L, 56, 56, { out: 10 }), ...leg(R, 34, 56, { out: 10, foot: -20 }), ...arm(L, -46, 66, 90), ...arm(R, -50, 66, 96), Neck: [[X, 6]] },
  daze2: { Hips: [[X, 8]], Spine: [[X, 28], [Z, 6]], Spine1: [[Y, -12]], ...leg(L, 46, 66, { out: 12 }), ...leg(R, 4, 44, { out: 12, foot: -24 }), ...arm(L, -66, 40, 30), ...arm(R, -70, 26, 24), Neck: [[X, 22], [Z, 14]], open: 1 },
  trip: { Hips: [[X, -58]], Spine: [[X, 14]], ...leg(L, 4, 34, { out: 4 }), ...leg(R, -14, 26, { out: 6 }), ...arm(L, -30, -30, 20), ...arm(R, -34, -36, 24), Neck: [[X, 20]], open: 1 },
  lie: { Hips: [[X, -89]], ...leg(L, 34, 66, { out: 6, foot: 20 }), ...leg(R, 2, 6, { out: 12, foot: 25 }), ...arm(L, -30, -4, 24, 0), ...arm(R, 16, -4, 40, 0), Neck: [[Y, 36]], open: 1 },
  sit: { Hips: [[X, -44]], Spine: [[X, 34]], ...leg(L, 92, 106, { out: 8, foot: 0 }), ...leg(R, 70, 60, { out: 10, foot: 0 }), ...arm(L, -50, -40, 10), ...arm(R, -50, -40, 10), Neck: [[X, 12]], open: 1 },
  win: { ...leg(L, 2, 4, { out: 10 }), ...leg(R, 2, 4, { out: 10 }), ...arm(L, 98, 12, 8, 40), ...arm(R, 98, 12, 8, 40), Spine2: [[X, -8]], Neck: [[X, -4]], open: 1 },
  winUp: { ...leg(L, -6, 70, { foot: 30 }), ...leg(R, -14, 88, { foot: 30 }), ...arm(L, 104, 10, 6, 40), ...arm(R, 104, 10, 6, 40), Spine2: [[X, -10]], Neck: [[X, -8]], open: 1 },
  winLow: { ...leg(L, 46, 82), ...leg(R, 46, 82), Spine: [[X, 14]], ...arm(L, -62, 30, 125), ...arm(R, -62, 30, 125) },
  wave: { ...leg(L, 2, 4, { out: 3 }), ...leg(R, 6, 14, { out: 3 }), ...arm(L, -62, -14, 78, 20), ...arm(R, 30, 22, 70, 75), Neck: [[Z, -8]], open: 1 },
  wave2: { ...leg(L, 2, 4, { out: 3 }), ...leg(R, 6, 14, { out: 3 }), ...arm(L, -62, -14, 78, 20), ...arm(R, 34, 22, 44, 75), Neck: [[Z, -8]], open: 1 },
};
for (const p of Object.values(POSE)) {                        // 手舉高時鎖骨分擔（同 athlete.js）；拳頭：手指往掌心捲
  for (const [s, g] of [[L, 1], [R, -1]]) {
    const up = p[s + 'Arm'], z = up && up[1] ? g * up[1][1] : 0, share = Math.min(28, Math.max(0, (z - 25) * 0.7));
    if (share > 0) { p[s + 'Shoulder'] = [[Z, g * share]]; up[1] = [Z, g * (z - share)]; }
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const k of [1, 2, 3]) p[`${s}Hand${f}${k}`] = [[Z, -g * (p.open ? 6 : [72, 88, 60][k - 1])]];
    if (!p.open) { p[s + 'HandThumb1'] = [[Y, -g * 25]]; p[s + 'HandThumb2'] = [[Y, g * 40]]; }
  }
}

// ---------------------------------------------------------------- 時間表：[秒, 姿勢, { x, hip 屁股的高度（離地時才寫）, yaw 面向, snap 出招要快 }]；HITS：[秒, 高度, 傷害, 大小]；CALLS：[秒, 招式名, 幾秒]
// at 是她，fat 是對手（x 是路上的左右，yaw -72 面向她）。HITS：打中的時刻、打人的手腳 limb、打到對手哪裡 part、傷害、大小、誰打的
const KEYS = [], FOEKEYS = [], HITS = [], CALLS = [], FALLS = [];
let last = { x: -1.3, yaw: 72 }, flast = { x: 1.2, yaw: -72 };
function at(t, pose, o = {}) { last = { ...last, hip: undefined, snap: 0, linear: 0, ...o }; KEYS.push([t, pose, { ...last }]); }
function fat(t, pose, o = {}) { flast = { ...flast, hip: undefined, snap: 0, linear: 0, ...o }; FOEKEYS.push([t, pose, { ...flast }]); }
const hit = (t, limb, part, d, size = 1, by = 'A') => HITS.push({ t, limb, part, d, size, by });
const call = (t, name, d = 2, by = 'A') => CALLS.push([t, name, d, by]);
// 兩邊有來有回：A 是她，B 是對手，同一套招兩邊都能用。x 往對方的方向 dir；yaw 面向對方 face；側踢的面向 side
const WHO_ = { A: { go: at, now: () => last, dir: 1, face: 72, side: 12, spin: [-215, -348, -288] }, B: { go: fat, now: () => flast, dir: -1, face: -72, side: -168, spin: [-377, -528, -432] } };
const REEL = { head: ['hurtHi', 'hurtHi2'], chest: ['hurtMid', 'bent'], leg: ['hurtLow', 'hurtLow'] }, reel = { A: { n: 0, t: -9, pose: 'guard' }, B: { n: 0, t: -9, pose: 'guard' } };
function struck(v, t, part, x, o = {}) {                         // v 挨一下：從上一下的樣子接著往後折，被推到 x
  const w = WHO_[v], r = reel[v], was = t - r.t < 0.28 ? r.pose : t - r.t < 0.7 ? 'daze' : o.from || 'guard';
  w.go(t, was, { yaw: w.face, hip: t - r.t < 0.2 ? w.now().hip : undefined }); r.pose = o.pose || REEL[part][r.n++ % 2];
  w.go(t + 0.06, r.pose, { x, snap: 1, yaw: w.face + (o.turn || 0), hip: o.hip }); if (o.hip) w.go(t + 0.24, 'daze2', { yaw: w.face }); r.t = t; }
function land(by, t, limb, part, d, size, x, o) { hit(t, limb, part, d, size, by); struck(by === 'A' ? 'B' : 'A', t, part, x, o); }                // by 打中對方，對方退到 x
function guard(by, t, limb, x) { const v = by === 'A' ? 'B' : 'A', w = WHO_[v]; HITS.push({ t, limb, part: 'guard', d: 0, size: 0.6, by, block: 1 }); w.go(t - 0.1, 'block', { snap: 1 }); w.go(t + 0.07, 'block', { x, snap: 1 }); }      // 對方擋住
function whirl(by, t, x) { const w = WHO_[by], [a, b] = w.spin; w.go(t - 0.3, 'coil', { x: x - 0.1 * w.dir, yaw: w.face }); w.go(t - 0.12, 'sideCh', { yaw: a, linear: 1, x: x - 0.04 * w.dir }); w.go(t, 'side', { yaw: b, snap: 1, x }); w.go(t + 0.12, 'side', { yaw: b }); w.go(t + 0.34, 'guard', { yaw: w.spin[2] }); w.go(t + 0.35, 'guard', { yaw: w.face }); }      // 轉一圈的後旋踢
at(0, 'rest', { yaw: 10 }); at(1.2, 'rest'); at(1.8, 'bow'); at(2.8, 'bow'); at(3.4, 'guard', { yaw: 72 });
fat(0, 'rest', { yaw: -40 }); fat(1.2, 'rest'); fat(1.9, 'bow', { yaw: -60 }); fat(2.8, 'bow'); fat(3.4, 'guard', { yaw: -72 });
for (let i = 0; i < 4; i++) { at(3.8 + i * 0.35, i % 2 ? 'guard' : 'guard2'); fat(3.9 + i * 0.37, i % 2 ? 'guard' : 'guard2'); }
// 一：試探。她的刺拳被擋、直拳打中；對手一勾一直打回來；她一腳側踢
call(5.9, '連環拳', 1.4); at(5.3, 'walk', { x: -0.4 }); at(5.7, 'guard', { x: 0.45 }); fat(5.3, 'guard2'); fat(5.6, 'guard', { x: 1.15 });
at(5.95, 'jab', { snap: 1 }); guard('A', 5.95, 'LeftHand', 1.18); at(6.12, 'guard', { x: 0.52 }); at(6.3, 'cross', { snap: 1, x: 0.58 }); land('A', 6.3, 'RightHand', 'head', 3, 1.1, 1.25);
fat(6.55, 'hookCh', { x: 1.15 }); at(6.5, 'guard', { x: 0.52 }); fat(6.75, 'hook', { snap: 1, x: 1.08 }); land('B', 6.75, 'LeftHand', 'head', 3, 1.1, 0.42); fat(6.95, 'guard', { x: 1.02 }); fat(7.1, 'cross', { snap: 1, x: 0.96 }); land('B', 7.1, 'RightHand', 'chest', 3, 1.2, 0.3); fat(7.35, 'guard', { x: 1.1 });
at(7.4, 'sideCh', { x: 0.3, yaw: 12 }); at(7.58, 'side', { snap: 1, x: 0.34 }); land('A', 7.58, 'LeftFoot', 'chest', 4, 1.5, 1.6); at(7.8, 'side'); at(8.0, 'sideCh'); at(8.2, 'guard', { yaw: 72 }); fat(8.1, 'daze', { x: 1.85 });
// 二：對手的回合。她高踢落空，對手低拳、上勾拳、百裂腳、後旋踢；她蹲過一腳，上勾拳、勾拳、掃堂腿
at(13.4, 'guard', { x: 0.35 }); fat(13.4, 'guard', { x: 1.5 }); at(13.65, 'chamber', { x: 0.45 }); at(13.85, 'kickHigh', { snap: 1, x: 0.5 }); fat(13.6, 'guard2', { x: 1.45 }); fat(13.78, 'low', { snap: 1 }); fat(13.95, 'coil', { x: 1.3 }); at(14.05, 'guard');
fat(14.15, 'lowPunch', { snap: 1, x: 1.15 }); land('B', 14.15, 'RightHand', 'chest', 3, 1.1, 0.42); fat(14.32, 'coil', { x: 1.08 }); fat(14.5, 'upper', { snap: 1, x: 1.0 }); land('B', 14.5, 'RightHand', 'head', 4, 1.4, 0.32, { pose: 'hurtUp', hip: 1.08 });
call(14.6, '百裂腳', 1.6, 'B'); fat(14.75, 'chamber', { x: 1.2 }); at(14.8, 'guard', { x: 0.28 });
['kickMid', 'kickHigh', 'kickMid'].forEach((k, i) => { const t = 14.98 + i * 0.22; fat(t - 0.08, 'chamber', { x: 1.2 - i * 0.06 }); fat(t, k, { snap: 1 }); if (i) land('B', t, 'LeftFoot', i === 1 ? 'head' : 'chest', 2, 0.9, 0.24 - i * 0.05); else guard('B', t, 'LeftFoot', 0.24); fat(t + 0.07, k); });
whirl('B', 15.9, 0.95); at(15.7, 'daze'); land('B', 15.9, 'LeftFoot', 'head', 5, 1.6, -0.12, { pose: 'hurtHi2', turn: -40 }); at(16.25, 'daze2', { x: -0.2, yaw: 72 }); at(16.55, 'daze');
fat(16.45, 'walk', { x: 0.85 }); fat(16.6, 'chamber', { x: 0.75 }); fat(16.8, 'kickHigh', { snap: 1 }); at(16.72, 'low', { snap: 1, x: -0.12 }); at(16.9, 'coil', { x: 0.1 }); fat(16.95, 'guard');       // 蹲過去
at(17.05, 'upper', { snap: 1, x: 0.26 }); land('A', 17.05, 'RightHand', 'head', 4, 1.5, 0.85, { pose: 'hurtUp', hip: 1.1 }); at(17.3, 'hookCh', { x: 0.3 }); at(17.46, 'hook', { snap: 1, x: 0.34 }); land('A', 17.46, 'LeftHand', 'head', 2, 1, 0.95);
at(17.75, 'guard', { x: 0.25 }); fat(17.8, 'guard', { x: 0.92 }); fat(17.98, 'cross', { snap: 1, x: 0.85 }); guard('B', 17.98, 'RightHand', 0.2); fat(18.2, 'guard');       // 對手的直拳被擋
at(18.3, 'low', { x: 0.2 }); call(18.4, '掃堂腿', 1.1); at(18.55, 'sweep', { snap: 1 }); hit(18.55, 'LeftFoot', 'leg', 4, 1.2); at(18.9, 'low'); at(19.3, 'guard');
fat(18.55, 'guard'); fat(18.75, 'trip', { x: 1.2, hip: 0.6, snap: 1 }); fat(19.0, 'lie', { x: 1.35, hip: 0.11 }); FALLS.push([19.0, 1.4]); fat(20, 'lie', { hip: 0.11 }); fat(20.6, 'guard', { x: 2.4 });
// 三：對手衝過來一腿一拳，第三下躲開；她直拳，對手再一腿；她下壓腿接天昇腳
at(30.4, 'low', { x: 0.5 }); at(30.8, 'guard'); at(31.15, 'guard2'); fat(30.3, 'guard'); fat(30.7, 'low'); fat(30.95, 'dash', { x: 1.9 }); fat(31.15, 'chamber', { x: 1.5 }); fat(31.3, 'kickMid', { snap: 1 }); land('B', 31.3, 'LeftFoot', 'chest', 4, 1.3, 0.35);
fat(31.5, 'guard', { x: 1.1 }); fat(31.7, 'cross', { x: 1.02, snap: 1 }); land('B', 31.7, 'RightHand', 'head', 3, 1.2, 0.1); fat(31.95, 'guard'); fat(32.15, 'chamber', { x: 1.05 }); fat(32.35, 'kickHigh', { snap: 1 }); at(32.1, 'daze'); at(32.28, 'low', { snap: 1 }); fat(32.6, 'guard2', { x: 1.0 });
at(32.55, 'low', { x: 0.2 }); at(32.7, 'guard', { x: 0.35 }); at(32.85, 'jab', { snap: 1 }); guard('A', 32.85, 'LeftHand', 1.02); at(33.0, 'guard', { x: 0.4 }); at(33.2, 'cross', { snap: 1, x: 0.45 }); land('A', 33.2, 'RightHand', 'head', 3, 1.1, 1.15); at(33.4, 'guard');
fat(33.42, 'chamber', { x: 1.15 }); fat(33.6, 'kickMid', { snap: 1 }); land('B', 33.6, 'LeftFoot', 'chest', 4, 1.2, 0.25); fat(33.8, 'guard', { x: 1.15 }); at(33.9, 'chamber', { x: 0.32 });
at(34.08, 'axe', { snap: 1, x: 0.42 }); land('A', 34.08, 'LeftFoot', 'head', 4, 1.4, 1.2); at(34.35, 'low', { x: 0.55 }); call(34.4, '天昇腳', 1.4); fat(34.5, 'daze2', { x: 1.25 });
at(34.65, 'rise1', { hip: 1.15, x: 0.62, snap: 1 }); hit(34.65, 'LeftFoot', 'chest', 5, 1.6); at(34.95, 'rise2', { hip: 1.5, x: 0.68, snap: 1 }); at(35.3, 'jump', { hip: 1.3, x: 0.4 }); at(35.75, 'low', { x: 0.1 }); at(36.2, 'guard');
fat(34.65, 'daze2'); fat(34.88, 'fly', { x: 1.6, hip: 1.35, snap: 1 }); fat(35.25, 'fall', { x: 2.0, hip: 1.0 }); fat(35.55, 'lie', { x: 2.2, hip: 0.11 }); FALLS.push([35.55, 2.25]); fat(36.9, 'lie', { hip: 0.11 }); fat(37.4, 'sit', { hip: 0.2 }); fat(37.9, 'low', { x: 2.0 }); fat(38.4, 'guard', { x: 1.8 }); fat(39.6, 'guard2'); fat(40.3, 'guard', { x: 1.75 });
// 四：她的奧義打到一半，對手蹲過高踢，掃倒她；起身，互換一拳；最後對手掃腿，她跳過去
at(37.0, 'walk', { x: -0.8 }); at(37.5, 'guard', { x: -1.2 }); at(38.2, 'charge'); at(40.2, 'charge'); call(38.6, '奧義・鳳翼扇', 2.2); at(40.35, 'dash', { x: -0.9, snap: 1 }); at(40.65, 'dash', { x: 0.5 }); at(40.75, 'chamber', { x: 0.75 });
['kickMid', 'kickLow', 'kickHigh', 'kickMid'].forEach((k, i) => { const t = 40.85 + i * 0.2, x = 0.78 + i * 0.05; if (i) at(t - 0.07, 'chamber', { x }); at(t, k, { x, snap: 1 }); if (i) land('A', t, 'LeftFoot', ['', 'leg', 'head', 'chest'][i], 2, 1, x + 1.0); else guard('A', t, 'LeftFoot', x + 1.0); at(t + 0.07, k, { x }); });
at(41.7, 'chamber', { x: 1.0 }); at(41.9, 'kickHigh', { snap: 1 }); fat(41.65, 'daze', { x: 1.95 }); fat(41.82, 'low', { snap: 1, x: 1.9 }); fat(42.0, 'low', { x: 1.8 }); call(42.0, '掃堂腿', 1.1, 'B'); at(42.02, 'chamber'); at(42.14, 'guard2');
fat(42.15, 'sweep', { snap: 1, x: 1.75 }); hit(42.15, 'LeftFoot', 'leg', 5, 1.5, 'B'); at(42.16, 'guard2'); at(42.35, 'trip', { x: 0.85, hip: 0.6, snap: 1 }); at(42.6, 'lie', { x: 0.75, hip: 0.11 }); FALLS.push([42.6, 0.7]); at(42.85, 'lie', { hip: 0.11 }); at(43.1, 'sit', { hip: 0.2 }); at(43.35, 'low', { x: 0.9 });
fat(42.5, 'low'); fat(42.9, 'guard', { x: 2.1 }); fat(43.25, 'dash', { x: 1.95 }); fat(43.42, 'chamber', { x: 1.85 }); fat(43.58, 'kickMid', { snap: 1 }); guard('B', 43.58, 'LeftFoot', 0.88); fat(43.75, 'hookCh', { x: 1.6 }); fat(43.92, 'hook', { snap: 1, x: 1.5 }); land('B', 43.92, 'LeftHand', 'head', 4, 1.2, 0.85); fat(44.15, 'guard', { x: 1.48 });
at(44.18, 'coil', { x: 0.9 }); fat(44.25, 'hookCh', { x: 1.5 }); at(44.42, 'cross', { snap: 1, x: 0.95 }); fat(44.42, 'cross', { snap: 1, x: 1.45 }); hit(44.42, 'RightHand', 'head', 4, 1.6); hit(44.42, 'RightHand', 'head', 4, 1.6, 'B');      // 同時打中
at(44.5, 'cross'); fat(44.5, 'cross'); at(44.6, 'hurtHi', { x: 0.75, snap: 1 }); fat(44.6, 'hurtHi', { x: 1.75, snap: 1 }); at(45.0, 'daze'); fat(45.0, 'daze', { x: 1.85 }); fat(45.3, 'low', { x: 1.8 });
const KO = 45.9; at(45.28, 'coil', { x: 0.85 }); at(45.5, 'jump', { hip: 1.25, x: 0.85 }); fat(45.5, 'sweep', { snap: 1, x: 1.75 }); fat(45.68, 'low'); fat(45.82, 'guard', { x: 1.9 });
at(45.75, 'sideCh', { hip: 1.4, yaw: -215, linear: 1, x: 0.95 }); at(KO, 'side', { hip: 1.28, yaw: -348, snap: 1, x: 1.05 }); hit(KO, 'LeftFoot', 'head', 99, 2.0);      // 跳過掃腿，轉一圈踢出去，落地蹲住，站起來背對
at(KO + 0.18, 'side', { hip: 1.22, x: 1.12 }); at(KO + 0.42, 'land', { x: 1.25, yaw: -320 }); at(47.5, 'land'); at(48.3, 'low', { yaw: -350 }); at(49.2, 'rest', { yaw: -340 }); last.yaw = 20; at(49.21, 'rest', { yaw: 20 });
fat(KO, 'guard'); fat(KO + 0.06, 'hurtHi', { x: 2.05, snap: 1 }); fat(KO + 0.36, 'fly', { x: 2.55, hip: 1.12, yaw: -100 }); fat(KO + 0.72, 'fall', { x: 3.1, hip: 0.6 }); fat(KO + 0.92, 'lie', { x: 3.4, hip: 0.11 }); FALLS.push([KO + 0.92, 3.45]); fat(KO + 1.08, 'lie', { x: 3.55, hip: 0.28 }); fat(KO + 1.24, 'lie', { x: 3.7, hip: 0.11 }); FALLS.push([KO + 1.24, 3.75]); fat(60, 'lie', { hip: 0.11 });
at(50.6, 'rest', { yaw: 20, x: 1.15 }); at(51.0, 'winLow', { yaw: 12 });                                               // 贏了：跳起來
for (let i = 0; i < 3; i++) { at(51.35 + i * 0.75, 'winUp', { hip: 1.28 }); at(51.75 + i * 0.75, 'winLow'); }
at(53.9, 'win'); at(55.4, 'win'); for (let i = 0; i < 6; i++) at(55.9 + i * 0.4, i % 2 ? 'wave2' : 'wave', { yaw: 6 }); at(58.6, 'win'); at(60, 'win');
// 片子只放時間表的這幾段，接起來 30 秒（make_audio.py 的 FIGHT_CUTS 要一樣）；沒放的那幾段打中的不算
const CUTS = [[3.0, 4.7], [5.3, 8.2], [13.5, 19.5], [30.6, 35.9], [38.4, 49.4], [51.0, 54.1]];
const timeline = (s) => { for (const [a, b] of CUTS) { if (s < b - a) return a + s; s -= b - a; } return CUTS[CUTS.length - 1][1]; };
KEYS.sort((a, b) => a[0] - b[0]); FOEKEYS.sort((a, b) => a[0] - b[0]); HITS.sort((a, b) => a.t - b.t); HITS.splice(0, HITS.length, ...HITS.filter((h) => CUTS.some(([a, b]) => h.t >= a && h.t < b)));
const health = (by, left) => { const hs = HITS.filter((h) => h.by === by && h.d < 50), k = (100 - left) / hs.reduce((s, h) => s + h.d, 0); return (t) => 100 - k * hs.reduce((s, h) => s + (h.t <= t ? h.d : 0), 0); };
const hpB = health('A', 10), hpA = health('B', 14), hp = (t) => t >= KO ? 0 : hpB(t);      // 兩邊都打到快沒血
function combo(t, by) { let n = 0, lt = -9; for (const h of HITS) { if (h.by !== by || h.block) continue; if (h.t > t) break; n = h.t - lt < 0.75 ? n + 1 : 1; lt = h.t; } return t - lt < 0.9 ? [n, t - lt] : [0, 9]; }
// 收尾那一腿放慢：畫面的時間 → 動作的時間
const SLOW = [KO - 0.1, KO + 1.6];
const FREEZE = [38.9, 40.0];
const LAG = (n) => /Head|Neck/.test(n) ? 0.045 : /Hand/.test(n) ? 0.04 : /ForeArm/.test(n) ? 0.03 : /Arm|Shoulder/.test(n) ? 0.018 : /Hips|Spine/.test(n) ? -0.015 : 0;      // 屁股和腰先動，手和頭慢一點跟上，動作才不像一格一格的姿勢
function moment(K, t) { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const A = K[i], B = K[i + 1], lin = Math.min(1, Math.max(0, (t - A[0]) / Math.max(1e-6, B[0] - A[0]))); return [A, B, lin, B[2].snap ? fast(lin) : ease(lin)]; }
const xAt = (K, t) => { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const u = Math.min(1, Math.max(0, (t - K[i][0]) / (K[i + 1][0] - K[i][0]))); return K[i][2].x + (K[i + 1][2].x - K[i][2].x) * u; };
const calm = (K, t) => { let s = 0; for (let i = -4; i <= 4; i++) s += xAt(K, t + i * 0.09); return s / 9; };
const DUEL = [[3.1, -0.45, 0.05, 0.95, 1], [5.6, 0.15, 0.6, 0.85, 0.95], [8.2, -0.6, -0.35, 1, 1], [13.2, -0.5, -0.1, 0.8, 0.95], [15.15, 0.5, 0.95, 0.7, 0.95], [17.9, -0.75, -0.45, 0.6, 0.95], [19.6, 0.45, 0.1, 1, 1], [22.4, -0.35, 0.3, 0.85, 1], [25.9, 0.65, 0.3, 0.95, 1], [30.5, -0.8, -0.45, 0.8, 0.95], [32.7, 0.3, 0.75, 0.75, 0.95], [35.75, -0.45, -0.1, 1, 1], [40.25, -0.75, -0.35, 0.75, 0.95], [41.95, 0.4, 0.95, 0.65, 0.95], [43.62, -0.85, -0.5, 0.6, 1.08], [45.4, -0.5, -0.5, 0.6, 1]];      // 對打的機位：[從這秒, 開始的角度, 結束的角度（弧度，正的在對手那邊）, 高度, 遠近]
const koWarp = (t) => t > SLOW[0] && t < SLOW[1] ? SLOW[0] + (t - SLOW[0]) * 0.45 : t >= SLOW[1] && t < 48.6 ? SLOW[0] + (SLOW[1] - SLOW[0]) * 0.45 + (t - SLOW[1]) * (48.6 - SLOW[0] - (SLOW[1] - SLOW[0]) * 0.45) / (48.6 - SLOW[1]) : t;
const STOPS = HITS.filter((h) => h.size >= 1.1 && h.d < 50).map((h) => [h.t, 0.11 * Math.min(1.5, h.size), Math.min(0.36 * h.size, (HITS.find((g) => g.t > h.t + 0.01)?.t ?? 99) - h.t - 0.03), h]).filter(([, d, e]) => e > d + 0.08);      // 打中停一下：[秒, 停多久, 到這時趕上]
const warp = (t) => { for (const [a, d, e] of STOPS) if (t > a && t < a + e) { const u = t - a, k = 0.04; return u < d ? a + u * k : a + d * k + (u - d) * (e - d * k) / (e - d); } return koWarp(t); };
export const HERO = 'LUNA', FOE = 'NOVA';
export const SECONDS = Math.round(CUTS.reduce((s, [a, b]) => s + b - a, 0) * 100) / 100;
export { POSE, KEYS, FOEKEYS, HITS, CALLS, FALLS, CUTS, timeline, KO, SLOW, FREEZE, hpA, hp, combo, LAG, moment, xAt, calm, DUEL, warp, STOPS };
