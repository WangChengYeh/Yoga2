// 受力點 on the way down to the mat and up again (src/coach/body/marks.js); a file of its own for the time limit of a file.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { bonesOf } from '../src/show-kit/bones.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { simulate } from '../src/coach/body/simulator.js';
import { stageBones, standFloor } from '../src/coach/body/effort.js';
import { createBodyMarks } from '../src/coach/body/marks.js';

const model = await loadCharacter(), stage = new THREE.Group(); stage.add(model);
const pose = prepareStandingCoach(model), at = stageBones(model, stage), rest = standFloor(at);

test('issue 2150: down to the mat and up again the circles go with her feet, knees and hands, though they are worked out twice a second: they lay half a metre away on the bare mat', () => {
  for (const id of ['y1-cat-cow', 'y1-cobra', 'y1-warrior-2']) {
    const marks = createBodyMarks({ stage, model }), bones = bonesOf(model), v = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Vector3(), l = ALL_LESSONS[id]; let result = null, worst = 0, where = '', n = 0;
    for (let t = 8; t < Math.min(l.duration, 60); t += 1 / 15) {
      pose(t, id, l.motion(t)); stage.updateMatrixWorld(true); if (n++ % 8 === 0) result = simulate(at, { floor: rest }); marks.update(result, t);
      for (let i = 0; i < marks.loads.count; i++) { marks.loads.getMatrixAt(i, m); c.setFromMatrixPosition(m); const off = Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'Hips', 'Spine2', 'Head'].filter((k) => bones[k]).map((k) => { stage.worldToLocal(bones[k].getWorldPosition(v)); return Math.hypot(v.x - c.x, v.z - c.z) - (k === 'Head' ? .15 : 0) /* her forehead, from the joint at the top of the neck */; })); if (off > worst) { worst = off; where = `${id} ${t.toFixed(1)} s`; } }
    }
    assert.ok(worst < .13, `${where}: ${(worst * 100).toFixed(0)} cm from her nearest joint`); marks.dispose();
  }
});
