// The small things in a pose that show from across the mat (issue 2441): the feet stay where they stand while she sways, what she rests on is as much
// on her left as on her right where the pose is, and no palm or elbow changes its speed in one frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { simulate } from '../src/coach/body/simulator.js';
import { loadPoints, workingMuscles } from '../src/coach/body/marks.js';
import { skinLow, standFloor } from '../src/coach/body/mass.js';

const LUNA = 'public/models/luna-v2.glb', bonesOf = (model) => { const all = {}; model.traverse((b) => { if (b.isBone) all[b.name.replace(/^.*:/, '').replace(/^mixamorig/, '')] = b; }); return all; };

test('issue 2441: her feet stay on their place through 10 s of a hold, on both feet and on one', async () => {
  const model = await loadCharacter(LUNA); let clock = 0; const pose = prepareStandingCoach(model, { life: () => clock }), bad = [];
  for (const [id, t, feet] of [['y1-mountain', 22, ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']], ['reach', 8, ['LeftFoot', 'RightFoot']], ['y1-tree', 17, null], ['y1-tree', 44, null]]) {
    const at = {}, hips = []; for (clock = 0; clock < 10; clock += .25) { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); hips.push(position(model, 'Hips').x);
      const on = feet || [position(model, 'LeftFoot').y < position(model, 'RightFoot').y ? 'LeftFoot' : 'RightFoot']; for (const n of on) (at[n] ||= []).push(position(model, n).clone()); }
    for (const [n, all] of Object.entries(at)) { const cm = Math.max(...all.map((p) => p.distanceTo(all[0]))) * 100; if (cm > .5) bad.push(`${id} ${t} s ${n} ${cm.toFixed(1)} cm`); }
    assert.ok(Math.max(...hips) - Math.min(...hips) > .005, `${id}: she still sways`);
  }
  assert.deepEqual(bad, []);
});

test('issue 2441: 嬰兒式 and 眼鏡蛇式 — the load circles and the working muscles are on both her sides', async () => {
  const model = await loadCharacter(LUNA), pose = prepareStandingCoach(model), bones = bonesOf(model), at = (n) => position(model, n).toArray(), bad = []; at.skin = (n) => skinLow(bones[n]);
  const put = (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); }; put('y1-mountain', 0); const floor = standFloor(at);
  const other = (k) => k.replace(/^Left|^Right/, (s) => (s === 'Left' ? 'Right' : 'Left'));
  for (const [id, times] of [['y1-child', [15, 30, 45]], ['y1-cobra', [3, 5.5, 7, 12, 18, 25]]]) { at.resting = undefined; for (const t of times) { put(id, t); const r = simulate(at, { floor });
    for (const [what, most, all] of [['load', 4, Object.fromEntries(Object.entries(loadPoints(r)).map(([k, v]) => [k, v.percent]))], ['muscle', 6, workingMuscles(r, () => true)]])
      for (const k in all) if (/^(Left|Right)/.test(k) && Math.abs(all[k] - (all[other(k)] || 0)) > most) bad.push(`${id} ${t} s ${what} ${k} ${all[k].toFixed(0)} : ${(all[other(k)] || 0).toFixed(0)}`); } }
  assert.deepEqual(bad, []);
});

test('issue 2441: a palm in an arm circle and an elbow in a fold move on from frame to frame, none jumps', async () => {
  const model = await loadCharacter(LUNA), pose = prepareStandingCoach(model), bones = bonesOf(model), bad = [];
  for (const [id, from, to] of [['arm-circles', 8, 9], ['arm-circles', 30, 31], ['arm-circles', 34, 35], ['y1-fold', 8, 9.4], ['y1-fold', 36, 37.2], ['wide-fold', 32, 33], ['y1-triangle', 4.4, 5.4]])
    for (const side of ['Left', 'Right']) { let q0, p0, d0, v0; for (let i = Math.round(from * 60); i <= to * 60; i++) {
      pose(i / 60, id, coachMotionAt(id, i / 60)); model.updateMatrixWorld(true); const q = bones[`${side}Hand`].getWorldQuaternion(new THREE.Quaternion()), p = position(model, `${side}ForeArm`).clone(), d = q0 && THREE.MathUtils.radToDeg(q.angleTo(q0)), v = p0 && p.clone().sub(p0);
      if (d0 !== undefined && Math.abs(d - d0) > 3) bad.push(`${id} ${(i / 60).toFixed(2)} s ${side} palm ${d.toFixed(1)}° after ${d0.toFixed(1)}°`);
      if (v0 && v.distanceTo(v0) > .013) bad.push(`${id} ${(i / 60).toFixed(2)} s ${side} elbow ${(v.distanceTo(v0) * 100).toFixed(1)} cm`);
      [q0, p0, d0, v0] = [q, p, d, v]; } }
  assert.deepEqual(bad, []);
});
