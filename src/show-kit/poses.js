// Ready poses for a show (show-kit/story.js). A pose turns bones about the room's axes, read in a T-pose (arms straight
// out to the sides, palms down): X her left, Y up, Z forward, where she faces. Degrees. A bone not named stays as it is.
//   arms      LeftArm [[Z, -75]] hangs down, [[Z, 60]] is raised; [[Y, -90]] points forward. The right arm: the signs turned round.
//   elbow     LeftForeArm [[Z, 100]] bends the forearm up when the arm is at her side or out; RightForeArm [[Z, -100]].
//   legs      LeftUpLeg [[X, -40]] lifts the thigh forward; LeftLeg [[X, 60]] bends the knee (never negative).
//   body      Spine [[X, 20]] bends forward, [[Y, 20]] turns to her left, [[Z, -15]] leans to her right. docs/buildings/poses.jpg shows them all.
// Her feet are put on the floor by themselves: no pose says how high her hips are.
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
export const AXES = Object.freeze({ X, Y, Z });
const down = { LeftArm: [[Z, -75]], RightArm: [[Z, 75]] };
/** The same pose seen in a mirror: left and right change places. */
export const mirror = pose => Object.fromEntries(Object.entries(pose).map(([bone, turns]) => [bone.startsWith('Left') ? bone.replace('Left', 'Right') : bone.startsWith('Right') ? bone.replace('Right', 'Left') : bone,
  turns.map(([axis, deg]) => [axis, axis === X ? deg : -deg])]));
const waveHigh = { LeftArm: [[Z, -75]], RightArm: [[Z, -30]], RightForeArm: [[Z, -62]] };
const step = { LeftUpLeg: [[X, -28]], LeftLeg: [[X, 14]], RightUpLeg: [[X, 18]], RightLeg: [[X, 22]], LeftArm: [[Z, -72], [X, 22]], RightArm: [[Z, 72], [X, -22]] };
export const POSES = Object.freeze({
  stand: down,
  // Greeting and talking to the person.
  wave: waveHigh, wave2: { ...waveHigh, RightForeArm: [[Z, -28]] },
  bow: { ...down, Spine: [[X, 32]], Spine1: [[X, 12]], Neck: [[X, 6]] },
  point: { LeftArm: [[Z, -75]], RightArm: [[Y, 82], [X, -8]] },
  show: { LeftArm: [[Z, -8], [Y, -25]], RightArm: [[Z, 75]] },                 // her left hand offers something at that side
  // Joy.
  cheer: { LeftArm: [[Z, 58]], RightArm: [[Z, -58]], Neck: [[X, -6]] },
  clapOpen: { LeftArm: [[Z, -20], [Y, -62]], RightArm: [[Z, 20], [Y, 62]], LeftForeArm: [[Y, -18]], RightForeArm: [[Y, 18]] },
  clap: { LeftArm: [[Z, -20], [Y, -80]], RightArm: [[Z, 20], [Y, 80]], LeftForeArm: [[Y, -16]], RightForeArm: [[Y, 16]] },
  // Moving.
  step, step2: mirror(step),
  crouch: { LeftUpLeg: [[X, -55]], RightUpLeg: [[X, -55]], LeftLeg: [[X, 88]], RightLeg: [[X, 88]], Spine: [[X, 18]], LeftArm: [[Z, -60], [X, 25]], RightArm: [[Z, 60], [X, 25]] },
  leap: { LeftUpLeg: [[X, -38]], RightUpLeg: [[X, -38]], LeftLeg: [[X, 62]], RightLeg: [[X, 62]], LeftArm: [[Z, 30]], RightArm: [[Z, -30]], LeftFoot: [[X, 22]], RightFoot: [[X, 22]] },
  land: { LeftUpLeg: [[X, -40]], RightUpLeg: [[X, -40]], LeftLeg: [[X, 68]], RightLeg: [[X, 68]], Spine: [[X, 12]], LeftArm: [[Z, -40]], RightArm: [[Z, 40]] },
  // Working with her hands: low in front of her, at her waist, over her head.
  reachDown: { LeftUpLeg: [[X, -58]], RightUpLeg: [[X, -58]], LeftLeg: [[X, 78]], RightLeg: [[X, 78]], Spine: [[X, 32]], Spine1: [[X, 12]], Neck: [[X, -18]], LeftArm: [[Y, -86], [X, 28]], RightArm: [[Y, 86], [X, 28]] },
  hold: { LeftArm: [[Z, -55], [X, -12]], RightArm: [[Z, 55], [X, -12]], LeftForeArm: [[Y, -78]], RightForeArm: [[Y, 78]] },
  over: { LeftArm: [[Y, -84], [X, -82]], RightArm: [[Y, 84], [X, -82]] },
  // Dancing.
  hipLeft: { LeftArm: [[Z, 30]], RightArm: [[Z, 40]], Spine: [[Z, -9]], LeftUpLeg: [[Z, 8]], RightUpLeg: [[Z, 12]], RightLeg: [[X, 10]] },
  hipRight: mirror({ LeftArm: [[Z, 30]], RightArm: [[Z, 40]], Spine: [[Z, -9]], LeftUpLeg: [[Z, 8]], RightUpLeg: [[Z, 12]], RightLeg: [[X, 10]] }),
  twist: { LeftArm: [[Z, -20], [Y, -40]], RightArm: [[Z, 20], [Y, -40]], Spine: [[Y, 18]], Spine1: [[Y, 10]], LeftUpLeg: [[X, -18]], RightUpLeg: [[X, -18]], LeftLeg: [[X, 30]], RightLeg: [[X, 30]] },
  tree: { LeftArm: [[Z, 72]], RightArm: [[Z, -72]], RightUpLeg: [[X, -62], [Y, -52]], RightLeg: [[X, 118]] },
});
