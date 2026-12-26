// Luna's joints moved one by one, by the words an expert would use, and kept in a lesson (issue 2477): adjust.js, rig.js, the course pack.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readyCoach } from './helpers/character.js';
import { skeletonNow } from '../src/coach/watch/skeleton-now.js';
import { JOINTS, TOWARD, mirrorAdjust, mixAdjust, wrongAdjust, createPoseDraft } from '../src/coach/lesson/adjust.js';
import { stand, arms, flowLesson } from '../src/courses/kit.js';
import { readPack } from '../src/courses/pack.js';
import { EXAMPLE } from '../src/flow/remote-packs.js';
import { mirrorMotion } from '../src/coach/lesson/course.js';

const { model, pose } = await readyCoach(), at = (adjust, more = {}) => { pose(0, 'reach', { ...stand, ...more, ...(adjust ? { adjust } : {}) }); return skeletonNow(model).joints; };
const step = (joint, toward, degrees) => ({ joint, toward, degrees });

test('issue 2477: 「手再抬高一點」: the arm goes up by so many degrees, on her own left; the rest of her stays; nothing asked, nothing changes', () => {
  const was = at(null, arms(1)), now = at([step('left_arm', 'up', 20)], arms(1)); assert.ok(Math.abs(now.left_arm.up - was.left_arm.up - 20) <= 2, `${was.left_arm.up} → ${now.left_arm.up}`); assert.ok(now.left_wrist.at[1] > was.left_wrist.at[1] + 10);
  for (const j of ['right_arm', 'right_wrist', 'head', 'left_knee', 'waist']) assert.ok(was[j].at.every((v, i) => Math.abs(v - now[j].at[i]) <= 2), j); assert.ok(was.left_arm.at[0] > 5, 'her left is left'); assert.deepEqual(at([], arms(1)), was);
});

test('issue 2477: every joint goes the way it is told, and no farther than there', () => {
  const squat = { knee: 1, shin: .4, fold: .6 }, lean = at(null, squat), straight = at([step('trunk', 'up', 90)], squat); assert.ok(lean.trunk.up < 70); assert.ok(straight.trunk.up >= 84 && Math.abs(straight.left_hip.up - lean.left_hip.up) <= 16, `「上半身要打直」: ${JSON.stringify([lean.trunk, straight.trunk, lean.left_hip, straight.left_hip])}`);
  assert.ok(at([step('right_hip', 'forward', 40)]).right_knee.at[2] > 15); assert.ok(at([step('left_knee', 'back', 60)]).left_knee.bend > 45); assert.ok(at([step('left_hip', 'left', 25)]).left_ankle.at[0] > at().left_ankle.at[0] + 20);
  const face = j => at([step('head', j, 40)]); assert.ok(face('turn_left').head && face('turn_right').head); const elbow = at([step('right_elbow', 'forward', 70)]); assert.ok(elbow.right_elbow.bend > 50); assert.ok(at([step('neck', 'forward', 30)]).head.at[2] > at().head.at[2] + 2);
  JOINTS.forEach((j, i) => { for (const t of [...TOWARD.slice(0, 6), 'curl'].filter((_, n) => (n + i) % 3 === 0 || n === 6)) { const s = step(j, t, 15); if (wrongAdjust(s)) continue; const now = at([s]); for (const v of Object.values(now)) assert.ok(v.at.every(Number.isFinite), `${j} ${t}`); assert.ok(Math.min(now.left_ankle.at[1], now.right_ankle.at[1]) < 14, `${j} ${t}: she stands`); } });
});

test('issue 2477: in a lesson left and right are the person\'s own: Luna does it with her other side; from one pose to the next it comes and goes by degrees', () => {
  const list = [step('left_arm', 'left', 10), step('head', 'turn_right', 5)]; assert.deepEqual(mirrorAdjust(list), [step('right_arm', 'right', 10), step('head', 'turn_left', 5)]); assert.deepEqual(mirrorMotion({ ...stand, adjust: list }).adjust, mirrorAdjust(list)); assert.deepEqual(mirrorAdjust(mirrorAdjust(list)), list);
  assert.equal(mixAdjust(undefined, undefined, .5), undefined); assert.deepEqual(mixAdjust([], list, .5).map(a => a.degrees), [5, 2.5]); assert.deepEqual(mixAdjust([step('head', 'up', 10)], [step('head', 'up', 20)], .5), [step('head', 'up', 15)]); assert.deepEqual(mixAdjust(list, [], 1), []);
  const l = flowLesson({ id: 'x', name: 'x', english: '', description: 'x', tip: 'x', steps: [['MOVEMENT', 4, { ...stand, adjust: [step('left_arm', 'up', 40)] }, '抬手', '抬手'], ['HOLD', 4, { ...stand, adjust: [step('left_arm', 'up', 40)] }, '停', '停'], ['TRANSITION', 4, 'stand', '放下', '放下']] });
  const deg = t => l.motion(t).adjust?.[0]?.degrees ?? 0; assert.ok(deg(0) < 1 && deg(2) > 15 && deg(2) < 25 && deg(6) === 40 && deg(10) < 25 && deg(11.99) < 1); let was = 0; for (let t = 0; t < 12; t += 1 / 30) { assert.ok(Math.abs(deg(t) - was) < 2); was = deg(t); }
});

test('issue 2477: a course pack holds it, on a pose of its own or on top of another; a wrong step says which', () => {
  const pack = structuredClone(EXAMPLE); pack.poses.better = { from: 'squat', adjust: [step('waist', 'up', 20)] }; pack.poses.best = { from: 'better', adjust: [step('head', 'up', 5)] }; pack.lessons[0].steps[2].pose = 'best';
  const l = readPack(pack).lessons[0], hold = l.motion(l.checkAt[0]); assert.deepEqual(hold.adjust, [step('waist', 'up', 20), step('head', 'up', 5)]); assert.equal(l.stepsAt.length, 4);
  for (const [bad, why] of [[step('tail', 'up', 5), /joint 要是/], [step('head', 'north', 5), /toward 要是/], [step('head', 'up', -5), /往另一邊/], [step('head', 'curl', 5), /手指/]]) { pack.poses.best.adjust = [bad]; assert.throws(() => readPack(pack), e => why.test(e.message) && /第 1 步/.test(e.message)); }
});

test('issue 2477: what is tried on her is there where she stands still, and nowhere else', () => {
  const d = createPoseDraft(), m = { ...stand, adjust: [step('head', 'up', 1)] }; assert.equal(d.on(m, 'a', 5), m); d.add('a', 5, step('left_arm', 'up', 10)); d.add('a', 5, step('left_arm', 'up', 5)); assert.equal(d.on(m, 'a', 5).adjust.length, 3); assert.equal(d.on(m, 'a', 6), m); assert.equal(d.on(m, 'b', 5), m);
  assert.equal(d.undo(), 1); assert.equal(d.list.length, 1); d.add('a', 9, step('head', 'up', 3)); assert.deepEqual(d.list, [step('head', 'up', 3)], 'another place: begun anew'); d.clear(); assert.equal(d.at, null);
});

test('issue 2150: a joint being tried is on her while the lesson stands still, and does not flash by when it is played over that moment', () => {
  assert.match(readFileSync('src/app.js', 'utf8'), /coachDoes = \(id, time\) => \(state\.playing \? coachMotionAt\(id, time\) : poseDraft\.on\(/);
});
