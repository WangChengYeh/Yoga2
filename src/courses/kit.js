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
// The words an AI-written cue may use for each kind of movement (ai-guidance.js).
export const ACTIONS = Object.freeze({ raise: /上舉|舉高|抬高|舉起/, lower: /放下|收手|收回|放回/, side: /側彎|側伸|側身|彎身/, center: /回正|回到中間|回到站姿/, open: /展臂|打開|開胸|展開/ });
// Common bans: a raising cue must not say lower or bend; a lowering cue must not say raise.
export const NO_LOWER = /放下|收回|側彎/, NO_RAISE = /上舉|舉高|抬高/;

// Freezes a lesson and checks it has what the app needs.
export function lesson(fields) {
  for (const key of ['id', 'name', 'english', 'duration', 'description', 'holds', 'motion', 'cue', 'tip', 'guidance'])
    if (fields[key] === undefined) throw new Error(`Lesson ${fields.id || '?'} has no ${key}`);
  if (!fields.guidance.length || fields.guidance[0][0] !== 0) throw new Error(`Lesson ${fields.id}: the first spoken cue must be at 0 s`);
  return Object.freeze({ ...fields, holds: Object.freeze(fields.holds.map(Object.freeze)),
    guidance: Object.freeze(fields.guidance.map(([time, text, check]) => Object.freeze([time, text, Object.freeze({ allow: [], ...check })]))) });
}
