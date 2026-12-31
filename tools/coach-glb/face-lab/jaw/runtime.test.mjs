import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { createSingingMouth } from '../../../../src/coach/watch/sing-mouth.js';

test('issue 2980: production Luna sings through all seven channels and returns to rest', async () => {
  const luna = await loadCharacter(), sing = createSingingMouth(luna);
  const meshes = [];
  luna.traverse(m => { if (m.isSkinnedMesh) meshes.push(m); });
  assert.ok(meshes.length && sing.hasNarrow && sing.hasVisemes);
  const names = ['mouthOpen', 'mouthClosed', 'viseme_ee', 'viseme_oh', 'viseme_ou', 'mouthSmile', 'mouthNarrow'];
  const peak = names.map(() => 0);
  for (const m of meshes) assert.deepEqual(names.map(k => m.morphTargetDictionary[k]), names.map((_, i) => i));
  for (let frame = 0; frame < 300; frame++) {
    const t = frame / 30;
    sing.update({ t, speaking: t < 8, text: '啊霓我步！', lineStart: 0, lineEnd: 8, energy: t < 8 ? .9 : 0, smile: .4 });
    const w = meshes[0].morphTargetInfluences;
    for (const m of meshes) assert.deepEqual(m.morphTargetInfluences, w);
    assert.ok(w.slice(2, 5).filter(x => x > 0).length <= 1);
    w.forEach((v, i) => {
      assert.ok(v >= 0 && v <= [.60, 1, .55, .85, .85, .48, .96][i]);
      peak[i] = Math.max(peak[i], v);
    });
  }
  assert.ok(peak.every(v => v > .1), JSON.stringify(peak));
  sing.reset();
  for (const m of meshes) assert.deepEqual(m.morphTargetInfluences, [0, 1, 0, 0, 0, 0, 0]);
});
