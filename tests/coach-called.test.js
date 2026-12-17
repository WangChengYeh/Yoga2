import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { coachBackground } from '../src/coach/talk/coach-background.js';

// The same one the app's files use (their imports carry the version): without it this would be a second copy.
const { version } = JSON.parse(readFileSync(new URL('../version.json', import.meta.url)));
const { callCoach, coachCalled, coachIs } = await import(`../src/coach/model/coaches.js?v=${version}`);

test('the coach on the mat says who she is: Luna, 阿橘, and 你的教練 for one without a name', () => {
  assert.equal(coachIs(), '我是 Luna'); assert.match(coachBackground(), /^你是瑜伽教練 Luna，/);
  for (const [kept, called, says] of [['阿橘', '阿橘', '我是阿橘'], ['橘子', '阿橘', '我是阿橘'], ['阿中', '阿中', '我是阿中'], ['男教練', '阿中', '我是阿中'], ['my-coach.glb', '教練', '我是你的教練'], [null, 'Luna', '我是 Luna']]) {
    callCoach(kept); assert.equal(coachCalled(), called); assert.equal(coachIs(), says);
    if (called !== 'Luna') assert.doesNotMatch(coachBackground(), /Luna/);
  }
});
