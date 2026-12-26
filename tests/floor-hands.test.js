// What bears her stays where it is on the mat: her feet on the way down and up, her hands from when they first come down (coach/lesson/rig.js floorPose).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { motionAt } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { createPracticeMat, turnPracticeMat, placeStage } from '../src/devices/display/stage.js';

test('issue 2585: down to the mat, through every pose and up again her feet, then her hands, stay where they bear her (her hands slid 28 cm), and she is on her mat', async () => {
  for (const file of ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model), bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] ??= o; });
    const v = new THREE.Vector3(), z = (n) => bones[n].getWorldPosition(v).z, half = .825, back = pose.matBack();
    for (const l of Object.values(ALL_LESSONS)) if (l.side) {
      const range = {}, see = (n) => { const r = range[n] ??= [Infinity, -Infinity], at = z(n); r[0] = Math.min(r[0], at); r[1] = Math.max(r[1], at); }, [on, out] = [l.holds[0][0], l.holds.at(-1)[1]];
      for (let t = on - 20; t < out + 6; t += t < on + 1 || t > out - 1 ? .1 : 2) {
        const m = motionAt(l.id, t); pose(t, l.id, m); model.updateMatrixWorld(true); const down = m.floor?.on || 0;
        if (down < 1) see('LeftToeBase'); else for (const n of ['LeftHand', 'RightHand']) see(n);
        if (down >= 1) for (const n of ['LeftHandMiddle3', 'LeftToeBase']) if (bones[n]) assert.ok(Math.abs(z(n) + back) < half + .02, `${file} ${l.id} ${t.toFixed(1)}s: ${n} ${((Math.abs(z(n) + back) - half) * 100).toFixed(1)} cm off the mat`);
      }
      assert.equal(Object.keys(range).length, 3); for (const [n, [a, b]] of Object.entries(range)) assert.ok(b - a < .01, `${file} ${l.id} ${n} slides ${((b - a) * 100).toFixed(1)} cm`);
    }
  }
});
test('issue 2585: in a floor lesson the mat lies back from under her feet, and its middle comes to the middle of the picture as she goes down', () => {
  const stage = new THREE.Group(), mat = createPracticeMat(), at = new THREE.Vector3(); stage.add(mat);
  for (let i = 0; i < 60; i++) turnPracticeMat(stage, false, 1 / 60, .5); assert.ok(Math.abs(mat.position.z + .5) < .01);
  placeStage(stage, 0, 0); assert.equal(stage.position.length(), 0, 'standing she is in the middle');
  placeStage(stage, Math.PI / 2, 1); stage.updateMatrixWorld(true); mat.getWorldPosition(at); assert.ok(Math.hypot(at.x, at.z) < 1e-6, 'down, the mat is');
  for (let i = 0; i < 60; i++) turnPracticeMat(stage, false, 1 / 60); assert.ok(Math.abs(mat.position.z) < .01, 'and back for the next lesson');
});
