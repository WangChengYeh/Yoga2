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

// Issue 305's check read the framing's zoom 300 ms after the double tap; with the camera on a frame took longer.
test('release test: 305 waits for the framing to take the double tap', () => {
  assert.match(readFileSync('scripts/release-test.mjs', 'utf8'), /i<50&&window\.__yoga2Framing\?\.\(\)\?\.personZoom!==1/);
});

// 1415's check read the view at once; debug-view.js looks twice a second, and a slow page later (desktop run on 0.19.64).
test('release test: 1415 waits for the debug view to look again', () => {
  assert.match(readFileSync('scripts/release-test.mjs', 'utf8'), /i<50&&see\(\)\.shown/);
});

// 1415 is about outside a lesson: the check goes to the map first (the GPU run on 0.19.64 found it still in a level's lesson).
test('release test: 1415 goes to the map before it looks', () => {
  assert.match(readFileSync('scripts/release-test.mjs', 'utf8'), /const i1415 = await page\(`\$\{H\} if\(L\.state\.phase!=='map'\)/);
});

// The desktop run on a Mac draws with its card (software drawing with the camera on stalled shows, 0.19.64).
test('release test: a desktop run on a Mac uses its card', () => {
  assert.match(readFileSync('scripts/release-test.mjs', 'utf8'), /process\.env\.YOGA2_GPU \|\| \(desktop && process\.platform === 'darwin' && !process\.env\.YOGA2_SOFTWARE\)/);
});
