import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { danceAt } from '../src/coach/roam/dance/choreo.js';

test('issue 3038: 大肥魚 stands centred and both hands can open, point and close', async (t) => {
  const model = await loadCharacter('public/coaches/da-fei-yu.glb'), pose = prepareStandingCoach(model);
  const at = (name) => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  pose(0);
  model.updateMatrixWorld(true);
  const hips = at('Hips'), left = at('LeftFoot'), right = at('RightFoot');
  assert.ok(Math.hypot(hips.x, hips.z) < .001);
  assert.ok(Math.abs(left.x + right.x) < .001 && Math.abs(left.z - right.z) < .001);

  // Hold the same arm pose throughout. Measure actual skin in wrist space,
  // so a rigid hand rotating at the wrist cannot pass as a finger curling.
  let skin;
  model.traverse((o) => { if (o.isSkinnedMesh && o.material.name === 'skin') skin = o; });
  const { skinIndex, skinWeight } = skin.geometry.attributes;
  const fingers = new Map();
  for (let i = 0; i < skinIndex.count; i++) for (let j = 0; j < 4; j++) {
    const name = skin.skeleton.bones[skinIndex.getComponent(i, j)].name;
    if (!/Hand(Thumb|Index|Middle|Ring|Pinky)3$/.test(name) || skinWeight.getComponent(i, j) < .5) continue;
    if (!fingers.has(name)) fingers.set(name, []);
    fingers.get(name).push(i);
  }
  assert.equal(fingers.size, 10);
  function tips(hand) {
    const dance = danceAt('arms', 24, 1, 'da-fei-yu');
    for (const side of ['left', 'right']) dance.arms[side] = [[{ u: [1, 0, 0], f: [1, 0, 0], p: [0, -1, 0], hand }, 1]];
    pose(0, 'reach', { armAngle: .14, lean: 0, depth: 0, dance });
    model.updateMatrixWorld(true);
    const result = {};
    for (const [name, points] of fingers) {
      const wrist = model.getObjectByName(name.startsWith('Left') ? 'LeftHand' : 'RightHand');
      const local = points.map((i) => wrist.worldToLocal(skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld)));
      result[name] = new THREE.Box3().setFromPoints(local).getCenter(new THREE.Vector3());
    }
    return result;
  }
  const flat = tips('flat'), fist = tips('fist'), point = tips('point');
  for (const name of fingers.keys()) {
    const closed = flat[name].distanceTo(fist[name]), pointing = flat[name].distanceTo(point[name]);
    t.diagnostic(`${name} fist ${(closed * 1000).toFixed(1)} mm, point ${(pointing * 1000).toFixed(1)} mm`);
    assert.ok(closed > .01, name);
    assert.ok(name.includes('Index') ? pointing < closed / 4 : pointing > .01, name);
  }
});
