import { ALL_LESSONS, motionAt } from '../lesson/course.js?v=0.20.130';
import { atEdge, edgeHint, framingHint } from './framing-hint.js?v=0.20.130';
import { cutOff, inPicture, seenHidden, usableJoint } from './seen.js?v=0.20.130';
// Conservative, image-space observations only. These are prototype thresholds,
// not a clinical assessment or a verdict that a yoga pose is safe/correct.
export const REQUIRED_POINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
// Seen from the side: the head and the side nearer the phone (shoulder, elbow, wrist, hip, knee, ankle, toe).
export const SIDE_POINTS = Object.freeze({ left: [0, 11, 13, 15, 23, 25, 27, 31], right: [0, 12, 14, 16, 24, 26, 28, 32] });
export function sidePoints(points) {
  const seen = (list) => list.reduce((sum, i) => sum + (Number.isFinite(points?.[i]?.visibility) ? points[i].visibility : 0), 0);
  return seen(SIDE_POINTS.left) >= seen(SIDE_POINTS.right) ? SIDE_POINTS.left : SIDE_POINTS.right;
}
const result = (code, message, kind = 'info', valid = false) => ({ code, message, kind, valid });
export const visible = usableJoint;   // the one rule (seen.js), shared with the 在鏡頭 number
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function feedbackWindow(frame) {
  if (frame.complete) return 'complete';
  const { id } = frame.lesson, t = frame.localTime;
  const hold = (ALL_LESSONS[id]?.holds || []).find(([start, end]) => t >= start && t < end);
  return hold ? hold[2] : `${id}-transition`;
}
/** How long the hold at this moment still lasts, in seconds of the lesson (0 outside one). */
export function holdLeft(frame) {
  const t = frame.localTime, hold = !frame.complete && (ALL_LESSONS[frame.lesson.id]?.holds || []).find(([start, end]) => t >= start && t < end);
  return hold ? hold[1] - t : 0;
}
// From when on she only comes back: the last hold's end, or later where she goes into the pose once more after it (力量深蹲: 「做完」 stood over the second squat).
const backs = new Map();
function backFrom(id) {
  if (backs.has(id)) return backs.get(id);
  const { holds, duration } = ALL_LESSONS[id] || {}; if (!holds?.length) return Infinity;
  const flat = v => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : []), end = holds.at(-1)[1], pose = flat(motionAt(id, end));
  let back = end, away = false;
  for (let t = end; t < duration; t += .25) { const off = flat(motionAt(id, t)).reduce((sum, v, i) => sum + Math.abs(v - (pose[i] ?? 0)), 0); if (off > 1) away = true; else if (away && off < .3) back = t; }
  backs.set(id, back); return back;
}
/** The last hold of this movement is over: she comes back from it. */
export function heldAll(frame) { return !frame.complete && frame.localTime >= backFrom(frame.lesson.id); }
/** Is this moment in a hold, and which share of the lesson's time since `from` was (null, or no time gone by: this moment's word). */
export function holdOf(frame, from = null) {
  const to = frame.localTime, now = holdLeft(frame) > 0; if (from == null || !(to > from)) return { now, share: now ? 1 : 0 };
  const held = (ALL_LESSONS[frame.lesson.id]?.holds || []).reduce((sum, [start, end]) => sum + Math.max(0, Math.min(to, end) - Math.max(from, start)), 0);
  return { now, share: Math.min(1, held / (to - from)) };
}
export const feedbackKey = (frame, playing) => `${feedbackWindow(frame)}:${Boolean(playing)}`;
export const isFreshResult = (data, currentKey, now) => data?.context?.key === currentKey && Number.isFinite(data.capturedAt) && now >= data.capturedAt && now - data.capturedAt <= 1500;

