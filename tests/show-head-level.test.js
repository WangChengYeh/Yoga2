import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';

// Issue 562 「看房頭抬好高」「正常要直視人家,現在都抬頭」: the shows' rest pose carried her head 21° up.
async function coach() {
  const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model); stage.updateMatrixWorld(true);
  let head; model.traverse(o => { if (o.isBone && o.name.endsWith('Head')) head ||= o; });
  const face = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).invert());
  const up = () => { stage.updateMatrixWorld(true); return Math.asin(face.clone().applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).y) * 180 / Math.PI; };
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  return { rig, up };
}

test('issue 562: in the shows\' rest pose her face is level, as loaded', async () => {
  const { up } = await coach();
  assert.ok(Math.abs(up()) < 2, `head ${up().toFixed(1)}° up at the shows' rest`);
});

test('issue 562: through 看房 her head is never lifted (under 8° up; her bow down is hers)', async () => {
  const { rig, up } = await coach();
  const show = (await import('../src/shows/house.js')).default, built = await show.build({ rig });
  for (let s = 0; s < show.seconds; s += .5) { built.frame(s, 428 / 926); assert.ok(up() < 8 && up() > -30, `${s} s: head ${up().toFixed(1)}° up`) /* her bow is 26° down */; }
});
