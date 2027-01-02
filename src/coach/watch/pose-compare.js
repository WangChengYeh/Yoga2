// 姿勢比對：骨架對齊比對 (issue 1445). Copied from 「老王的網頁設計-瑜伽動作精細版：骨架對齊比對」 (muse.ai), with its
// owner's permission (the person, 2026-12-20: 「盡可能複製他的、他的擁有者說給我抄的」): its 12 joint angles and their cues,
// the score (100 − 1.7 × degrees off, averaged), the joint most off, the coach's skeleton scaled and moved onto the
// person's trunk, the 0.38 smoothing, the seconds held at 85 % and over, and the last 360 scores.
// What is Yoga2's: the target is the coach's own pose at this moment (her bones, skeleton.js), not a drawing of a still
// pose, and points are [x, y] in the camera picture (0…1, x to the picture's right, y down), as MediaPipe gives them.

import { FOLD_ROOM, foldShort, warningOf } from './pose-body.js?v=0.21.38';
import { offMat, seatUp, spokenCue } from './spoken-cue.js?v=0.21.38';

export const JOINTS = Object.freeze([
  { key: 'lsh', name: '左肩', a: 13, b: 11, c: 23, cue: '調整左手臂高度，讓上臂與軀幹夾角接近目標' },
  { key: 'rsh', name: '右肩', a: 14, b: 12, c: 24, cue: '調整右手臂高度，讓上臂與軀幹夾角接近目標' },
  { key: 'lel', name: '左肘', a: 11, b: 13, c: 15, cue: '左手肘再伸直或彎曲一點，對齊目標角度' },
  { key: 'rel', name: '右肘', a: 12, b: 14, c: 16, cue: '右手肘再伸直或彎曲一點，對齊目標角度' },
  { key: 'lwr', name: '左腕', a: 13, b: 15, c: 19, cue: '左手腕放鬆延伸，不要過度折腕' },
  { key: 'rwr', name: '右腕', a: 14, b: 16, c: 20, cue: '右手腕放鬆延伸，不要過度折腕' },
  { key: 'lhip', name: '左髖', a: 11, b: 23, c: 25, cue: '調整左側髖部折疊或打開的幅度' },
  { key: 'rhip', name: '右髖', a: 12, b: 24, c: 26, cue: '調整右側髖部折疊或打開的幅度' },
  { key: 'lknee', name: '左膝', a: 23, b: 25, c: 27, cue: '左膝彎曲幅度再調整，對齊腳尖方向' },
  { key: 'rknee', name: '右膝', a: 24, b: 26, c: 28, cue: '右膝彎曲幅度再調整，對齊腳尖方向' },
  { key: 'lank', name: '左踝', a: 25, b: 27, c: 31, cue: '左腳掌踩穩，調整腳踝角度' },
  { key: 'rank', name: '右踝', a: 26, b: 28, c: 32, cue: '右腳掌踩穩，調整腳踝角度' },
]);
export const BONES = Object.freeze([[11, 12], [11, 13], [13, 15], [15, 19], [12, 14], [14, 16], [16, 20], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32]]);
/** What the angles of the arms and legs do not show, compared as a part of its own: how far the person turned, went down or leaned, of what she
 *  does. b: where the ring goes. share: not measured in degrees (or not of what is told), so no 「影像角度」 beside it. */
const WHOLE = Object.freeze({
  left: { whole: true, key: 'turn', name: '上半身', b: 12, cue: '從胸口往你的左邊轉，骨盆保持朝前', say: '上半身往左轉' },
  right: { whole: true, key: 'turn', name: '上半身', b: 11, cue: '從胸口往你的右邊轉，骨盆保持朝前', say: '上半身往右轉' },
  squat: { whole: true, key: 'down', name: '蹲的深度', b: 25, cue: '再往下蹲一點，臀部往後坐，膝蓋朝腳尖', say: '再往下蹲一點' },
  lunge: { whole: true, key: 'down', name: '前腳的膝蓋', b: 26, cue: '前腳再往前跨一點，膝蓋在腳踝上方彎', say: '前腳再往前跨' },
  leanLeft: { whole: true, key: 'lean', name: '上半身', b: 11, cue: '上半身再往左邊側彎一點，雙腳踩穩', say: '上半身往左一點' },
  feet: { whole: true, share: true, key: 'feet', name: '雙腳', b: 27, cue: '雙腳再打開一點，比肩膀寬', say: '雙腳再打開一點' },
  leanRight: { whole: true, key: 'lean', name: '上半身', b: 12, cue: '上半身再往右邊側彎一點，雙腳踩穩', say: '上半身往右一點' },
});
/** 戰士二式: how far apart the feet are to be, of hers; told when CLOSE_WHOLE short of it, at about four fifths. */
const STANCE = .95, STEP = Object.freeze({ ...WHOLE.feet, cue: '雙腳再打開一點，讓前膝停在腳踝上方' });
/** How far the trunk leans across the picture, in degrees. */
const leanOf = p => { const t = [mid(p, 11, 12), mid(p, 23, 24)]; return t[0] && t[1] ? Math.atan2(t[0][0] - t[1][0], t[1][1] - t[0][1]) * 180 / Math.PI : NaN; };
/** The other leg does it (前後站, 戰士二式, 樹式): which one it is to be. */
const swapped = (side, how) => { const s = side === 'left' ? '左' : '右', o = s === '左' ? '右' : '左', b = side === 'left' ? 25 : 26;
  return { whole: true, share: true, key: 'down', b, ...{ front: { name: '前後腳', cue: `前後腳換過來，${s}腳在前`, say: `換${s}腳在前` }, bend: { name: '彎的膝蓋', cue: `換邊：${s}膝彎，${o}腿伸直`, say: `換${s}膝彎` },
    lift: { name: '抬起來的腳', cue: `換腳：${s}腳抬起來，${o}腳站穩`, say: `換${s}腳抬起來` } }[how] }; };
/** 樹式, 戰士二式: does the person lift, or bend, the other leg, or (樹式) none? */
function otherLeg(user, target) {
  const t = torso(user), side = target?.tree || target?.frontKnee?.wide && target.frontKnee.side; if (!t || !side) return null;
  const [mine, other] = side === 'left' ? [27, 28] : [28, 27], knee = i => angle(user, i - 4, i - 2, i);
  if (target.tree) {
    const up = user[mine] && user[other] ? (user[other][1] - user[mine][1]) / t.len : null, [s, o] = side === 'left' ? ['左', '右'] : ['右', '左']; if (up == null) return null;
    // Both feet on the floor (not yet up, or down again after a wobble): the foot is what to lift, not a knee to bend.
    return up < -.3 ? swapped(side, 'lift') : Math.abs(up) < .15 ? { ...swapped(side, 'lift'), cue: `${s}腳抬起來，腳掌貼${o}腿內側`, say: `${s}腳抬起來` } : null;
  }
  return knee(mine) != null && knee(other) != null && knee(mine) - knee(other) > 25 ? swapped(side, 'bend') : null;
}
/** One arm up and the other down (手後背接觸, 左右單手上舉), and the person has the other one up: which one it is to be. 「右手抬高一點」 went to the hand behind the back. */
function otherArm(user, coach, target) {
  const up = (p, el) => { const t = torso(p); return t && p[el] && p[el - 2] ? (p[el - 2][1] - p[el][1]) / t.len : NaN; }, side = up(coach, 13) > .15 && up(coach, 14) < -.15 ? 'left' : up(coach, 14) > .15 && up(coach, 13) < -.15 ? 'right' : null;
  if (!side || target?.frontKnee || target?.tree || Math.abs(leanOf(coach)) > LEANS /* 三角式 */) return null;
  const [mine, other] = side === 'left' ? [13, 14] : [14, 13], [s, o] = side === 'left' ? ['左', '右'] : ['右', '左']; if (!(up(user, other) > .15 && up(user, mine) < -.15)) return null;
  return { whole: true, share: true, key: 'down', b: mine, name: `${s}手`, cue: target?.behind ? `換邊：${s}手從肩膀上方往下，${o}手從背後往上` : `換邊：${s}手往上舉，${o}手放下`, say: target?.behind ? `換${s}手在上` : `換${s}手往上舉` };
}
/** A floor lesson, and the person is not on the mat: that is the one thing to say, whatever the angles are (spoken-cue.js offMat). */
function notDown(user, coach, target) { const say = offMat(user, coach, { seat: Boolean(target?.padded), lower: Boolean(target?.lower) }); return say && { ...spokenPart({ key: 'down', b: 23 }, say, user), whole: true, say }; }
/** Nothing done of it is this far off, and the other way at most twice that: too far for 保持 to count (HOLD_AT, KEY_ROOM). */
const WHOLE_OFF = 30;
/** A front knee's bend (degrees, as pose-body.js reads it) that is a step at all, however little she bends hers: 戰士一式 counted 25 cm. */
const STEP_LEAST = 45;
/** At most this while the one thing the pose is about is missing: 6 of 9, under the green of the big number (devices/bars LEVEL: from 7). */
export const NOT_GREEN = 69;
/** At most this while a knee can get hurt: 3 of 9, red. From two metres only the number's colour is read, and yellow says no more than 「not quite」. */
export const DANGER = 35;
/** Degrees more upward for an arm to be level: on broad shoulders the pose model reads a level arm 4 to 8 higher than on narrow ones (阿中 up to 106, Luna 98 to 101). */
const BROAD = 6;
/** The pose is wrong: no score at all, a red X in place of both numbers (the person, 2026-12-27, issue 2614: 「錯誤的姿勢，就沒有分數，左上兩個數字要紅色打差！X X」).
 *  In a hold, once the same thing has been read this many times in a row (when its words are on the screen, not on one reading in passing):
 *  something that can hurt, the one thing the pose is about not done, or a number that would be red. An elbow a little off is told, with its number. */
