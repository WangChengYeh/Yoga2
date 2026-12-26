// The small things in a pose that show from across the mat (issue 2441): the feet stay where they stand while she sways, what she rests on is as much
// on her left as on her right where the pose is, and no palm or elbow changes its speed in one frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { simulate } from '../src/coach/body/simulator.js';
import { loadPoints, workingMuscles } from '../src/coach/body/marks.js';
import { skinLow, standFloor } from '../src/coach/body/mass.js';

const model = await loadCharacter('public/models/luna-v2.glb'); let clock = 0; // one coach for all three: reading her is the slow part
const pose = prepareStandingCoach(model, { life: () => clock }), bonesOf = (model) => { const all = {}; model.traverse((b) => { if (b.isBone) all[b.name.replace(/^.*:/, '').replace(/^mixamorig/, '')] = b; }); return all; };

test('issue 2441: her feet stay on their place through 10 s of a hold, on both feet and on one', async () => {
  const bad = [];
  for (const [id, t, feet] of [['y1-mountain', 22, ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']], ['reach', 8, ['LeftFoot', 'RightFoot']], ['y1-tree', 12, null], ['y1-tree', 26, null], ['y1-tree', 57, null]]) {
    const at = {}, hips = []; for (clock = 0; clock < 10; clock += .5) { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); hips.push(position(model, 'Hips').x);
      const on = feet || [position(model, 'LeftFoot').y < position(model, 'RightFoot').y ? 'LeftFoot' : 'RightFoot']; for (const n of on) (at[n] ||= []).push(position(model, n).clone()); }
    for (const [n, all] of Object.entries(at)) { const cm = Math.max(...all.map((p) => p.distanceTo(all[0]))) * 100; if (cm > .5) bad.push(`${id} ${t} s ${n} ${cm.toFixed(1)} cm`); }
    assert.ok(Math.max(...hips) - Math.min(...hips) > .005, `${id}: she still sways`);
  }
  assert.deepEqual(bad, []);
});

test('issue 2441: 嬰兒式 and 眼鏡蛇式 — the load circles and the working muscles are on both her sides', async () => {
  clock = 0; const bones = bonesOf(model), at = (n) => position(model, n).toArray(), bad = []; at.skin = (n) => skinLow(bones[n]);
  const put = (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); }; put('y1-mountain', 0); const floor = standFloor(at);
  const other = (k) => k.replace(/^Left|^Right/, (s) => (s === 'Left' ? 'Right' : 'Left'));
  for (const [id, times] of [['y1-child', [-5, 8, 23]], ['y1-cobra', [-5, -2.5, -1, 4, 10, 17]]]) { at.resting = undefined; for (const after of times) { const t = ALL_LESSONS[id].holds[0][0] + after /* s from where the hold begins */; put(id, t); assert.ok(position(model, 'Hips').y < .5, `${id} ${t} s: she is down on the mat`); const r = simulate(at, { floor });
    for (const [what, most, all] of [['load', 4, Object.fromEntries(Object.entries(loadPoints(r)).map(([k, v]) => [k, v.percent]))], ['muscle', 6, workingMuscles(r, () => true)]])
      for (const k in all) if (/^(Left|Right)/.test(k) && Math.abs(all[k] - (all[other(k)] || 0)) > most) bad.push(`${id} ${t} s ${what} ${k} ${all[k].toFixed(0)} : ${(all[other(k)] || 0).toFixed(0)}`); } }
  assert.deepEqual(bad, []);
});

test('issue 2441: a palm in an arm circle and an elbow in a fold move on from frame to frame, none jumps', async () => {
  clock = 0; const bones = bonesOf(model), bad = [];
  for (const [id, from, to] of [['arm-circles', 30, 30.5], ['arm-circles', 34, 34.5], ['y1-fold', 8.2, 9.4], ['wide-fold', 32.4, 32.9], ['y1-triangle', 4.6, 5]])
    for (const side of ['Left', 'Right']) { let q0, p0, d0, v0; for (let i = Math.round(from * 60); i <= to * 60; i++) {
      pose(i / 60, id, coachMotionAt(id, i / 60)); model.updateMatrixWorld(true); const q = bones[`${side}Hand`].getWorldQuaternion(new THREE.Quaternion()), p = position(model, `${side}ForeArm`).clone(), d = q0 && THREE.MathUtils.radToDeg(q.angleTo(q0)), v = p0 && p.clone().sub(p0);
      if (d0 !== undefined && Math.abs(d - d0) > 3) bad.push(`${id} ${(i / 60).toFixed(2)} s ${side} palm ${d.toFixed(1)}° after ${d0.toFixed(1)}°`);
      if (v0 && v.distanceTo(v0) > .013) bad.push(`${id} ${(i / 60).toFixed(2)} s ${side} elbow ${(v.distanceTo(v0) * 100).toFixed(1)} cm`);
      [q0, p0, d0, v0] = [q, p, d, v]; } }
  assert.deepEqual(bad, []);
});
