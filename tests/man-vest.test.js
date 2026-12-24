// 阿中's vest: its hem hangs a little over the waist of his shorts; longer, it goes with his legs when they bend.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';

test('issue 2105: 阿中\'s vest covers the waist of his shorts by a little', async () => {
  const model = await loadCharacter('public/coaches/man.glb'); let vest, shorts; model.traverse((o) => { const n = o.isSkinnedMesh && o.geometry.attributes.position.count; if (n === 1474) vest = o; if (n === 668) shorts = o; }); assert.ok(vest && shorts);
  const at = (o, i) => { const v = new THREE.Vector3(); return o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); }, all = (o) => Array.from({ length: o.geometry.attributes.position.count }, (_, i) => at(o, i));
  model.updateMatrixWorld(true); const low = Math.min(...all(vest).map((p) => p.y)), top = Math.max(...all(shorts).map((p) => p.y));
  assert.ok(top - low > .05 && top - low < .075, `the vest's mesh goes ${(top - low).toFixed(3)} m under the top of the shorts' (their pictures end 2 to 3 cm inside: about 1.5 cm is seen over)`);
});
