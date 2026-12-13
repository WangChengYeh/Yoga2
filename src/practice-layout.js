// Fixed framing uses Luna's fully raised hand-to-foot envelope: 2.0752 m (her shoulders rise with the arms, issue 426).
// Aim for 87% viewport height; preserve complete arm spans on narrow screens.
// The animation phase never changes the zoom.
export const RAISED_COACH_HEIGHT=2.0752201329699647;
export const COACH_HEIGHT_FRACTION=.87;
export function practiceLayout({aspect,fov=35}) {
  if(!Number.isFinite(aspect)||aspect<=0)throw new Error('Invalid viewport aspect');
  const width=2.3,frameHeight=RAISED_COACH_HEIGHT/COACH_HEIGHT_FRACTION;
  const tangent=Math.tan(fov*Math.PI/360),depth=.157064;
  return {coachX:0,width,frameHeight,targetY:.02+RAISED_COACH_HEIGHT/2,
    distance:depth+Math.max(frameHeight/(2*tangent),width/(2*tangent*aspect))};
}
