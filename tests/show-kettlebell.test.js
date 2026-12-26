// 健身房's kettlebell, with every coach of the app: what is seen of it, measured on the skin (issue 2070).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { loadCharacter } from './helpers/character.js';
import { inside, nearest, COACH_FILES } from './helpers/inside.js';

test('issue 2070: the kettlebell: both hands on its handle, down between her thighs and up again, and neither hands, arms nor bell go into her body, with every coach', async () => {
  const W = await import('../src/shows/workout.js');
  for (const path of COACH_FILES) {
    const model = await loadCharacter(path), stage = new THREE.Group(), world = new THREE.Group(); stage.add(model); world.add(stage); world.updateMatrixWorld(true);
    const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await W.default.build({ THREE, rig }), bell = world.getObjectByName('Yoga2Kettlebell'), w = n => rig.where(n, new THREE.Vector3());
    player.frame(9.3, .5); const foot = w('LeftFoot');
    for (const t of [9.3, 9.6, 9.7, 9.76, 9.8, 9.85, 9.92, 10.05, 10.2, 10.35]) {
      player.frame(t, .5); world.updateMatrixWorld(true); const at = `${path} ${t} s`, bar = bell.localToWorld(new THREE.Vector3(0, .16, 0));
      const { inside: hidden, of } = inside(model, /ForeArm|Hand/, /Arm|Hand|Shoulder|Neck|Head/); assert.ok(of > 300 && !hidden, `${at}: ${hidden} of ${of} points of her hands and forearms are in her body`);
      const gap = nearest(model, /Leg|Hips|Spine/, bell.position) - W.BELL; assert.ok(gap > .02, `${at}: ${(gap * 100).toFixed(1)} cm between the bell and her`); assert.ok(bell.position.y > W.BELL, `${at}: the bell is over the floor`);
      for (const side of ['Left', 'Right']) { const far = w(`${side}HandMiddle1`).distanceTo(bar); assert.ok(far < .06, `${at}: ${side}: ${(far * 100).toFixed(1)} cm from the handle`); }
      assert.ok(Math.hypot(w('LeftFoot').x - foot.x, w('LeftFoot').z - foot.z) < .03, `${at}: her feet stay where they are`);
    }
    player.frame(10.05, .5); assert.ok(w('LeftHandMiddle1').y < w('LeftUpLeg').y - .1, `${path}: at the bottom her hands are under her hips`);
    player.dispose(); rig.end();
  }
});
