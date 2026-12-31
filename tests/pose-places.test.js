// Usual places for her arms, legs, waist and head, one word each (issue 2544): pose-places.js, the rig, the draft, the pack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readyCoach } from './helpers/character.js';
import { skeletonNow } from '../src/coach/watch/skeleton-now.js';
import { ALL_PLACES, PLACED_PARTS, PLACES, mirrorPlace, placed, sayPlace, wrongPlace } from '../src/coach/lesson/pose-places.js';
import { createPoseDraft } from '../src/coach/lesson/adjust.js';
import { mirrorMotion } from '../src/coach/lesson/course.js';
import { stand, arms, flowLesson } from '../src/courses/kit.js';
import { readPack } from '../src/courses/pack.js';
import { writePose, movePose } from '../src/courses/pack-write.js';
import { EXAMPLE } from '../src/flow/remote-packs.js';

const { model, pose } = await readyCoach(), at = motion => { pose(0, 'reach', motion); return skeletonNow(model); }, put = (m, ...list) => list.reduce((now, [part, to]) => placed(now, { part, to }), m);
const every = PLACED_PARTS.flatMap(part => ALL_PLACES.filter(to => !wrongPlace({ part, to })).map(to => [part, to]));
const same = (a, b, most, what) => { for (const k of Object.keys(a.joints)) if (a.joints[k].at) a.joints[k].at.forEach((v, i) => assert.ok(Math.abs(v - b.joints[k].at[i]) <= most, `${what}: ${k} ${a.joints[k].at} ${b.joints[k].at}`)); };

