// #1507 「畫面的左右跟骨架的左右不一致」 (iPhone, v0.19.88, 左右側伸展): Luna bent to the left of the screen and the
// skeletons on the camera picture to the right. The checks and the voice go by each one's own side (her right is
// the person's right), and Luna faces the person: her right is on the left of the screen. The camera picture is shown
// as the camera sees it (not mirrored), so the person's right is on the left too, and every skeleton bends as she does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alignCoach, coachPointsOf, pointsOf } from '../src/coach/watch/pose-compare.js';

test('#1507: the camera picture and its skeleton are not mirrored', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /scaleX\(-1\)/, 'no mirrored camera picture or skeleton');
  const debug = readFileSync(new URL('../src/coach/watch/pose-debug.js', import.meta.url), 'utf8');
  assert.doesNotMatch(debug, /scale\(-1,1\)/);
});

test('#1507: the coach drawn on the camera picture bends the way Luna does on the screen', () => {
  // Luna bending to her right: her arms over to the left of the screen (stage x right, y up).
  const luna = []; const set = (i, x, y) => { luna[i] = [x, y, 0]; };
  set(0, -.05, 1.6); set(11, .15, 1.4); set(12, -.15, 1.4); set(13, .1, 1.65); set(14, -.25, 1.6); set(15, 0, 1.85); set(16, -.3, 1.8);
  set(23, .1, .95); set(24, -.1, .95); set(25, .1, .5); set(26, -.1, .5); set(27, .1, .05); set(28, -.1, .05);
  const screen = coachPointsOf(luna);
  assert.ok(screen[15][0] < screen[23][0] && screen[16][0] < screen[24][0], 'on the screen her hands are left of her hips');
  // The person doing it on their own right, as the camera sees them (x across the picture, y down): also to the left.
  const person = pointsOf(luna.map((p) => ({ x: .5 + p[0] / 2, y: .5 - (p[1] - .9) / 2, visibility: .99 })));
  const drawn = alignCoach(screen, person);
  assert.ok(drawn[15][0] < drawn[23][0] && drawn[16][0] < drawn[24][0], 'the coach on the camera picture: hands left of hips, as on the screen');
});
