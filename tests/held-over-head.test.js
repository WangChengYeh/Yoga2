import test from 'node:test';
import assert from 'node:assert/strict';
import workout from '../src/shows/workout.js';
import robots from '../src/shows/robots.js';
import { heldIn } from './helpers/looks.js';

// The ball of the gym and the egg of the robots go up over the head. 阿橘 and 大肥魚 have heads wider than their shoulders and arms too short for that:
// the ball was in the middle of the head (ChengYeh, 2027-01-01: every pose of 大肥魚 is to be right). They hold it before the chest, and it comes there without a jump.
const THINGS = [['the ball', workout, 'Yoga2HeldBall', 22.5, 29.9, 22.5, .45], ['the egg', robots, 'Yoga2EggHers', 18, 30, 27.9, .2]]; // from, to, when it is up, and the most it goes in one picture (the ball is thrown)
for (const [who, path] of [['luna', 'public/models/luna-v2.glb'], ['orange', 'public/coaches/orange.glb'], ['da-fei-yu', 'public/coaches/da-fei-yu.glb']]) test(`issue 3039: what ${who} holds up is not in the head`, async () => {
  for (const [what, show, name, from, to, up, most] of THINGS) {
    const [{ thing, head }, ...way] = await heldIn(path, show, name, [up, ...Array.from({ length: Math.floor((to - from) * 30) }, (_, i) => from + i / 30)]);
    if (who === 'luna') assert.ok(thing.y > head.y + .2, `${what} is over the head`); else assert.ok(thing.y < head.y, `${what} is before the chest, not ${(100 * (thing.y - head.y)).toFixed(0)} cm up in the head`);
    for (let i = 1; i < way.length; i++) { const step = way[i].thing.distanceTo(way[i - 1].thing); assert.ok(step < most, `${what} went ${(100 * step).toFixed(0)} cm in one picture, at ${(from + i / 30).toFixed(1)} s`); }
  }
});
