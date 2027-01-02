import { mixAdjust } from '../coach/lesson/adjust.js?v=0.21.42';
import { speechMs } from '../devices/sound-out/speaker.js?v=0.21.42';
// Shared pieces for lesson files: easing, arm angles and the standing base pose.
// armAngle/left/right: arm angle from hanging down, in the body's frontal plane
// (radians); forearm: the same for the forearm (equal = straight elbow).
// lean: side bend; depth: arms forward (+) or back (-); legSpread: each leg out to the side.
export const ease = (v) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, v)))) / 2;
export const DOWN = .12, UP = Math.PI - .24;
// Up, stay, down: 0 → 1 over [0, up], 1 until stay, back to 0 by down.
export const rise = (t, up, stay, down) => t < up ? ease(t / up) : t < stay ? 1 : 1 - ease((t - stay) / (down - stay));
export const symmetric = (arm, forearm = arm) => ({ left: { arm, forearm }, right: { arm, forearm } });
export const BASE = Object.freeze({ lean: 0, depth: .06, legSpread: 0 });
// Freezes a lesson and checks it has what the app needs.
export function lesson(fields) {
  for (const key of ['id', 'name', 'english', 'duration', 'description', 'holds', 'motion', 'cue', 'tip', 'guidance'])
    if (fields[key] === undefined) throw new Error(`Lesson ${fields.id || '?'} has no ${key}`);
  if (!fields.guidance.length || fields.guidance[0][0] !== 0) throw new Error(`Lesson ${fields.id}: the first spoken cue must be at 0 s`);
  // checkAt: when the coach is measured against the lesson's checks (src/pose-measure.js); by
  // default the middle of every hold.
  const checkAt = fields.checkAt ?? fields.holds.map(([start, end]) => (start + end) / 2);
  return Object.freeze({ ...fields, checkAt: Object.freeze(checkAt), references: Object.freeze((fields.references || []).map(Object.freeze)),
    checks: Object.freeze((fields.checks || []).map(Object.freeze)), holds: Object.freeze(fields.holds.map(Object.freeze)),
    guidance: Object.freeze(fields.guidance.map(([time, text]) => Object.freeze([time, text]))) });
}

