// Issue 2031: in 手後背接觸 the lower hand comes in behind her. How the arms turn on the way: arm-behind.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

test('issue 2031: 手後背接觸: the lower hand slides in behind her, not through her', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), l = ALL_LESSONS['reach-behind'], skins = []; model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  const of = (mesh, i) => { const { skinIndex, skinWeight } = mesh.geometry.attributes; let best = 0, most = 0; for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > most) { most = skinWeight.getComponent(i, k); best = skinIndex.getComponent(i, k); } return mesh.skeleton.bones[best]?.name || ''; };
  for (let t = .25; t < 5; t += .25) { pose(t, l.id, coachMotionAt(l.id, t)); model.updateMatrixWorld(true); const hand = [], trunk = [];
    for (const mesh of skins) for (let i = 0; i < mesh.geometry.attributes.position.count; i += 2) { const name = of(mesh, i), to = /^Right(ForeArm|Hand)/.test(name) ? hand : /Arm|Hand|Shoulder|Head|Neck/.test(name) ? null : trunk; if (to) to.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)); }
    for (const p of hand) { let back = Infinity, front = -Infinity; for (const o of trunk) if (Math.abs(o.x - p.x) < .012 && Math.abs(o.y - p.y) < .012) { back = Math.min(back, o.z); front = Math.max(front, o.z); } if (front > back && p.z < front) assert.ok(p.z - back < .015, `${t} s: her hand is ${((p.z - back) * 100).toFixed(1)} cm inside her`); } }
});
