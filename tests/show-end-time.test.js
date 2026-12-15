import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issue 575 「表演突然不見，直接瑜伽」: a show left for the map kept its end time, and the next level's show,
// still loading, was taken as over. The whole flow is in scripts/release-test.mjs (issue 575); here the two
// places that must clear it.
const source = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');

test('issue 575: entering the show phase clears the last show\'s end time before the show starts', () => {
  const at = source.indexOf("if (state.phase === 'show') {\n      mark('show');"), start = source.indexOf('await player.start(', at), clear = source.indexOf('player.until = 0;', at);
  assert.ok(at > 0 && clear > at && clear < start, 'the end time is cleared before the show starts');
});

test('issue 575: leaving a venue clears it too', () => {
  assert.match(source, /function leaveVenue\(\) \{\n\s+player\.stop\(\); player\.until = 0;/);
});

test('issue 575: the runtime log keeps enough events to still hold the show in a report', async () => {
  const text = readFileSync(new URL('../src/logs/runtime-log.js', import.meta.url), 'utf8');
  assert.ok(Number(/LIMIT=(\d+)/.exec(text)[1]) >= 100);
});
