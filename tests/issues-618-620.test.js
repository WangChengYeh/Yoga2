import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPause } from '../src/flow/pause.js';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

// Issue 618 (「Menu 開啟的時候，沒有把畫布停下」): the picture is a part of the pause; the menu stops it, the person
// talking does not (rule 3 stops the sound; the picture may go on).
test('issue 618: the menu stops the picture; the person talking does not', () => {
  const pause = createPause(); pause.register('picture', { pause() {}, resume() {} }, { except: ['hearing'] });
  pause.hold('menu'); assert.equal(pause.isPaused('picture'), true); pause.release('menu'); assert.equal(pause.isPaused('picture'), false);
  pause.hold('hearing'); assert.equal(pause.isPaused('picture'), false);
  assert.match(app, /pause\.register\('picture',[^\n]*\{except:\['hearing'\]\}\)/);
  assert.match(app, /if \(pause\.isPaused\('picture'\)\) return;/);
});

// Issue 619 (「在街道螢幕會閃」): the town's ground layers at least 4 mm apart (the depth buffer tells apart ~1.5 mm at 50 m).
test('issue 619: the town\'s ground layers are at least 4 mm apart', () => {
  const world = readFileSync(new URL('../src/coach/roam/play-world.js', import.meta.url), 'utf8');
  const ys = [Number(/ground\.position\.y = (-?[\d.]+)/.exec(world)[1]), ...[...world.matchAll(/strip\([^;]*?, (-?\.\d+)\)/g)].map(m => Number(m[1]))].sort((a, b) => a - b);
  assert.ok(ys.length >= 6, String(ys));
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= .004 - 1e-9, `layers ${ys[i - 1]} and ${ys[i]} are too close`);
});

// Issue 620 (「Home 鍵不清楚」): the way-out button is white with a dark picture, pressed (the town) or not.
test('issue 620: the way-out button is white with a dark picture in every state', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /#play-mode,#play-mode\[aria-pressed="true"\]\{background:#fff;color:#1d5145;border:2px solid #1d5145\}/);
  assert.ok(css.lastIndexOf('#play-mode,#play-mode[aria-pressed="true"]') > css.lastIndexOf('#play-mode[aria-pressed="true"]{background:#2f5d4a'), 'a later rule makes it dark again');
});
