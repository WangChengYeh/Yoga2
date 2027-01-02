// Camera checks for the standing poses beyond arms and side bends (course packs: fold, twist,
// squat, lunge), from the picture and the camera's 3D joints (MediaPipe worldLandmarks: metres around
// the hips, x toward the person's left, y down, z away from the camera). The target comes from the same pose numbers the coach follows
// (motion), so any course in a pack gets these checks without writing anything more.
// Only "not far enough" is said, never "go deeper than you are"; the tolerances are wide.
import { seenHidden } from './seen.js?v=0.21.43';
const deg = 180 / Math.PI;
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const angle = (u, v) => { const l = Math.hypot(...u) * Math.hypot(...v); return l > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / l))) * deg : null; };
// Joint angle at b (180 = straight).
const joint = (a, b, c) => angle(sub(a, b), sub(c, b));
const usable = (p) => p && [p.x, p.y, p.z].every(Number.isFinite) && (p.visibility === undefined || p.visibility >= .5);

// The coach's front thigh in a lunge (as src/rig.js: thigh and shin about the same length, shin upright). back: how far the back knee bends too, which takes the hips down with it.
const lungeThigh = (stride, back = 0) => Math.acos(Math.max(-1, Math.min(1, Math.cos(stride) + Math.cos(stride + back) - 1)));
/** 側蹲式: her side squat half way down (rig.js sideSquat, radians), the bent knee at about 95 degrees; her words let anybody stay there, so no more is asked when she goes on down. */
const SQUAT_HALF = 20 / deg;
/** #1670: the ankles' gap, over the shoulders' width, below which knees caving in is not judged (feet together). */
export const KNEES_IN_MIN_FEET = 0.5;
/** Standing with the feet as wide as in a squat the knees are this much closer than the ankles, and less the further down: half a squat with the knees over the feet is right. */
const KNEES_STRAIGHT = .26;
/** The least fold (degrees) that counts as a forward fold, in a lesson where any comfortable depth will do (lesson.anyDepth), as the pose model reads it: a flat-backed bend
 *  of 50 degrees is read at 17 to 33, one of 39 at under 10. */
export const FOLD_ENOUGH = 18;
/** 弓箭步, 戰士一式: degrees of the front knee that the feet's own distance must give at least, by the depth or by the picture. A right step gives 25 or more by one of them, but in 戰士一式
 *  with the phone 20 to 30 cm up, where both feet are as low in the picture, 7 by the depth; the wrong foot in front with the phone 12 degrees aside 3 and 5; sitting on a chair -2 to 0. With the phone
 *  on the floor (8 to 15 cm up) a right step gives no more than that, but both thighs point to and from the phone and are short in the picture: together THIGHS of a shin or less (.4 to .65; sitting 1.2 or more). The wrong foot in front makes them short too: then the asked one is higher in the picture (OTHER_FOOT). */
const NO_STEP = { depth: 5, picture: 8 }, THIGHS = .75, HIDDEN_LEG = { depth: 10, apart: .2, unsure: 5, knees: .35, low: .8 };
/** The measured fold's own error (degrees): this far short of a whole fold is not told. */
export const FOLD_ROOM = 25;
// A forearm turned toward the camera: how the hand is bent does not show in the picture. A lesson that turns them there and back (前臂外轉): in
// none of it, for who is half a second behind her has them turned when hers are not.
const toCamera = motion => Math.max(motion?.left?.forearmDepth ?? 0, motion?.right?.forearmDepth ?? 0) > 1, turning = new WeakMap();
function handsTurn(lesson) {
  if (typeof lesson?.motion !== 'function') return false;
  if (!turning.has(lesson)) { let any = false; for (let t = 0; t <= lesson.duration && !any; t += .5) any = toCamera(lesson.motion(t)); turning.set(lesson, any); }
  return turning.get(lesson);
}
/** Filmed from the side only what its words offer counts: 眼鏡蛇式, the chest as low as is comfortable; 下犬式, the back long before the legs are
 *  straight; 嬰兒式, a towel between the calves and the thighs. null: nothing. */
