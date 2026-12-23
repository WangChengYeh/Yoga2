// What the angles of the arms and legs do not show (coach/watch/pose-compare.js): how far a person went down, stepped or leaned; a limb that
// points at the phone; hands before the chest where the lesson's own words offer it. The person is the coach's own body doing the lesson, changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { awayOf, createPoseCompare, HOLD_AT, isOff } from '../src/coach/watch/pose-compare.js';
import { bodyNow } from '../src/coach/watch/pose-evaluation.js';

const see = await lessonCamera();
/** Two seconds of it at the middle of hold n. → { say: what is put right, null: nothing; held: seconds } */
function seen(id, options = {}, n = 0) {
  let now = 0; const compare = createPoseCompare({ now: () => now }), side = Boolean(ALL_LESSONS[id].side); let ev;
  for (; now <= 2000; now += 250) { const { data, frame, coach } = see(id, { t: holdMid(id, n), ...options, at: now }); ev = compare.update(data.landmarks[0], coach, id, now, ASPECT, now, side, true, bodyNow(data, frame, { aspect: ASPECT })); }
  return { say: isOff(ev.worst) ? ev.worst.say : null, held: ev.held, score: ev.score };
}
const arms = f => m => { for (const s of ['left', 'right']) f(m[s], s); return m; }, stride = k => m => ({ ...m, lunge: { ...m.lunge, stride: m.lunge.stride * k } });
const down = k => m => ({ ...m, knee: m.knee * k, shin: m.shin * k, fold: m.fold * k }), toesOut = p => { for (const [a, toe, s] of [[27, 31, 1], [28, 32, -1]]) p[toe][0] = p[a][0] + s * .09; };

test('issue 1944: not down, no step or not leaning: told what to do, and no seconds are held; as she does it, nothing is', () => {
  for (const [id, change, words] of [['y1-squat', down(.3), ['再往下蹲一點']], ['y1-squat-strength', down(0), ['再往下蹲一點']], ['lunge', stride(0), ['前腳再往前跨', '前腳再往前跨']], ['y1-warrior-1', stride(0), ['前腳再往前跨', '前腳再往前跨']],
    ['side', m => ({ ...m, lean: 0 }), ['上半身往右一點', '上半身往左一點']]]) words.forEach((say, n) => {
    assert.deepEqual([seen(id, { change }, n).say, seen(id, { change }, n).held], [say, 0], `${id} ${n}`);
    const right = seen(id, {}, n); assert.equal(right.say, null, `${id} ${n}`); assert.ok(right.held > 1.5, `${id} ${n} is held`);
  });
  assert.equal(seen('side', { change: m => ({ ...m, lean: m.lean * .8 }) }).say, null, 'a little less than she does is right');
  assert.equal(seen('side', { change: m => ({ ...m, lean: -m.lean }) }).say, '上半身往右一點', 'the other way is not');
});
test('issue 1944: a limb that points at the phone in her pose is not judged by the picture, nor a foot from the front', () => {
  const away = id => { return [...awayOf(see(id).coach, Boolean(ALL_LESSONS[id].side))]; };
  for (const [id, key] of [['y1-squat', 'lel'], ['y1-squat', 'rel'], ['forearm-turn', 'lel'], ['y1-squat', 'lknee']]) assert.ok(away(id).includes(key), `${id} ${key}`);
  for (const id of ['open', 'reach', 'y1-mountain']) assert.deepEqual(away(id).filter(k => /sh|el|hip|knee/.test(k)), [], id);
  assert.equal(seen('y1-squat', { change: arms(a => { a.forearm += .5; }) }).say, null, 'her arms reach to the phone: a little bent there is not seen');
  for (const id of ['y1-mountain', 'y1-triangle', 'y1-morning-sun']) assert.equal(seen(id, { move: toesOut }).say, null, `${id}: toes out`);
});
test('issue 1944: hands before the chest, where the lesson offers that instead of over the head, are right and held; elsewhere they are not', () => {
  const change = arms(a => { a.arm = .5; a.forearm = -2.3; });
  for (const id of ['y1-tree', 'y1-warrior-1']) { const r = seen(id, { change }); assert.equal(r.say, null, id); assert.ok(r.score >= HOLD_AT && r.held > 1.5, id); }
  assert.notEqual(seen('y1-morning-sun', { change }).say, null); assert.notEqual(seen('y1-tree', { change: arms(a => { a.arm = .19; a.forearm = .19; }) }).say, null, 'hanging arms');
});
