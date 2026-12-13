import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { armBumps, elbowBlend } from './helpers/arms.js';

test('「手的形狀不順」: the forearm is slimmer than the upper arm (its outline under 0.89 of the upper arm\'s; it was 0.94)', async () => {
  const a = armBumps(await loadCharacter(process.env.ARMS_GLB || undefined));
  for (const side of ['Left', 'Right']) assert.ok(a[side].forearm < 0.89 && a[side].mm < 4, `${side} arm: ${JSON.stringify(a[side])}`);
});

test('「要有彎曲的看」: the elbow hands over evenly from the upper arm to the forearm (2 cm past the joint the forearm holds under 0.88; it was 0.94)', async () => {
  const b = elbowBlend(await loadCharacter(process.env.ARMS_GLB || undefined));
  for (const side of ['Left', 'Right']) assert.ok(b[side].after < 0.88 && Math.abs(b[side].before + b[side].after - 1) < 0.08, `${side} elbow: ${JSON.stringify(b[side])}`);
});