export function floorBody(lesson) {
  const says = lesson?.caution || '', target = { lower: /降低高度/.test(says), kneesBend: /背打直優先於腿伸直/.test(says), padded: /大腿和小腿之間墊/.test(says) };
  return Object.values(target).some(Boolean) ? { target, metrics: null } : null;
}
/** Joints (landmarks) that her own pose hides behind the body or the arms: 前彎 the legs, and the arms with the hands on the shins or the mat behind the head, 手後背接觸 and 扭轉 the arms, 前後站 the leg behind (the other one when that foot is in front), 樹式 the lifted foot (whichever it is), 嬰兒式 the
 *  folded legs. They count as seen when the model places them in the picture at all (seen.js `seenHidden`). */
const ARMS = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
export function hiddenIn(target) {
  const leg = side => (side === 'left' ? [25, 27, 31] : [26, 28, 32]);
  if (target?.fold != null) return new Set([...leg('left'), ...leg('right'), ...ARMS]);
  if (target?.behind || target?.twist != null) return new Set(ARMS); // the hands; a turned trunk hides an elbow, and in a twist no arm is compared (pose-compare.js)
  if (target?.padded || target?.tree) return new Set([...leg('left'), ...leg('right')]);
  if (target?.frontKnee && !target.frontKnee.wide) return new Set([...leg('left'), ...leg('right')]);
  return new Set([]);
}
/** lesson: the lesson of this motion (anyDepth: its words say not to chase depth, so a shallower fold than hers is right). */
export function bodyTarget(motion, lesson = null) {
  const fold = motion.fold || 0, knee = motion.knee || 0, twist = motion.twist || 0, stride = motion.lunge?.stride || 0, sinks = Math.max(motion.sideSquat?.left || 0, motion.sideSquat?.right || 0);
  const target = { fold: null, knee: null, frontKnee: null, twist: null };
  if (stride > .1) target.frontKnee = { side: motion.lunge.front, angle: 180 - lungeThigh(stride, motion.lunge.wide ? 0 : motion.lunge.back || 0) * deg, wide: !!motion.lunge.wide };
  else if (sinks > .05) { const half = Math.min(sinks, SQUAT_HALF); target.frontKnee = { side: (motion.sideSquat.left || 0) > (motion.sideSquat.right || 0) ? 'left' : 'right', angle: 180 - 95 * Math.sqrt(half / SQUAT_HALF), wide: true, squat: true }; target.stayUp = sinks > SQUAT_HALF + .05; }
  else if (knee > .2) { target.thigh = knee * deg; target.shin = (motion.shin ?? knee * .45) * deg; target.knee = 180 - target.thigh - target.shin; }
  else if (fold > .3) { target.fold = fold * deg; target.foldLeast = lesson?.anyDepth ? Math.min(FOLD_ENOUGH, target.fold) : target.fold; }
  if (Math.abs(twist) > .2) target.twist = twist * deg;
  // The tree's lifted foot (the pose review, 2026-12-21: a foot pressed on the standing knee was not seen): 'left' or 'right'.
  target.tree = (motion.tree?.left || 0) > .5 ? 'left' : (motion.tree?.right || 0) > .5 ? 'right' : null;
  // Arms in the flat picture mean little when the body bends forward or turns, or the hands
  // point at the camera: those checks rest while this pose is held.
  target.handsToCamera = toCamera(motion) || handsTurn(lesson); target.foreOnly = target.handsToCamera && Math.max(motion.left?.depth ?? 0, motion.right?.depth ?? 0) <= 1; // the upper arms hang
  // What its own words offer instead: the hands before the chest, not over the head; 樹式: the sole on the calf, or a hand on the wall.
  target.handsAtChest = /放胸前/.test(lesson?.caution || ''); target.calf = /小腿/.test(lesson?.caution || ''); target.wall = /扶牆/.test(lesson?.caution || '');
  target.higher = Math.abs(motion.tilt || 0) > .3 && target.calf; // 三角式: the hand on the shin or a block, so the trunk a little higher than hers
  target.topRests = /上手不舉高/.test(lesson?.caution || ''); target.handsLow = /手只舉到肩膀高/.test(lesson?.caution || ''); target.underHead = /不要舉過頭/.test(lesson?.caution || ''); target.notHighest = /不必勉強舉到最高/.test(lesson?.tip || '');
  target.circles = /畫圈/.test(lesson?.tip || ''); // 手臂旋轉: whoever is a second behind her is at another place of the same circle
  target.shallow = /減少深度/.test(lesson?.caution || ''); // 深蹲: 「膝蓋痛就減少深度」, 「撐不住就站高一點」
  target.behind = /毛巾/.test(lesson?.caution || ''); // 手後背接觸: a towel between the hands
  target.apart = (motion.legSpread || 0) > .2 && target.knee === null; // the feet wide
  target.feetApart = (motion.legSpread || 0) > .25; // a squat's stance (.23) is no wider than the hips: the legs look as tall
  target.armsInPicture = fold <= .3 && Math.abs(twist) <= .2 && knee <= .2 && Math.max(motion.left?.depth ?? 0, motion.right?.depth ?? 0) <= 1;
  return target;
}

