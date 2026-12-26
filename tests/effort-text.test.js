// 現在用力 (#1498 「都要」): the app's hint bar names the coach's hardest-working muscles now, from the body simulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { createEffort, effortText, stageBones, standFloor, EFFORT_MS } from '../src/coach/body/effort.js';

test('issue 1498: 現在用力 names the muscles at work, the hardest first; nothing when she rests', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), stage = model.parent || model;
  const at = stageBones(model, stage), rest = standFloor(at);
  let time = 0; const effort = createEffort({ positions: at, floor: () => rest, now: () => time });
  pose(15, 'y1-warrior-2', ALL_LESSONS['y1-warrior-2'].motion(15)); model.updateMatrixWorld(true);
  assert.match(effort(), /^現在用力：右膝股四頭肌/);
  pose(1, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(1)); model.updateMatrixWorld(true);
  assert.match(effort(), /股四頭肌/, 'within EFFORT_MS the last answer stands');
  time += EFFORT_MS; assert.equal(effort(), '', 'mountain, arms down: nothing at 20 % or more, nothing pulled long');
  pose(12, 'y1-fold', ALL_LESSONS['y1-fold'].motion(12)); model.updateMatrixWorld(true); time += EFFORT_MS;
  assert.match(effort(), /　伸展：腿後肌群/, 'fold: the hamstrings pulled long');
  assert.equal(effortText({ muscles: [{ joint: '左髖', muscle: '臀中肌', percent: 50, level: '重' }, { joint: '腰', muscle: '豎脊肌', percent: 25, level: '中' }, { joint: '頸', muscle: '頸後肌群', percent: 21, level: '中' }] }),
    '現在用力：左髖臀中肌（重）、腰豎脊肌、頸後肌群（中）', 'muscles of one level share its word');
  assert.equal(effortText({ muscles: [], stretch: [{ muscle: '腿後肌群', side: '左', percent: 100 }, { muscle: '腿後肌群', side: '右', percent: 100 }, { muscle: '小腿後側', side: '左', percent: 70 }, { muscle: '臀大肌', side: '左', percent: 40 }] }),
    '伸展：腿後肌群、小腿後側');
  void position;
});

test('issue 1498: the hint bar takes 現在用力 among the lesson\'s turns, and the app gives it from her pose', () => {
  assert.match(readFileSync(new URL('../src/devices/bars/hint.js', import.meta.url), 'utf8'), /effort=String\(getEffort\(\)\|\|''\),/);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /coachEffort=createEffort\(\{positions:at,floor:\(\)=>rest,mirrored:\(\)=>!courseFrame\(state\.time\)\.lesson\.side\}\)/);
  assert.match(app, /getEffort:\(\)=>coachEffort\?\.\(\)\|\|''/);
});

// 鏡子跟練 (lesson/course.js): she faces the person and does their right with her left. The person, 2026-12-22, on 樹式: the cue said
// 「右腳往下踩」 while this line named 左髖 and 左膝.
test('issue 1871: 現在用力 names the person\'s own side, as the cue does, not hers', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), stage = model.parent || model;
  const at = stageBones(model, stage), rest = standFloor(at);
  let time = 0, id; const effort = createEffort({ positions: at, floor: () => rest, mirrored: () => !ALL_LESSONS[id].side, now: () => time });
  const line = (lesson, t) => { id = lesson; time += EFFORT_MS; pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); return effort(); };
  const { holds } = ALL_LESSONS['y1-tree']; assert.equal(holds.length, 4, 'each side: the hands before the chest, then up');
  for (const [from, to] of holds) {
    const t = (from + to) / 2, { tree } = ALL_LESSONS['y1-tree'].motion(t), stands = tree.left > tree.right ? '右' : '左'; // the lesson's own sides are the person's
    const text = line('y1-tree', t), sides = text.match(/[左右](?=髖|膝|踝)/g) || [];
    assert.ok(sides.length, `${t}s: ${text}`); assert.equal(sides[0], stands, `${t}s, standing on the person's ${stands}: ${text}`); // the heaviest first: the standing hip; the raised leg's hip is held too
    assert.doesNotMatch(text, new RegExp(`${stands}髖髂腰肌`), `the raised leg is the other one: ${text}`);
    const hers = effort.result().muscles[0].joint[0]; assert.notEqual(hers, stands, 'what is drawn on her stays on her own side');
  }
  const muscles = [{ joint: '左髖', muscle: '臀中肌', percent: 50, level: '重' }, { joint: '腰', muscle: '豎脊肌', percent: 25, level: '中' }];
  assert.equal(effortText({ muscles }, { mirrored: true }), '現在用力：右髖臀中肌（重）、腰豎脊肌（中）', 'the trunk has no side');
  assert.equal(effortText({ muscles }), '現在用力：左髖臀中肌（重）、腰豎脊肌（中）', 'a floor lesson is not mirrored');
});