const WRONG_RUN = 4, RED = 39, STEPPED = 20 /* 戰士二式, the feet not quite as far apart as hers: she did step; it is told, with its number */;
const isWrong = (ev, mended = false) => isOff(ev.worst) && !mended /* the reading had to be put right (createFacing, seen.js): not sure enough for an X */ && Boolean(ev.worst.warning || ev.worst.j.whole && !(ev.worst.j.key === 'feet' && ev.worst.diff < STEPPED) || ev.score < RED);
/** Before and after a hold the number is no less than this: 4 of 9, yellow. Someone half a second behind her as the arms go up read a red number, with nothing told. */
export const ON_THE_WAY = 40;
/** A joint told already stays the one to fix until another is this much further off (degrees). */
const STAYS = 8;
/** The whole body's part (how far down, turned), once told, is right when this much closer than what is told at first (degrees): at the edge the words do not come and go. */
const LEAVES = 4;
export const HOLD_AT = 85, CLOSE = 16 /* degrees. What the pose model reads of the coach's own picture is up to 15 off at a shoulder, an elbow, a hip or a knee: less is not told */, CLOSE_WHOLE = 8, HISTORY = 360, SMOOTH = .38, VOICE_EVERY_MS = 7000, VISIBLE = .35, FAINT = .3 /* the arm behind the body, filmed from the side: under this its elbow is a guess */;
/** A move seen done for less than this (seconds) was only passed by: no result. */
const SHORTEST = 1.5;

// Its eight poses: how long to hold, breathing, what it trains, the cue and what to look out for. Yoga2's courses
// read them by name (山式 …) where a move is one of these.
export const POSE_INFO = Object.freeze({
  山式: { sec: 30, breath: '鼻吸鼻吐，每次呼吸 4 秒', muscle: '全身姿勢肌群、核心、足弓', caution: '雙腳平均承重，膝蓋不鎖死；肩膀下沉遠離耳朵，頭頂向上延伸。', cue: '站直、肩膀下沉、雙手自然垂放。' },
  樹式: { sec: 20, breath: '穩定呼吸，視線固定一點', muscle: '單腳平衡、臀中肌、核心', caution: '腳掌貼大腿內側或小腿，避開膝蓋關節；膝蓋朝外但不硬往後壓，骨盆朝前不歪；高血壓雙手不要高舉，放胸前；站不穩先扶牆，左右各做一次。', cue: '單腳站穩，雙手往上延伸、手心相對，視線固定。' },
  戰士二式: { sec: 25, breath: '吸氣延展脊柱，吐氣沉髖', muscle: '股四頭肌、臀肌、肩臂耐力', caution: '高血壓、暈眩先諮詢，不要久停；髖痛就蹲淺、停短一點；前膝對齊第二腳趾、不內扣；骨盆不必硬轉正；後腳踩穩，軀幹直立不前傾；脖子不舒服就看前方。', cue: '雙臂水平打開，前膝彎曲對齊腳尖。' },
  三角式: { sec: 25, breath: '吸氣拉長兩側腰，吐氣從髖往側邊延伸', muscle: '側腰和核心、肩膀手臂、臀中肌和大腿、頸部', caution: '雙腿伸直但不鎖膝；手輕放小腿或磚塊，不硬壓；背不拱、臀部不往後推，胸口朝前；脖子不舒服就看前方，不抬頭；高血壓看地板、上手不舉高，頭暈就停。', cue: '雙腿打直，身體向側邊延展，上下手成一直線。' },
  下犬式: { sec: 30, breath: '吐氣時臀部往後往上推', muscle: '肩背、腿後肌群、小腿', caution: '手掌平均壓地、手指張開；背打直優先於腿伸直，膝蓋可微彎，腳跟不必落地；手腕不舒服，掌根下墊捲起的毛巾；頭低於心臟，高血壓、青光眼或頭暈不要做或縮短停留。', cue: '臀部往天花板推，手腳拉長成倒 V。' },
  貓牛式: { sec: 40, breath: '吸氣凹背抬頭，吐氣拱背低頭', muscle: '脊柱活動度、核心、肩胛穩定', caution: '手腕在肩膀正下方、膝蓋在髖正下方；動作放慢跟呼吸走，腰不舒服縮小幅度；脖子有傷，頭跟背成一直線；骨質疏鬆、椎間盤突出，先諮詢專業人員。', cue: '四足跪姿，吸氣凹背、吐氣拱背，慢慢交替。' },
  眼鏡蛇式: { sec: 20, breath: '吸氣抬胸，吐氣放鬆肩膀', muscle: '背部伸肌、臀肌、胸口開展', caution: '孕期不要趴著做；先諮詢：腹部剛動過手術、背或手腕有傷；手肘微彎不鎖死，恥骨貼地；腰有壓迫感就降低高度，下巴微收。', cue: '手掌在胸口旁，吸氣把胸口往前上方抬。' },
  嬰兒式: { sec: 45, breath: '深呼吸，吐氣時全身放鬆下沉', muscle: '背部放鬆、髖部開展、肩背伸展', caution: '額頭可墊毛巾；膝蓋不舒服，大腿和小腿之間墊毛巾；孕期、膝傷、骨質疏鬆、椎間盤突出，先諮詢專業人員。', cue: '臀部坐向腳跟，雙手往前伸長，額頭放鬆。' },
});

/** A course move's card from the eight poses, by name (晨光山式 → 山式), or null. */
export function infoOf(name = '') {
  const key = Object.keys(POSE_INFO).find(k => String(name).includes(k));
  return key ? { name: key, ...POSE_INFO[key] } : null;
}
export function angle(p, a, b, c) {
  if (!p[a] || !p[b] || !p[c]) return null;
  const v1 = [p[a][0] - p[b][0], p[a][1] - p[b][1]], v2 = [p[c][0] - p[b][0], p[c][1] - p[b][1]];
  const d = Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]); if (!d) return null;
  return Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d))) * 180 / Math.PI;
}
/** The trunk: the middle of the shoulders and of the hips, or of the one of each that is seen (a floor lesson filmed
 *  from the side, issue 1464: the far side is hidden behind the body). */
const either = (p, a, b) => p?.[a] && p[b] ? [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2] : p?.[a] || p?.[b] || null;
export function torso(p) {
  const sh = either(p, 11, 12), hp = either(p, 23, 24);
  if (!sh || !hp) return null;
  return { cx: (sh[0] + hp[0]) / 2, cy: (sh[1] + hp[1]) / 2, len: Math.max(Math.hypot(sh[0] - hp[0], sh[1] - hp[1]), .05) };
}
const shoulders = p => p?.[11] && p[12] ? { cx: (p[11][0] + p[12][0]) / 2, cy: (p[11][1] + p[12][1]) / 2, len: Math.max(Math.hypot(p[11][0] - p[12][0], p[11][1] - p[12][1]), .02) } : null;
/** The coach's points scaled and moved onto the person's trunk (or a fixed place, calib); null when the person has no trunk to
 *  stand her on. Its page always had the whole body; a phone held close sees only the shoulders (the person's iPhone,
 *  2026-12-20): then her shoulders go on theirs, her width theirs. Her own numbers are her stage's metres, never the picture's. */