// What the camera really shows, measured with the coach's own model doing each pose right, partly and not at all
// (scripts/score-check.mjs, issue 903). Its 3D joints are honest about a fold, and nearly blind to the rest from in
// front: a 46° turn reads 5°, a squat three quarters down reads as a slight bend. So the rest comes from the picture.
const spread = (p, aspect) => Math.max(1e-6, Math.hypot((p[11].x - p[12].x) * aspect, p[11].y - p[12].y));
const inView = (p, ...ids) => ids.every((i) => p?.[i] && (p[i].visibility ?? 1) >= .5 && p[i].y > 0 && p[i].y < 1);
/** How far short of the fold the lesson asks for, in degrees of her fold: 0 from foldLeast on, all of it standing up; null when not measured. */
export function foldShort(target, metrics) {
  if (target?.fold == null || !Number.isFinite(metrics?.fold)) return null;
  const least = target.foldLeast ?? target.fold;
  return target.fold * Math.max(0, 1 - metrics.fold / least);
}
// A straight leg reads 158° and a standing body 17° of fold.
const STRAIGHT = 158, UPRIGHT = 14;
// The other foot is in front when both the 3D and the picture put it this far ahead (degrees of her bend): less is the feet side by side, read unevenly.
const OTHER_FOOT = 10, OTHER_FOOT_SURE = 30;
// Knees caving in, as hint thresholds (percent): a squat's knees 20 % closer than its ankles; a lunge's front knee 20 % of the
// shoulders' width inside its ankle: with the phone on the floor and 15 degrees aside a right one reads up to 12, and the picture's shaking adds
// 5 (in warrior II 15 %, the thigh or the shin also seen 15 % shorter than the back leg's). A tree's lifted sole within KNEE_ZONE of the standing knee (shoulders' widths) is on it.
const KNEES_IN = 20, FRONT_KNEE_IN = 20, FRONT_KNEE_IN_WIDE = 15, KNEE_ZONE = .15;
// With the sole against the leg the ankle is still this far to the side of that leg's knee (Luna .46); the ball of the foot is
// this part of the way from the ankle to the toes.
const SOLE = .45, BALL = .7;
/** How far the nose has moved over the shoulders: the head's turn, + to the person's left. */
export const noseOf = (points, aspect = 1) => (inView(points, 0, 11, 12) ? (points[0].x - (points[11].x + points[12].x) / 2) * aspect / spread(points, aspect) * 160 : null);
/** Where the hands are from the middle of the shoulders, in shoulders' widths, + to the person's left: the nearer of the two; 0 with one on each side, or unseen. */
function handsTo(points, aspect) {
  if (!inView(points, 11, 12, 15, 16)) return 0;
  const [left, right] = [15, 16].map((i) => (points[i].x - (points[11].x + points[12].x) / 2) * aspect / spread(points, aspect));
  return left * right > 0 ? Math.sign(left) * Math.min(Math.abs(left), Math.abs(right)) : 0;
}
const HANDS_ROUND = .15;
/** The turn of the chest, + to the person's left: how far the nose has moved over the shoulders, and which shoulder is nearer. */
export function turnOf(points, aspect = 1) {
  const nose = noseOf(points, aspect); if (nose === null) return null;
  const shoulders = Math.atan2(points[11].z - points[12].z, Math.abs(points[11].x - points[12].x)) * deg * .75;
  return (Math.max(-90, Math.min(90, nose)) + (Number.isFinite(shoulders) ? shoulders : nose)) / 2;
}
/** How far (radians) the phone stands askew: the trunk, the shoulders and the hips all lean the same way in the picture, by the least of
 *  the three. Who leans in truth keeps the hips level, so then it is 0. */
