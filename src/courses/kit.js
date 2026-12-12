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
  return Object.freeze({ ...fields, holds: Object.freeze(fields.holds.map(Object.freeze)),
    guidance: Object.freeze(fields.guidance.map(([time, text]) => Object.freeze([time, text]))) });
}

// Lessons from Yoga 1 (github.com/WangChengYeh/Yoga, app/src/main/assets/flows): each flow is a
// list of steps [state, seconds, pose, shown cue, spoken cue]. pose names a target in POSES (or
// [first, then] for two in one step); the coach eases to it during the step. HOLD steps are the
// holds. The shown cue is Yoga 1's text; the spoken one is short (local voice).
// Every pose names the same fields (arm depth too), so easing between two poses is a plain mix.
const arms = (arm, depth = BASE.depth, forearm = arm, forearmDepth = depth) => ({ armAngle: arm, left: { arm, forearm, depth, forearmDepth }, right: { arm, forearm, depth, forearmDepth } });
const stand = { ...BASE, ...arms(DOWN), fold: 0, twist: 0, knee: 0, shin: 0, lunge: { front: 'right', stride: 0, wide: 0 } };
export const POSES = Object.freeze({
  stand,
  tall: { ...stand, ...arms(.2, -.05) },
  'fold-half': { ...stand, fold: .9 },
  'fold-deep': { ...stand, fold: 1.55, ...arms(.05) },
  // Twists: hands in front of the chest, elbows bent, so the turn shows from the front.
  'twist-left': { ...stand, twist: .8, ...arms(.55, .9, 1.45, 2.2) },
  'twist-right': { ...stand, twist: -.8, ...arms(.55, .9, 1.45, 2.2) },
  squat: { ...stand, legSpread: .12, knee: 1.05, shin: .5, fold: .45, ...arms(.15, 2.5) },
  'warrior-1': { ...stand, ...arms(UP), lunge: { front: 'right', stride: .55, wide: 0 } },
  'warrior-2': { ...stand, ...arms(Math.PI / 2), lunge: { front: 'right', stride: .6, wide: 1 } },
});
const mix = (a, b, k) => typeof a === 'number' ? a + (b - a) * k : typeof a === 'object' && a ? Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b[key], k)])) : k < .5 ? a : b;
const LABELS = { SETUP: '準備', MOVEMENT: '進入動作', HOLD: '停留', TRANSITION: '回到站姿' };
export function flowLesson({ steps, ...fields }) {
  let at = 0;
  const timed = steps.map(([state, seconds, pose, shown, spoken]) => { const step = { state, start: at, end: at + seconds, targets: [].concat(pose).map((p) => POSES[p]), shown, spoken }; at += seconds; return step; });
  timed.forEach((step, i) => { if (step.targets.some((p) => !p)) throw new Error(`Lesson ${fields.id}: unknown pose in step ${i + 1}`); });
  const poseAt = (t) => {
    let from = stand;
    for (const step of timed) {
      const length = step.end - step.start, part = length / step.targets.length;
      for (const [n, to] of step.targets.entries()) {
        const start = step.start + n * part, quick = step.state === 'SETUP' || step.state === 'HOLD';
        if (t < start + part) return mix(from, to, ease((t - start) / (quick ? Math.min(2, part) : part)));
        from = to;
      }
    }
    return from;
  };
  const stepAt = (t) => timed.find((s) => t < s.end) || timed.at(-1);
  return lesson({
    ...fields, duration: at,
    holds: timed.flatMap((s, i) => s.state === 'HOLD' ? [[s.start, s.end, `${fields.id}-${i + 1}`]] : []),
    motion: poseAt,
    cue(t) { const s = stepAt(t); return { label: t >= at ? '回到站姿' : LABELS[s.state], cue: s.shown }; },
    guidance: timed.map((s) => [s.start, s.spoken]),
  });
}