export function alignCoach(coach, user, calib = null) {
  const o = {}, ct = torso(coach), ut = calib || torso(user);
  let from = ct, to = ut;
  if (!ct || !ut) { from = shoulders(coach); to = shoulders(user); }
  if (!from || !to) return null;
  const s = to.len / from.len;
  for (const k in coach) o[k] = [to.cx + (coach[k][0] - from.cx) * s, to.cy + (coach[k][1] - from.cy) * s];
  return o;
}
/** Every joint's target, the person's, how far off and a 0…100 score; the mean and the joint most off. */
const mid = (p, a, b) => p[a] && p[b] ? [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2] : null;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a, b) => { const d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
/** The limbs, each from the joint it hangs on: the ideal skeleton is grown along them. */
export const LIMBS = [[11, 13], [13, 15], [15, 19], [12, 14], [14, 16], [16, 20], [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32]];
/** The ideal skeleton (the person: 「改成理想骨架」, 2026-12-20): the person's own bone lengths set at the coach's angles, standing
 *  where the person stands. Who does the pose right lies on it, whatever their build. lengths: bone → length learned (see
 *  createPoseCompare), used when the bone looks shorter now (turned toward the camera). Points in a square picture (x × aspect).
 *  shown(a, b): how much of that bone the picture shows in the coach's own pose (1: all of it): one that points at the phone there
 *  (戰士一式, the front thigh) is drawn as short as it looks.
 *  Without a trunk the coach's own build is scaled onto the shoulders (alignCoach); without shoulders null. */
export function idealCoach(coach, user, lengths = {}, shown = () => 1) {
  const ct = torso(coach), ut = torso(user);
  if (!ct || !ut || !coach[11] || !coach[12] || !coach[23] || !coach[24]) return alignCoach(coach, user);
  const s = ut.len / ct.len, o = {};
  const len = (a, b, fallback) => { const own = user[a] && user[b] ? dist(user[a], user[b]) : 0, learnt = (lengths[`${a}-${b}`] || 0) * ut.len, k = shown(a, b); return (learnt && k < .9 ? learnt * k : Math.max(own, learnt)) || fallback * s; };
  const put = (from, a, b, k) => { const d = unit(coach[a], coach[b]); o[k] = [from[0] + d[0] * len(a, b, dist(coach[a], coach[b])), from[1] + d[1] * len(a, b, dist(coach[a], coach[b]))]; };
  const hip = either(user, 23, 24), chip = mid(coach, 23, 24), csh = mid(coach, 11, 12);
  const up = unit(chip, csh), shoulder = [hip[0] + up[0] * ut.len, hip[1] + up[1] * ut.len];
  const half = (a, b, at, cat) => { const d = unit(cat, coach[a]), l = user[a] && user[b] ? dist(user[a], user[b]) / 2 : dist(coach[a], coach[b]) * s / 2; o[a] = [at[0] + d[0] * l, at[1] + d[1] * l]; const e = unit(cat, coach[b]); o[b] = [at[0] + e[0] * l, at[1] + e[1] * l]; };
  half(23, 24, hip, chip); half(11, 12, shoulder, csh);
  if (coach[0]) { const d = unit(csh, coach[0]), l = user[0] ? dist(either(user, 11, 12), user[0]) : dist(csh, coach[0]) * s; o[0] = [shoulder[0] + d[0] * l, shoulder[1] + d[1] * l]; }
  for (const [a, b] of LIMBS) if (o[a] && coach[a] && coach[b]) put(o[a], a, b, b);
  return o;
}
/** Of each bone of hers (coach: her points with their depth), how much a picture shows: from the front, or (side) from the side. The person mirrors her there. */
export function shownOf(coach, side = false) {
  const other = i => (side || !i ? i : i % 2 ? i + 1 : i - 1);
  return (a, b) => {
    const p = coach?.[other(a)], q = coach?.[other(b)]; if (!p || !q || ![...p, ...q].every(Number.isFinite) || p.length < 3) return 1;
    const d = [0, 1, 2].map(i => p[i] - q[i]), long = Math.hypot(...d); return long ? Math.hypot(side ? d[2] : d[0], d[1]) / long : 1;
  };
}
export const LENGTH_LOG = 120;
/** Each limb's length over the person's trunk, in the ideal skeleton and in the person as seen (null: not seen); null without a trunk. */
export function limbLengths(ideal, seen) {
  const t = torso(seen); if (!t || !ideal) return null;
  const of = p => LIMBS.map(([a, b]) => p?.[a] && p[b] ? Math.round(dist(p[a], p[b]) / t.len * 100) / 100 : null);
  return { ideal: of(ideal), seen: of(seen) };
}
/** For the debug bundle: the limbs' names, the log, and each limb's spread over it (max − min of the ideal; of the person as seen). */
export function lengthDiagnostics(log) {
  const spread = which => LIMBS.map((_, i) => { const v = log.map(r => r[which][i]).filter(x => x != null); return v.length ? Math.round((Math.max(...v) - Math.min(...v)) * 100) / 100 : null; });
  return { limbs: LIMBS.map(([a, b]) => `${a}-${b}`), lengthLog: log.map(r => ({ ...r })), lengthSpread: { ideal: spread('ideal'), seen: spread('seen') } };
}
/** Bone lengths over the trunk's, the longest seen while the trunk stands (within 20° of upright): a bone turned toward the camera looks short. */
export function learnLengths(lengths, user) {
  const t = torso(user), sh = mid(user, 11, 12), hp = mid(user, 23, 24); if (!t || !sh || !hp) return lengths;
  if (Math.abs(Math.atan2(sh[0] - hp[0], hp[1] - sh[1])) > 20 * Math.PI / 180) return lengths;
  if (dist(user[11], user[12]) > t.len * .85) return lengths; // bent toward the phone the trunk itself looks short, and every limb over it would be learnt too long
  for (const [a, b] of LIMBS) if (user[a] && user[b]) { const k = `${a}-${b}`, r = dist(user[a], user[b]) / t.len; if (r < 2.5 && r > (lengths[k] || 0)) lengths[k] = r; }
  return lengths;
}
const square = (p, aspect) => { const o = {}; for (const k in p) o[k] = [p[k][0] * aspect, p[k][1]]; return o; };
const unsquare = (p, aspect) => { if (!p) return p; const o = {}; for (const k in p) o[k] = [p[k][0] / aspect, p[k][1]]; return o; };
const ARMS = new Set(['lsh', 'rsh', 'lel', 'rel', 'lwr', 'rwr']), HIPS = new Set(['lhip', 'rhip']), KNEES = new Set(['lknee', 'rknee']), WRISTS = new Set(['lwr', 'rwr']), ELBOWS = new Set(['lel', 'rel']), ANKLES = new Set(['lank', 'rank']) /* from the front a foot points at the phone */;
/** Where her knee is straight (STRAIGHT_KNEE and over), one bent up to SOFT_KNEE more is right too: 「膝蓋可微彎，不鎖死」. In a forward fold up to FOLD_KNEE.
 *  The hip and the ankle on that leg move with it: SOFT_ALONG of the bend. */
const TOWEL = 50, PAD = 24, SHIN = 22 /* degrees: 三角式 with the hand on the shin or a block */, LEANS = 12 /* degrees: her trunk leans to a side */, STRAIGHT_KNEE = 160, SOFT_KNEE = 15, FOLD_KNEE = 45, SOFT_ALONG = .65;
/** Both hands before the chest (樹式, 戰士一式 for who has high blood pressure: 「雙手不要高舉，放胸前」): in front of it, and no lower than the elbows. Hanging arms are in front of the hips. */
function handsAtChest(p, hands = [15, 16]) {
  const t = torso(p), at = i => p[i] && Math.abs(p[i][0] - t.cx) < t.len * .45 && Math.abs(p[i][1] - t.cy) < t.len * .55 && (!p[i - 2] || p[i][1] < p[i - 2][1] + t.len * .1) && p[i][1] < t.cy + t.len * .25; return Boolean(t && hands.every(at));
}
/** Both hands over the head, while she shows them before the chest (樹式): 「可以的話，雙手往上舉」 is right from the start. */
const handsUp = p => Boolean(p[0] && p[15] && p[16] && p[15][1] < p[0][1] && p[16][1] < p[0][1]);
/** 前臂外轉: her forearms point at the phone. The person's in the picture as long as the upper arm: they hang, or are out to the side. */
const inFull = (p, j) => Boolean(p[j.a] && p[j.b] && p[j.c] && dist(p[j.b], p[j.c]) > dist(p[j.a], p[j.b]) * .7);
/** How far off a joint may be here, on top of CLOSE. 手後背接觸, a towel between the hands: the elbows as far as it is long, the arms lower. 下犬式: the
 *  knees bent, the back first. 嬰兒式: the hips as high as the towel under them. 樹式: the lifted leg, which the pose model reads poorly. 前臂外轉: the elbows. wider: opened further than hers. */
function roomFor(j, target, wider, propped = false, onFours = false) {
  if (onFours && HIPS.has(j.key)) return wider ? 4 : 14; // 貓牛式: with the back rounded the pose model puts the hip up to 24 too closed, or 17 too open
  if (propped && ELBOWS.has(j.key) && !wider) return 20; // 貓式: the chin on the chest, the model puts the shoulder at the chin and her straight arm looks bent, 25 to 34
  if (target?.foreOnly && ELBOWS.has(j.key) && !wider) return PAD; // from a phone on the floor a forearm on its way out looks bent up
  if (target?.behind) return ELBOWS.has(j.key) ? TOWEL : /sh/.test(j.key) ? PAD : 0;
  if (target?.higher) return ELBOWS.has(j.key) ? 6 : 0; // the hand before the shin: that wrist is read against the leg, up to 18 off on the coach's own picture
  if (target?.kneesBend) return wider ? 0 : KNEES.has(j.key) ? FOLD_KNEE : ELBOWS.has(j.key) ? 14 /* a straight arm beside the head is read at 153 to 161 */ : 0;
  if (target?.stayUp) return wider && /hip|knee/.test(j.key) ? j.key[0] === target.frontKnee.side[0] ? KNEES.has(j.key) ? 57 : 52 : HIPS.has(j.key) ? 24 : 0 : 0; // 側蹲式 all the way down: half way is right too, the knee at 95 where hers is at 40
  if (target?.padded) return /hip|knee/.test(j.key) ? PAD : 0;
  return target?.tree && j.key[0] === target.tree[0] && /hip|knee/.test(j.key) ? KNEES.has(j.key) ? 14 /* its foot is hidden: up to 28 off */ : 10 : 0;
}
/** From the side both hips do the same, and both knees: the far one is behind the body and at times read on the arm (30 where it is 99). The one read nearer to hers counts.
 *  貓式 (her head hangs, hands and knees on the mat): both elbows too. The near shoulder is put at the chin and that straight arm looks bent, 116 to 143, where the far
 *  one reads 153 or more. faint: the person's points with that arm's too (FAINT). In 下犬式 the far arm is a guess, straight where it is bent: there each elbow counts. */
function worseRead(user, coach, okay, faint, onFours) {
  const off = key => { const j = JOINTS.find(q => q.key === key), mine = angle(key[1] === 'e' && faint || user, j.a, j.b, j.c), hers = angle(coach, j.a, j.b, j.c); return mine == null || hers == null || okay.has(key) ? null : Math.abs(mine - hers); };
  const hangs = onFours && coach[0]?.[1] > coach[11]?.[1];
  return [...(hangs ? ['el'] : []), 'hip', 'knee'].flatMap(part => { const [l, r] = [off(`l${part}`), off(`r${part}`)]; return l == null || r == null ? [] : [l > r ? `l${part}` : `r${part}`]; });
}
/** 眼鏡蛇式: how far the shoulders are over the hips, seen from them: the least that counts, and more than the pose model reads a right person at her high one (55 for Luna, 58 for 阿中; her low one is 19). */
const CHEST_UP = 10.4 * Math.PI / 180, CHEST_HIGH = 64 * Math.PI / 180;
/** The joints that rest because the person does what the lesson's own words offer instead (bodyTarget, floorBody). */
function allowed(user, coach, target) {
  const out = new Set(), rest = (s, ...parts) => { for (const part of parts) out.add(s + part); };
  if (target?.handsAtChest && (handsAtChest(user) || handsAtChest(coach) && handsUp(user))) for (const s of 'lr') rest(s, 'sh', 'el', 'wr');
  // 左右單手上舉: only the raised arm's hand goes to the chest, the other one hangs as hers does.
  if (target?.handsAtChest) for (const [s, hand, up, down] of [['l', 15, [13, 11, 23], [14, 12, 24]], ['r', 16, [14, 12, 24], [13, 11, 23]]]) if (angle(coach, ...up) > 128 && angle(coach, ...down) < 45 && handsAtChest(user, [hand])) rest(s, 'sh', 'el', 'wr');
  if (target?.tree) {
    const [s, foot, stands, knee] = target.tree === 'left' ? ['l', 27, 28, 26] : ['r', 28, 27, 25];
    if (target.calf && user[foot] && user[stands] && user[knee]) { const up = (user[stands][1] - user[foot][1]) / (user[stands][1] - user[knee][1]); if (up > .25 && up < 1.05 /* on up to the knee, where its own warning begins */) rest(s, 'hip', 'knee'); }
    // By the wall one hand is out to the side, wherever the other is.
    const t = torso(user), reaches = (w, sh) => Boolean(t && user[w] && user[sh] && Math.abs(user[w][0] - t.cx) > t.len * .7 && user[w][1] > user[sh][1] - t.len * .3);
    if (target.wall && reaches(15, 11) !== reaches(16, 12)) for (const s of 'lr') rest(s, 'sh', 'el', 'wr');
  }
  // 手後背接觸, the arm from above: beside the head and behind it, the pose model puts its elbow too low (her own picture: 20 to 40 degrees). The hand
  // behind the head, over the shoulder, is all the front shows; a towel between the hands leaves it there too.
  if (target?.behind) for (const [s, shoulder, elbow, wrist] of [['l', 11, 13, 15], ['r', 12, 14, 16]]) {
    const t = torso(user); if (t && coach[elbow]?.[1] < coach[shoulder]?.[1] && user[wrist] && user[wrist][1] < user[shoulder]?.[1] - t.len * .1 && Math.abs(user[wrist][0] - t.cx) < t.len * .5) rest(s, 'sh', 'el', 'wr');
  }
  const open = () => [angle(user, 13, 11, 23), angle(user, 14, 12, 24)];
  if (target?.notHighest && open().every(a => a > 128)) rest('l', 'sh'), rest('r', 'sh');
  // 「肩、頸有傷，雙手不要舉過頭」: each arm she has up, from about level (less the model's own error) to hers: how high is theirs to say. Up to 110 only, a hurt shoulder at 115 to 125 was told to go on over the head; the elbow is still compared.
  if (target?.underHead) for (const [n, [s, e, sh, hip]] of [['l', 13, 11, 23], ['r', 14, 12, 24]].entries()) { const hers = angle(coach, e, sh, hip), mine = open()[n]; if (hers > 128 && mine > 60) rest(s, 'sh'); }
  if (target?.handsLow && open().every(a => a > 45 /* on the side she leans to a level arm is 16 nearer the body, and the model reads up to 15 off */)) for (const s of 'lr') rest(s, 'sh', 'el', 'wr');
  if (target?.higher && target.topRests) { // the upper hand on the hip, not up
    const t = torso(user), up = coach[15]?.[1] < coach[16]?.[1] ? ['l', 15, 23] : ['r', 16, 24]; if (t && user[up[1]] && user[up[2]] && dist(user[up[1]], user[up[2]]) < t.len * .45) rest(up[0], 'sh', 'el', 'wr');
  }
  // 嬰兒式, the seat down: the arms stretched further or straighter than hers (「雙手往前伸長」), on the mat.
  if (target?.padded && !seatUp(user, coach)) for (const [s, a, b, c, d] of [['l', 11, 13, 15, 23], ['r', 12, 14, 16, 24]]) {
    if (angle(user, b, a, d) > angle(coach, b, a, d)) rest(s, 'sh'); if (angle(user, a, b, c) > angle(coach, a, b, c)) rest(s, 'el');
  }
  if (target?.lower) { // the chest up, low or high as is comfortable, whichever of the two she shows: about 6 cm off the mat at least (docs/POSE_REVIEW.md)
    const lift = p => { const a = either(p, 11, 12), h = either(p, 23, 24); return a && h ? Math.atan2(h[1] - a[1], Math.abs(a[0] - h[0])) : 0; }, mine = lift(user);
    if (mine > CHEST_UP && mine < CHEST_HIGH) for (const s of 'lr') rest(s, 'sh', 'el', 'wr', 'hip');
  }
  return out;
}
/** Joints with a bone that points at the phone, or away from it, in her own pose: under AWAY of its length is in the picture, and there a
 *  small move or the phone's height changes the angle more than the pose does. points: hers in space (skeleton.js); the keys are the person's. */
const AWAY = .6;
export function awayOf(points, side = false) {
  const out = new Set(), short = (a, b) => { const p = points?.[a], q = points?.[b]; if (!p || !q) return false; const d = [0, 1, 2].map(i => p[i] - q[i]), long = Math.hypot(...d); return long > 0 && Math.hypot(side ? d[2] : d[0], d[1]) / long < AWAY; };
  for (const j of JOINTS) if (short(j.a, j.b) || short(j.b, j.c)) out.add(side ? j.key : (j.key[0] === 'l' ? 'r' : 'l') + j.key.slice(1));
  return out;
}
/** The part she names is the part the ring goes round and the words on the screen are about (docs/RULES.md: one answer): the seat, the trunk or
 *  the knee, told in place of the joint that measures it. The key stays the joint's. */
function spokenPart(j, say, user) {
  const seen = (...ids) => ids.find(i => user[i]) ?? j.b, near = j.key[0] === 'l' ? [0, 1] : [1, 0], of = (...pair) => seen(...near.map(i => pair[i]));
  if (j.say || !say) return j;
  if (/肘靠近身體/.test(say)) return { ...j, name: say.slice(0, 3), b: j.a, cue: `${say.slice(0, 3)}靠近身體，只有前臂往外轉` };
  if (/^先/.test(say)) return { ...j, share: true, name: '身體', b: of(23, 24), cue: say.includes('趴') ? '先趴到墊子上，雙手放在胸口兩旁' : '先雙手雙膝跪地，手在肩膀下、膝蓋在髖部下' };
  if (say.startsWith('骨盆')) return { ...j, name: '骨盆', b: of(23, 24), cue: '骨盆貼回墊子，胸口抬低一點也可以' };
  if (say.startsWith('臀部')) return { ...j, name: '臀部', b: of(23, 24), cue: say.includes('後坐') ? '臀部往後坐向腳跟，上半身跟著放低' : say.includes('上') ? '臀部往上往後推，背拉長' : `${say}，到膝蓋正上方` /* which way, as she says it: forward and back were one sentence */ };
  if (say.startsWith('雙腳往後')) return { ...j, share: true, name: '雙腳', b: of(27, 28), cue: '雙腳往後退一點，離手遠一點，臀部留在最高' };
  if (say.startsWith('身體')) return { ...j, name: '上半身', b: of(11, 12), cue: say.includes('彎') ? '上半身從髖部再往前彎一點，膝蓋可以微彎' : '上半身抬高一點' };
  if (say.startsWith('上半身') && j.name !== '上半身') return { ...j, name: '上半身', b: of(11, 12), cue: say };
  if (/^[左右]腳往/.test(say)) return { ...j, name: say.slice(0, 2), b: seen(say[0] === '左' ? 27 : 28), cue: say };
  const knee = /髖/.test(j.name) && say.match(/^([左右])膝/) ? JOINTS.find(q => q.name === say.slice(0, 2)) : null;
  return knee ? { ...j, name: knee.name, b: knee.b, cue: say } : { ...j, cue: say }; // JOINTS' own words do not say which way (「再伸直或彎曲一點」)
}
/** How far the wrist is over the elbow, in upper arms; level: 0 unless the upper arm is level (仙人掌). */
const raisedFore = (p, j, level = 0) => { const sh = p[j.key === 'lel' ? 11 : 12], el = p[j.b], wr = p[j.c], long = dist(sh, el) || 1; return level && Math.abs(sh[1] - el[1]) > long * .5 ? 0 : (el[1] - wr[1]) / long; };
/** The angle to go by for an arm's joint: Luna's, or the one the coach on the stage shows where that is another (阿橘's arms go round his big head), whichever is nearer; between the two all is right. */
function asShown(user, shown, j, cur, tgt) {
  let his = shown && cur != null && tgt != null && /sh|el/.test(j.key) ? angle(shown, j.a, j.b, j.c) : null; if (his == null) return tgt;
  const fore = JOINTS.find((q) => q.key === `${j.key[0]}el`);
  if (raisedFore(shown, fore) > .8 && user[fore.a] && user[fore.b] && user[fore.c]) his = tgt + (his - tgt) * Math.max(0, Math.min(1, (raisedFore(user, fore) - .2) / .5));
  return Math.min(Math.max(cur, Math.min(tgt, his)), Math.max(tgt, his));
}
/** 手臂旋轉: an arm lower than this hangs (degrees from the body; a hanging one is read at 15 to 25). */
const HANGS = 40;
/** 手臂旋轉: how far (degrees) her largest circle takes an arm over and under level. */
const CIRCLE = 20;
const SHOULDERS = new Set(['lsh', 'rsh']), AHEAD = .45;
/** How much of the person's own arm the picture shows (1: all): one held out in front is short in it. */
function armShown(user, j, lengths) { const t = torso(user), sh = j.b, el = j.a, wr = el + 2, own = (lengths[`${sh}-${el}`] || 0) + (lengths[`${el}-${wr}`] || 0); return t && own && user[sh] && user[el] && user[wr] ? (dist(user[sh], user[el]) + dist(user[el], user[wr])) / t.len / own : 1; }
/** body: { target, metrics } (pose-evaluation.js bodyNow): what the pose asks of the whole body and what the camera measures of it, or null.
 *  Bending forward or turned, the trunk points at the phone or away: the flat picture's arm angles mean nothing and rest (a hand turned to the camera: its wrist), and where any comfortable depth
 *  will do (lesson.anyDepth), or the knees are hidden behind her arms, the hips go by the measured fold. What can hurt (warningOf) is the one to fix, whatever else is off; holding: what the last reading told (a warning, a joint); said: it has been told long enough to be on the screen. side: filmed from the side. worst.say: what she says of it (spoken-cue.js). away: the joints
 *  whose own bones point at the phone in her pose (awayOf). shown: the coach on the stage where that is not Luna (asShown). faint: worseRead. */
export function evaluate(user, coach, body = null, holding = null, side = false, away = null, said = false, shown = null, lengths = {}, faint = null) {
  const rows = []; let sum = 0, n = 0, worst = null;
  const okay = allowed(user, coach, body?.target); if (side) for (const key of worseRead(user, coach, okay, faint, !body?.target)) okay.add(key);
  const chest = Boolean(!side && body?.target?.handsAtChest && handsAtChest(coach)); // she shows both hands there: where to, not which elbow
  const folding = body?.target?.fold != null, comfortable = folding && body.target.foldLeast < body.target.fold, short = folding ? foldShort(body.target, body.metrics) : null;
  // How far a knee is bent where hers is straight: that leg's hip and ankle follow it.
  const bent = s => { const k = JOINTS.find(q => q.key === `${s}knee`), mine = angle(user, k.a, k.b, k.c), hers = angle(coach, k.a, k.b, k.c); return !folding && mine != null && hers >= STRAIGHT_KNEE ? Math.max(0, hers - mine) : 0; };
  for (const j of JOINTS) {
    let cur = angle(user, j.a, j.b, j.c), tgt = asShown(user, shown, j, cur, angle(coach, j.a, j.b, j.c));
    if (body?.target?.circles && SHOULDERS.has(j.key) && cur != null && Math.abs(tgt - 90) <= CIRCLE) tgt = cur < HANGS ? 90 : Math.max(90 - CIRCLE, Math.min(90 + CIRCLE, cur)); // anywhere on the circle is right; an arm that hangs is on none
    if (away?.has(j.key) && !(ELBOWS.has(j.key) && body?.target?.foreOnly && inFull(user, j)) || !side && ANKLES.has(j.key) || okay.has(j.key)) cur = null;
    if ((folding || body?.target?.twist != null) && ARMS.has(j.key) || body?.target?.handsToCamera && WRISTS.has(j.key)) cur = null;
    if (folding && HIPS.has(j.key) && cur != null && tgt != null && cur < tgt) cur = tgt; // bent further than she is: nothing to put right
    if (KNEES.has(j.key) && cur != null && tgt != null && cur < tgt) cur = Math.min(tgt, cur + (folding ? FOLD_KNEE : tgt >= STRAIGHT_KNEE ? SOFT_KNEE : 0));
    if (cur != null && tgt != null && /hip|ank/.test(j.key)) { const room = Math.min(SOFT_KNEE, bent(j.key[0])) * SOFT_ALONG; cur = cur < tgt ? Math.min(tgt, cur + room) : Math.max(tgt, cur - room); }
    if (folding && HIPS.has(j.key) && tgt != null && (comfortable || cur == null)) cur = short == null ? null : tgt + (comfortable ? short : Math.max(0, short - FOLD_ROOM));
    if (cur != null && tgt != null) { const room = roomFor(j, body?.target, cur > tgt, side && !body?.target && tgt > 160, side && !body?.target); cur = cur < tgt ? Math.min(tgt, cur + room) : Math.max(tgt, cur - room); }
    if (!side && SHOULDERS.has(j.key) && cur != null && tgt != null && cur > tgt && Math.abs(tgt - 90) < 12) cur = Math.max(tgt, cur - BROAD); // a level arm
    if (body?.target?.higher && cur != null && tgt != null && /sh|hip/.test(j.key) && Math.abs(cur - tgt) < SHIN) cur = tgt;
    if (cur == null || tgt == null) { rows.push({ j, tgt, cur: null, diff: null, score: null }); continue; }
    const ahead = !side && SHOULDERS.has(j.key) && tgt > 90 && angle(coach, j.a, j.b, j.c) > 140 && angle(coach, j.b, j.a, j.a + 2) > 140 /* her arm straight up: a forearm behind her back is short in the picture when right */ && armShown(user, j, lengths) < AHEAD;
    const turned = !side && ELBOWS.has(j.key) && raisedFore(coach, j, 1) > .8 && raisedFore(user, j) < .4; // hers up from a level arm, the person's down or ahead: the elbow's angle alone is the same
    const diff = turned || ahead ? Math.max(45, Math.abs(cur - tgt)) : Math.abs(cur - tgt), score = Math.max(0, 100 - diff * 1.7);
    rows.push({ j: chest && ARMS.has(j.key) ? { ...j, cue: '雙手放到胸前，手心相對', say: '雙手放到胸前' } : ahead ? { ...j, cue: '手臂再往上舉，靠近耳朵，不要伸在前面', say: `${j.key[0] === 'l' ? '左手' : '右手'}抬高一點` } : turned ? { ...j, cue: '前臂往上轉，指尖朝天花板，掌心朝前', say: '前臂往上轉' } : j, tgt, cur, diff, score }); if (WRISTS.has(j.key) || ANKLES.has(j.key)) continue; // read 10 to 60 degrees wrong: drawn, not judged
    sum += score; n++; if (!worst || over(rows.at(-1)) > over(worst)) worst = rows.at(-1);
  }
  // The feet wide (兩腿水平拉筋, 星星式): how much further apart than the hips, over the hips' width.
  const gap = p => (p[27] && p[28] && p[23] && p[24] ? Math.abs(p[27][0] - p[28][0]) / Math.max(1e-6, dist(p[23], p[24])) - 1 : NaN);
  // The whole body's part of the pose: `enough` of hers done is right; none of it is no pose, whatever the arms and legs do.
  const whole = (j, tgt, cur, enough, slope = WHOLE_OFF / enough) => {
    if (!Number.isFinite(cur)) return; const diff = Math.max(0, Math.min(2 * WHOLE_OFF, (enough - cur / tgt) * slope)), score = Math.max(0, 100 - diff * 1.7);
    rows.push({ j, tgt, cur, diff, score }); sum += score; n++; if (!worst || over(rows.at(-1)) > over(worst)) worst = rows.at(-1);
  };
  const { twist = null, knee = null, frontKnee = null } = body?.target || {}, seen = body?.metrics || {};
  if (twist != null) whole(WHOLE[twist > 0 ? 'left' : 'right'], Math.abs(twist), seen.twist * Math.sign(twist), 1 / 3);
  if (knee != null) whole(WHOLE.squat, 180 - knee, 180 - seen.knee, body.target.shallow ? .5 : .6);
  else if (frontKnee && !frontKnee.wide) whole({ ...WHOLE.lunge, b: frontKnee.side === 'left' ? 25 : 26, ...(seen.otherFoot && swapped(frontKnee.side, 'front')) }, 180 - frontKnee.angle, 180 - seen[`${frontKnee.side}Knee`], Math.max(1 / 2, STEP_LEAST / (180 - frontKnee.angle)));
  const other = side ? notDown(user, coach, body?.target) : otherLeg(user, body?.target) || !folding && twist == null && otherArm(user, coach, body?.target) || null; if (other) whole(other, 1, 0, 1);
  if (body?.target?.apart) whole(WHOLE.feet, gap(coach), gap(user), .65, 60);
  // 戰士二式 with the feet too near each other: however far the front knee bends, the hip above it stays open and the knee goes past the ankle, and
  // 「右膝彎一點」 and then 「右髖再彎一點」 stood there to the hold's end. The feet come first (docs/RULES.md). The stance over the back leg, which is straight.
  const stance = p => { const [h, k, a] = frontKnee.side === 'left' ? [24, 26, 28] : [23, 25, 27]; return p[h] && p[k] && p[a] && p[27] && p[28] ? Math.abs(p[27][0] - p[28][0]) / Math.max(1e-6, dist(p[h], p[k]) + dist(p[k], p[a])) : NaN; };
  const near = frontKnee?.wide && !side && stance(user) < stance(coach) * STANCE; if (near) whole(frontKnee.squat ? WHOLE.feet : STEP, stance(coach), stance(user), STANCE, 60);
  if (!side && !folding && twist == null) { // leaning to a side: the trunks in the picture
    const hers = leanOf(coach);
    if (Math.abs(hers) > LEANS) whole(WHOLE[hers > 0 ? 'leanLeft' : 'leanRight'], Math.abs(hers), leanOf(user) * Math.sign(hers), 1 / 3);
  }
  // Both arms off by as much: the one she told stays the one, or each reading names the other and nothing is said.
  const told = rows.find(r => r.j.key === holding && r.diff != null); if (told?.j.whole && said) told.kept = LEAVES; if (told && over(told) > 0 && over(worst) - over(told) < STAYS) worst = told;
  if (seen.otherFoot || other) worst = rows.findLast(r => r.j.key === 'down') ?? worst; // the rest follows from it
  else if (near && over(rows.findLast(r => r.j.key === 'feet')) > 0) worst = rows.findLast(r => r.j.key === 'feet');
  if (worst && HIPS.has(worst.j.key) && worst.diff > CLOSE && bent(worst.j.key[0]) > SOFT_KNEE) { const knee = rows.find(r => r.j.key === `${worst.j.key[0]}knee`); if (knee?.diff > CLOSE) worst = knee; }
  // One key joint far off is not 「很接近」 (the pose review, 2026-12-21: 40° off at one joint still scored about 94): the score
  // is at most that joint's own score plus KEY_ROOM. Wrists and ankles are left out: the picture reads them poorly.
  const key = rows.filter((r) => r.diff != null && KEY_JOINTS.has(r.j.key)).sort((a, b) => b.diff - a.diff)[0];
  const average = n ? sum / n : 0; let score = key ? Math.min(average, key.score + KEY_ROOM) : average;
  // The whole body's part has no such room: no step, no turn, not down is not the pose, however right the arms are, and while it is told the number is not green.
  for (const r of rows) if (r.j.whole && r.score != null) score = Math.min(score, r.score, r.diff > CLOSE_WHOLE ? NOT_GREEN : 100);
  const warning = body && !seen.otherFoot && !other /* the wrong foot in front: that knee is the back one, it bends to the floor; first the feet are changed over */ && warningOf(body.target, body.metrics, holding);
  // Red once it is told, in a hold; before that not green: on the way down into a right squat one reading in passing was red, with no word and no ring.
  if (warning) score = Math.min(score, said && holding === warning.key && body.holds !== false ? DANGER : NOT_GREEN);
  if (warning) worst = { j: warning, tgt: null, cur: null, diff: warning.error, score: null, warning: true };
  else if (worst) worst = { ...worst, say: spokenCue(worst, user, coach, { side, folding, seat: Boolean(body?.target?.padded), lower: Boolean(body?.target?.lower), tucked: Boolean(body?.target?.foreOnly), lunge: body?.target?.frontKnee != null && !body.target.frontKnee.wide, knee: rows.find(r => r.j.key === `${worst.j.key[0]}knee`) }) };
  if (worst && !worst.warning) worst.j = spokenPart(worst.j, worst.say, user);
  return { score, rows, worst };
}
/** How far past what is right (a part of the whole body: CLOSE_WHOLE, its share is already taken off). */
const over = row => row.diff - (row.j.whole ? CLOSE_WHOLE : CLOSE) + (row.kept || 0);
/** Is the worst one to be told: a warning always, a joint when more than CLOSE off. */
export const isOff = worst => Boolean(worst && (worst.warning || over(worst) > 0));
/** The joints one far off of which holds the whole score down, and by how much it may sit above that joint's own score. */
export const KEY_JOINTS = new Set(['lsh', 'rsh', 'lel', 'rel', 'lhip', 'rhip', 'lknee', 'rknee', 'turn', 'down', 'lean', 'feet']), KEY_ROOM = 30;
/** The hint under the picture: the joint most off and its cue, or 很接近 when nothing is more than CLOSE off. */
export function hintOf(ev) {
  // No joint seen to compare (only the head and shoulders in the picture): not 很接近 (the person's iPhone, 2026-12-20).
  if (!ev?.rows?.some(r => r.cur != null)) return { close: false, none: true, text: '看不到可以比對的關節', cue: '往後退一步，讓頭到腳都在畫面裡。' };
  if (isOff(ev?.worst)) return { close: false, text: `${ev.worst.warning ? '先調整' : '偏差最大'}：${ev.worst.j.name}`, cue: `修正口令：${ev.worst.j.cue}。` };
  return { close: true, text: '很接近教練示範', cue: '保持呼吸與穩定，繼續累積保持秒數。' };
}
/** MediaPipe landmarks → { index: [x, y] }, the ones seen well enough. */
export function pointsOf(landmarks, least = VISIBLE) {
  const o = {};
  (landmarks || []).forEach((lm, i) => { if (lm && Number.isFinite(lm.x) && Number.isFinite(lm.y) && !(lm.visibility !== undefined && lm.visibility < least)) o[i] = [lm.x, lm.y]; });
  return o;
}
/** The coach's bones (skeleton.js: [x, y, z] in her stage, y up, facing the camera) → picture points, y down.
 *  side (a floor lesson, issue 1464: the phone at the person's side): seen from her side, her forward across the picture. */
export function coachPointsOf(points, side = false) {
  const o = {};
  (points || []).forEach((p, i) => { if (p && i < 33) o[i] = [side ? p[2] : p[0], -p[1]]; });
  return o;
}
/** Seen from the side, which way the head is across the picture: + right, − left, 0 unknown. */
export function headward(p) {
  const hips = [p?.[23], p?.[24]].filter(Boolean), head = p?.[0] || p?.[11] || p?.[12];
  if (!head || !hips.length) return 0;
  return Math.sign(head[0] - hips.reduce((a, h) => a + h[0], 0) / hips.length);
}
/** The coach turned to lie the way the person lies (head on the same side of the picture). */
export function faceLike(coach, user) {
  const c = headward(coach), u = headward(user);
  if (!c || !u || c === u) return coach;
  const o = {}; for (const k in coach) o[k] = [-coach[k][0], coach[k][1]]; return o;
}
export function smooth(prev, raw, a = SMOOTH) {
  if (!prev) return raw;
  const out = {};
  for (const k in raw) out[k] = prev[k] ? [prev[k][0] + (raw[k][0] - prev[k][0]) * a, prev[k][1] + (raw[k][1] - prev[k][1]) * a] : raw[k];
  return out;
}

const BLOCKS = '▁▂▃▄▅▆▇█';
/** A move's scores in words: the average, the best, seconds held at 85 % and over, the curve as 12 blocks. */
export function tally(history, held) {
  const n = history.length, average = n ? history.reduce((a, b) => a + b, 0) / n : 0, best = n ? Math.max(...history) : 0, parts = 12;
  const curve = n ? Array.from({ length: parts }, (_, i) => { const s = history.slice(Math.floor(i * n / parts), Math.max(Math.floor((i + 1) * n / parts), Math.floor(i * n / parts) + 1)); const v = s.reduce((a, b) => a + b, 0) / s.length; return BLOCKS[Math.min(7, Math.floor(v / 100 * 8))]; }).join('') : '';
  return { average: Math.round(average), best: Math.round(best), held: Math.round(held * 10) / 10, curve };
}
/** The words under the camera (「都在下面文字」): while doing, the hint with its 吻合 and 保持; after the move, its curve. */
export const tallyText = compared => compared ? `${compared.wrong ? '' /* no score */ : `吻合 ${Math.round(compared.score)}%・`}保持 ${compared.held.toFixed(1)} 秒` : '';
export function compareText(message, compared) {
  return compared ? `${message}（${tallyText(compared)}）` : message;
}
/** Two lines on an upright phone, the curve and all. 吻合平均: of what the average is (issue 2539: next to 在鏡頭 and 像教練 it was taken for them). */
export function finishedText(done, name = '') {
  return `${name ? `${name}做完` : '做完了'}：吻合平均${done.average}%，最高${done.best}%，保持${done.held}秒　${done.curve}`;
}
/** The same for the big line at a course's end, all before 「保持」 on its first line: with a six-character name (站姿上舉伸展) the whole of it turned pages there, and the seconds and the curve were not seen. Without the best, which the curve shows. */
export const finishedLine = (done, name = '') => finishedText(done, name).replace('做完：', '：').replace(/，最高\d+%/, '');
/** The same on the second line of the bar, as she comes out of the pose; without the name where it does not fit (devices/bars/hint.js). */
export const finishedShort = (done, name = '') => [`${name}做完：吻合平均${done.average}%，保持${done.held}秒`, `做完：保持${done.held}秒`];
/** 像教練 (0–9) and the AI's worst part from the comparison (「也換成它的」): the score's tenths, the joint most off and its cue. */
export function withCompare(scores, compared) {
  if (!compared) return { ...scores, match: 0, worst: null };
  const off = isOff(compared.worst);
  return { ...scores, wrong: Boolean(compared.wrong), match: Math.max(0, Math.min(9, Math.round(compared.score / 100 * 9))), score: Math.round(compared.score),
    worst: off ? { part: compared.worst.j.key, advice: compared.worst.j.cue } : null };
}
/** One lesson's comparison as it goes: smoothed points, seconds held at 85 % and over, the last 360 scores, when to say a cue. */
/** Each arm of the ideal skeleton is drawn as Luna's or as the coach's on the stage, whichever the person's is nearer: both are right (asShown). was: the arms drawn as the coach's last time; the other form must be nearer by KEEPS (radians, both bones) to take over, so that it does not jump. */
const KEEPS = .5;
function armsNear(target, shown, user, was = {}) {
  const out = { ...target }, way = (p, a, b) => (p[a] && p[b] ? Math.atan2(p[b][1] - p[a][1], p[b][0] - p[a][0]) : null), off = (p, ...arm) => { let sum = 0; for (let i = 0; i < 2; i++) { const x = way(p, arm[i], arm[i + 1]), y = way(user, arm[i], arm[i + 1]); if (x == null || y == null) return Infinity; sum += Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))); } return sum; };
  for (const arm of [[11, 13, 15, 19], [12, 14, 16, 20]]) {
    was[arm[0]] = off(shown, ...arm) < off(target, ...arm) + (was[arm[0]] ? KEEPS : -KEEPS);
    if (was[arm[0]]) for (let i = 1; i < 4; i++) { const [a, b] = [arm[i - 1], arm[i]]; if (!shown[a] || !shown[b] || !target[a]) break; const long = target[b] ? dist(target[a], target[b]) : 0, d = unit(shown[a], shown[b]); out[b] = [out[a][0] + d[0] * long, out[a][1] + d[1] * long]; }
  }
  return out;
}
/** Luna's points as the person's own target (鏡子跟練, course.js): she does the person's mirror image, so the person's right
 *  follows her left: her points with left and right changed over and the picture's x turned round. Drawn on the camera's
 *  mirror picture this skeleton then bends to the side of the screen she bends to (#1507). */
