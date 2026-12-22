// 現在用力 (#1498 「都要」): the app's hint bar names the coach's hardest-working muscles now, from the body simulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { createEffort, effortText, stageBones, EFFORT_MS } from '../src/coach/body/effort.js';

test('issue 1498: 現在用力 names the muscles at work, the hardest first; nothing when she rests', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), stage = model.parent || model;
  const at = stageBones(model, stage), rest = Math.min(at('LeftToeBase')[1], at('RightToeBase')[1]) - .02;
  let time = 0; const effort = createEffort({ positions: at, floor: () => rest, now: () => time });
  pose(15, 'y1-warrior-2', ALL_LESSONS['y1-warrior-2'].motion(15)); model.updateMatrixWorld(true);
  assert.match(effort(), /^現在用力：右膝股四頭肌（重）/);
  pose(1, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(1)); model.updateMatrixWorld(true);
  assert.match(effort(), /股四頭肌/, 'within EFFORT_MS the last answer stands');
  time += EFFORT_MS; assert.equal(effort(), '', 'mountain, arms down: nothing at 20 % or more, nothing pulled long');
  pose(12, 'y1-fold', ALL_LESSONS['y1-fold'].motion(12)); model.updateMatrixWorld(true); time += EFFORT_MS;
  assert.match(effort(), /　伸展：腿後肌群/, 'fold: the hamstrings pulled long');
  assert.equal(effortText({ muscles: [{ joint: '左髖', muscle: '臀中肌', percent: 50, level: '重' }, { joint: '腰', muscle: '豎脊肌', percent: 25, level: '中' }, { joint: '頸', muscle: '頸後肌群', percent: 21, level: '中' }] }),
    '現在用力：左髖臀中肌（重）、腰豎脊肌（中）');
  assert.equal(effortText({ muscles: [], stretch: [{ muscle: '腿後肌群', side: '左', percent: 100 }, { muscle: '腿後肌群', side: '右', percent: 100 }, { muscle: '小腿後側', side: '左', percent: 70 }, { muscle: '臀大肌', side: '左', percent: 40 }] }),
    '伸展：腿後肌群、小腿後側');
  void position;
});

test('issue 1498: the hint bar takes 現在用力 among the lesson\'s turns, and the app gives it from her pose', () => {
  assert.match(readFileSync(new URL('../src/devices/bars/hint.js', import.meta.url), 'utf8'), /`主要訓練：\$\{l\.muscle\}`:'',getEffort\(\),/);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /coachEffort=createEffort\(\{positions:at,floor:\(\)=>rest\}\)/);
  assert.match(app, /getEffort:\(\)=>coachEffort\?\.\(\)\|\|''/);
});
