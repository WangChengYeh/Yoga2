// 阿橘's 三角式 as the page plays it, breathing: the marks at the front and the back of the neck took turns (issue 2043).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt, coachTurn } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { simulate } from '../src/coach/body/simulator.js';
import { stageBones, standFloor } from '../src/coach/body/effort.js';
import { workingMuscles } from '../src/coach/body/marks.js';

test('issue 2043: 阿橘, 三角式: a neck held sideways is held by its front and its back together, and neither mark comes and goes', async () => {
  const model = await loadCharacter('public/coaches/orange.glb'), stage = new THREE.Group(); stage.add(model); let clock = 0;
  const pose = prepareStandingCoach(model, { life: () => clock }), at = stageBones(model, stage), id = 'y1-triangle';
  for (const [from, to] of ALL_LESSONS[id].holds) { let lit = null;
    for (let t = from; t <= to; t += .25) { clock = t; pose(t, id, coachMotionAt(id, t)); stage.updateMatrixWorld(true); const result = simulate(at, { floor: 0 }), now = workingMuscles(result, (k) => k in (lit || {})), neck = Object.keys(now).filter((k) => /頸/.test(k)).sort().join();
      const work = result.muscles.filter((m) => /頸/.test(m.muscle)); assert.ok(work.some((m) => m.percent > 4), `${t.toFixed(2)} s: her neck does hold her head`);
      if (lit) assert.equal(neck, Object.keys(lit).filter((k) => /頸/.test(k)).sort().join(), `${t.toFixed(2)} s: a neck mark came or went`); lit = now; } }
});

test('issue 2130: 阿橘, 三角式: with his breathing the front of his shins glows steadily: no weight goes to and fro between heel and ball at one limit', async () => {
  const model = await loadCharacter('public/coaches/orange.glb'), stage = new THREE.Group(); stage.add(model); let clock = 0;
  const pose = prepareStandingCoach(model, { life: () => clock }), at = stageBones(model, stage), floor = standFloor(at), id = 'y1-triangle', bad = [];
  for (const [from, to] of ALL_LESSONS[id].holds) { let last = null;
    for (let t = from; t <= to; t += .1) { clock = t; const motion = coachMotionAt(id, t); stage.rotation.set(0, coachTurn(motion), 0); pose(t, id, motion); stage.updateMatrixWorld(true); const now = simulate(at, { floor }).contacts.filter((c) => /Foot$/.test(c.bone)).map((c) => c.percent);
      if (last) now.forEach((x, i) => { if (Math.abs(x - last[i]) > 3) bad.push(`${t.toFixed(1)} s: a heel from ${last[i].toFixed(0)} to ${x.toFixed(0)} %`); }); last = now; } }
  assert.deepEqual(bad.slice(0, 6), []);
});