export function mirrorCoach(coach) {
  const o = {};
  for (const [k, p] of Object.entries(coach)) { const i = +k, other = i === 0 ? 0 : i <= 6 ? (i <= 3 ? i + 3 : i - 3) : i % 2 ? i + 1 : i - 1; o[other] = [-p[0], p[1]]; }
  return o;
}
/** How long (ms) a warning stays drawn after the last reading that had it: one reading without it is no flicker; put right, it is gone in
 *  about a second. On a phone that reads slower, WARNING_HOLD_GAPS of its readings. */
export const WARNING_HOLD_MS = 1200, WARNING_HOLD_GAPS = 2.2;
/** The warning that holds now, for drawing it on the coach (coach/body/warning-marks.js): it begins when the words have it (told:
 *  three readings that agree) and stays while the readings have it. → { key, sides } or null; sides: the coach's own limbs. */
export function createWarningHold() {
  let held = null, until = -Infinity;
  return {
    /** gap: the time between this phone's readings (pose-evaluation.js). */
    see(compared, told, time, gap = 0) {
      const w = compared?.worst?.warning ? compared.worst.j : null; if (!w || !(told || held?.key === w.key && time < until)) return;
      // The person's left is her right, she is their mirror image (mirrorCoach); in a floor lesson it is her left too.
      const left = (w.b % 2 === 1) !== compared.mirrored;
      held = { key: w.key, sides: w.both ? ['Left', 'Right'] : [left ? 'Left' : 'Right'] }; until = time + Math.max(WARNING_HOLD_MS, WARNING_HOLD_GAPS * (gap || 0));
    },
    now: (time) => (time < until ? held : null),
    reset() { held = null; until = -Infinity; },
  };
}
export function createPoseCompare({ now = () => performance.now() } = {}) {
  let user = null, last = null, held = 0, history = [], done = 0 /* seconds of this move seen done, on the way in and out too */, right = false /* the last one in a hold was held */, latest = null, lastVoice = -Infinity, run = 0 /* readings in a row that told the same */, still = 0 /* …of them in the hold: who comes a second or two after her is on the way, not wrong */, was = null /* the whole body's measures, smoothed as the points are */, scope = null;
  const drawn = {}, lengths = {};  // the person's build, kept across moves
  let latency = null, fps = 0, frames = 0, since = null;  // 辨識延遲 and fps: in the debug bundle only
  // 完美骨架每段長度 over time (the person, 2026-12-21: 「應該隨著時間不大變化，但是可能因為角度，量測偏差，要記錄，好debugging」):
  // once a second, each limb of the ideal skeleton and of the person as seen, over the person's trunk; the last LENGTH_LOG of them.
  const lengthLog = []; let lastLength = -Infinity, firstTime = null;
  let missed = false;   // the last reading saw nothing wrong
  let finished = null;  // the move just done: its curve and seconds, given after it (「時間軸的分數也是做完給的」)
  const again = () => { held = 0; history = []; done = 0; right = false; };
  // The move is over (another began, or the course ended on it): its words, and the count starts from nothing.
  const finish = (time = last) => { if (done >= SHORTEST && history.length) finished = { key: scope, at: time, ...tally(history, held) }; again(); };
  // Nobody to compare now (a reading without the person, the camera off): the points are let go, the move, its seconds and its curve
  // stay, for it goes on when they are seen again. The time away is not held.
  const lost = (key = scope, time = last) => { if (key !== scope) reset(key, time); user = null; last = null; latest = null; was = null; run = 0; right = false; };
  const reset = (key = null, time = last) => { finish(time ?? last); scope = key; lost(); };
  return {
    /** landmarks: the person's (MediaPipe); coach: her points (skeleton.js); key: the lesson and move (a new one starts over). */
    /** aspect: the camera picture's width over height; angles and lengths are measured in a square picture. */
    /** side: the lesson is filmed from the side (lesson.side, a floor lesson). */
    /** body: what the camera measures of the whole body (evaluate). While a warning holds, no seconds are counted. */
    /** life: how long (ms) a reading speaks for on this phone (pose-evaluation.js readingLife): the most one adds to the seconds held. */
    /** doing: the lesson plays; paused, she is compared but no seconds and no curve are counted. */
    /** hold: is she holding the pose now, and which share of the time since the last reading she was (pose-rules.js holdOf). Only
     *  the hold gives seconds and a curve, not the way in or out; the hold's last piece goes by its last reading. */
    update(landmarks, coach, key = null, time = now(), aspect = 1, capturedAt = null, side = false, doing = true, body = null, life = 1500, hold = { now: true, share: 1 }) {
      if (capturedAt != null && Number.isFinite(capturedAt)) latency = Math.max(0, time - capturedAt);
      if (since == null) since = time; else { frames++; if (time - since >= 1000) { fps = frames * 1000 / (time - since); frames = 0; since = time; } }
      if (key !== scope) reset(key, time);
      const raw = pointsOf(landmarks), front = side ? coachPointsOf(coach, true) : mirrorCoach(coachPointsOf(coach));
      if (!Object.keys(raw).length || !Object.keys(front).length) { latest = null; return null; }
      const share = last == null ? SMOOTH : 1 - (1 - SMOOTH) ** Math.max(1, (time - last) / 333); // by the time since the last reading: on a slow phone the arms judged came seconds after the arms seen
      user = smooth(user, raw, share);
      const seen = square(user, aspect); if (body?.target?.fold == null && body?.target?.knee == null && !(Math.max(body?.metrics?.fold ?? 0, was?.fold ?? 0) > 10) /* on the way up she is ahead of the person */) learnLengths(lengths, seen);
      const facing = (points) => (side ? faceLike(points, seen) : points), target = facing(front), shown = coach?.shown ? facing(side ? coachPointsOf(coach.shown, true) : mirrorCoach(coachPointsOf(coach.shown))) : null;
      if (body?.metrics) { const m = { ...body.metrics }; for (const k of ['knee', 'leftKnee', 'rightKnee', 'twist', 'fold']) if (Number.isFinite(m[k]) && Number.isFinite(was?.[k])) m[k] = was[k] + (m[k] - was[k]) * share; was = m; body = { ...body, metrics: m }; } else was = null;
      const ev = evaluate(seen, target, body && { ...body, holds: hold.now }, latest?.worst?.j.key ?? null, side, awayOf(coach, side), run >= 3, shown, lengths, side ? square(pointsOf(landmarks, FAINT), aspect) : null), dt = last == null ? 0 : Math.min(life, (time - last) * hold.share) / 1000, last0 = last; last = time; if (ev && !hold.now) ev.score = Math.max(ev.score, ON_THE_WAY);
      run = isOff(ev.worst) ? (latest?.worst?.j.key === ev.worst.j.key ? run + 1 : 1) : 0;
      still = run && hold.now ? (run === 1 ? 1 : still + 1) : 0;
      const bad = doing && hold.now && isWrong(ev, body?.mended), wrong = bad ? still >= WRONG_RUN || Boolean(latest?.wrong) : doing && hold.now && Boolean(latest?.wrong) && !missed; missed = !bad; if (wrong) ev.score = 0; // one reading that misses it does not bring a number back for a moment
      if (doing) { done += last0 == null ? 0 : Math.min(life, time - last0) / 1000; if (hold.now) { right = ev.score >= HOLD_AT && !ev.worst?.warning && !(ev.worst?.j.whole && isOff(ev.worst)) /* no step, no turn: told so, not held */; history.push(ev.score); if (history.length > HISTORY) history.shift(); } if (right) held += dt; if (!hold.now) right = false; }
      const ideal = idealCoach(shown ? armsNear(target, shown, seen, drawn) : target, seen, lengths, body?.target?.fold != null ? undefined : shownOf(coach, side));
      if (firstTime == null) firstTime = time;
      if (time - lastLength >= 1000) { lastLength = time; const row = limbLengths(ideal, seen); if (row) { lengthLog.push({ t: Math.round((time - firstTime) / 100) / 10, key: scope, ...row }); if (lengthLog.length > LENGTH_LOG) lengthLog.shift(); } }
      latest = { ...ev, wrong, mirrored: !side, user, coach: unsquare(ideal, aspect), held, history: [...history], hint: hintOf(ev) };
      return latest;
    },
    /** The cue to say now (at most every 7 s), or null. */
    cue(time = now()) {
      const h = latest?.hint; if (!h || h.close || time - lastVoice < VOICE_EVERY_MS) return null;
      lastVoice = time; return latest.worst.j.cue;
    },
    finish, lost,
    /** The same move from its beginning again (再一次, 從頭開始): its seconds and its curve too. */
    again,
    get latest() { return latest; },
    /** The move just done: { key, average, best, held, curve }, or null. */
    get finished() { return finished; },
    /** The move so far, once its last hold is over: only the holds count, so this is its result. */
    get soFar() { return done >= SHORTEST && history.length ? { key: scope, ...tally(history, held) } : null; },
    /** For the debug bundle: the score, seconds held, and every joint. */
    get diagnostics() {
      if (!latest) return latency == null ? null : { latencyMs: Math.round(latency), fps: Math.round(fps), ...(lengthLog.length && lengthDiagnostics(lengthLog)) };
      const r = v => v == null ? null : Math.round(v);
      return { latencyMs: latency == null ? null : Math.round(latency), fps: Math.round(fps), score: r(latest.score), held: Math.round(latest.held * 10) / 10, worst: latest.worst ? latest.worst.j.key : null,
        joints: Object.fromEntries(latest.rows.map(row => [row.j.key, [r(row.tgt), r(row.cur), r(row.diff)]])),
        lengths: Object.fromEntries(Object.entries(lengths).map(([k, v]) => [k, Math.round(v * 100) / 100])), ...lengthDiagnostics(lengthLog) };
    },
  };
}
