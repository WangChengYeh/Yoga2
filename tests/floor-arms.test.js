// 阿橘's arms on the way to the mat (issue 2150): his head is wider than his shoulders, so each arm goes round it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { position } from './helpers/character.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { coach } from './helpers/floor-contacts.js';

const { model, pose } = await coach('public/coaches/orange.glb');
test('issue 2150: into 嬰兒式 and up again his hands and elbows do not jump: his arms go round his wide head, and down to the mat, little by little', () => {
  const bad = [];
  for (const [from, to] of [[5.5, 7.6], [53.3, 54.8]]) { let last = null; for (let i = 0; i <= (to - from) * 60; i++) {
    const t = from + i / 60; pose(t, 'y1-child', coachMotionAt('y1-child', t)); model.updateMatrixWorld(true);
    const now = ['LeftHand', 'LeftForeArm', 'RightHand', 'RightForeArm'].map((b) => position(model, b)); now.forEach((p, n) => { const cm = last ? p.distanceTo(last[n]) * 100 : 0; if (cm > 4) bad.push(`${t.toFixed(2)} s ${n} ${cm.toFixed(1)} cm`); }); last = now;
  } }
  assert.deepEqual(bad, []);
});
