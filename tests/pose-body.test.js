import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { evaluatePose } from '../src/coach/watch/pose-evaluation.js';
import { poseScores } from '../src/coach/watch/pose-score.js';
import { bodyMetrics } from '../src/coach/watch/pose-body.js';

// The coach as the camera would see her: her bones as MediaPipe joints (image points and 3D world
// points: x toward her left, y down, z away from the camera).
const BONES = { 0: 'Head', 11: 'LeftArm', 12: 'RightArm', 13: 'LeftForeArm', 14: 'RightForeArm', 15: 'LeftHand', 16: 'RightHand',
  23: 'LeftUpLeg', 24: 'RightUpLeg', 25: 'LeftLeg', 26: 'RightLeg', 27: 'LeftFoot', 28: 'RightFoot', 31: 'LeftToeBase', 32: 'RightToeBase' };
async function camera() {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  return (id, t, motion = ALL_LESSONS[id].motion(t)) => {
    pose(t, id, motion);
    const image = [], world = [];
    for (let i = 0; i < 33; i++) { image.push({ x: .5, y: .5, z: 0, visibility: 0 }); world.push({ x: 0, y: 0, z: 0, visibility: 0 }); }
    for (const [i, bone] of Object.entries(BONES)) {
      const v = position(model, bone);
      image[i] = { x: .5 + v.x * .35, y: .95 - v.y * .45, z: -v.z, visibility: 1, presence: 1 };
      world[i] = { x: v.x, y: -v.y, z: -v.z, visibility: 1 };
    }
    return { image, world };
  };
}
const holdMid = (id, n = 0) => { const [s, e] = ALL_LESSONS[id].holds[n]; return (s + e) / 2; };
const judge = (id, t, { image, world }) => evaluatePose({ capturedAt: 1000, landmarks: [image], worldLandmarks: [world] },
  { lesson: ALL_LESSONS[id], localTime: t, complete: false }, { now: 1000, playing: true, aspect: 1 });
const BODY = /fold-more|squat-deeper|knee-bend|twist-direction/;

test('camera checks for fold, squat, twist and lunge: the coach doing the pose passes; standing still does not', async () => {
  const see = await camera();
  for (const [id, n, code] of [['y1-fold', 0, 'fold-more'], ['y1-deep-fold', 0, 'fold-more'], ['y1-squat', 0, 'squat-deeper'],
    ['y1-twist', 0, 'twist-direction'], ['y1-twist-both', 1, 'twist-direction'], ['y1-warrior-1', 0, 'right-knee-bend'], ['y1-warrior-2', 0, 'right-knee-bend']]) {
    const t = holdMid(id, n), right = judge(id, t, see(id, t));
    assert.equal(right.valid, true, `${id}: the camera judges the pose (${right.code}: ${right.message})`);
    assert.deepEqual(right.hints.filter((h) => BODY.test(h.code)).map((h) => h.code), [], `${id}: the coach's own pose has no body hint`);
    const standing = see(id, t, ALL_LESSONS['y1-mountain'].motion(holdMid('y1-mountain')));
    const wrong = judge(id, t, standing);
    assert.ok(wrong.hints.some((h) => h.code === code), `${id}: standing straight gets ${code}`);
    const score = poseScores(standing.image, { lesson: ALL_LESSONS[id], localTime: t }, 1, standing.world);
    assert.ok(score.match !== null && score.match <= poseScores(see(id, t).image, { lesson: ALL_LESSONS[id], localTime: t }, 1, see(id, t).world).match, `${id}: the score is lower when standing`);
  }
});

test('a twist the wrong way is told which way to turn; the person\'s own left and right', async () => {
  const see = await camera(), t = holdMid('y1-twist-both', 1), other = see('y1-twist-both', holdMid('y1-twist-both', 0));
  const result = judge('y1-twist-both', t, other), hint = result.hints.find((h) => h.code === 'twist-direction');
  assert.ok(hint, 'turned the other way'); assert.match(hint.message, /往你的(左|右)邊轉/);
  assert.equal(Math.sign(bodyMetrics(see('y1-twist-both', t).world).twist), Math.sign(ALL_LESSONS['y1-twist-both'].motion(t).twist));
});

test('without 3D joints (an older camera engine) the new checks rest instead of guessing', async () => {
  const see = await camera(), t = holdMid('y1-squat'), { image } = see('y1-squat', t);
  const result = evaluatePose({ capturedAt: 1000, landmarks: [image] }, { lesson: ALL_LESSONS['y1-squat'], localTime: t, complete: false }, { now: 1000, playing: true, aspect: 1 });
  assert.equal(result.valid, true); assert.deepEqual(result.hints.filter((h) => BODY.test(h.code)), []);
});
