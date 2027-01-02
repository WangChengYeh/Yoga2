// The arms' poses of her dances (docs/DANCE.md). [out, up, forward] from her chest: out is away from her middle, for either arm, so one pose does
// for both. u the upper arm's way, f the forearm's, p the palm's; or at: where the wrist is, in arm lengths from between the shoulders (forward: from
// the front of her chest), pole: where the elbow goes; from 'hip' or 'head': from there. d: the way of the fingers where they do not go on along the forearm.
// The moves are of a general kind (jazz, disco, cha-cha, cheer motions, an umpire's signs), nobody's routine.
const pose = o => Object.freeze(o), straight = (way, p, hand = 'flat') => pose({ u: way, f: way, p, hand });
const FRONT = [0, 0, 1], DOWN = [0, -1, 0], UP = [0, 1, 0], IN = [-1, 0, 0];
export const ARMS = Object.freeze({
  rest: pose({ u: [.12, -1, 0], f: [.1, -1, .14], p: IN }),
  soft: pose({ u: [.3, -1, .05], f: [.32, -.72, .62], p: IN }),
  // Straight arms, as cheer motions are named.
  highV: straight([.66, .75, .14], FRONT), lowV: straight([.66, -.75, .2], DOWN), t: straight([1, .03, .12], DOWN), up: straight([.1, 1, .1], IN), front: straight([.12, .02, 1], DOWN),
  highVFist: straight([.66, .75, .14], FRONT, 'fist'), lowVFist: straight([.66, -.75, .2], DOWN, 'fist'), tFist: straight([1, .03, .12], DOWN, 'fist'), upFist: straight([.12, 1, .1], IN, 'fist'), punch: straight([-.04, .06, 1], DOWN, 'fist'),
  highVPom: straight([.66, .75, .14], FRONT, 'pom'), highVPom2: straight([.5, .86, .22], FRONT, 'pom'), lowVPom: straight([.66, -.75, .2], DOWN, 'pom'), tPom: straight([1, .03, .12], DOWN, 'pom'),
  jazzV: straight([.72, .68, .16], FRONT, 'jazz'), jazzLow: straight([.8, -.5, .3], FRONT, 'jazz'), wide: straight([.93, -.3, .22], FRONT, 'flat'),
  // Bent.
  halfT: pose({ u: [1, 0, .1], f: [-.96, 0, .3], p: DOWN, hand: 'fist' }),
  dagger: pose({ u: [.18, -.98, -.1], f: [-.04, .9, .45], p: IN, hand: 'fist' }),
  daggerPom: pose({ u: [.18, -.98, -.1], f: [-.04, .85, .52], p: IN, hand: 'pom' }),
  cactus: pose({ u: [1, 0, .1], f: [.1, 1, .12], p: FRONT, hand: 'flat' }),
  hook: pose({ u: [1, 0, .1], f: [.08, -1, .16], p: [0, 0, -1], hand: 'flat' }),
  shelf: pose({ u: [.55, -.15, .82], f: [-.98, 0, .2], p: DOWN, hand: 'flat' }),
  // Swinging and snapping (輕快舞).
  snapOut: pose({ u: [.62, -.62, .4], f: [.62, .6, .5], p: IN, hand: 'thumb' }),
  snapIn: pose({ u: [.1, -.8, .55], f: [-.72, .32, .6], p: IN, hand: 'thumb' }),
  swingUp: pose({ u: [.2, -.35, .92], f: [.05, .55, .83], p: IN, hand: 'loose' }),
  swingBack: pose({ u: [.22, -.88, -.42], f: [.18, -.93, .1], p: IN, hand: 'loose' }),
  pointUp: straight([.68, .72, .2], FRONT, 'point'), pointDown: pose({ u: [-.05, -.85, .5], f: [-.45, -.72, .52], p: DOWN, hand: 'point' }), pointSide: straight([.98, .12, .2], DOWN, 'point'), pointAhead: straight([.1, .08, 1], DOWN, 'point'),
  // On her, by each coach's own size.
  hip: pose({ from: 'hip', at: [.065, .17, -.02], pole: [1, .1, -.6], p: IN, d: [-.12, -.5, .85], hand: 'flat' }),
  clap: pose({ at: [0, -.12, .34], pole: [.8, -.65, 0], p: IN, d: [-.06, .72, .7], hand: 'flat' }),
  clapOpen: pose({ at: [.34, -.1, .3], pole: [.8, -.65, -.1], p: IN, d: [.1, .72, .7], hand: 'flat' }),
  clapHigh: pose({ at: [0, .78, .02], pole: [1, .2, .1], p: IN, d: [-.05, 1, .05], hand: 'flat' }),
  clapHighOpen: pose({ at: [.42, .72, .05], pole: [1, .1, .1], p: IN, d: [.1, 1, .05], hand: 'flat' }),
  cross: pose({ at: [-.2, -.1, .12], pole: [.75, -.65, .1], p: [-.3, 0, -1], hand: 'fist' }), crossOver: pose({ at: [-.2, -.02, .2], pole: [.75, -.65, .1], p: [-.3, 0, -1], hand: 'fist' }),
  folded: pose({ at: [-.24, -.3, .06], pole: [1, -.55, .2], p: [-.2, 0, -1], d: [-1, .1, .05], hand: 'loose' }), foldedOver: pose({ at: [-.24, -.22, .14], pole: [1, -.55, .2], p: [-.2, -.2, -1], d: [-1, .1, .05], hand: 'loose' }),
  // The arm goes round overhead, or opens like a ballroom dancer's.
  crown: pose({ u: [.64, .78, .18], f: [-.26, .95, .18], p: [-.3, -1, 0], hand: 'loose' }),
  open: pose({ u: [.88, -.2, .3], f: [.94, .1, .28], p: [-.2, -1, .2], hand: 'loose' }),
  hold: pose({ u: [.55, -.72, .3], f: [.12, .12, 1], p: IN, hand: 'loose' }), holdIn: pose({ u: [.5, -.8, .1], f: [-.42, .1, .9], p: IN, hand: 'loose' }), holdOut: pose({ u: [.7, -.62, .25], f: [.6, .1, .8], p: IN, hand: 'loose' }),
  // The arm's wave, joint by joint, and waacking's whip.
  elbowUp: pose({ u: [.95, .3, .1], f: [.78, -.6, .15], p: DOWN, d: [.6, -.78, .1], hand: 'loose' }), elbowLow: pose({ u: [.93, -.38, .1], f: [.86, .5, .15], p: DOWN, d: [.7, .7, .1], hand: 'loose' }), wristUp: pose({ u: [1, .06, .1], f: [.98, .2, .12], p: DOWN, d: [.75, -.66, .1], hand: 'flat' }),
  behindHead: pose({ u: [.72, .68, -.02], f: [-.5, .1, -.62], p: [-.2, -.4, 1], hand: 'loose' }), overIn: pose({ u: [.55, .82, .2], f: [-.8, .4, .3], p: DOWN, hand: 'loose' }),
  overOut: pose({ u: [.86, .5, .06], f: [.3, .95, .04], p: [-.6, 0, .8], hand: 'loose' }),
  whip: pose({ u: [.92, .1, .3], f: [.97, -.12, .2], p: DOWN, hand: 'flat' }), wrap: pose({ u: [.35, -.62, .7], f: [-.88, .1, .45], p: [-.2, 0, -1], hand: 'flat' }),
  // Up in the air from low to high, swaying (揮手臂).
  leanIn: straight([-.22, .96, .18], FRONT), leanOut: straight([.56, .82, .16], FRONT),
  // Baseball.
  batReady: pose({ at: [.16, .1, .1], pole: [1, -.2, -.3], p: IN, d: [.1, .95, -.2], hand: 'fist' }), batReadyIn: pose({ at: [-.36, .02, .14], pole: [.2, -.9, .3], p: IN, d: [0, .9, .2], hand: 'fist' }),
  batHit: pose({ at: [.1, -.12, .62], pole: [.5, -.8, 0], p: DOWN, hand: 'fist' }), batHitIn: pose({ at: [-.06, -.14, .6], pole: [.5, -.8, 0], p: DOWN, hand: 'fist' }),
  batThrough: pose({ at: [.24, .12, .24], pole: [1, -.5, -.1], p: IN, d: [-.1, .7, -.6], hand: 'fist' }), batThroughIn: pose({ at: [-.27, .02, .26], pole: [.35, -.8, .6], p: IN, d: [-.3, .8, -.2], hand: 'fist' }),
  brow: pose({ from: 'head', at: [.1, .2, .3], pole: [1, -.35, .1], p: DOWN, d: [-.9, .1, .25], hand: 'flat' }),
  thumbBack: pose({ u: [.55, -.55, .25], f: [.35, .92, -.12], p: IN, hand: 'thumb' }), thumbOut: pose({ u: [.7, -.5, .3], f: [.72, .66, .05], p: IN, hand: 'thumb' }), fistFront: pose({ u: [.28, -.9, .15], f: [.05, .35, .94], p: IN, hand: 'fist' }),
  shrug: pose({ u: [.38, -.92, .12], f: [.82, .3, .52], p: UP, hand: 'flat' }), palmsUp: pose({ u: [.5, -.8, .2], f: [.88, .12, .5], p: UP, hand: 'flat' }),
  safe: straight([.9, -.36, .34], DOWN), safeIn: pose({ u: [.2, -.62, .7], f: [-.8, -.12, .58], p: DOWN, hand: 'flat' }),
  bow: pose({ u: [.85, .02, -.28], f: [-.6, .02, .8], p: DOWN, hand: 'fist' }),
  pumpUp: pose({ u: [.42, .15, .88], f: [.05, .98, .1], p: IN, hand: 'fist' }), runFront: pose({ u: [.16, -.72, .66], f: [-.12, .55, .82], p: IN, hand: 'fist' }), runBack: pose({ u: [.26, -.72, -.62], f: [.05, -.35, .93], p: IN, hand: 'fist' }),
  // The arms rolling round each other before her: a quarter turn a pose.
  roll0: pose({ at: [-.12, .02, .16], pole: [1, -.45, .1], p: DOWN, d: [-1, 0, 0], hand: 'fist' }), roll1: pose({ at: [-.12, -.08, .3], pole: [1, -.45, .1], p: DOWN, d: [-1, 0, 0], hand: 'fist' }), roll2: pose({ at: [-.12, -.2, .18], pole: [1, -.45, .1], p: DOWN, d: [-1, 0, 0], hand: 'fist' }), roll3: pose({ at: [-.12, -.1, .06], pole: [1, -.45, .1], p: DOWN, d: [-1, 0, 0], hand: 'fist' }),
  flex: pose({ u: [.96, .22, .14], f: [-.42, .9, .06], p: [-1, 0, 0], hand: 'fist' }),
  low: pose({ u: [.3, -.86, .42], f: [.1, -.8, .6], p: DOWN, hand: 'pom' }),
  // 阿橘's: two paws before the chest, by the cheeks, swatting, a penguin's.
  swat: pose({ u: [.12, .02, 1], f: [-.12, -.3, 1], p: DOWN, hand: 'flat' }), penguin: pose({ u: [.42, -.95, -.05], f: [.55, -.85, .05], p: DOWN, d: [1, .15, 0], hand: 'flat' }),
  paws: pose({ at: [.1, -.02, .3], pole: [.9, -.6, 0], p: DOWN, d: [0, -.55, .84], hand: 'loose' }), pawsUp: pose({ at: [.12, .12, .34], pole: [.9, -.5, 0], p: FRONT, d: [0, .9, .4], hand: 'loose' }),
  // 天后勁舞 (diva): sharp vogue face-frames, runway side blades, cross-chest cuts, diagonal reach.
  vogueHi: pose({ u: [.54, .76, .34], f: [-.22, .92, .32], p: FRONT, hand: 'jazz' }),
  vogueFrame: pose({ from: 'head', at: [.24, .12, .28], pole: [1, -.15, .22], p: FRONT, d: [-.45, .85, .2], hand: 'flat' }),
  vogueCut: straight([.96, .08, .26], DOWN, 'flat'),
  divaCross: pose({ at: [-.16, -.08, .26], pole: [.85, -.4, .15], p: IN, hand: 'jazz' }),
  divaFan: pose({ u: [.88, -.32, .34], f: [.92, -.1, .36], p: FRONT, hand: 'jazz' }),
  divaReach: straight([.42, .86, .28], FRONT, 'point'),
  // 甜心舞 (sweet): overhead half-circle halo, cute cheek pose, playful upward finger bounce, wide pop sway.
  haloUp: pose({ u: [.48, .86, .18], f: [-.36, .92, .16], p: DOWN, hand: 'loose' }),
  haloSide: pose({ u: [.78, -.42, .36], f: [.84, .15, .48], p: FRONT, hand: 'jazz' }),
  cheekPose: pose({ from: 'head', at: [.23, .01, .28], pole: [.95, -.45, .18], p: IN, d: [-.1, .92, .35], hand: 'flat' }),
  fingerUp: pose({ u: [.44, -.45, .74], f: [.05, .94, .32], p: FRONT, hand: 'point' }),
  fingerAlt: pose({ u: [.28, -.68, .66], f: [-.35, .72, .58], p: FRONT, hand: 'point' }),
  sweetLow: pose({ u: [.76, -.58, .24], f: [.82, -.45, .34], p: FRONT, hand: 'jazz' }),
  sweetDiag: pose({ u: [.68, .52, .5], f: [.46, .84, .28], p: FRONT, hand: 'flat' }),
  // 韓系花漾舞 (kpop): chest cup & bloom wings, high diagonal point, shoulder tap, crown sweep, power drop.
  bloomCup: pose({ at: [.07, -.08, .38], pole: [.85, -.55, .1], p: UP, d: [-.1, .45, .88], hand: 'jazz' }),
  bloomOpen: pose({ u: [.96, -.16, .2], f: [.86, .46, .22], p: FRONT, hand: 'jazz' }),
  diagPoint: straight([.54, .82, .14], FRONT, 'point'),
  shoulderTap: pose({ at: [.18, .08, .22], pole: [.95, -.3, .1], p: IN, d: [-.45, .72, .52], hand: 'point' }),
  petalHi: pose({ u: [.86, .46, .18], f: [.76, .62, .18], p: FRONT, hand: 'loose' }),
  petalLow: pose({ u: [.72, -.58, .36], f: [.78, -.42, .45], p: FRONT, hand: 'loose' }),
  kpopCrown: pose({ u: [.58, .76, .26], f: [-.42, .72, .52], p: FRONT, hand: 'loose' }),
  dropHands: pose({ u: [.28, -.84, .46], f: [-.1, -.88, .46], p: DOWN, hand: 'flat' }),
  // 酷帥街舞 (hiphop): 90-degree geometric arm tutting, swagger low elbows, chest box locks, power fist drop.
  tutBar: pose({ u: [.36, -.05, .92], f: [-.96, -.06, .26], p: DOWN, hand: 'flat' }),
  tutHigh: pose({ u: [.64, .56, .52], f: [-.94, -.08, .32], p: DOWN, hand: 'flat' }),
  tutBox: pose({ u: [.46, .12, .88], f: [-.46, .88, .12], p: IN, hand: 'flat' }),
  swagLow: pose({ u: [.76, -.52, .32], f: [.12, -.94, .3], p: IN, hand: 'fist' }),
  swagDrop: pose({ u: [.62, -.36, .7], f: [-.22, .12, .96], p: DOWN, hand: 'fist' }),
  swagUp: pose({ u: [.56, .82, .14], f: [.1, .94, .32], p: FRONT, hand: 'fist' }),
  // 復古放克舞 (waack): retro disco-funk starbursts, sharp diagonal slashes, flared funk wings, overhead whips.
  discoUp: straight([.52, .84, .18], FRONT, 'point'),
  discoDown: pose({ u: [.12, -.86, .48], f: [-.54, -.72, .42], p: DOWN, hand: 'point' }),
  waackStar: pose({ u: [.26, .95, .12], f: [-.24, .92, .18], p: FRONT, hand: 'jazz' }),
  waackSlash: pose({ u: [.94, .28, .06], f: [.88, .46, .12], p: FRONT, hand: 'point' }),
  funkWing: pose({ u: [.84, .48, .18], f: [.14, .96, .16], p: FRONT, hand: 'jazz' }),
  funkCock: pose({ u: [.18, -.58, .78], f: [.66, .66, .34], p: UP, hand: 'jazz' }),
  // 拉丁天后舞 (latin): lush Bossa-Latin wide sway, flamenco-pop overhead arch, ribbon frame, sultry scoop.
  latinOpen: pose({ u: [.96, -.06, .18], f: [.94, .22, .22], p: [0, .7, .7], hand: 'loose' }),
  latinReach: pose({ u: [.88, .22, .42], f: [.56, .58, .58], p: FRONT, hand: 'loose' }),
  latinArch: pose({ u: [.46, .66, .56], f: [-.54, .68, .48], p: FRONT, hand: 'loose' }),
  latinRibbon: pose({ u: [.26, .92, .24], f: [-.36, .88, .22], p: FRONT, hand: 'loose' }),
  latinScoop: pose({ u: [.24, -.78, .58], f: [-.14, -.12, .98], p: [0, .7, .7], hand: 'loose' }),
  // 冷酷 DJ 卡點舞 (club): sharp diagonal arm chops, crisp brow salute, single-finger beat point, outward-flared geometric elbows, commanding crowd-raise.
  djChopHi: straight([.44, .88, .22], IN, 'flat'),
  djChopLo: pose({ u: [.68, -.52, .52], f: [.42, -.78, .46], p: IN, hand: 'flat' }),
  djSalute: pose({ from: 'head', at: [.36, .16, .4], pole: [1, .05, .2], p: DOWN, d: [-.4, .2, .88], hand: 'flat' }),
  djPoint: pose({ u: [.48, -.22, .84], f: [.16, .32, .94], p: IN, hand: 'point' }),
  djFlare: pose({ u: [.96, .18, .22], f: [-.52, .22, .82], p: DOWN, hand: 'fist' }),
  djRaise: pose({ u: [.44, .88, .22], f: [.16, .96, .22], p: FRONT, hand: 'flat' }),
  // 敦煌飛天舞 (dunhuang): sculptural mural silhouettes with deep 78° press-wrists & crane-wrists, orchid mudra, rebound pipa, twin-side flying apsara sweep, cloud-hand wrist circles, overhead diamond halo, and symmetrical temple arch.
  dhSkyReach: pose({ u: [.34, .93, .14], f: [.16, .98, .14], p: FRONT, d: [.56, .82, -.14], hand: 'orchid', wrist: 1.32 }),
  dhCheekLotus: pose({ u: [.92, .32, .22], f: [-.58, .58, .58], p: DOWN, d: [.08, -.98, .18], hand: 'orchid', wrist: 1.38 }),
  dhPressSide: pose({ u: [.98, .04, .14], f: [.98, .02, .14], p: FRONT, d: [.05, .99, .12], hand: 'orchid', wrist: 1.38 }),
  dhPressLow: pose({ u: [.82, -.56, .16], f: [.82, -.56, .16], p: DOWN, d: [.48, .86, .16], hand: 'orchid', wrist: 1.38 }),
  dhHaloCrown: pose({ u: [.7, .7, .14], f: [-.32, .92, .22], p: DOWN, d: [-.96, .08, .22], hand: 'orchid', wrist: 1.36 }),
  dhCrossChest: pose({ u: [.36, -.62, .68], f: [-.86, .34, .4], p: FRONT, d: [-.08, .98, .18], hand: 'orchid', wrist: 1.34 }),
  dhCrossLow: pose({ u: [.28, -.72, .62], f: [-.88, -.32, .36], p: DOWN, d: [-.22, .94, .24], hand: 'orchid', wrist: 1.36 }),
  dhChestLotus: pose({ u: [.32, -.64, .68], f: [-.48, .72, .5], p: IN, d: [-.08, .98, .18], hand: 'flat', wrist: 1.15 }),
  dhTempleFold: pose({ u: [.96, .18, .14], f: [-.74, .3, .6], p: DOWN, d: [-.16, -.98, .14], hand: 'orchid', wrist: 1.38 }),
  dhWaistFold: pose({ u: [.74, -.52, .44], f: [-.9, .06, .44], p: DOWN, d: [-.32, -.92, .24], hand: 'orchid', wrist: 1.34 }),
  dhOfferHi: pose({ u: [.68, .72, .18], f: [.68, .72, .18], p: UP, d: [-.38, .9, .22], hand: 'orchid', wrist: 1.36 }),
  dhPipaHi: pose({ u: [.68, .74, -.04], f: [-.22, .95, .22], p: FRONT, d: [-.92, .32, .22], hand: 'orchid', wrist: 1.36 }),
  dhPipaPluck: pose({ u: [.56, -.62, .54], f: [-.84, .18, .52], p: IN, d: [-.16, -.96, .22], hand: 'orchid', wrist: 1.32 }),
  dhCloudArc: pose({ u: [.78, -.08, .62], f: [.16, .48, .86], p: UP, d: [.86, .42, .28], hand: 'orchid', wrist: 1.28 }),
  // 艦長女團舞 (captain): crisp idol hands-on-hips V-elbows, lifted hip-sway elbows, low outward turn-break open palm, sharp cross-torso bass slashes, counterbalance pull, brow captain salute, and eye-contact glare frame.
  capHip: pose({ from: 'hip', at: [.055, .15, -.05], pole: [1, .05, -.45], p: IN, d: [-.18, -.55, .8], hand: 'flat' }),
  capLift: pose({ u: [.84, -.48, -.12], f: [-.28, -.78, .52], p: IN, hand: 'loose' }),
  capSweep: straight([.72, -.68, .18], FRONT, 'flat'),
  capSlash: pose({ at: [-.22, -.12, .26], pole: [.75, -.55, .15], p: DOWN, d: [-.92, .12, .35], hand: 'flat' }),
  capPull: straight([.82, -.52, -.22], DOWN, 'flat'),
  capSalute: pose({ from: 'head', at: [.32, .18, .36], pole: [1, .02, .15], p: DOWN, d: [-.55, .18, .82], hand: 'flat' }),
  capFrame: pose({ u: [.82, -.22, .36], f: [.42, .66, .62], p: FRONT, hand: 'jazz' }),
});
