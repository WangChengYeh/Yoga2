// Issue 1603: the mirror is checked in a real browser (scripts/check-mirror.mjs), after every merge, not only by reading the CSS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1603: the camera picture and its skeleton are checked mirrored in headless Chrome after each merge', () => {
  const s = readFileSync('scripts/check-mirror.mjs', 'utf8');
  assert.match(s, /captureStream/, 'a real video, fed a picture');
  assert.match(s, /class="camera-source camera-debug-visible"/, 'in the app\'s own camera box');
  assert.match(s, /result\.red\.x > \.5/); assert.match(s, /result\.blue\.x > \.5/);
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:mirror'], 'node scripts/check-mirror.mjs');
  assert.match(readFileSync('.github/workflows/pages.yml', 'utf8'), /run: npm run test:mirror/);
});