// The body's height in the picture, below which the person is too far away. Folded or squatting she is about half as tall in
// the same place; so is one on hands and knees, filmed from where she stood.
const SMALL = .35, BENT_SMALL = .2;
// Who was large enough standing is in the hold too, without a step: in a wide stance or a lunge she is 78 % as tall, folded or squatting less than half.
const WIDE_SMALL = .26, FOLD_SMALL = .16;
// Less of the torso's length up and down than this: the phone lies on its side, or the person does.
const UPRIGHT = .15;
// bent: the pose bends forward (fold, squat): from the front the torso looks short, so only the
// width says whether the person faces the phone. turned (twist): the shoulders look narrow, so the
// hips' width is used. hidden: the joints her own pose hides (pose-body.js hiddenIn).
export function observePose(poses, frame, { playing = false, practising = playing /* the lesson runs, also where the caller has no use for the hold's own words */, aspect = 1, brightness = null, bent = false, folded = false /* bent forward: what hangs before the legs, a shirt or hair, hides them */, wide = false /* the feet far apart, or a lunge */, turned = false, hidden = null } = {}) {
  if (Number.isFinite(brightness) && brightness < 32) return result('dark', '畫面偏暗，請增加光線，暫停動作判斷。', 'setup');
  if (!poses?.length) return result('missing', '還沒看清楚你，請讓頭、雙手與雙腳完整入鏡。', 'setup');
  if (poses.length !== 1) return result('multiple', '畫面中請只留一位練習者，暫停動作判斷。', 'setup');
  const points = poses[0];
  // A floor lesson is filmed from the side (issue 1464): the far arm and leg are hidden behind the body, so
  // the head and the near side are what must be seen, she need not face the phone, and lying down her
  // length is across the picture.
  const side = Boolean(frame?.lesson?.side), required = side ? sidePoints(points) : REQUIRED_POINTS, back = new Set([...(hidden || [])].map(i => points?.[i])), visible = p => (back.has(p) ? (folded ? inPicture : seenHidden) : usableJoint)(p);
  // Which part the camera misses and where to step (framing-hint.js, report 695).
  if (!required.every((index) => visible(points?.[index]))) {
    // A joint the model places outside the picture is not seen (seen.js); the body is cut off there, so 'cropped'.
    const outside = required.some((index) => { const p = points?.[index]; return p && !visible(p) && Number.isFinite(p.visibility) && p.visibility >= .65 && (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1); });
    const hint = framingHint(folded ? points.map(p => (back.has(p) && p && cutOff(p) ? { ...p, y: 1 } : p)) : points, required, visible, side);
    // Going down into a forward bend, or up from it, her own arms hide the legs for a moment: no word about the light over 「慢慢起身」. In the hold it is said.
    if (!side && practising && !frame.complete && hint.step === 'light' && feedbackWindow(frame).endsWith('transition') && required.every(index => index >= 25 || visible(points?.[index]))) return result('transition', '目前是動作銜接，先跟著教練，停留時再觀察。');
    return { ...result(outside ? 'cropped' : 'uncertain', hint.message, 'setup'), step: hint.step, parts: hint.parts };
  }
  if (required.some((index) => atEdge(points[index]))) { const hint = edgeHint(points, required, side); return { ...result('cropped', hint.message, 'setup'), step: hint.step, parts: hint.parts }; }
  const shoulder = midpoint(points[11], points[12]), hip = midpoint(points[23], points[24]);
  const torso = hip.y - shoulder.y;
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const width = Math.abs(points[11].x - points[12].x) * ratio;
  // Bent to the side (三角式, 70°) the shoulders stand one above the other: how broad and how long she is go along the body, not the picture.
  const long = Math.hypot(torso, (shoulder.x - hip.x) * ratio);
  const facing = turned ? Math.abs(points[23].x - points[24].x) * ratio * 2 : bent ? width : Math.hypot(width, points[11].y - points[12].y);
  if (!side && (bent ? facing < .04 : long < .06 || torso < long * UPRIGHT || facing < long * .4)) return result('front', '請正面面向手機、保持手機直立，暫停動作判斷。', 'setup');
  // Their back to the phone: their left is on the picture's left. Her pose is their mirror image, so whoever bent to the right side was told to bend further to the right.
  // The face is behind the shoulders then too: a picture that is only turned round (x alone) is no back.
  const across = (l, r) => (points[l].x - points[r].x) * ratio / Math.max(1e-6, long);
  if (!side && !bent && across(23, 24) < -.12 && across(11, 12) < .1 && points[0].z > (points[11].z + points[12].z) / 2) return result('front', '你背對著手機：請轉過來，正面面向手機，暫停動作判斷。', 'setup');
  const ys = required.map((index) => points[index].y), xs = required.map((index) => points[index].x * ratio);
  // Going down to the floor or up from it she is short in the picture: nobody has to come nearer for that.
  const goingDown = side && practising && !frame.complete && feedbackWindow(frame).endsWith('transition');
  if (!goingDown && Math.max(Math.max(...ys) - Math.min(...ys), side ? (Math.max(...xs) - Math.min(...xs)) / Math.max(1, ratio) : 0) < (side ? BENT_SMALL : bent ? FOLD_SMALL : wide ? WIDE_SMALL : SMALL)) return { ...result('small', '你在畫面中有點小：往前走一步，頭到腳仍要在畫面裡。', 'setup'), step: 'forward' };
  if (!playing || frame.complete) return result('positioned', '主要關節已入鏡。按開始／繼續後，在動作停留時提供觀察。', 'info', true);
  const window = feedbackWindow(frame);
  if (window.endsWith('transition')) return result('transition', '目前是動作銜接，先跟著教練，停留時再觀察。', 'info', true);
  const handsUp = points[15].y < points[0].y - torso * .05 && points[16].y < points[0].y - torso * .05;
  // What the camera checks during a hold is in the lesson file (observe); a lesson
  // without one only checks that the person is in the frame.
  const observe = ALL_LESSONS[frame.lesson.id]?.observe;
  const seen = observe?.(window, { points, shoulder, hip, torso, ratio, width, handsUp,
    seen: (code, message) => result(code, message, 'observed', true), hint: (code, message) => result(code, message, 'hint', true) });
  return seen || result('positioned', '主要關節已入鏡。', 'info', true);
}
