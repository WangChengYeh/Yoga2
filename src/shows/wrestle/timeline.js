// 擂台's show: the women's wrestling title match of the Avatar wrestle demo, she (A) against ROXY (B),
// timeline only; the posing, holds and camera are in shows/wrestle.js. Ported from WangChengYeh/Avatar
// demo/wrestle.js @ fdd5300, lines 40–98 (poses, the scripted match, hits, falls, holds), 121–122
// (moments, the body's lag) and 156 (moves called). x, z on the ring, yaw (90 is +x), hip height when off the feet.
import { fingers } from '../../show-kit/hands.js?v=0.20.101';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, u) => a + (b - a) * u;
const POST = 3.0, TOP = 1.25;
const ease = (u) => u * u * (3 - 2 * u), fast = (u) => 1 - (1 - u) ** 3;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], L = 'Left', R = 'Right';
const arm = (s, up, fwd, bend, twist = 60) => { const g = s === L ? 1 : -1; return { [s + 'Arm']: [[X, -twist], [Z, g * up], [Y, -g * fwd]], [s + 'ForeArm']: [[Y, -g * bend]] }; };
const leg = (s, fwd, knee, o = {}) => { const g = s === L ? 1 : -1; return { [s + 'UpLeg']: [[X, -fwd], [Z, g * (o.out || 0)]], [s + 'Leg']: [[X, knee]], [s + 'Foot']: [[X, o.foot ?? clamp(fwd - knee, -35, 35)]] }; };
const arms = (...a) => ({ ...arm(L, ...a), ...arm(R, ...a) }), legs = (...a) => ({ ...leg(L, ...a), ...leg(R, ...a) }), STAND = { ...leg(L, 40, 52, { out: 9 }), ...leg(R, -20, 18, { out: 12, foot: -12 }) };
const POSE = {
  hype: { ...legs(2, 4, { out: 10 }), ...arms(98, 12, 8, 40), Spine2: [[X, -8]], open: 1 }, hypeB: { ...legs(2, 4, { out: 11 }), ...arms(8, 10, 118, 0), Spine2: [[X, -6]] },
  // Lean from the hips, back straight, chest up, head up (the person, 2026-12-12: 「姿勢怪怪」 → 「真正摔角的
  // 角力是從髖部往前傾，背打直、胸口挺起來、頭抬起」): the forward bend is at the hips, not the lower back;
  // each thigh turns forward as much as the hips so the feet stay where they were.
  ready: { ...leg(L, 54, 52, { out: 9 }), ...leg(R, -6, 18, { out: 12, foot: -12 }), Hips: [[X, 14]], Spine: [[X, 6]], Spine2: [[X, -6]], ...arms(-22, 62, 60), Neck: [[X, -12]], open: 1 }, ready2: { ...leg(L, 50, 56, { out: 9 }), ...leg(R, 12, 44, { out: 12, foot: -20 }), Hips: [[X, 16]], Spine: [[X, 6]], Spine2: [[X, -6]], ...arms(-14, 66, 66), Neck: [[X, -14]], open: 1 },
  lock: { ...leg(L, 66, 58, { out: 8 }), ...leg(R, -22, 14, { out: 10, foot: -14 }), Hips: [[X, 26]], Spine: [[X, 2]], Spine2: [[X, -8]], ...arms(10, 82, 42), Neck: [[X, -10]], open: 1 },
  whip: { ...STAND, Spine: [[X, 8]], Spine1: [[Y, -34]], Spine2: [[Y, -20]], ...arm(R, 0, 100, 8), ...arm(L, -30, -10, 60), open: 1 },
  runL: { Hips: [[X, 12]], ...leg(L, 62, 70), ...leg(R, -30, 40, { foot: 20 }), ...arm(L, -62, -40, 80), ...arm(R, -58, 50, 85), Neck: [[X, -10]] }, runR: { Hips: [[X, 12]], ...leg(R, 62, 70), ...leg(L, -30, 40, { foot: 20 }), ...arm(R, -62, -40, 80), ...arm(L, -58, 50, 85), Neck: [[X, -10]] },
  ropes: { Hips: [[X, -14]], Spine: [[X, -14]], ...leg(L, 34, 26, { out: 8 }), ...leg(R, 12, 22, { out: 10 }), ...arms(-6, -24, 14), open: 1 },
  lariat: { Hips: [[X, 10]], Spine1: [[Y, 22]], ...leg(L, 56, 56, { out: 8 }), ...leg(R, -36, 14, { out: 8, foot: -10 }), ...arm(R, 6, 58, 4), ...arm(L, -50, -20, 60) },
  fly: { Hips: [[X, -55]], Spine: [[X, 16]], ...leg(L, 52, 24), ...leg(R, 34, 34), ...arms(-6, 68, 14), open: 1 }, fall: { Hips: [[X, -84]], ...leg(L, 58, 40), ...leg(R, 40, 50), ...arms(26, 14, 22), open: 1 },
  lie: { Hips: [[X, -89]], ...leg(L, 30, 58, { out: 8, foot: 20 }), ...leg(R, 3, 8, { out: 14, foot: 25 }), ...arm(L, -24, -4, 22, 0), ...arm(R, 14, -4, 36, 0), Neck: [[Y, 26]], open: 1 },
  sit: { Hips: [[X, -44]], Spine: [[X, 34]], ...leg(L, 92, 106, { out: 10, foot: 0 }), ...leg(R, 70, 60, { out: 12, foot: 0 }), ...arms(-50, -40, 10), open: 1 },
  low: { Spine: [[X, 24]], ...leg(L, 92, 122, { out: 14 }), ...leg(R, 70, 122, { out: 16, foot: -30 }), ...arms(-36, 50, 70), Neck: [[X, -18]] },
  dropkick: { Hips: [[X, -82]], Spine: [[X, 16]], ...leg(L, 8, 2, { out: 5, foot: 0 }), ...leg(R, 8, 2, { out: 5, foot: 0 }), ...arms(20, 10, 30), Neck: [[X, 30]] }, tuck: { Hips: [[X, -50]], ...legs(96, 110), ...arms(-20, 40, 60) },
  prone: { Hips: [[X, 86]], ...leg(L, 6, 24, { out: 8 }), ...leg(R, 4, 10, { out: 10 }), ...arms(8, 50, 70), Neck: [[X, -26]], open: 1 },
  daze: { Spine: [[X, 18]], Spine1: [[Y, 8]], ...leg(L, 28, 44, { out: 10 }), ...leg(R, -8, 40, { out: 12, foot: -18 }), ...arm(L, -58, 30, 50), ...arm(R, -64, 18, 40), Neck: [[X, 20]], open: 1 },
  scoop: { Hips: [[X, 10]], Spine: [[X, 30]], ...leg(L, 60, 72, { out: 14 }), ...leg(R, 20, 64, { out: 16, foot: -24 }), ...arms(-46, 62, 50), Neck: [[X, -14]], open: 1 },
  carry: { Hips: [[X, -6]], Spine: [[X, -8]], ...leg(L, 22, 28, { out: 14 }), ...leg(R, -2, 22, { out: 16 }), ...arms(-14, 78, 62), Neck: [[X, 4]], open: 1 }, lifted: { Hips: [[X, -86]], Spine: [[X, 10]], ...leg(L, 34, 46), ...leg(R, 18, 30), ...arm(L, 6, 40, 30), ...arm(R, 20, 30, 30), Neck: [[X, 16]], open: 1 },
  slam: { Hips: [[X, 24]], Spine: [[X, 46]], ...leg(L, 76, 78, { out: 14 }), ...leg(R, 18, 66, { out: 18, foot: -30 }), ...arms(-30, 80, 14), Neck: [[X, -20]], open: 1 },
  pin: { Hips: [[X, 76]], Spine: [[X, 8]], ...leg(L, 14, 60, { out: 14 }), ...leg(R, -2, 10, { out: 12 }), ...arm(L, 6, 64, 50), ...arm(R, -6, 70, 62), Neck: [[X, -34]], open: 1 },
  kickout: { Hips: [[X, -70]], Spine: [[X, 22]], ...leg(L, 80, 60, { out: 8 }), ...leg(R, 60, 40, { out: 8 }), ...arms(10, 74, 16), Neck: [[X, 16]], open: 1 },
  kick: { Hips: [[X, -18], [Y, -20]], Spine1: [[Y, 18]], ...leg(L, 74, 6, { foot: 18 }), ...leg(R, -10, 26, { foot: 0 }), ...arm(L, -35, 10, 60), ...arm(R, -8, -20, 45), Neck: [[X, 16]] },
  bent: { Hips: [[X, 26]], Spine: [[X, 44]], Spine1: [[X, 20]], ...leg(L, 56, 56, { out: 10 }), ...leg(R, 34, 56, { out: 10, foot: -20 }), ...arms(-48, 66, 92) },
  hold: { Hips: [[X, 6]], Spine: [[X, 16]], ...leg(L, 34, 48, { out: 14 }), ...leg(R, 4, 40, { out: 14, foot: -14 }), ...arms(-12, 84, 76), Neck: [[X, 10]] }, arch: { Hips: [[X, -14]], Spine: [[X, -20]], ...legs(8, 22, { out: 14 }), ...arms(64, 60, 60, 30), Neck: [[X, -24]] }, back: { Hips: [[X, -52]], Spine: [[X, -14]], ...legs(10, 40, { out: 12 }), ...arms(84, 40, 40, 30), Neck: [[X, -16]] },
  up1: { Hips: [[X, 110]], ...legs(34, 30), ...arms(-40, 40, 60) }, up2: { Hips: [[X, 178]], ...legs(8, 12), ...arms(-30, 30, 60), Neck: [[X, 20]] }, up3: { Hips: [[X, 226]], ...legs(20, 16), ...arms(0, 30, 40), Neck: [[X, 24]] }, lie2: { Hips: [[X, 271]], ...leg(L, 34, 50, { out: 10 }), ...leg(R, 20, 30, { out: 10 }), ...arms(8, 10, 24, 0), open: 1 },
  crouch: { Spine: [[X, 30]], ...legs(84, 112, { out: 12 }), ...arms(-50, -50, 20), Neck: [[X, -24]] }, splash: { Hips: [[X, 82]], Spine: [[X, -10]], ...legs(-8, 30, { out: 16 }), ...arms(44, 20, 14), Neck: [[X, -30]], open: 1 },
};
for (const p of Object.values(POSE)) for (const [s, g] of [[L, 1], [R, -1]]) {
  const up = p[s + 'Arm'], z = up && up[1] ? g * up[1][1] : 0, share = clamp((z - 25) * .7, 0, 28); if (share > 0) { p[s + 'Shoulder'] = [[Z, g * share]]; up[1] = [Z, g * (z - share)]; } }
