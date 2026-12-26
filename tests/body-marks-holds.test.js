// 受力點和用力的肌肉, the three coaches in their holds (src/coach/body/marks.js); a file of its own for the time limit of a file.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { simulate } from '../src/coach/body/simulator.js';
import { stageBones, standFloor } from '../src/coach/body/effort.js';
import { loadPoints, workingMuscles } from '../src/coach/body/marks.js';

test('issue 2060: in a hold her breath does not switch a load on or off, nor a glowing muscle off, for all three coaches; hanging in a fold, 阿橘 stands on both feet alike', async () => {
  for (const file of [undefined, 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const who = await loadCharacter(...(file ? [file] : [])), own = new THREE.Group(); own.add(who); const poseWho = prepareStandingCoach(who), bones = stageBones(who, own);
    const put = (id, t) => { poseWho(t, id, ALL_LESSONS[id].motion(t)); own.updateMatrixWorld(true); }; put('y1-mountain', 0); const floor = standFloor(bones);
    for (const id of ['y1-fold-flex', 'y1-deep-fold', 'y1-triangle', 'y1-warrior-2', 'y1-tree']) {
      const [from, to] = ALL_LESSONS[id].holds[0]; let was = null, lit = {};
      for (let t = from + 1; t < to; t += .5) {
        put(id, t); const r = simulate(bones, { floor }), loads = Object.keys(loadPoints(r)).sort().join(); const now = workingMuscles(r, (k) => k in lit);
        if (was) { assert.equal(loads, was, `${file || 'Luna'} ${id} ${t.toFixed(1)} s`); assert.deepEqual(Object.keys(lit).filter((k) => !(k in now)), [], `${file || 'Luna'} ${id} ${t.toFixed(1)} s: went off`); } was = loads; lit = now;
        if (/fold/.test(id)) { const side = (s) => r.contacts.filter((c) => c.bone.startsWith(s)).reduce((n, c) => n + c.percent, 0); assert.ok(Math.abs(side('Left') - side('Right')) < 6 && !r.contacts.some((c) => c.bone === 'Head'), `${file || 'Luna'} ${id}: left ${side('Left').toFixed(0)}, right ${side('Right').toFixed(0)}`); }
      }
    }
  }
});
