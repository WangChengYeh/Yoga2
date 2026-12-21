// Her weight and what of her can rest on the floor (地心引力 #1496, 身體模擬器 #1498). One table, one owner: the rig keeps her
// weight over what touches the floor with it (rig.js settle), the gravity check checks every pose with it
// (tests/helpers/gravity.js), and the body simulator shares her weight among the parts on the floor with it (simulator.js).
// Shares of body mass at the middle of each part, [from joint, to joint (null: at the joint), share]; roughly de Leva 1996.
export const BODY_MASS = Object.freeze([['Head', null, .08], ['Spine2', 'Neck', .16], ['Spine', 'Spine2', .14], ['Hips', 'Spine', .14],
  ...['Left', 'Right'].flatMap((s) => [[`${s}UpLeg`, `${s}Leg`, .1], [`${s}Leg`, `${s}Foot`, .045], [`${s}Foot`, `${s}ToeBase`, .015],
    [`${s}Arm`, `${s}ForeArm`, .028], [`${s}ForeArm`, `${s}Hand`, .016], [`${s}Hand`, `${s}HandMiddle1`, .006]])].map(Object.freeze));
// What can bear weight, and how far the flesh under its joint reaches down (m). A part within TOUCH of the floor rests on it;
// her weight may lie EDGE beyond them, seen from above (the size of a hand or foot).
export const CONTACT = Object.freeze({ LeftHand: .025, RightHand: .025, LeftHandMiddle1: .015, RightHandMiddle1: .015, LeftLeg: .05, RightLeg: .05,
  LeftFoot: .06, RightFoot: .06, LeftToeBase: .02, RightToeBase: .02, Hips: .1, Spine2: .11, Head: .1 });
export const TOUCH = .045, EDGE = .06;

// The trunk and head rest on their own skin (#1648: in 嬰兒式 the forehead went 6 cm into the mat, in 眼鏡蛇式 the chest 5 cm;
// the whole-app check red since v0.19.76). A fixed flesh under the joint holds only lying one way: the head bone sits at the
// skull's base, and tipped forward the crown reaches 22 cm past it. So the rig keeps, at rest, each of these bones' outermost
// skin points (each way and between) as SKIN_MARK children of it, and every user of CONTACT takes the lowest of them; a model
// without them (no skin) keeps the flesh in CONTACT.
export const SKIN = Object.freeze(['Hips', 'Spine2', 'Head']), SKIN_MARK = 'floor-skin';
/** A bone's lowest skin point in the world, [x, y, z], or null when it carries none. */
export function skinLow(bone) {
  const marks = (bone?.children || []).filter((c) => c.name === SKIN_MARK); if (!marks.length) return null;
  bone.updateWorldMatrix?.(true, false); const m = bone.matrixWorld.elements; let best = null;
  for (const { position: { x, y, z } } of marks) {
    const w = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    if (!best || w[1] < best[1]) best = w;
  }
  return best;
}
/** Where one CONTACT part rests and how high above the floor: pos(name) → [x, y, z]; skin(name) → its lowest skin point or null. */
export function restOf(name, flesh, pos, skin, floor) {
  const s = SKIN.includes(name) ? skin?.(name) : null; if (s) return { p: s, h: s[1] - floor };
  const p = pos(name); return { p, h: p[1] - flesh - floor };
}
