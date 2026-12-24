// 哪些點應該著地 (the person, 2026-12-23: 「所以哪些點應該著地要檢查」「姿勢一堆bug, 可以修正先」, #1906): by her whole skin, in the
// middle of every hold, what a teacher says rests on the mat does, and nothing jumps on the way there.
// Sources: Cleveland Clinic, Cat-Cow (「let the tops of your feet rest flat on the floor」), Child's Pose and Downward Dog (the toes hold the
// floor, the heels need not); Peloton, Cobra (the tops of the feet, thighs, pelvis and hands).
import test from 'node:test';
import assert from 'node:assert/strict';
import { position } from './helpers/character.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { coach, both, FLOOR, holdsRight } from './helpers/floor-contacts.js';

const luna = await coach(), { model, pose, floor, heights } = luna;
// The coaches one can change to have other lengths (阿橘: a big head on short arms and legs), the pack's angles are Luna's.
const OTHERS = { 阿橘: await coach('public/coaches/orange.glb'), 阿中: await coach('public/coaches/man.glb') };
test('issue 1906: no part of her jumps from one frame to the next: going down to the floor, up again, and to the other side', () => {
  const bones = ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], bad = [];
  const windows = { 'y1-cat-cow': [[0, 2.2], [70.5, 73.5]], 'y1-cobra': [[0, 5]], 'y1-warrior-1': [[20, 25], [33, 36]], 'y1-warrior-2': [[38.5, 41], [67.5, 70]], 'y1-tree': [[3, 5], [28.5, 31.5]], 'y1-squat': [[3, 5]], reach: [[2.5, 5]], 'reach-behind': [[3, 5]], 'y1-fold': [[7.5, 9.5]], 'y1-deep-fold': [[5, 14.5]] };
  for (const [name, who, most] of [['Luna', luna, 12], ...Object.entries(OTHERS).map(([n, c]) => [n, c, 15])]) for (const [id, spans] of Object.entries(windows)) for (const [from, to] of spans) {
    let last = null; for (let t = from; t <= to; t += 1 / 30) {
      who.pose(t, id, coachMotionAt(id, t)); who.model.updateMatrixWorld(true); const now = bones.map((b) => position(who.model, b));
      if (last) now.forEach((p, i) => { const d = p.distanceTo(last[i]) * 100; if (d > most) bad.push(`${name} ${id} ${t.toFixed(2)}s ${bones[i]} ${d.toFixed(0)} cm`); }); last = now;
    }
  }
  assert.deepEqual(bad, []);
});
test('issue 2130: her body does not hop on the way down to the mat or up again: no frame moves her hips or head much further than the frames beside it', () => {
  const bad = [];
  for (const [name, who] of [['Luna', luna], ...Object.entries(OTHERS)]) for (const [from, to] of [[0, 2], [70.5, 73]]) {
    let last = null, steps = [];
    for (let i = 0; i <= (to - from) * 60; i++) {
      const t = from + i / 60; who.pose(t, 'y1-cat-cow', coachMotionAt('y1-cat-cow', t)); who.model.updateMatrixWorld(true);
      const now = ['Hips', 'Head'].map((b) => position(who.model, b)); steps.push(last ? now.map((p, n) => p.distanceTo(last[n]) * 100) : [0, 0]); last = now;
    }
    for (let i = 2; i < steps.length - 1; i++) steps[i].forEach((cm, n) => { const beside = Math.max(steps[i - 1][n], steps[i + 1][n]); if (cm - beside > 3) bad.push(`${name} ${(from + i / 60).toFixed(2)} s ${['hips', 'head'][n]} ${cm.toFixed(1)} cm, beside it ${beside.toFixed(1)}`); });
  }
  assert.deepEqual(bad, []);
});
test('issue 2150: into 嬰兒式 and up again his hands and elbows do not jump: his arms go round his wide head, and down to the mat, little by little', () => {
  const who = OTHERS['阿橘'], bad = [];
  for (const [from, to] of [[5.5, 7.6], [53.3, 54.8]]) { let last = null; for (let i = 0; i <= (to - from) * 60; i++) {
    const t = from + i / 60; who.pose(t, 'y1-child', coachMotionAt('y1-child', t)); who.model.updateMatrixWorld(true);
    const now = ['LeftHand', 'LeftForeArm', 'RightHand', 'RightForeArm'].map((b) => position(who.model, b)); now.forEach((p, n) => { const cm = last ? p.distanceTo(last[n]) * 100 : 0; if (cm > 3) bad.push(`${t.toFixed(2)} s ${n} ${cm.toFixed(1)} cm`); }); last = now;
  } }
  assert.deepEqual(bad, []);
});