export function askew(points, aspect = 1) {
  const line = (a, b) => { const s = Math.sign(points[a].x - points[b].x) || 1; return Math.atan2((points[a].y - points[b].y) * s, (points[a].x - points[b].x) * aspect * s); };
  const trunk = Math.atan2(((points[11].x + points[12].x) - (points[23].x + points[24].x)) * aspect, (points[23].y + points[24].y) - (points[11].y + points[12].y));
  const all = [trunk, line(11, 12), line(23, 24)], way = Math.sign(trunk);
  return all.every((a) => a * way > 0) ? way * Math.min(...all.map(Math.abs)) : 0;
}
// The leg's height in the picture over the shoulders' width. 2.5 standing (the coach); each person's own is learned.
export const LEGS = 2.5;
const THIGH = .53;
const legHeight = (points, hip, ankle, aspect) => (points[ankle].y - points[hip].y) / spread(points, aspect);
const heightAt = (thigh, shin) => THIGH * Math.cos(thigh / deg) + (1 - THIGH) * Math.cos(shin / deg);
/** How far down she is, in degrees of knee bend: the part of the coach's own way down that makes the legs this short. */
export function bendOf(height, thigh, shin) {
  let low = 0, high = 1.3;
  if (height >= 1) return 0;
  for (let i = 0; i < 20; i++) { const k = (low + high) / 2; if (heightAt(k * thigh, k * shin) > height) low = k; else high = k; }
  return low * (thigh + shin);
}
/**
 * How this person looks standing, to this phone, learned while the lesson asks nothing of legs or chest: how tall the legs
 * are (long legs are not a straight knee) and how far the chest seems turned (a phone to one side is not a twist).
 */
