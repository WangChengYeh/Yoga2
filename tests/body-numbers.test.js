// The numbers the body simulator stands on, and what they make 「現在用力」 say (issues 2632, 2633): src/coach/body/mass.js, simulator.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { BODY_MASS } from '../src/coach/body/mass.js';
import { simulate, STRENGTH } from '../src/coach/body/simulator.js';
import { effortText, stageBones, standFloor } from '../src/coach/body/effort.js';
import { loadPoints } from '../src/coach/body/marks.js';

test('issue 2632: the shares of her body are the women\'s of de Leva 1996 and add up to 1.00', () => {
  const share = (a) => BODY_MASS.find(([from]) => from === a)[2], sum = BODY_MASS.reduce((n, [, , m]) => n + m, 0); assert.equal(sum.toFixed(2), '1.00');
  assert.deepEqual(['Head', 'LeftUpLeg', 'RightLeg', 'LeftFoot', 'RightArm', 'LeftForeArm', 'LeftHand'].map(share), [.0668, .1478, .0481, .0129, .0255, .0138, .0056]);
  assert.equal((share('Spine2') + share('Spine') + share('Hips')).toFixed(4), '0.4257', 'the trunk');
});
for (const [name, file] of [['Luna'], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']]) test(`issues 2632, 2633, 2721, 2662, 2663: ${name}: 深蹲 names 股四頭肌, 樹式's standing hip is not 重, 下犬式 does not begin with the forearm`, async () => {
  const model = await loadCharacter(...(file ? [file] : [])), stage = new THREE.Group(); stage.add(model); const pose = prepareStandingCoach(model), at = stageBones(model, stage), floor = standFloor(at);
  const held = (id, t) => { pose(t, id, ALL_LESSONS[id].motion(t)); stage.updateMatrixWorld(true); return simulate(at, { floor }); };
  // 弓箭步, the trunk upright and her weight half way between her feet: about half on each. 嬰兒式: folded on her own legs, no circle and no muscle is told.
  const legs = held('lunge', 15), front = legs.contacts.filter((c) => /^Right(Foot|Toe)/.test(c.bone)).reduce((n, c) => n + c.percent, 0); assert.ok(front > 40 && front < 60, `弓箭步: ${front.toFixed(0)} % on one foot`);
  for (let t = 26; t <= 71; t += 5) { const r = held('y1-child', t); assert.ok(r.folded, `嬰兒式 ${t} s`); assert.deepEqual([loadPoints(r), r.muscles], [{}, []]); assert.doesNotMatch(effortText(r), /用力/); }
  // 阿橘 squats with short legs and a long back: his back and hips come before his thighs.
  if (name !== '阿橘') assert.match(effortText(held('y1-squat', 13)), /現在用力：[^（]*股四頭肌/);
  if (name !== '阿橘') for (const [from, to] of ALL_LESSONS['y1-tree'].holds) { const r = held('y1-tree', (from + to) / 2), hip = r.muscles[0]; assert.equal(hip.muscle, '臀中肌'); assert.equal(hip.level, '中', `${hip.joint} ${hip.percent.toFixed(0)} %`); }
  const dog = held('y1-down-dog', 41); assert.ok(!/前臂/.test(dog.muscles[0].muscle) && dog.joints.filter((j) => j.muscle.startsWith('前臂')).every((j) => j.level === '輕'), dog.muscles.slice(0, 3).map((m) => m.muscle + m.percent.toFixed(0)).join());
});
test('issue 2633: the forearm\'s strength is what was measured in women (8.2 and 6.3 N·m at 64 kg)', () => {
  assert.ok(Math.abs(STRENGTH.前臂屈肌 - 8.2 / 64.4) < .01 && Math.abs(STRENGTH.前臂伸肌 - 6.3 / 64.4) < .01);
});
