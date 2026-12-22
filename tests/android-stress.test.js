// #1651: 瘋狂測試 and a lesson recorded on a real Android phone. The scripts need the phone; this checks what they promise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1651: the Android stress run stays in the app, lets nothing leave it, and reports crashes, ANRs, restarts, memory and failures', () => {
  const s = readFileSync(new URL('../scripts/android-stress.mjs', import.meta.url), 'utf8');
  assert.match(s, /monkey -p \$\{PKG\} [^`]*--pct-syskeys 0/, 'taps inside the app only');
  assert.match(s, /KEYCODE_HOME/); assert.match(s, /MINUTES = Number\(arg\('minutes', 30\)\)/);
  assert.match(s, /nothing leaves the app/); assert.match(s, /window\.open = \(\) => null/);
  assert.match(s, /nextMemory \+= 30000/); assert.match(s, /am_anr/); assert.match(s, /logcat', '-b', 'crash'/);
  assert.match(s, /restarts: pids\.size - 1/); assert.match(s, /message: f\.error\.message/);
  assert.match(s, /const ROTATE = process\.argv\.includes\('--rotate'\)/, 'rotation (a phone setting) only when asked');
  assert.match(s, /settings put system user_rotation \$\{rotation\.user\}/, 'and put back');
  assert.match(s, /VOLUME = Number\(arg\('volume', 0\)\)/, 'quiet by default'); assert.match(s, /putVolumeBack\(\);\n/, 'volume put back at the end');
});

test('issue 1651: the lesson recorded on the phone becomes a frame every 2 s, in one tall picture', () => {
  const s = readFileSync(new URL('../scripts/android-lesson-video.mjs', import.meta.url), 'utf8');
  assert.match(s, /screenrecord --time-limit/); assert.match(s, /fps=0\.5/); assert.match(s, /tile=5x/); assert.match(s, /L\.yoga\(\)/); assert.match(s, /volume --stream 3 --set 0'\); process\.on\('exit', putVolumeBack\)/, 'quiet while recording');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;
  assert.equal(pkg['test:android-stress'], 'node scripts/android-stress.mjs'); assert.equal(pkg['android-lesson-video'], 'node scripts/android-lesson-video.mjs');
});
