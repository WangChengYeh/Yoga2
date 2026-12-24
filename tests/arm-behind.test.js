// 0.20.24 (issue 2031): 手後背接觸 has the deepest elbows (165°). Each arm's way in turned the crease over half way, and the upper arm was wrung to .4 of its
// width at once. A shoulder turns a quarter at most, and the way in needs no more: up like 仙人掌 and back, or out behind the hips and in along the back.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { armWidth, least } from './helpers/arm-width.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const find = (model, name) => { let b; model.traverse((o) => { if (o.isBone && o.name === name) b = o; }); return b; };
const coaches = { Luna: undefined, 阿中: 'public/coaches/man.glb', 阿橘: 'public/coaches/orange.glb' };

for (const [name, path] of Object.entries(coaches)) test(`issue 2031: ${name}, 手後背接觸: the upper arm turns one way only, a step at a time, and is never wrung thin`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), l = ALL_LESSONS['reach-behind'], q = new THREE.Quaternion(), was = {};
  pose(0, l.id, coachMotionAt(l.id, 0)); model.updateMatrixWorld(true); const width = armWidth(model), arm = { Left: find(model, 'LeftArm'), Right: find(model, 'RightArm') };
  for (let t = 0; t <= l.duration; t += .1) { pose(t, l.id, coachMotionAt(l.id, t)); model.updateMatrixWorld(true);
    for (const [side, w] of Object.entries(width())) { arm[side].getWorldQuaternion(q); if (was[side]) assert.ok(q.angleTo(was[side]) < .35, `${side} ${t.toFixed(1)} s: the upper arm turns ${(q.angleTo(was[side]) * 180 / Math.PI).toFixed(0)}° in a tenth of a second`); was[side] = q.clone();
      assert.ok(w > least(name, l.id), `${side} ${t.toFixed(1)} s: the upper arm is ${w.toFixed(2)} of its width`); } }
});

test('issue 2031: 手後背接觸: the lower hand slides in behind her, not through her', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), l = ALL_LESSONS['reach-behind'], skins = []; model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  const of = (mesh, i) => { const { skinIndex, skinWeight } = mesh.geometry.attributes; let best = 0, most = 0; for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > most) { most = skinWeight.getComponent(i, k); best = skinIndex.getComponent(i, k); } return mesh.skeleton.bones[best]?.name || ''; };
  for (let t = .25; t < 5; t += .25) { pose(t, l.id, coachMotionAt(l.id, t)); model.updateMatrixWorld(true); const hand = [], trunk = [];
    for (const mesh of skins) for (let i = 0; i < mesh.geometry.attributes.position.count; i += 2) { const name = of(mesh, i), to = /^Right(ForeArm|Hand)/.test(name) ? hand : /Arm|Hand|Shoulder|Head|Neck/.test(name) ? null : trunk; if (to) to.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)); }
    for (const p of hand) { let back = Infinity, front = -Infinity; for (const o of trunk) if (Math.abs(o.x - p.x) < .012 && Math.abs(o.y - p.y) < .012) { back = Math.min(back, o.z); front = Math.max(front, o.z); } if (front > back && p.z < front) assert.ok(p.z - back < .015, `${t} s: her hand is ${((p.z - back) * 100).toFixed(1)} cm inside her`); } }
});
