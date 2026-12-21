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
