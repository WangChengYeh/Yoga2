// 阿中's vest: its hem hangs a little over the waist of his shorts; longer, it goes with his legs when they bend.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { bonesOf } from '../src/show-kit/bones.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';

test('issue 2105: 阿中\'s vest covers the waist of his shorts by a little', async () => {
  const model = await loadCharacter('public/coaches/man.glb'); let vest, shorts; model.traverse((o) => { const n = o.isSkinnedMesh && o.geometry.attributes.position.count; if (n === 1474) vest = o; if (n === 668) shorts = o; }); assert.ok(vest && shorts);
  const at = (o, i) => { const v = new THREE.Vector3(); return o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); }, all = (o) => Array.from({ length: o.geometry.attributes.position.count }, (_, i) => at(o, i));
  model.updateMatrixWorld(true); const low = Math.min(...all(vest).map((p) => p.y)), top = Math.max(...all(shorts).map((p) => p.y));
  assert.ok(top - low > .05 && top - low < .075, `the vest's mesh goes ${(top - low).toFixed(3)} m under the top of the shorts' (their pictures end 2 to 3 cm inside: about 1.5 cm is seen over)`);
});
test('issue 2669: bent forward, in 下犬式 and in 深蹲 the hem stays on 阿中\'s hips: it went 4 cm down with his thighs, in teeth', async () => {
  const model = await loadCharacter('public/coaches/man.glb'), pose = prepareStandingCoach(model), hips = bonesOf(model).Hips; let vest; model.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.position.count === 1474) vest = o; }); assert.ok(vest);
  const at = vest.geometry.attributes.position, hem = Array.from({ length: at.count }, (_, i) => i).filter((i) => at.getY(i) < 1.04), v = new THREE.Vector3(); assert.ok(hem.length > 50, `${hem.length} points`);
  const onHips = (id, t) => { pose(t, id, ALL_LESSONS[id].motion(t)); model.updateMatrixWorld(true); return hem.map((i) => hips.worldToLocal(vest.getVertexPosition(i, v).applyMatrix4(vest.matrixWorld)).toArray()); };
  const stands = onHips('y1-mountain', 10), size = hips.getWorldScale(v).x;
  for (const [id, t] of [['y1-fold', 21], ['y1-down-dog', 37], ['y1-squat', 13]]) { const off = Math.max(...onHips(id, t).map((p, k) => Math.hypot(...p.map((x, a) => x - stands[k][a])))) * size * 100; assert.ok(off < 1, `${id} ${t} s: ${off.toFixed(1)} cm from where it is on his hips when he stands`); }
});
