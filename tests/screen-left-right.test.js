// The camera picture is a mirror (the person, 2026-12-21: 「頭向右，但是相機出來是向左」): moving to their right, the person
// moves to the right of the screen. The picture and everything drawn on it are turned round together, once, by CSS; words
// on it are drawn turned back so they read the right way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the camera picture and its skeleton are mirrored together', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const rule = css.match(/\.camera-source\.camera-debug-visible video,\.camera-source\.camera-debug-visible canvas\{[^}]*\}/)?.[0] || '';
  assert.match(rule, /scaleX\(-1\)/, 'the video and the canvas, one rule');
  assert.match(css, /\.camera-source\.camera-debug-visible canvas\{[^}]*scaleX\(-1\)/, 'the canvas keeps the turn with its own transform');
});

test('words on the mirrored canvas are drawn turned back', () => {
  const debug = readFileSync(new URL('../src/coach/watch/pose-debug.js', import.meta.url), 'utf8');
  assert.match(debug, /function words\(ctx,w,draw\)\{ctx\.save\(\);ctx\.translate\(w,0\);ctx\.scale\(-1,1\)/);
});
