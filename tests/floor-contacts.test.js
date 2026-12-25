// 哪些點應該著地 (the person, 2026-12-23: 「所以哪些點應該著地要檢查」「姿勢一堆bug, 可以修正先」, #1906): by her whole skin, in the
// middle of every hold, what a teacher says rests on the mat does, and nothing jumps on the way there.
// Sources: Cleveland Clinic, Cat-Cow (「let the tops of your feet rest flat on the floor」), Child's Pose and Downward Dog (the toes hold the
// floor, the heels need not); Peloton, Cobra (the tops of the feet, thighs, pelvis and hands).
import test from 'node:test';
import assert from 'node:assert/strict';
import { stageBones } from '../src/coach/body/effort.js';
import { simulate } from '../src/coach/body/simulator.js';
import { createPracticeMat, turnPracticeMat } from '../src/devices/display/stage.js';
import { matAcross } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import * as THREE from 'three';
import { position } from './helpers/character.js';
import { coach, both, FLOOR, holdsRight } from './helpers/floor-contacts.js';

const luna = await coach(), { model, pose, floor, heights } = luna;
test('issue 1906: in every hold what should rest on the mat does, by her skin, and nothing is through it', () => {
  assert.deepEqual(holdsRight(luna, 1.5), []);
  const lying = heights('y1-cobra', 17.5); for (const p of [...both('hand', 'thigh', 'foot', 'ball'), 'head', 'trunk']) assert.ok(lying[p] < 1.5, `眼鏡蛇式, lying down first: ${p} ${lying[p].toFixed(1)} cm over the mat`);
});

test('issue 1906: 嬰兒式: knees apart, the trunk between them, and she sits on her heels: her hips\' load goes down under her feet', () => {
  pose(30, 'y1-child', ALL_LESSONS['y1-child'].motion(30)); model.updateMatrixWorld(true);
  const at = stageBones(model, model), [hips, foot] = [at('Hips'), at('LeftFoot')], r = simulate(at, { floor }), load = r.contacts.find((c) => c.bone === 'Hips');
  assert.ok(at('LeftLeg')[0] - at('RightLeg')[0] > .5, `knees ${(at('LeftLeg')[0] - at('RightLeg')[0]).toFixed(2)} m apart`);
  assert.ok(Math.abs(hips[2] - foot[2]) < .1 && hips[1] - foot[1] < .2, 'her hips are over her heels');
  assert.ok(load && Math.abs(load.at[2] - foot[2]) < .03, 'and press there');
});


test('issue 1906: her feet stand on the mat: it lies across for the wide poses, its top where her soles are', () => {
  const stage = new THREE.Group(), mat = createPracticeMat(); stage.add(mat); const { width, depth, height } = mat.geometry.parameters;
  assert.ok(Math.abs(mat.position.y + height / 2 - floor) < .003, `the mat's top ${(mat.position.y + height / 2).toFixed(4)}, her soles ${floor.toFixed(4)}`);
  for (const l of Object.values(ALL_LESSONS)) if (!l.side) for (const [from, to] of l.holds || []) {
    const t = (from + to) / 2, wide = matAcross(l.id) ? depth : width; pose(t, l.id, l.motion(t)); model.updateMatrixWorld(true);
    for (const f of ['LeftFoot', 'RightFoot']) assert.ok(Math.abs(position(model, f).x) < wide / 2, `${l.id} ${t}s: ${f} on the mat`);
  }
  for (let i = 0; i < 60; i++) turnPracticeMat(stage, true, 1 / 60); assert.ok(Math.abs(mat.rotation.y - Math.PI / 2) < .01, 'it turns across');
  for (let i = 0; i < 60; i++) turnPracticeMat(stage, false, 1 / 60); assert.ok(Math.abs(mat.rotation.y) < .01, 'and back');
});
