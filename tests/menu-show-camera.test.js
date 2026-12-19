import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Issues 578 and 579: the structure that must stay. The module is tested in tests/pause.test.js, the flows on a
// phone in scripts/release-test.mjs (issue 578, issue 579).
const levels = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), voice = readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8');

test('issue 578: the menu only holds and lets go of the pause; it pauses nothing itself', () => {
  const menu = readFileSync(new URL('../src/flow/menu.js', import.meta.url), 'utf8');
  assert.match(menu, /if \(isOpen\) pause\.hold\('menu'\); else pause\.release\('menu'\);/);
  assert.doesNotMatch(menu, /dispatch\(|pauseShow|controls|voice|sound/);
  assert.match(app, /setupMenu\(\{ document, pause,/);
});

test('issue 578: the lesson, the levels (show, music, dance end) and her voice are parts of the pause', () => {
  for (const part of ['lesson', 'levels', 'voice']) assert.match(app, new RegExp(`pause\\.register\\('${part}'`));
  assert.match(levels, /pause\(\) \{ if \(pausedAt != null\) return;/); assert.match(levels, /player\.until \+= stood/);
  assert.match(readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8'), /playing\.started = now\(\) - t \* 1000/, 'a show goes on from where it stood, not from 0');
  assert.match(voice, /hush\(\)\{/); assert.match(voice, /unhush\(\)\{/);
  assert.match(app, /lastPlay && !pause\.paused \?/, 'walking and dancing: no time passes while paused');
});

test('issue 579: one place decides who has the camera; nobody saves and restores it', () => {
  assert.equal((app.match(/personCanMove = /g) || []).length, 1);
  assert.match(app, /const mine = state\.ready && !kittenLook\?\.gliding && !levels\?\.fingersForGame\(\);[^\n]*\n\s+stageCamera\.personCanMove = mine;/);
  // Release test 618: the value from the menu's last time was left over, and the first frame with it open was drawn.
  assert.match(app, /\n  pausedAdjust = null; \/\/ the menu is shut/);
  // 「這些rule 都很奇怪」: the glide to the mat does not take the camera; the person's touch ends it.
  assert.match(app, /onChange: \(\) => \{ levels\?\.endGlide\(\);/); assert.match(levels, /endGlide: \(\) => player\.endGlide\(\)/);
  assert.match(readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8'), /endGlide\(\) \{ if \(settle\) \{ settle\.start = -Infinity; settleStep\(\); \} \}/);
  assert.doesNotMatch(app.match(/const mine = [^\n]+/)[0], /pause/, '「暫停也可以動鏡頭」');
  assert.match(app, /reasons\.includes\('menu'\)\) \{ lastPlay = 0; whoMoves\(\); const was = camera\.matrixWorld\.clone\(\), adj = JSON\.stringify\(stageCamera\.person\.value\); pausedAdjust \?\?= adj; \/\* as it was when the menu opened \*\/ if \(levels\?\.drivesCoach\(\) && adj !== pausedAdjust\) levels\.frame\(\); pausedAdjust = adj; if \(!kittenLook\?\.on\) stageCamera\.update\(\); camera\.updateMatrixWorld\(\); if \(picture\.owes \|\| camera\.matrixWorld\.elements\.some/);
  // While the menu is open or a show is paused no new picture is drawn: it is decided all the same, before the frame ends.
  assert.match(app, /reasons\.includes\('menu'\)\) \{ lastPlay = 0; whoMoves\(\);/); assert.equal((app.match(/\bwhoMoves\(\)/g) || []).length, 3);
  assert.doesNotMatch(app, /controls\.enabled\s*=/); assert.doesNotMatch(levels, /controls\.enabled\s*=|personCanMove\s*=/);
});