test('issue 2544: 「右手放下來」 from both arms high is one step, and the arm hangs as it does when she stands: shoulder, elbow and hand; the other stays up', () => {
  const high = { ...stand, ...arms(2.9, 0) }, now = at(put(high, ['right_arm', 'down'])), rest = at(stand), was = at(high);
  for (const j of ['right_collar', 'right_arm', 'right_elbow', 'right_wrist']) now.joints[j].at.forEach((v, i) => assert.ok(Math.abs(v - rest.joints[j].at[i]) <= 1.5, `${j}: ${now.joints[j].at} ${rest.joints[j].at}`));
  assert.ok(now.joints.left_wrist.at[1] >= was.joints.left_wrist.at[1] - 2, 'her left is up still');
  // Whatever single joints of that arm had been turned before is let go; another part's is kept.
  const messy = put({ ...high, adjust: [{ joint: 'right_arm', toward: 'forward', degrees: 40 }, { joint: 'head', toward: 'left', degrees: 9 }] }, ['right_arm', 'down']); assert.deepEqual(messy.adjust, [{ joint: 'head', toward: 'left', degrees: 9 }]);
});
test('issue 2544: each arm goes where the word says, on her own side', () => {
  for (const side of ['left', 'right']) { const s = side === 'left' ? 1 : -1, j = to => at(put(stand, [`${side}_arm`, to])).joints, sh = j('down')[`${side}_arm`].at;
    const up = j('up')[`${side}_wrist`].at, out = j('side')[`${side}_wrist`].at, front = j('front')[`${side}_wrist`].at, hip = j('hip');
    assert.ok(up[1] > sh[1] + 40, `up ${up}`); assert.ok((out[0] - sh[0]) * s > 40 && Math.abs(out[1] - sh[1]) < 6, `side ${out}`); assert.ok(front[2] - sh[2] > 40 && Math.abs(front[1] - sh[1]) < 6 && Math.abs(front[0] - sh[0]) < 10, `front ${front}`);
    const hand = hip[`${side}_wrist`].at, waist = hip.waist.at, elbow = hip[`${side}_elbow`].at; assert.ok((elbow[0] - hand[0]) * s > 8, `the elbow out: ${elbow} ${hand}`); assert.ok(Math.abs(hand[1] - waist[1]) < 14 && Math.abs(hand[0]) < 26, `the hand at the waist: ${hand} ${waist}`); }
});
test('issue 2544: whatever she is told, her soles are on the mat and her weight is over them', () => {
  const ground = Math.min(...['left', 'right'].map(s => at(stand).joints[`${s}_ankle`].at[1]));
  for (const [part, to] of every) { const { joints: j } = at(put(stand, [part, to])), one = /_leg/.test(part) && ['lift', 'bend'].includes(to) && part !== 'both_legs' ? part.slice(0, -4) : null, on = ['left', 'right'].filter(s => s !== one);
    const low = Math.min(...on.map(s => j[`${s}_ankle`].at[1])); assert.ok(Math.abs(low - ground) < 2.5, `${part} ${to}: her ankle ${low}, standing ${ground}`);
    if (one) { assert.ok(j[`${one}_ankle`].at[1] > ground + 15, `${part} ${to}: the foot is off the floor`); const over = j[`${on[0]}_ankle`].at[0]; assert.ok(Math.abs(j.waist.at[0] - over) < 9, `${part} ${to}: her waist ${j.waist.at[0]} over the foot ${over}`); } }
});
test('issue 2544: legs, waist and head go the way the word says', () => {
  const j = (...w) => at(put(stand, w)).joints, gap = (s, axis) => s.left_ankle.at[axis] - s.right_ankle.at[axis];
  assert.ok(gap(j('left_leg', 'step_forward'), 2) > 30); assert.ok(gap(j('left_leg', 'step_back'), 2) < -30); assert.ok(gap(j('right_leg', 'step_forward'), 2) < -30); assert.ok(gap(j('both_legs', 'apart'), 0) > gap(at(stand).joints, 0) + 25);
  assert.ok(j('left_leg', 'lift').left_knee.at[2] > 25); assert.ok(j('left_leg', 'bend').left_ankle.at[2] < -20); assert.ok(j('both_legs', 'bend').left_knee.bend > 45);
  const h = (...w) => { const s = j(...w); return [0, 1, 2].map(i => s.head.at[i] - s.waist.at[i]); }, rest = h('waist', 'straight'); assert.ok(h('waist', 'bend_forward')[2] > rest[2] + 20); assert.ok(h('waist', 'lean_back')[2] < rest[2] - 6); assert.ok(h('waist', 'side_left')[0] > 12); assert.ok(h('waist', 'side_right')[0] < -12);
  const turn = w => { const s = j('waist', w); return s.left_arm.at[2] - s.right_arm.at[2]; }; assert.ok(turn('turn_left') < -10 && turn('turn_right') > 10, `${turn('turn_left')} ${turn('turn_right')}`);
});
test('issue 2544: left and right on the picture are the other ones of a coach who faces it; a wrong word says what there is', () => {
  assert.deepEqual(mirrorPlace({ part: 'left_arm', to: 'up' }), { part: 'right_arm', to: 'up' }); assert.deepEqual(mirrorPlace({ part: 'waist', to: 'turn_left' }), { part: 'waist', to: 'turn_right' }); assert.deepEqual(mirrorPlace({ part: 'both_arms', to: 'hip' }), { part: 'both_arms', to: 'hip' });
  assert.match(wrongPlace({ part: 'tail', to: 'up' }), /part 要是/); assert.match(wrongPlace({ part: 'left_arm', to: 'lift' }), /up（往上舉直）/); assert.match(wrongPlace({ part: 'both_legs', to: 'lift' }), /一次只能一隻腳/); assert.match(wrongPlace(), /part 要是/); assert.equal(sayPlace({ part: 'right_arm', to: 'down' }), '右手放下來');
  for (const [part, to] of every) { const m = { ...stand, lean: .1, twist: .1 }; same(at(mirrorMotion(put(m, [part, to]))), at(put(mirrorMotion(m), Object.values(mirrorPlace({ part, to })))), .2, `${part} ${to} mirrored`); } assert.equal(Object.keys(PLACES).length, 4);
});
test('issue 2544: one undo takes the whole of it back, single joints go on top; kept in a pack she stands the same', () => {
  const d = createPoseDraft({ placed }), m = { ...stand, ...arms(2.9, 0) }; d.add('a', 5, { part: 'right_arm', to: 'down' }); d.add('a', 5, { joint: 'right_elbow', toward: 'forward', degrees: 12 });
  const both = d.on(m, 'a', 5); assert.equal(both.adjust.length, 1); assert.equal(both.right.arm, .12); assert.equal(d.undo(), 1); assert.equal(d.on(m, 'a', 5).adjust, undefined); assert.equal(d.undo(), 1); assert.deepEqual(d.on(m, 'a', 5), m);
  for (const [part, to] of every) { const pack = structuredClone(EXAMPLE), id = pack.lessons[0].id, n = pack.lessons[0].steps.findIndex(s => s.state === 'HOLD'), now = put({ ...stand, ...arms(2.9, 0) }, [part, to]);
    assert.ok(movePose(pack, id, n, [], writePose(now)) >= 1); const l = readPack(pack).lessons[0], kept = l.motion(l.checkAt[0]); same(at(now), at(kept), .6, `${part} ${to} kept`); }
});
test('issue 2544: a leg comes up and goes down by degrees from one pose to the next', () => {
  const up = put(stand, ['left_leg', 'lift']), l = flowLesson({ id: 'x', name: 'x', english: '', description: 'x', tip: 'x', steps: [['MOVEMENT', 4, up, '抬', '抬'], ['HOLD', 3, up, '停', '停'], ['TRANSITION', 4, stand, '放', '放']] }); let was = null;
  for (let t = 0; t <= l.duration; t += .1) { const a = at(l.motion(t)).joints; if (was) for (const k of ['left_ankle', 'right_ankle', 'head']) { const far = Math.hypot(...a[k].at.map((v, i) => v - was[k].at[i])); assert.ok(far < 6, `${k} ${far} at ${t.toFixed(1)}`); } was = a; }
});
test('issue 2544: set_pose: in a lesson that stands still; the picture\'s left and right are her other side when she faces it, the same from behind; on the floor it says so', async () => {
  const { createRemoteBody } = await import('../src/flow/remote-body.js'), { LESSONS } = await import('../src/coach/lesson/course.js'); const state = { playing: false, time: 8 }; let behind = false;
  const draft = createPoseDraft({ placed }), body = createRemoteBody({ figure: { draft, read: () => ({ joints: {} }), turned: () => behind }, packs: {}, state, dispatch() {} });
  assert.equal(body.place({ part: 'right_arm', to: 'down' }).said, '右手放下來'); assert.equal(body.place({ part: 'right_arm', to: 'down', sides: 'screen' }).said, '左手放下來'); behind = true; assert.equal(body.place({ part: 'right_arm', to: 'down', sides: 'screen' }).said, '右手放下來'); assert.equal(body.read().moved.length, 3);
  assert.equal(body.place({ part: 'waist', to: 'lift' }).why, 'arguments'); state.playing = true; assert.match(body.place({ part: 'waist', to: 'straight' }).error, /hold_pose/); state.playing = false; assert.ok(LESSONS.length);
});
