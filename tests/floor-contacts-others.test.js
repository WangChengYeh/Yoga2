// 哪些點應該著地 (the person, 2026-12-23: 「所以哪些點應該著地要檢查」「姿勢一堆bug, 可以修正先」, #1906): by her whole skin, in the
// middle of every hold, what a teacher says rests on the mat does, and nothing jumps on the way there.
// Sources: Cleveland Clinic, Cat-Cow (「let the tops of your feet rest flat on the floor」), Child's Pose and Downward Dog (the toes hold the
// floor, the heels need not); Peloton, Cobra (the tops of the feet, thighs, pelvis and hands).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coach, both, FLOOR, holdsRight } from './helpers/floor-contacts.js';

// The coaches one can change to have other lengths (阿橘: a big head on short arms and legs), the pack's angles are Luna's.
const OTHERS = { 阿橘: await coach('public/coaches/orange.glb'), 阿中: await coach('public/coaches/man.glb') };
for (const [name, who] of Object.entries(OTHERS)) test(`issue 1906: the same for ${name}: a deep fold stops with the head over the mat, the poses fit the coach's own lengths`, () => {
  assert.deepEqual(holdsRight(who, 2), []);
  for (let t = 0; t < ALL_LESSONS['y1-deep-fold'].duration; t += .5) { const h = who.heights('y1-deep-fold', t); for (const p of ['head', ...both('hand')]) assert.ok(h[p] > -2, `深度前彎 ${t}s: ${p} ${h[p].toFixed(1)} cm`); }
});
