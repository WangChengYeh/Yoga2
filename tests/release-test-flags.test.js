// The release test's Chrome has a camera (fake) for the checks that need one (297). From 0.19.54 a // comment written into the
// middle of the flag list had the two camera flags out of it: every desktop run failed 297 with the camera refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test("release test: Chrome's flags, comments taken out, still give it a camera and no throttled timers", () => {
  const src = readFileSync('scripts/release-test.mjs', 'utf8'), at = src.indexOf("spawn(chrome, ["), list = src.slice(at, src.indexOf("{ stdio: 'ignore' }", at));
  const code = list.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(line => line.replace(/\/\/.*$/, '')).join('\n');
  for (const flag of ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'])
    assert.ok(code.includes(`'${flag}'`), `${flag} is in the list, not in a comment`);
});

// With the camera view open (issue 1427), the page's first <canvas> is its overlay: the hall's zoom checks wheeled the camera picture.
test('release test: gestures aim at the 3D view (#viewport canvas), not the first canvas on the page', () => {
  assert.doesNotMatch(readFileSync('scripts/release-test.mjs', 'utf8'), /document\.querySelector\('canvas'\)/);
});
