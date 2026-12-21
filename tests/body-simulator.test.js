// 身體模擬器 (#1498, the person, 2026-12-21: 「模擬身體的重量，每個姿勢身體的每個部位承受多少重量」「還要把肌肉的部分找出來，
// 把施力的強度估計出來」「體重是input to simulator」): real poses, checked against what bodies do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach, BODY_MASS as RIG_MASS } from '../src/coach/lesson/rig.js';
import { BODY_MASS } from '../src/coach/body/mass.js';
import { simulate, GRIP } from '../src/coach/body/simulator.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const model = await loadCharacter(), pose = prepareStandingCoach(model);
const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02; // as the gravity check (#1496)
const at = (b) => { const p = position(model, b); return [p.x, p.y, p.z]; };
const sim = (id, t, weightKg = 55) => { pose(t, id, ALL_LESSONS[id].motion(t)); return simulate(at, { floor, weightKg }); };
const on = (r, re) => r.contacts.filter((c) => re.test(c.bone)).reduce((s, c) => s + c.percent, 0);

test('#1498: one table of her weight and what touches the floor (rig, gravity check, simulator)', () => {
  assert.deepEqual(RIG_MASS, BODY_MASS); // the same module (loaded once with its ?v= stamp, once without)
  const gravity = readFileSync(new URL('./helpers/gravity.js', import.meta.url), 'utf8');
  assert.match(gravity, /from '..\/..\/src\/coach\/body\/mass\.js'/);
  assert.doesNotMatch(gravity, /const CONTACT\s*=/);
  assert.doesNotMatch(readFileSync(new URL('../src/coach/lesson/rig.js', import.meta.url), 'utf8'), /BODY_MASS = Object\.freeze/);
});

test('#1498: what each part carries, as bodies do', () => {
  let r = sim('y1-mountain', 10);
  assert.ok(Math.abs(on(r, /^Left/) - 50) < 10, `mountain: feet about even (${on(r, /^Left/).toFixed(0)} %)`);
  assert.ok(r.joints.every((j) => j.level === '輕'), `mountain: every joint light (${r.muscles.map((m) => m.joint + m.percent.toFixed(0)).join(' ')})`);
  r = sim('y1-down-dog', 20); const hands = on(r, /Hand/);
  assert.ok(hands > 30 && hands < 55, `down-dog: hands carry 30–55 % (${hands.toFixed(0)})`);
  r = sim('y1-warrior-2', 15); const feet = [on(r, /^Left/), on(r, /^Right/)];
  assert.ok(Math.min(...feet) > 25, `warrior-2: the back foot carries its share (${feet.map((f) => f.toFixed(0))})`);
  assert.ok(r.muscles[0].muscle === '股四頭肌' && r.muscles[0].joint.endsWith('膝'), 'warrior-2: the bent front knee\'s quadriceps work most');
  r = sim('y1-cobra', 25);
  assert.ok(on(r, /Hand/) < 50 && on(r, /Hips/) > 25, `cobra: she lies on her pelvis, the hands help (${on(r, /Hand/).toFixed(0)} / ${on(r, /Hips/).toFixed(0)})`);
  r = sim('y1-child', 30);
  assert.ok(on(r, /Hand/) < 10 && r.joints.every((j) => j.percent < 40), 'child: resting, not held up by the arms');
  r = sim('y1-tree', 20);
  assert.ok(on(r, /^Right/) > 95, 'tree: all on the standing foot');
});

test('#1498: weight is the input: twice the weight, twice the force, the same effort', () => {
  const a = sim('y1-warrior-2', 15, 50), b = sim('y1-warrior-2', 15, 100);
  for (let i = 0; i < a.joints.length; i++) {
    assert.ok(Math.abs(b.joints[i].nm - 2 * a.joints[i].nm) < .01 * (1 + a.joints[i].nm), a.joints[i].joint);
    assert.ok(Math.abs(b.joints[i].percent - a.joints[i].percent) < .1, a.joints[i].joint);
  }
  assert.ok(Math.abs(b.contacts[0].kg - 2 * a.contacts[0].kg) < .05);
});

// Every lesson, all through: the pushes carry her weight, balance it and stay within the mat's grip. Moments a muscle cannot
// hold (over 100 %) are listed: today only the getting-up from the floor, where she rests on her fingertips (#1498 finding).
test('#1498: every lesson, all through, the floor carries her and only known moments are over her strength', () => {
  const bad = [], over = new Set();
  // Every 3 s and each lesson's last second (getting up), to stay within the quick check's 5 s.
  for (const l of Object.values(ALL_LESSONS)) for (const t of [...Array(Math.floor(l.duration / 3) + 1).keys()].map((k) => k * 3).concat(Math.floor(l.duration) - 3)) {
    const r = sim(l.id, t);
    if (Math.abs(r.carried - 1) > .02) bad.push(`${l.id} ${t}s carried ${r.carried.toFixed(2)}`);
    if (r.unbalanced > .025) bad.push(`${l.id} ${t}s weight ${(r.unbalanced * 100).toFixed(1)} cm off`);
    for (const c of r.contacts) if (c.grip > GRIP + 1e-6) bad.push(`${l.id} ${t}s ${c.name} grip ${c.grip.toFixed(2)}`);
    if (r.muscles[0]?.percent > 100) over.add(l.id);
  }
  assert.deepEqual(bad, []);
  assert.deepEqual([...over].sort(), ['y1-cat-cow', 'y1-child', 'y1-cobra', 'y1-down-dog']);
});

// #1498 「大腿、手臂出力？膝蓋受力？」: what presses on each joint, against what is measured in people (single-leg stance: the
// hip about 2.5–3 times the body's weight; squats and lunges: the knee 2–3 times; standing on both: under one).
test('#1498: what presses on the knees and hips, as measured in people', () => {
  const j = (r, n) => r.joints.find((x) => x.joint === n);
  let r = sim('y1-mountain', 10);
  assert.ok(j(r, '左膝').times < .8 && j(r, '右膝').times < .8, `mountain: knees under her weight (${j(r, '左膝').times.toFixed(1)})`);
  r = sim('y1-tree', 20);
  assert.ok(j(r, '右髖').times > 2.2 && j(r, '右髖').times < 3.5, `tree: the standing hip 2.2–3.5 × (${j(r, '右髖').times.toFixed(1)})`);
  r = sim('y1-squat', 10);
  assert.ok(j(r, '左膝').times > 1.5 && j(r, '左膝').times < 4, `squat: knees 1.5–4 × (${j(r, '左膝').times.toFixed(1)})`);
  r = sim('y1-warrior-2', 15);
  assert.ok(j(r, '右膝').times > 2 && j(r, '右膝').times > 2 * j(r, '左膝').times, 'warrior-2: the bent front knee carries most');
  const a = sim('y1-squat', 10, 50), b = sim('y1-squat', 10, 100);
  assert.ok(Math.abs(j(b, '左膝').kg - 2 * j(a, '左膝').kg) < .5, 'twice the weight, twice the load');
});
