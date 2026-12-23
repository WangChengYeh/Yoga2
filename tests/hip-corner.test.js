// The outside of the hip of a leg held out to the side (樹式, issue 2060): one line from the pelvis to the thigh, as in the photo, not a corner folded in between.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

/** How far (cm) her outline, seen from the front, stands out from the hip joint, 3 to 7 cm over it: where the corner was. */
function corner(model, side) {
  const sign = side === 'left' ? 1 : -1, bones = {}, v = new THREE.Vector3(), edge = new Map(); model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const joint = bones[side === 'left' ? 'LeftUpLeg' : 'RightUpLeg'].getWorldPosition(new THREE.Vector3());
  model.traverse((o) => { if (!o.isSkinnedMesh) return; const { skinIndex: si, skinWeight: sw } = o.geometry.attributes, body = o.skeleton.bones.map((b) => !/Arm|Hand|Shoulder|Head|Neck|Foot|Toe/.test(b.name));
    for (let i = 0; i < si.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (sw.getComponent(i, c) > sw.getComponent(i, k)) k = c; if (!body[si.getComponent(i, k)]) continue;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); const h = Math.round((v.y - joint.y) * 100), x = (v.x - joint.x) * sign * 100; if (h >= 0 && h <= 14 && x < 22) edge.set(h, Math.max(edge.get(h) ?? -Infinity, x)); } });
  const at = [3, 4, 5, 6, 7].map((h) => edge.get(h)); return at.reduce((a, b) => a + b, 0) / at.length;
}
test('issue 2060: 樹式: no corner folds in at the outside of the lifted hip', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  for (const [t, side] of [[17, 'left'], [44, 'right']]) { const motion = coachMotionAt('y1-tree', t), up = motion.tree.left > .5 ? 'left' : 'right'; pose(t, 'y1-tree', motion); model.updateMatrixWorld(true); const out = corner(model, up); assert.ok(out > 4, `${t} s, ${side}: ${out.toFixed(1)} cm out (0.20.31: 3.5)`); }
});
