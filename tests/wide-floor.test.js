// issue 2363: the camera pulled back in the pet shop (random walk, seed 759027): the floor ended in front of the room, and it hung in the air.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('issue 2363: the six rooms made with the show kit stand on a floor that goes on past the camera', () => {
  for (const n of ['company', 'cosplay', 'ocean', 'pets', 'philosophy', 'robots']) { const floor = /p\.floor\(.*?, \[(\d+), (\d+)\]/.exec(readFileSync(`src/venues/${n}.js`, 'utf8').replace(/repeat: \[[^\]]*\]/, '')); assert.ok(floor && Math.min(+floor[1], +floor[2]) >= 120, n); }
});