// Lessons written as text (course packs, pack.js): a list of steps [state, seconds, pose, shown
// cue, spoken cue]. pose is a name in POSES or a pose object (or [first, then] for two in one
// step); the coach eases to it during the step. HOLD steps are the holds.
// Every pose names the same fields (arm depth too), so easing between two poses is a plain mix.
export const arms = (arm, depth = BASE.depth, forearm = arm, forearmDepth = depth) => ({ armAngle: arm, left: { arm, forearm, depth, forearmDepth }, right: { arm, forearm, depth, forearmDepth } });
// floor (issue 1464, filmed from the side): on 0 → 1 and her parts' angles in her side plane, degrees from forward
// toward up (rig.js floorPose). Standing in those angles, so easing from standing to a floor pose goes down, not round.
export const FLOOR_STAND = Object.freeze({ on: 0, trunk: 90, arch: 0, head: 90, thigh: -90, knees: 0, shin: -90, foot: 0, arm: -90, forearm: -90, hand: -90 });
// tilt: a side hinge at the hips (三角式); tree {left, right}: 0 → 1 lifts that foot to the other thigh (樹式) (issue 1464).
export const stand = { ...BASE, ...arms(DOWN), fold: 0, twist: 0, knee: 0, shin: 0, tilt: 0, palm: 0, chest: 0, behind: { left: 0, right: 0 }, tree: { left: 0, right: 0 }, raise: { left: { thigh: 0, knee: 0 }, right: { thigh: 0, knee: 0 } }, feet: { left: 0, right: 0 }, sideSquat: { left: 0, right: 0, toes: 0 }, floor: FLOOR_STAND, lunge: { front: 'right', stride: 0, wide: 0, back: 0 } };
// Named poses any pack can use; a pack names its own in "poses" (pack.js).
export const POSES = Object.freeze({ stand });
const mix = (a, b, k) => typeof a === 'number' ? a + (b - a) * k : typeof a === 'object' && a ? Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b[key], k)])) : k < .5 ? a : b;
// 地心引力 (the person, 2026-12-21: 「有些都漂浮半空中！」, #1496): between standing and the floor a body does not swing
// down stiff. Going down she crouches, weight over her feet, hands toward the floor (FLOOR_BEND), then her hands and knees
// come down; getting up is the same way back. Blending the angles straight across had her hang in the air on her toes, or tip onto her head.
const ALL_FOURS = { on: 1, trunk: 8, arch: 0, head: 0, thigh: -90, knees: 0, shin: -180, foot: -180, arm: -90, forearm: -90, hand: 0 };
export const FLOOR_BEND = Object.freeze({ ...ALL_FOURS, thigh: 0, shin: -104, foot: 0 });
// On her hands, the feet slide back and the knees come down; her hips stay as high as they are, so nothing swings.
const DOWN_PATH = [[0, -104, 0], [-8, -122, -5], [-30, -150, -40], [-59, -172, -110], [-90, -180, -180]].map(([thigh, shin, foot]) => Object.freeze({ ...ALL_FOURS, thigh, shin, foot }));
// A lunge to the other side goes through her feet together: the front foot does not change places in one frame.
const lunges = (a, b, k) => {
  const same = a.front === b.front && a.wide === b.wide, none = (l, like) => ({ ...like, stride: 0, back: 0 });
  if (same) return mix(a, b, k); if (!b.stride) return mix(a, none(b, a), k); if (!a.stride) return mix(none(a, b), b, k);
  return k < .5 ? mix(a, none(b, a), k * 2) : mix(none(a, b), b, k * 2 - 1);
};
const between = (from, to, k) => { const { adjust: a, ...one } = from, { adjust: b, ...two } = to, now = through(one, two, k), adjust = mixAdjust(a, b, k); return { ...now, ...(one.lunge && two.lunge ? { lunge: lunges(one.lunge, two.lunge, k) } : {}), ...(adjust ? { adjust } : {}) }; };
const through = (from, to, k) => {
  if ((from.floor?.on > 0) === (to.floor?.on > 0)) return mix(from, to, k);
  if (from.floor?.on > 0) return through(to, from, 1 - k); // getting up is the same way back
  // Down to her hands, then her knees, then into the pose: what part of the time each takes.
  const HANDS = .42, KNEES = .84, n = DOWN_PATH.length - 1; let a, b, part;
  if (k < HANDS) [a, b, part] = [from, { ...from, floor: FLOOR_BEND }, k / HANDS];
  else if (k >= KNEES) [a, b, part] = [{ ...to, floor: ALL_FOURS }, to, (k - KNEES) / (1 - KNEES)];
  else { const at = (k - HANDS) / (KNEES - HANDS), i = Math.min(n - 1, Math.floor(at * n)); return { ...mix(from, to, at), floor: { ...mix(DOWN_PATH[i], DOWN_PATH[i + 1], at * n - i), plant: 1 } }; } // plant: on her hands, each foot finds the floor (rig.js)
  return mix(a, b, part);
};
const LABELS = { SETUP: '準備', MOVEMENT: '進入動作', HOLD: '停留', TRANSITION: '回到站姿' };
export function flowLesson({ steps, ...fields }) {
  let at = 0;
  // 「動作跟說話要一致」「語音一句多長應該事先就知道，就應該講完」(the person, 2026-12-21): a step's words are said as it
  // starts, and the step lasts at least as long as they take (speechMs, the speaker's own estimate, to the half second
  // above), so the coach's move and her words go together and no line is cut by the next.
  const timed = steps.map(([state, given, pose, shown, spoken]) => { const seconds = Math.max(given, spoken ? Math.ceil(speechMs(spoken) / 500) / 2 : 0); const step = { state, start: at, end: at + seconds, targets: [].concat(pose).map((p) => typeof p === 'string' ? POSES[p] : p), shown, spoken }; at += seconds; return step; });
  timed.forEach((step, i) => { if (step.targets.some((p) => !p)) throw new Error(`Lesson ${fields.id}: unknown pose in step ${i + 1}`); });
  // How long she takes into a pose she is only getting ready in or already holds: 2 s, and 4 between standing and the mat (in 2 her head came down at 3 m/s, and whoever copies her drops).
  const settles = (from, to) => (Boolean(from.floor?.on > 0) === Boolean(to.floor?.on > 0) ? 2 : 4);
  const poseAt = (t) => {
    let from = stand;
    for (const step of timed) {
      const length = step.end - step.start, part = length / step.targets.length;
      for (const [n, to] of step.targets.entries()) {
        const start = step.start + n * part, quick = step.state === 'SETUP' || step.state === 'HOLD';
        if (t < start + part) return between(from, to, ease((t - start) / (quick ? Math.min(settles(from, to), part) : part)));
        from = to;
      }
    }
    return from;
  };
  const stepAt = (t) => timed.find((s) => t < s.end) || timed.at(-1);
  // Checks are measured in the middle of each hold that is not plain standing.
  const checkAt = timed.filter((s) => s.state === 'HOLD' && !s.targets.every((p) => p === stand)).map((s) => (s.start + s.end) / 2);
  // side: a floor lesson (issue 1464): the phone is at the person's side, and the camera checks and the
  // comparison look at her from the side (pose-rules.js, pose-compare.js).
  const side = timed.some((s) => s.targets.some((p) => p.floor?.on > 0));
  return lesson({
    ...fields, duration: at, checkAt, side,
    holds: timed.flatMap((s, i) => s.state === 'HOLD' ? [[s.start, s.end, `${fields.id}-${i + 1}`]] : []),
    motion: poseAt, stepsAt: Object.freeze(timed.map((s) => Object.freeze([s.start, s.end, s.targets.length]))) /* when each written step is on, and how many poses it has */,
    cue(t) { const s = stepAt(t); return { label: t >= at ? '回到站姿' : LABELS[s.state], cue: s.shown }; },
    guidance: timed.map((s) => [s.start, s.spoken]),
  });
}
