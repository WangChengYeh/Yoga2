// The Android app puts /__yoga2-app.js first in every page (#1657), so script[src*="app.js"] found it instead of
// the page's app.js?v=…: the full test on the phone read no version and failed issue 359 (2026-12-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the browser tests find the page\'s own app.js?v=, not the Android app\'s /__yoga2-app.js', () => {
  for (const f of ['scripts/release-test.mjs', 'scripts/scenario.mjs', 'scripts/random-person.mjs']) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /script\[src\*="app\.js"\]/, f);
    assert.match(s, /script\[src\*="app\.js\?v="\]/, f);
  }
  assert.ok(!'/__yoga2-app.js'.includes('app.js?v='));
});
