import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayWorld } from '../src/coach/roam/play-world.js';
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
  assert.match(app, /if \(pause\.isPaused\('picture'\)\) \{ whoMoves\(\);[^\n]*if \(picture\.owes \|\| camera\.matrixWorld\.elements\.some\([^\n]*picture\.draw\(scene, camera\); \} return; \}/ /* a frame owed, or the person moved the camera (「暫停也可以動鏡頭」) */);
});

// Issue 619 (「在街道螢幕會閃」): the town's ground layers at least 4 mm apart (the depth buffer tells apart ~1.5 mm at 50 m).
test('issue 619: the town\'s ground layers are at least 4 mm apart', () => {
  const world = readFileSync(new URL('../src/coach/roam/play-world.js', import.meta.url), 'utf8');
  const ys = [Number(/ground\.position\.y = (-?[\d.]+)/.exec(world)[1]), ...[...world.matchAll(/strip\([^;]*?, (-?\.\d+)\)/g)].map(m => Number(m[1]))].sort((a, b) => a - b);
  assert.ok(ys.length >= 6, String(ys));
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= .004 - 1e-9, `layers ${ys[i - 1]} and ${ys[i]} are too close`);
});

// Issue 804 (「畫面閃爍」, the beach's edge seen from far): the order of the ground's layers is not left to the depth buffer.
test('issue 804: the ground is painted layer over layer, and only the grass is in the depth buffer', () => {
  const world = createPlayWorld(), layers = world.children.filter(m => m.name === 'Yoga2GroundLayer'), ground = world.getObjectByName('Yoga2PlayGround'); assert.ok(layers.length >= 8);
  for (const m of layers) { assert.equal(m.material.depthTest, false); assert.equal(m.material.depthWrite, false); assert.ok(m.renderOrder > ground.renderOrder && m.renderOrder < 0, 'before everything that stands on it'); }
  for (const a of layers) for (const b of layers) if (a.position.y > b.position.y + 1e-9) assert.ok(a.renderOrder > b.renderOrder); assert.equal(ground.material.depthWrite, true);
  world.traverse(o => { if (o.isMesh && !['Yoga2GroundLayer', 'Yoga2Shade', 'Yoga2Sky'].includes(o.name)) assert.equal(o.material.depthTest, true, 'a material of the ground is nobody else\'s'); });
});

// Issue 620 (「Home 鍵不清楚」): the way-out button is white with a dark picture, pressed (the town) or not.
test('issue 620: the way-out button is white with a dark picture in every state', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /#play-mode,#play-mode\[aria-pressed="true"\]\{background:#fff;color:#1d5145;border:2px solid #1d5145\}/);
  assert.ok(css.lastIndexOf('#play-mode,#play-mode[aria-pressed="true"]') > css.lastIndexOf('#play-mode[aria-pressed="true"]{background:#2f5d4a'), 'a later rule makes it dark again');
});
