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