// ChengYeh, 2026-12-25: 「三角式做得穩不穩，不只是手能不能碰到腳，而是身體有沒有一起合作」.
test('issue 2268: 三角式: the line names the trunk with the two hips, and the lesson tells of the back, the hips, the hands and the neck', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), stage = model.parent || model, at = stageBones(model, stage), rest = standFloor(at), id = 'y1-triangle', l = ALL_LESSONS[id];
  let time = 0; const effort = createEffort({ positions: at, floor: () => rest, mirrored: () => true, now: () => time });
  for (const [from, to] of l.holds) { const t = (from + to) / 2; time += EFFORT_MS; pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true);
    const [work] = effort().split('　'); for (const m of ['臀大肌', '臀中肌', '腹斜肌']) assert.ok(work.includes(m), `${t} s: ${m} in ${work}`); assert.ok(work.length <= 30, work); }
  for (const words of ['不硬壓', '背不拱', '臀部不往後推', '不抬頭']) assert.ok(l.caution.includes(words), words);
  for (const part of ['核心', '肩膀', '臀中肌', '頸部']) assert.ok(l.muscle.includes(part), part);
});

// Every fold: 「現在用力：右髖臀大肌、左髖臀大肌、左膝腿後肌群（中）」 for the whole hold, as if the right knee did nothing.
test('issue 2150: 現在用力: left and right that work as hard as each other are told as one, never one knee alone', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), stage = model.parent || model, at = stageBones(model, stage), rest = standFloor(at);
  let time = 0; const effort = createEffort({ positions: at, floor: () => rest, mirrored: () => true, now: () => time });
  for (const id of ['y1-fold', 'y1-fold-flex', 'y1-evening', 'y1-deep-fold', 'wide-fold', 'y1-squat']) for (const [from, to] of ALL_LESSONS[id].holds) {
    const t = (from + to) / 2; time += EFFORT_MS; pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true);
    const [work] = effort().split('　'); assert.match(work, /左右[髖膝]/, `${id} ${t} s: ${work}`); assert.doesNotMatch(work, /(?<!左)右[髖膝踝]|左[髖膝踝]/, `${id} ${t} s: ${work}`);
  }
  const m = (joint, muscle, percent, level) => ({ joint, muscle, percent, level });
  assert.equal(effortText({ muscles: [m('右髖', '臀大肌', 36, '中'), m('左髖', '臀大肌', 36, '中'), m('左膝', '腿後肌群', 35, '中'), m('右膝', '腿後肌群', 34, '中')] }), '現在用力：左右髖臀大肌、左右膝腿後肌群（中）');
  assert.equal(effortText({ muscles: [m('右膝', '股四頭肌', 60, '重'), m('左膝', '股四頭肌', 25, '中')] }, { mirrored: true }), '現在用力：左膝股四頭肌（重）、右膝股四頭肌（中）', 'one works harder: each its own');
});