for (const p of Object.values(POSE)) Object.assign(p, fingers(p.open ? 'open' : 'fist'));

// ---------------------------------------------------------------- 時間表：a 是她、b 是對手。x、z 在擂台上的位置，yaw 面向（90 是 +x），hip 屁股的高度（離地、躺下才寫）
const KA = [], KB = []; let la = { x: -1.6, z: 0, yaw: 25 }, lb = { x: 1.6, z: 0, yaw: -25 };
const a = (t, p, o = {}) => { la = { ...la, hip: undefined, snap: 0, ...o }; KA.push([t, p, la]); }, b = (t, p, o = {}) => { lb = { ...lb, hip: undefined, snap: 0, ...o }; KB.push([t, p, lb]); };
const run = (f, t0, t1, x0, x1, yaw) => { const n = Math.max(2, Math.round((t1 - t0) / .17)); for (let i = 0; i <= n; i++) f(t0 + (t1 - t0) * i / n, i % 2 ? 'runL' : 'runR', { x: mix(x0, x1, i / n), yaw }); };
const E = { lock: 3.0, rope: 5.15, lariat: 5.95, drop: 9.0, slam: 13.3, pin1: [14.2, 14.9], kick: 17.8, plex: 19.6, splash: 23.4, pin2: [24.1, 24.8, 25.5], bell: 25.7, win: 26.3 };
a(0, 'hype'); b(0, 'hypeB'); a(1.5, 'hype'); b(1.5, 'hypeB'); a(2.1, 'ready', { yaw: 80 }); b(2.1, 'ready', { yaw: -80 }); a(2.6, 'ready2', { x: -.9 }); b(2.6, 'ready2', { x: .9 });
a(E.lock, 'lock', { x: -.36, snap: 1, yaw: 90 }); b(E.lock, 'lock', { x: .36, snap: 1, yaw: -90 }); a(3.5, 'lock', { x: -.16 }); b(3.5, 'lock', { x: .56 }); a(3.9, 'lock', { x: -.46 }); b(3.9, 'lock', { x: .26 }); a(4.2, 'lock', { x: -.3 }); b(4.2, 'lock', { x: .42 });      // 角力
a(4.5, 'whip', { snap: 1, yaw: 70 }); a(5.2, 'ready', { x: -.3, yaw: 90 }); run(b, 4.45, 5.0, .5, 2.4, 90); b(E.rope, 'ropes', { x: 2.66, yaw: -90 }); b(5.28, 'ropes', { x: 2.8 }); run(b, 5.38, E.lariat, 2.3, .42, -90);                                  // 甩向繩子彈回來
a(5.7, 'ready2', { x: -.3 }); a(E.lariat, 'lariat', { snap: 1, x: -.12 }); a(6.2, 'lariat', { x: .1, yaw: 60 }); b(E.lariat + .1, 'fly', { x: .5, hip: .98, snap: 1 }); b(6.25, 'fall', { x: .72, hip: .5 }); b(6.42, 'lie', { x: .85, hip: .11 }); b(7.3, 'lie', { hip: .11 });
a(6.7, 'hype', { yaw: 30, x: -.3 }); a(7.4, 'hype'); a(7.9, 'ready', { yaw: 90 }); b(7.6, 'sit', { hip: .2 }); b(7.95, 'low', { x: 1.0 }); b(8.2, 'ready', { x: 1.25 });
run(b, 8.3, 8.65, 1.25, .95, -90); b(8.75, 'crouch', { x: .9 }); a(8.5, 'ready2'); b(E.drop, 'dropkick', { x: .78, hip: 1.12, snap: 1 }); b(9.14, 'dropkick', { x: .8, hip: 1.02 }); b(9.42, 'fall', { x: .95, hip: .12 }); b(9.6, 'lie', { hip: .11 }); b(10.0, 'sit', { hip: .2 }); b(10.35, 'low'); b(10.7, 'ready', { x: .5 });
a(E.drop, 'ready'); a(9.08, 'fly', { x: -.55, hip: .95, snap: 1 }); a(9.35, 'fall', { x: -1.0, hip: .5 }); a(9.55, 'lie', { x: -1.15, hip: .11 }); a(10.5, 'lie', { hip: .11 }); a(10.9, 'sit', { hip: .2 }); a(11.3, 'low', { x: -1.0 }); a(11.6, 'daze', { x: -.9 });
b(11.4, 'ready2', { x: -.2 }); b(11.8, 'scoop', { x: -.35 }); a(11.95, 'daze'); a(12.45, 'lifted', { x: -.78, yaw: 0, hip: 1.22 }); b(12.45, 'carry', { x: -.36 }); a(12.95, 'lifted', { hip: 1.27 }); b(12.95, 'carry'); b(E.slam, 'slam', { snap: 1 }); a(E.slam, 'lie', { x: -1.0, hip: .11 });                        // 抱摔
a(15.2, 'lie', { hip: .11 }); b(13.6, 'slam'); b(13.95, 'pin', { x: -.5, z: -.42, hip: .30 }); b(15.25, 'pin', { hip: .30 }); a(15.35, 'kickout', { hip: .2, snap: 1 }); b(15.45, 'prone', { x: .1, hip: .5, snap: 1 }); b(15.7, 'prone', { x: .55, hip: .13 });                  // 壓制，數到二，掙脫
a(15.8, 'sit', { hip: .2, yaw: 40 }); a(16.1, 'low', { x: -.95, yaw: 90 }); a(16.45, 'ready', { x: -.9 }); b(16.05, 'low', { x: .8, z: 0 }); b(16.4, 'ready', { x: 1.2 }); run(b, 16.5, 16.95, 1.2, .0, -90); b(17.05, 'lariat', { x: -.3, snap: 1 }); a(16.8, 'ready2'); a(16.98, 'low', { x: -.8, z: .45, snap: 1 }); a(17.2, 'low', { x: -.55 });       // 蹲過去
b(17.3, 'runL', { x: -.95 }); b(17.6, 'ready', { x: -1.15, yaw: 90 }); la.yaw = 90; a(17.5, 'ready', { x: -.3, z: 0, yaw: -90 }); b(E.kick, 'ready'); a(E.kick, 'kick', { snap: 1, x: -.36 }); b(17.9, 'bent', { x: -1.2, snap: 1 }); a(18.05, 'ready', { x: -.55 }); a(18.35, 'hold', { x: -.62 }); b(18.35, 'bent', { x: -1.15, z: -.24 });
a(18.6, 'hold'); b(18.6, 'bent'); a(18.95, 'arch', { x: -.6 }); b(18.82, 'up1', { x: -.95, hip: 1.35 }); b(19.08, 'up2', { x: -.55, hip: 2.02 }); a(19.22, 'arch', { x: -.58 }); b(19.28, 'up2', { x: -.42, hip: 2.0 }); a(19.45, 'back', { x: -.45, hip: .55 }); b(19.45, 'up3', { x: .35, hip: 1.2 }); a(E.plex, 'lie', { x: -.35, hip: .11 }); b(E.plex, 'lie2', { x: 1.3, z: -.3, hip: .11 });   // 後翻摔
a(20.1, 'lie', { hip: .11 }); a(20.45, 'sit', { hip: .2 }); a(20.8, 'low', { yaw: -60 }); a(21.15, 'ready', { yaw: -40 }); a(21.1999, 'ready'); b(21.1999, 'lie2', { hip: .11 }); // both stay until the cut: she flew to the corner in the picture before (issue 2656)
// 角柱（切鏡頭：她站在角柱上，對手躺在前面）
const C = POST - .2; la = { x: -C, z: -C, yaw: 45 }; a(21.2, 'crouch', { hip: 1.85 }); a(21.7, 'hype', { hip: TOP + .88 }); a(22.3, 'hype', { hip: TOP + .88 }); a(22.6, 'crouch', { hip: 1.8 }); a(22.8, 'splash', { hip: 2.45, x: -2.2, z: -2.2, snap: 1 }); a(23.1, 'splash', { hip: 1.75, x: -1.35, z: -1.35 }); a(E.splash, 'pin', { hip: .31, x: -.75, z: -.75 });
lb = { x: -.75, z: -.75, yaw: 135 }; b(21.2, 'lie', { hip: .11 }); b(E.splash, 'lie', { hip: .11 }); b(E.splash + .08, 'kickout', { hip: .13, snap: 1 }); b(23.8, 'lie', { hip: .11 }); a(E.win - 1e-4, 'pin', { hip: .31 }); b(E.win - 1e-4, 'lie', { hip: .11 });
la = { x: 0, z: .4, yaw: 0 }; a(E.win, 'hype'); a(31, 'hype'); lb = { x: 1.5, z: -1.3, yaw: 110 }; b(E.win, 'lie', { hip: .11 }); b(31, 'lie', { hip: .11 }); KA.sort((p, q) => p[0] - q[0]); KB.sort((p, q) => p[0] - q[0]);
const HITS = [[E.lariat, 1.3], [E.drop, 1.5], [E.kick, 1]], FALLS = [6.42, 9.55, E.slam, E.plex, E.splash], HARD = [E.slam, E.plex, E.splash];
// 手抓住對方：[從, 到, 誰的, 哪隻手, 抓誰的骨頭]
const HOLDS = [[2.95, 4.35, 'A', 'RightHand', 'LeftArm'], [2.95, 4.35, 'A', 'LeftHand', 'RightArm'], [2.95, 4.35, 'B', 'RightHand', 'LeftArm'], [2.95, 4.35, 'B', 'LeftHand', 'RightArm'], [12.1, 13.25, 'B', 'RightHand', 'Spine1'], [12.1, 13.25, 'B', 'LeftHand', 'LeftUpLeg'], [18.3, 19.4, 'A', 'RightHand', 'Spine2'], [18.3, 19.4, 'A', 'LeftHand', 'Spine'], [14.0, 15.2, 'B', 'LeftHand', 'RightUpLeg'], [23.6, 26.1, 'A', 'LeftHand', 'RightUpLeg']];
function moment(K, t) { let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++; const p = K[i], q = K[i + 1], lin = clamp((t - p[0]) / Math.max(1e-6, q[0] - p[0])); return [p, q, lin, q[2].snap ? fast(lin) : /^run/.test(q[1]) ? lin : ease(lin)]; }
const LAG = (n) => /Head|Neck/.test(n) ? .045 : /Hand/.test(n) ? .03 : /ForeArm/.test(n) ? .02 : 0;
// [seconds, move, who does it: 'A' her, 'B' the foe, '' both] (report 700: 「文字跟動作不一致，是Luna」: the caption named no one
// and read as the foe's, right after the score line).
const CALLS = [[3.1, '角力', ''], [E.lariat, '金臂勾', 'A'], [E.drop, '飛身雙腳踢', 'B'], [E.slam - .6, '抱摔', 'B'], [E.plex - .8, '後翻摔', 'A'], [22.7, '飛身壓制', 'A']];
export const SECONDS = 30, HERO = 'LUNA', FOE = 'ROXY';   // not NOVA: the night-market fighter is NOVA (the person: 「兩個比賽的對手都是同一個人」)
export { POSE, KA, KB, E, HITS, FALLS, HARD, HOLDS, moment, LAG, CALLS, POST, TOP, ease };
