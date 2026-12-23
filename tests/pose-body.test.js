import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { coursePoseTarget } from '../src/coach/watch/pose-evaluation.js';
import { poseScores, learnStanding } from '../src/coach/watch/pose-score.js';
import { bodyMetrics, bodyChecks, Standing, LEGS } from '../src/coach/watch/pose-body.js';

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
      image[i] = { x: .5 + v.x * .35, y: .95 - v.y * .45, z: -v.z * .35, visibility: 1, presence: 1 };
      world[i] = { x: v.x, y: -v.y, z: -v.z, visibility: 1 };
    }
    // Her nose is 11 cm in front of her head, and goes round with her shoulders.
    const left = position(model, 'LeftArm'), right = position(model, 'RightArm'), across = Math.hypot(left.x - right.x, left.z - right.z);
    image[0].x += .35 * .11 * (right.z - left.z) / across;
    return { image, world };
  };
}
const holdMid = (id, n = 0) => { const [s, e] = ALL_LESSONS[id].holds[n]; return (s + e) / 2; };
// The 3D checks themselves (bodyChecks: the AI's parts, pose-score.js). Since issue 1445 the hint is 骨架對齊比對's, not theirs.
const judge = (id, t, { image, world }) => { const target = coursePoseTarget({ lesson: ALL_LESSONS[id], localTime: t }).body, metrics = bodyMetrics(world, { points: image, aspect: 1, target });
  return { valid: Boolean(metrics), code: metrics ? 'measured' : 'no-3d', message: '', hints: bodyChecks(target, metrics).filter(c => c[4] > c[5]).map(c => ({ code: c[0], message: c[7] })) }; };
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
  assert.equal(Math.sign(bodyMetrics(null, { points: see('y1-twist-both', t).image }).twist), Math.sign(ALL_LESSONS['y1-twist-both'].motion(t).twist));
});

test('without 3D joints (an older camera engine) the new checks rest instead of guessing', async () => {
  const see = await camera(), t = holdMid('y1-squat'), { image } = see('y1-squat', t);
  const target = coursePoseTarget({ lesson: ALL_LESSONS['y1-squat'], localTime: t }).body;
  assert.deepEqual(bodyChecks(target, bodyMetrics(null, { points: image, aspect: 1, target })).filter((c) => BODY.test(c[0]) && c[4] > c[5]), []);
});

// Issue 903: the number says how much of the pose is done. The same question is asked of the real camera by scripts/score-check.mjs.
const part = (a, b, k) => typeof b === 'number' ? (a ?? 0) + (b - (a ?? 0)) * k : b && typeof b === 'object' ? Object.fromEntries(Object.entries(b).map(([n, v]) => [n, part(a?.[n], v, k)])) : b;
test('issue 903: like the coach is high, half of the pose is in between, standing still while she moves is low', async () => {
  const see = await camera(), standing = ALL_LESSONS.reach.motion(0), person = new Standing(), first = see('reach', 0).image;
  for (let i = 0; i < 9; i++) learnStanding(person, first, { lesson: ALL_LESSONS.reach, localTime: 0 }, 1);
  for (const id of ['reach', 'side', 'open', 'cactus', 'alternate', 'star', 'reach-behind', 'lunge', 'y1-deep-fold', 'y1-twist', 'y1-squat', 'y1-warrior-1']) {
    const t = holdMid(id), target = ALL_LESSONS[id].motion(t);
    const [all, half, none] = [1, .5, 0].map((k) => { const { image, world } = see(id, t, part(standing, target, k)); return poseScores(image, { lesson: ALL_LESSONS[id], localTime: t }, 1, world, person).match; });
    assert.ok(all >= 7, `${id}: as she does it ${all}`); assert.ok(none <= 3, `${id}: standing still ${none}`);
    // The lunge's measures are set for the real camera, which sees only part of its depth; these joints are perfect.
    assert.ok((id === 'lunge' ? half <= all : half < all) && half > none, `${id}: half way ${half}, between ${none} and ${all}`);
  }
});

test('the standing leg height is the person\'s own, learned only while the lesson has her standing', async () => {
  const see = await camera(), person = new Standing(), { image } = see('reach', 0);
  const tall = image.map((p, i) => [25, 26, 27, 28].includes(i) ? { ...p, y: image[23].y + (p.y - image[23].y) * .85 } : p);
  for (let i = 0; i < 9; i++) learnStanding(person, tall, { lesson: ALL_LESSONS['y1-squat'], localTime: holdMid('y1-squat') }, 1);
  assert.equal(person.legs, LEGS, 'not while she should be squatting');
  for (let i = 0; i < 9; i++) learnStanding(person, tall, { lesson: ALL_LESSONS.reach, localTime: 0 }, 1);
  assert.notEqual(person.legs, LEGS); const squat = { lesson: ALL_LESSONS['y1-squat'], localTime: holdMid('y1-squat') };
  assert.ok(poseScores(tall, squat, 1, null, person).match <= 1, 'short legs, standing: no squat');
});

test('issue 1961: on one leg (樹式) or on the mat her legs and chest say nothing of how the person stands', async () => {
  const see = await camera(), person = new Standing();
  for (const id of ['y1-tree', 'y1-cat-cow', 'y1-child']) for (let i = 0; i < 9; i++) learnStanding(person, see(id, holdMid(id)).image.map(p => ({ ...p, visibility: .99 })), { lesson: ALL_LESSONS[id], localTime: holdMid(id) }, 1);
  assert.equal(person.legs, LEGS); assert.equal(person.turn, 0);
});