/** How high the thigh is in the picture, over its shin's height. */
const thighOf = (points, hip, knee, ankle) => (points[knee].y - points[hip].y) / Math.max(1e-6, points[ankle].y - points[knee].y);
export class Standing {
  constructor() { this.heights = []; this.turns = []; this.noses = []; }
  #middle(list, unknown, low, high) { return list.length < 5 ? unknown : Math.max(low, Math.min(high, [...list].sort((a, b) => a - b)[list.length >> 1])); }
  get legs() { return this.#middle(this.heights, LEGS, 1.9, 3.1); }
  get turn() { return this.#middle(this.turns, 0, -35, 35); }
  get nose() { return this.#middle(this.noses, 0, -35, 35); }
  see(points, aspect, target) {
    if (!target || target.knee !== null || target.frontKnee || target.fold !== null || target.twist !== null || target.tree || target.feetApart || !inView(points, 0, 11, 12, 23, 24, 25, 26, 27, 28)) return;
    const add = (list, value) => { if (!Number.isFinite(value)) return; list.push(value); if (list.length > 60) list.shift(); };
    add(this.turns, turnOf(points, aspect)); add(this.noses, noseOf(points, aspect)); add(this.heights, (legHeight(points, 23, 27, aspect) + legHeight(points, 24, 28, aspect)) / 2);
  }
}
/** points: the picture's joints; standing: how this person looks standing (Standing); target: what the coach does now (bodyTarget). */
export function bodyMetrics(world, { points = null, aspect = 1, standing = null, target = null } = {}) {
  const legs = standing?.legs ?? LEGS, out = {}, p = (i) => world[i], has = (...ids) => Array.isArray(world) && ids.every((i) => usable(world[i]));
  // Bent forward, a shirt or loose hair hangs before the legs: the ankles are there, however unsure the model is of them.
  if (has(11, 12, 23, 24) && (has(27, 28) || target?.fold != null && [27, 28].every(i => Number.isFinite(world[i]?.y)))) out.fold = Math.max(0, angle(sub(mid(p(11), p(12)), mid(p(23), p(24))), sub(mid(p(23), p(24)), mid(p(27), p(28)))) - UPRIGHT) * 1.1;
  // In a twist two things say whether the nearer shoulder is a turn. Arms held toward a phone a little to one side make one shoulder read nearer on a chest that never turned:
  // then it is no more than the head's own turn. With both hands gone round to that side the chest went with them, and the head may stay: beginners watch the phone. Then the shoulders count alone.
  const turn = turnOf(points, aspect); if (turn !== null) { out.twist = turn - (standing?.turn ?? 0); if (target?.twist) { const way = Math.sign(target.twist), both = way * out.twist, nose = way * (noseOf(points, aspect) - (standing?.nose ?? 0)); out.twist = way * (way * handsTo(points, aspect) >= HANDS_ROUND ? Math.max(both, 2 * both - nose) : Math.min(both, nose)); } }
  if (target?.knee !== null && target?.knee !== undefined && inView(points, 11, 12, 23, 24, 27, 28)) {
    const height = (legHeight(points, 23, 27, aspect) + legHeight(points, 24, 28, aspect)) / 2 / legs;
    out.knee = 180 - bendOf(height, target.thigh, target.shin);
  }
  if (target?.frontKnee) {
    const left = target.frontKnee.side === 'left', [hip, knee, ankle, other] = left ? [23, 25, 27, 28] : [24, 26, 28, 27], bends = [];
    if (has(hip, knee, ankle)) bends.push((STRAIGHT - joint(p(hip), p(knee), p(ankle))) * 1.2);
    // To the front: the front foot is nearer (3D), and lower in the picture than the back one.
    if (!target.frontKnee.wide) {
      const ahead = [];
      // That foot is behind, so it may be half hidden: found at all (seen.js) is enough to see where it is.
      const found = i => world?.[i] && seenHidden(points?.[i]), both = found(ankle) && found(other) && inView(points, 11, 12);
      const near = both ? (p(other).z - p(ankle).z) * 120 : null, low = both ? (points[ankle].y - points[other].y) / spread(points, aspect) / legs * 120 : null;
      if (has(ankle, other)) ahead.push((p(other).z - p(ankle).z) * 120);
      if (inView(points, 11, 12, ankle, other)) ahead.push((points[ankle].y - points[other].y) / spread(points, aspect) / legs * 120);
      if (!ahead.length && near > 0 && low > 0) ahead.push(near, low); // a phone at 1.2 m sees it so: the knee alone read 24 degrees of a full step
      // The other foot in front: that knee is her back knee, bent or not.
      if (ahead.length && Math.max(...ahead) < -8) bends.length = 0, bends.push(0); else bends.push(...ahead);
      if (near !== null) {
        // With the phone on the floor both feet are as low in the picture, whichever is in front: then the 3D alone says it, when it is sure.
        if (Math.max(near, low) < -OTHER_FOOT || Math.abs(low) <= OTHER_FOOT && near < -OTHER_FOOT_SURE) out.otherFoot = true;
        // Clearly higher in the picture than the other one, whatever the depth says: a right step reads -9 at the least.
        if (low < -2 * OTHER_FOOT) { out.otherFoot = true; bends.splice(0, bends.length, 0); }
      }
      // Hidden behind the other leg (inside the picture, not seen): not in front either.
      if (!bends.length && inView(points, other) && points[ankle].y < 1) bends.push(0);
    }
    // Both feet found and neither the depth nor the picture has the front one ahead: no step, however far the knee bends (sitting on a chair, a squat).
    if (!target.frontKnee.wide && inView(points, 11, 12) && [ankle, other].every(i => world?.[i] && seenHidden(points?.[i])) && (p(other).z - p(ankle).z) * 120 < NO_STEP.depth && (points[ankle].y - points[other].y) / spread(points, aspect) / legs * 120 < NO_STEP.picture
      && !((points[ankle].y - points[other].y) / spread(points, aspect) / legs * 120 >= -OTHER_FOOT && thighOf(points, 23, 25, 27) + thighOf(points, 24, 26, 28) <= THIGHS)) bends.splice(0, bends.length, 0);
    // The phone 10 to 15 degrees aside: the front leg hides the back one, both knees and both ankles are read on one another, and every reading says half a step. Only a whole step hides it so
    // (a quarter one stands .4 of the shoulders' width beside it); standing with the feet together the depth puts neither foot ahead (under 7).
    // With the depth unsure (neither foot ahead) it is a whole step too when the hips are as low as only a whole one takes them (3/4 of one: over .82 of the legs' height) and the face is on the front leg's side:
    // the front leg hides the other only on a body turned that way. The face says it by a few hundredths of the shoulders' width, so it only ever makes a step right, never a wrong foot.
    if (!target.frontKnee.wide && !out.otherFoot && inView(points, 0, 11, 12, 23, 24, 25, 26, 27, 28) && has(27, 28)) {
      const depth = (p(other).z - p(ankle).z) * 120, gap = (a, b) => Math.abs(points[a].x - points[b].x) * aspect / spread(points, aspect), low = (legHeight(points, 23, 27, aspect) + legHeight(points, 24, 28, aspect)) / 2 / legs;
      const sure = depth >= HIDDEN_LEG.depth && gap(25, 26) < HIDDEN_LEG.apart, turned = depth > -HIDDEN_LEG.unsure && gap(25, 26) < HIDDEN_LEG.knees && low < HIDDEN_LEG.low && noseOf(points, aspect) * (left ? -1 : 1) > 0;
      if (gap(27, 28) < HIDDEN_LEG.apart && (sure || turned)) bends.splice(0, bends.length, 180 - target.frontKnee.angle);
    }
    if (bends.length) out[`${target.frontKnee.side}Knee`] = 180 - Math.max(0, Math.min(110, Math.max(...bends, target.frontKnee.wide || bends.length < 3 ? 0 : bends.reduce((a, b) => a + b, 0) / 1.7 /* the phone a little to one side: each of the three reads a full step as half of it, all of them together */)));
  }
  // Knees caving in (the pose review, 2026-12-21: not caught in squats and the warriors). From the front: a squat's knees
  // closer together than its ankles (kneesIn: 1 − knees' gap over ankles' gap, 0 when the knees are over the feet);
  // a lunge's front knee drawn toward the middle from over its ankle (frontKneeIn: over the shoulders' width).
  if (target?.knee !== null && target?.knee !== undefined && inView(points, 11, 12, 23, 24, 25, 26, 27, 28)) {
    const knees = Math.abs(points[25].x - points[26].x), ankles = Math.abs(points[27].x - points[28].x);
    // Each knee by itself: how far it is inside its ankle, less how far the other is outside its own (a phone to one side moves both the
    // same way in the picture). One knee fallen in alone counts as much as both fallen in as far.
    const middle = Math.sign(points[28].x - points[27].x), inside = [middle * (points[25].x - points[27].x), middle * (points[28].x - points[26].x)], worse = Math.max(...inside) + Math.min(0, ...inside);
    // #1670: feet together (ankles' gap near 0) made any noise a cave-in. Judged only with the feet at least half the shoulders'
    // width apart (KNEES_IN_MIN_FEET), as a squat stands.
    // Straight legs with the feet apart have the knees closer than the ankles too: only from where the depth is held as right on (pose-compare.js: .5, or .6, less CLOSE_WHOLE).
    if (ankles * aspect / spread(points, aspect) >= KNEES_IN_MIN_FEET && facesPhone(points, aspect) && 180 - out.knee >= (180 - target.knee) * (target.shallow ? .36 : .44)) out.kneesIn = Math.max(0, Math.max(1 - knees / ankles, 2 * worse / ankles) - KNEES_STRAIGHT * Math.max(0, 1 - (180 - out.knee) / (180 - target.knee)));
  }
  // #1748: only facing the phone. Side-on (a lunge, warrior I seen from the side) the front knee sits behind or past its ankle
  // in the picture, not toward the middle. The shoulders turn with the hips, so the hips' width is set against the trunk's length
  // (shoulders' middle to hips' middle), which turning leaves alone: facing the phone about 0.4, side-on under 0.1.
  if (target?.frontKnee && inView(points, 11, 12, 23, 24, 25, 26, 27, 28) && facesPhone(points, aspect)) {
    // Which way the middle is: toward the other hip. Not where the hips' middle lies from the ankle: with the phone 15 degrees aside the front
    // foot, half a metre nearer, is seen on its other side, and a knee fallen all the way in was praised.
    const left = target.frontKnee.side === 'left', knee = points[left ? 25 : 26], ankle = points[left ? 27 : 28], toward = Math.sign(left ? points[24].x - points[23].x : points[23].x - points[24].x);
    // Over its ankle along her own upright, not the picture's: with the phone 5 to 8 degrees askew a right knee read as fallen in.
    const roll = askew(points, aspect), across = (knee.x - ankle.x) * aspect * Math.cos(roll) + (knee.y - ankle.y) * Math.sin(roll);
    let inward = toward * across / spread(points, aspect);
    // Warrior II bends in the picture's plane: a knee not bent far enough is inside its ankle too, its thigh and shin seen as long as the
    // back leg's; caving in, it leaves that plane and one of them is seen shorter. Both have to be so: a knee over its ankle is right however
    // long the legs look (one leg nearer the phone, hips turned), and a few percent shorter is the picture's own error.
    if (target.frontKnee.wide) {
      const at = (i) => [points[i].x * aspect, points[i].y], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const [hip, bent, foot] = (left ? [23, 25, 27] : [24, 26, 28]).map(at), [backHip, backKnee, backFoot] = (left ? [24, 26, 28] : [23, 25, 27]).map(at);
      inward = Math.min(inward, 1 - Math.min(gap(hip, bent) / Math.max(1e-6, gap(backHip, backKnee)), gap(bent, foot) / Math.max(1e-6, gap(backKnee, backFoot))));
    }
    out.frontKneeIn = Math.max(0, inward);
  }
  // The tree's lifted foot at the standing knee: how near its sole is to that knee, over the shoulders' width (0: on it). The foot
  // points down, so the sole reaches from the ankle to the ball of the foot; the ankle alone is well to the side of the knee.
  if (target?.tree && inView(points, 11, 12, 25, 26, 27, 28)) {
    const lifted = target.tree === 'left' ? 27 : 28, standingKnee = target.tree === 'left' ? 26 : 25;
    const ankle = points[lifted], toe = inView(points, lifted + 4) ? points[lifted + 4] : ankle, ball = ankle.y + (toe.y - ankle.y) * BALL, knee = points[standingKnee], wide = spread(points, aspect);
    const off = Math.max(0, Math.min(ankle.y, ball) - knee.y, knee.y - Math.max(ankle.y, ball)) / wide, aside = Math.max(0, Math.abs(ankle.x - knee.x) * aspect / wide - SOLE);
    out.footToKnee = Math.hypot(off, aside);
  }
  return Object.keys(out).length ? out : null;
}

// Hints in the shape pose-evaluation.js uses: [code, joint, measured, target, error, enter, exit, message].
/** #1748: the hips' width in the picture over the trunk's length at least this: she faces the phone. */
export const FRONT_KNEE_MIN_HIPS = .2;
export function facesPhone(points, aspect = 1) {
  const trunk = Math.hypot(((points[11].x + points[12].x) - (points[23].x + points[24].x)) / 2 * aspect, ((points[11].y + points[12].y) - (points[23].y + points[24].y)) / 2);
  return trunk > 1e-6 && Math.abs(points[23].x - points[24].x) * aspect / trunk >= FRONT_KNEE_MIN_HIPS;
}

export function bodyChecks(target, metrics) {
  if (!metrics) return [];
  const out = [];
  const known = (value) => Number.isFinite(value);
  if (target.fold !== null && known(metrics.fold)) out.push(['fold-more', 'hips', metrics.fold, target.foldLeast ?? target.fold, foldShort(target, metrics), FOLD_ROOM, 18, '從髖部再往前彎一些，背保持長，膝蓋可以微彎。']);
  if (target.knee !== null && known(metrics.knee)) {
    const knee = metrics.knee;
    out.push(['squat-deeper', 'knees', knee, target.knee, Math.max(0, knee - target.knee), 35, 25, '再往下蹲一些，臀部往後坐，膝蓋朝腳尖。']);
  }
  if (target.frontKnee && known(metrics[`${target.frontKnee.side}Knee`])) {
    const side = target.frontKnee.side, knee = metrics[`${side}Knee`];
    out.push([`${side}-knee-bend`, `${side}Knee`, knee, target.frontKnee.angle, Math.max(0, knee - target.frontKnee.angle), 30, 22, target.frontKnee.squat ? `${side === 'left' ? '左' : '右'}腳膝蓋再彎一些，膝蓋在腳踝上方。` : `前面的${side === 'left' ? '左' : '右'}腳膝蓋再彎一些，膝蓋在腳踝上方。`]);
  }
  // The pose review (2026-12-21): what can hurt is said first, whatever else is off. Only when it is so: a knee over its foot
  // is no part of being like the coach (it would raise the score of somebody standing still).
  if (known(metrics.kneesIn) && metrics.kneesIn * 100 >= KNEES_IN * .6) out.push(['knees-in', 'knees', metrics.kneesIn * 100, 0, metrics.kneesIn * 100, KNEES_IN, KNEES_IN * .6, '膝蓋往外推，對齊腳尖方向，不要內扣。']);
  const kneeIn = target.frontKnee?.wide ? FRONT_KNEE_IN_WIDE : FRONT_KNEE_IN;
  if (target.frontKnee && known(metrics.frontKneeIn) && metrics.frontKneeIn * 100 >= kneeIn * .6) out.push(['front-knee-in', `${target.frontKnee.side}Knee`, metrics.frontKneeIn * 100, 0, metrics.frontKneeIn * 100, kneeIn, kneeIn * .6, '前膝對齊第二腳趾，不要往內倒。']);
  if (target.tree && known(metrics.footToKnee) && metrics.footToKnee < KNEE_ZONE) out.push(['tree-foot-knee', target.tree === 'left' ? 'rightKnee' : 'leftKnee', metrics.footToKnee * 100, 100, Math.max(0, KNEE_ZONE - metrics.footToKnee) * 100, 1, 0, '腳掌放在大腿內側或小腿，避開膝蓋。']);
  if (target.twist !== null && known(metrics.twist)) {
    const toward = Math.sign(target.twist), side = toward > 0 ? '左' : '右';
    out.push(['twist-direction', 'shoulders', metrics.twist, target.twist, Math.max(0, Math.abs(target.twist) - metrics.twist * toward), 30, 22, `從胸口往你的${side}邊轉，骨盆保持朝前。`]);
  }
  return out;
}

// What can hurt comes first (the pose review, 2026-12-21): the one warning that holds now, as the joint to fix (pose-compare.js shows it in
// place of the joint most off). One that holds already (holding: its key) goes only under its lower limit, so at the edge it does not come and go. b is the MediaPipe joint the ring goes round; both: it is about the other knee too.
const WARNINGS = { 'knees-in': '膝蓋', 'front-knee-in': '前膝', 'tree-foot-knee': '站立腳的膝蓋' }, RING = { knees: 25, leftKnee: 25, rightKnee: 26 };
export function warningOf(target, metrics, holding = null) {
  const check = bodyChecks(target, metrics).find(([code, , , , error, enter, exit]) => WARNINGS[code] && error >= (code === holding ? exit : enter));
  return check ? { key: check[0], name: WARNINGS[check[0]], b: RING[check[1]], both: check[1] === 'knees', cue: check[7].replace(/。$/, ''), error: check[4] } : null;
}
