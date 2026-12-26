// Her weight and what of her can rest on the floor (地心引力 #1496, 身體模擬器 #1498). One table, one owner: the rig keeps her
// weight over what touches the floor with it (rig.js settle), the gravity check checks every pose with it
// (tests/helpers/gravity.js), and the body simulator shares her weight among the parts on the floor with it (simulator.js).
// [from joint, to joint (null: at the joint), share of her body, how far along its middle of mass lies]: the women's numbers of de Leva 1996
// (J Biomech 29(9), "Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters", the women's table), which add up to 1. The trunk's three parts there end at
// the breastbone's tip and the navel, where the rig has no bone: each of hers is taken half way along the nearest bones.
export const BODY_MASS = Object.freeze([['Head', null, .0668, 0], ['Spine2', 'Neck', .1545, .5], ['Spine', 'Spine2', .1465, .5], ['Hips', 'Spine', .1247, .5],
  ...['Left', 'Right'].flatMap((s) => [[`${s}UpLeg`, `${s}Leg`, .1478, .361], [`${s}Leg`, `${s}Foot`, .0481, .435], [`${s}Foot`, `${s}ToeBase`, .0129, .4],
    [`${s}Arm`, `${s}ForeArm`, .0255, .575], [`${s}ForeArm`, `${s}Hand`, .0138, .456], [`${s}Hand`, `${s}HandMiddle1`, .0056, .747]])].map(Object.freeze));
// What can bear weight, and how far the flesh under its joint reaches down (m). A part within TOUCH of the floor rests on it;
// her weight may lie EDGE beyond them, seen from above (the size of a hand or foot).
export const CONTACT = Object.freeze({ LeftHand: .025, RightHand: .025, LeftHandMiddle1: .015, RightHandMiddle1: .015, LeftLeg: .05, RightLeg: .05,
  LeftFoot: .06, RightFoot: .06, LeftToeBase: .02, RightToeBase: .02, Hips: .1, Spine2: .11, Head: .1 });
export const TOUCH = .03, EDGE = .06;

// The trunk and head rest on their own skin (#1648: in 嬰兒式 the forehead went 6 cm into the mat, in 眼鏡蛇式 the chest 5 cm;
// the whole-app check red since v0.19.76). A fixed flesh under the joint holds only lying one way: the head bone sits at the
// skull's base, and tipped forward the crown reaches 22 cm past it. So the rig keeps, at rest, each of these bones' outermost
// skin points (each way and between) as SKIN_MARK children of it, and every user of CONTACT takes the lowest of them; a model
// without them (no skin) keeps the flesh in CONTACT.
export const SKIN = Object.freeze(['Hips', 'Spine2', 'Head']);
// Her limbs too, for how high they are: a foot rests on its sole, or lying on its top, which is 4 cm thinner (the person,
// 2026-12-23: 「哪些點應該著地要檢查」, #1906). Their load stays under the joint.
export const LIMB_SKIN = Object.freeze(['Left', 'Right'].flatMap((s) => ['Leg', 'Foot', 'ToeBase', 'Hand', 'HandMiddle1'].map((n) => s + n)));
export const SKIN_MARK = 'floor-skin';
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
const HEEL_UP = .1; // m, the ankle over the toes' joint: standing flat it is 4 to 6 cm
/** Where one CONTACT part rests and how high above the floor: pos(name) → [x, y, z]; skin(name) → its lowest skin point or null. */
export function restOf(name, flesh, pos, skin, floor) {
  const s = SKIN.includes(name) ? skin?.(name) : null; if (s) return { p: s, h: s[1] - floor };
  const p = pos(name); let low = LIMB_SKIN.includes(name) ? skin?.(name) : null;
  // A paw has no fingers of its own (阿橘): its palm's skin goes on under where they would begin, and it stands on that too, not on the wrist alone.
  if (!low && name.endsWith('HandMiddle1')) low = skin?.(name.replace('Middle1', '')) || null;
  // A foot with its heel up stands on its toes: under the ball the skin bends with them and reaches no lower (弓箭步's back foot, #2060).
  if (low && name.endsWith('Foot')) { const toe = name.replace('Foot', 'ToeBase'), under = skin(toe); if (under && under[1] > low[1] && p[1] - pos(toe)[1] > HEEL_UP) low = under; }
  return { p, h: (low ? low[1] : p[1] - flesh) - floor };
}
/** The floor's height under her as she stands: her soles' lowest skin (a model without it: the flesh under her toes' joints). pos.skin as restOf's skin. */
export function standFloor(pos, skin = pos.skin) {
  return Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => skin?.(n)?.[1] ?? (n.endsWith('Base') ? pos(n)[1] - CONTACT[n] : Infinity)));
}
