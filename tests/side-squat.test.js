// 側蹲式 (the person, 2027-01-02: 「一腳橫向的打直，另外一腳蹲下來」): half way down and then all the way, right and left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter, position } from './helpers/character.js';
import { told } from './helpers/lesson-told.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { measurePose } from '../src/coach/watch/pose-measure.js';
import { ALL_LESSONS, motionAt, coachMotionAt } from '../src/coach/lesson/course.js';
import { readPack, PackError } from '../src/courses/pack.js';
import { writePose } from '../src/courses/pack-write.js';
import pack from '../src/courses/packs/yoga1-standing.js';

const ID = 'y1-side-squat', D = Math.PI / 180, l = ALL_LESSONS[ID], MID = l.holds.map(([a, b]) => (a + b) / 2), HALF = [MID[0], MID[2]], DEEP = [MID[1], MID[3]], sides = ['right', 'left'];
const model = await loadCharacter(), pose = prepareStandingCoach(model), at = (b) => position(model, b);
const sink = (k) => (m) => ({ ...m, sideSquat: { ...m.sideSquat, left: m.sideSquat.left * k, right: m.sideSquat.right * k } });

test('issue 1464: side squat: one knee bends over its own toes, the other leg stays straight; half way both soles are down, all the way the straight leg is on its heel', () => {
  for (const [times, bend, toes] of [[HALF, [85, 105], [-.06, 0]], [DEEP, [130, 155], [.03, .12]]]) times.forEach((t, i) => {
    pose(t, ID, l.motion(t)); const m = measurePose(model), [bent, long] = i ? ['Left', 'Right'] : ['Right', 'Left'];
    assert.ok(m.kneeBend > bend[0] && m.kneeBend < bend[1], `${t}: ${m.kneeBend}`); assert.ok(m.straightKnee < 5); assert.ok(m.kneeInside < 2);
    const side = i ? 1 : -1; assert.ok(at('Hips').x * side > .12, 'the hips over the bent leg'); assert.ok(at(`${bent}Leg`).z > at(`${bent}Foot`).z, 'that knee goes forward, not out alone');
    const up = at(`${long}ToeBase`).y - at(`${long}Foot`).y; assert.ok(up > toes[0] && up < toes[1], `${t}: toes ${up}`);
  });
});
test('issue 1464: side squat: both feet stay where the wide stance put them, and no joint jumps, all the way down, up and to the other side', () => {
  const from = l.guidance[1][0], to = l.guidance.at(-1)[0]; let was = null, first = null;
  for (let t = from; t <= to; t += 1 / 30) {
    pose(t, ID, l.motion(t)); const now = Object.fromEntries(['LeftFoot', 'RightFoot', 'Hips', 'LeftLeg', 'RightLeg', 'LeftToeBase', 'RightToeBase', 'Head'].map((b) => [b, at(b)])); first ??= now;
    for (const b of ['LeftFoot', 'RightFoot']) assert.ok(Math.hypot(now[b].x - first[b].x, now[b].z - first[b].z) < .02, `${t.toFixed(2)} s: ${b} slides`);
    if (was) for (const b of Object.keys(now)) assert.ok(now[b].distanceTo(was[b]) < .035, `${t.toFixed(2)} s: ${b} jumps ${now[b].distanceTo(was[b]).toFixed(3)}`);
    was = now;
  }
});
test('issue 1464: side squat: she is the person\'s mirror: their right knee, her left', () => {
  const t = HALF[0]; assert.ok(motionAt(ID, t).sideSquat.right > .2 && !motionAt(ID, t).sideSquat.left); assert.ok(coachMotionAt(ID, t).sideSquat.left > .2 && !coachMotionAt(ID, t).sideSquat.right);
});
test('issue 1464: side squat, the camera: done as she does is right, half way is right in the deep hold too; standing, the feet only, a little bend and the other knee are told', () => {
  const half = (m) => sink(20 / 42)({ ...m, sideSquat: { ...m.sideSquat, toes: 0 } }), other = (m) => ({ ...m, sideSquat: { ...m.sideSquat, left: m.sideSquat.right, right: m.sideSquat.left } });
  for (const t of MID) assert.equal(told(ID, { t }).status, 'matched', `${t}`);
  for (const t of DEEP) assert.equal(told(ID, { t, change: half }).status, 'matched', `${t}: half way`);
  [HALF, DEEP].forEach((times) => times.forEach((t, i) => {
    const knee = i ? '左' : '右'; for (const k of [0, .15]) assert.match(told(ID, { t, change: sink(k) }).message, new RegExp(`^${knee}膝彎`), `${t} ${k}`);
    assert.match(told(ID, { t, change: other }).message, new RegExp(`^換邊：${knee}膝彎`)); assert.match(told(ID, { t, change: (m) => ({ ...sink(0)(m), legSpread: 0 }) }).message, /^雙腳再打開/);
  }));
});
test('issue 1464: side squat in a course pack: written and read back the same; the leg has to be one of two; other names of a lesson are kept', () => {
  for (const [i, t] of MID.entries()) { const w = writePose(l.motion(t)).sideSquat; assert.equal(w.leg, sides[i >> 1]); assert.equal(w.heel, i % 2 === 1); assert.ok(Math.abs(w.down - (i % 2 ? 42 : 20)) < .1); }
  const bad = structuredClone(pack); bad.poses['side-squat'].sideSquat.leg = 'both'; assert.throws(() => readPack(bad), (e) => e instanceof PackError && /sideSquat/.test(e.message));
  const far = structuredClone(pack); far.poses['side-squat'].sideSquat.down = 90; assert.ok(readPack(far).lessons.find((x) => x.id === ID).motion(MID[1]).sideSquat.right <= 45 * D + 1e-9);
  const names = structuredClone(pack); names.lessons.find((x) => x.id === 'side-squat').also = 'L'; assert.throws(() => readPack(names), (e) => e instanceof PackError && /also/.test(e.message)); assert.ok(l.also.includes('L蹲'));
});
