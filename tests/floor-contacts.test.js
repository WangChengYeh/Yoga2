// 哪些點應該著地 (the person, 2026-12-23: 「所以哪些點應該著地要檢查」「姿勢一堆bug, 可以修正先」, #1906): by her whole skin, in the
// middle of every hold, what a teacher says rests on the mat does, and nothing jumps on the way there.
// Sources: Cleveland Clinic, Cat-Cow (「let the tops of your feet rest flat on the floor」), Child's Pose and Downward Dog (the toes hold the
// floor, the heels need not); Peloton, Cobra (the tops of the feet, thighs, pelvis and hands).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { floorUnder } from './helpers/gravity.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt, matAcross } from '../src/coach/lesson/course.js';
import { stageBones } from '../src/coach/body/effort.js';
import { simulate } from '../src/coach/body/simulator.js';
import { createPracticeMat, turnPracticeMat } from '../src/devices/display/stage.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const LIMBS = { foot: /(Foot)$/, ball: /(ToeBase)$/, hand: /Hand/, knee: /(Left|Right)Leg$/, head: /Head$/, thigh: /UpLeg$/, trunk: /(Hips|Spine\d?)$/ };
/** A coach in the lesson: { model, pose, floor, heights(id, t) → each part's lowest skin over the floor (cm): { 'left foot': … } }. */
async function coach(path) {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), floor = floorUnder(model), points = []; // [mesh, vertex, part]
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map((b) => b.name.replace(/Slim$|Half$/, '')), { skinIndex, skinWeight, position: at } = mesh.geometry.attributes;
    for (let i = 0; i < at.count; i++) {
      const w = {}; for (let k = 0; k < 4; k++) { const n = names[skinIndex.getComponent(i, k)]; w[n] = (w[n] || 0) + skinWeight.getComponent(i, k); }
      const [name, held] = Object.entries(w).sort((a, b) => b[1] - a[1])[0], part = Object.keys(LIMBS).find((p) => LIMBS[p].test(name)); if (held > .6 && part) points.push([mesh, i, `${/Left/.test(name) ? 'left' : /Right/.test(name) ? 'right' : ''} ${part}`.trim()]);
    }
  });
  const heights = (id, t) => {
    pose(t, id, ALL_LESSONS[id].motion(t)); model.updateMatrixWorld(true); const out = {}, v = new THREE.Vector3();
    for (const [mesh, i, k] of points) { const y = (mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).y - floor) * 100; if (!(out[k] < y)) out[k] = y; }
    return out;
  };
  return { model, pose, floor, heights };
}
const luna = await coach(), { model, pose, floor, heights } = luna;
// The coaches one can change to have other lengths (阿橘: a big head on short arms and legs), the pack's angles are Luna's.
const OTHERS = { 阿橘: await coach('public/coaches/orange.glb'), 阿中: await coach('public/coaches/man.glb') };
const both = (...parts) => parts.flatMap((p) => [`left ${p}`, `right ${p}`]);
const FLOOR = { 'y1-cat-cow': both('hand', 'knee', 'foot', 'ball'), 'y1-child': [...both('hand', 'knee', 'foot', 'ball'), 'head'], 'y1-cobra': both('hand', 'thigh', 'knee', 'foot', 'ball'), 'y1-down-dog': both('hand', 'ball') };

const holdsRight = ({ heights: high }, over) => {
  const bad = [];
  for (const l of Object.values(ALL_LESSONS)) for (const [from, to] of l.holds || []) {
    const t = (from + to) / 2, m = l.motion(t), h = high(l.id, t); let rest = FLOOR[l.id] || both('ball', 'foot');
    if (m.tree?.left > .5) rest = rest.filter((p) => !p.startsWith('left')); if (m.tree?.right > .5) rest = rest.filter((p) => !p.startsWith('right'));
    if (m.lunge?.back) rest = rest.filter((p) => p !== `${m.lunge.front === 'left' ? 'right' : 'left'} foot`); // 向前馬步: the back heel is up
    for (const p of rest) if (h[p] > over) bad.push(`${l.id} ${t}s: ${p} ${h[p].toFixed(1)} cm over the mat`);
    for (const [p, y] of Object.entries(h)) if (y < -2.5) bad.push(`${l.id} ${t}s: ${p} ${(-y).toFixed(1)} cm into the mat`);
  }
  return bad;
};
test('issue 1906: in every hold what should rest on the mat does, by her skin, and nothing is through it', () => {
  assert.deepEqual(holdsRight(luna, 1.5), []);
  const lying = heights('y1-cobra', 3); for (const p of [...both('hand', 'thigh', 'foot', 'ball'), 'head', 'trunk']) assert.ok(lying[p] < 1.5, `眼鏡蛇式, lying down first: ${p} ${lying[p].toFixed(1)} cm over the mat`);
});
for (const [name, who] of Object.entries(OTHERS)) test(`issue 1906: the same for ${name}: a deep fold stops with the head over the mat, the poses fit the coach's own lengths`, () => {
  assert.deepEqual(holdsRight(who, 2), []);
  for (let t = 0; t < ALL_LESSONS['y1-deep-fold'].duration; t += .5) { const h = who.heights('y1-deep-fold', t); for (const p of ['head', ...both('hand')]) assert.ok(h[p] > -2, `深度前彎 ${t}s: ${p} ${h[p].toFixed(1)} cm`); }
});

test('issue 1906: 嬰兒式: knees apart, the trunk between them, and she sits on her heels: her hips\' load goes down under her feet', () => {
  pose(30, 'y1-child', ALL_LESSONS['y1-child'].motion(30)); model.updateMatrixWorld(true);
  const at = stageBones(model, model), [hips, foot] = [at('Hips'), at('LeftFoot')], r = simulate(at, { floor }), load = r.contacts.find((c) => c.bone === 'Hips');
  assert.ok(at('LeftLeg')[0] - at('RightLeg')[0] > .5, `knees ${(at('LeftLeg')[0] - at('RightLeg')[0]).toFixed(2)} m apart`);
  assert.ok(Math.abs(hips[2] - foot[2]) < .1 && hips[1] - foot[1] < .2, 'her hips are over her heels');
  assert.ok(load && Math.abs(load.at[2] - foot[2]) < .03, 'and press there');
});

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
