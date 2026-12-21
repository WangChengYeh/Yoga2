// When a body joint counts as seen: one rule for the 在鏡頭 number, the 像教練 score, the framing hint and the
// pose checks (#1505 「相機…數跟骨骼偵測分數要一致」, 2026-12-21: the number and the hint used two rules, and a
// joint just outside the picture counted for one and not the other). Inside the picture, the model sure of it
// (visibility .65) and of the person (presence .6, when it says).
export const usableJoint = (p) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
  && Number.isFinite(p.visibility) && p.visibility >= .65 && (p.presence === undefined || (Number.isFinite(p.presence) && p.presence >= .6));
