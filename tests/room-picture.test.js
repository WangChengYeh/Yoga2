// The rooms one walks into (Cosplay 館, 建築公司, 寵物店): what the person sees beside and behind the card of choices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createBars } from '../src/devices/bars/index.js';
import { createStageCamera, PLAY_FOV } from '../src/devices/stage-camera/index.js';
import { BODY, LEAP, closeShot, nameSpan, rowShot } from '../src/devices/stage-camera/director.js';
import { createClearPicture } from '../src/flow/rooms.js';

const rect = (left, top, right, bottom) => ({ getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) });
const lay = (camera, w, h) => createClearPicture({ stageCamera: createStageCamera({ camera }), picture: { canvas: { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h } }, bars: { cardBeside: () => 0, cardUnder: () => 0, above: () => 56 }, now: () => 0 })('choose');
const view = (w, h) => { const camera = new THREE.PerspectiveCamera(PLAY_FOV, w / h, .1, 100), shot = rowShot(PLAY_FOV, w / h); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld(); return camera; };

test('issue 1013: a phone lying down: the picture is the whole screen, and she stands in the middle of what the card at the right leaves', () => {
  const [w, h] = [926, 428], card = { ...rect(483, 100, 914, 352) }, canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h }, camera = view(w, h), stageCamera = createStageCamera({ camera });
  const bars = createBars({ getElementById: id => (id === 'show-choices' ? card : null) }), clear = createClearPicture({ stageCamera, picture: { canvas }, bars, now: () => 0 });
  const x = () => (new THREE.Vector3(0, 1.2, 0).project(camera).x + 1) / 2 * w; assert.ok(Math.abs(x() - w / 2) < 1);
  clear('choose'); assert.ok(Math.abs(x() - 483 / 2) < 1, `${x()}`); clear('map'); assert.ok(Math.abs(x() - w / 2) < 1, 'the next place has the whole picture');
});
test('issue 1013: an upright phone: the card lies across the bottom, nothing moves', () => {
  const canvas = rect(0, 0, 428, 772), bars = createBars({ getElementById: id => (id === 'show-choices' ? rect(12, 640, 416, 850) : null) }); assert.equal(bars.cardBeside(canvas), 0);
  assert.equal(createBars({ getElementById: () => null }).cardBeside(canvas), 0);
});
test('issue 1220: the room\'s name on its wall is whole: under the buttons along the top on an upright phone, in the picture on one lying down', () => {
  for (const id of ['cosplay', 'company', 'pets']) {
    const [, high, y, z] = readFileSync(new URL(`../src/venues/${id}.js`, import.meta.url), 'utf8').match(/p\.sign\('[^']+', \[[\d.]+, ([\d.]+)\], \[0, ([\d.]+), (-[\d.]+)\]/).map(Number);
    for (const [w, h] of [[360, 740], [390, 844], [428, 926]]) { const camera = view(w, h); lay(camera, w, h); const top = (1 - new THREE.Vector3(0, y + high / 2, z).project(camera).y) / 2 * h; assert.ok(top >= 52, `${id} ${w}×${h}: ${top.toFixed(0)} px from the top`); }
    for (const [w, h] of [[844, 390], [926, 428], [1440, 900]]) { const camera = view(w, h), px = (...at) => (1 - new THREE.Vector3(...at).project(camera).y) / 2 * h; assert.ok(px(0, y + high / 2, z) >= 0, `${id} ${w}×${h}: cut off at the top`); assert.ok(px(0, 0, 0) < h - 52, 'her feet above the bar'); }
  }
});
test('issue 1013: the end of a level on a phone lying down: all of her is above the bar', () => {
  const [w, h] = [926, 428], canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h }, camera = new THREE.PerspectiveCamera(PLAY_FOV, w / h, .1, 100), stageCamera = createStageCamera({ camera });
  const shot = closeShot(0, PLAY_FOV); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld(); const px = y => (1 - new THREE.Vector3(0, y, 0).project(camera).y) / 2 * h, middle = () => px(1), was = middle();
  const clear = createClearPicture({ stageCamera, picture: { canvas }, bars: createBars({ getElementById: id => (id === 'level-panel' ? rect(12, 352, 914, 412) : null) }), now: () => 0 });
  clear('result'); assert.ok(px(0) < 352 && px(BODY) > 0, `her feet over the bar, her head in the picture: ${px(BODY).toFixed(0)} to ${px(0).toFixed(0)}`); clear('map'); assert.ok(Math.abs(middle() - was) < .5);
});
test('issue 1220: a room is named once on the bar', () => {
  assert.match(readFileSync(new URL('../src/flow/level-panel.js', import.meta.url), 'utf8'), /doing === here\.name \? ''/);
});

test('issue 2070: a show that asks, on a phone lying down: its card is at the right, and she stands in the middle of what the card and the bar leave', () => {
  const [w, h] = [926, 428], camera = view(w, h), stageCamera = createStageCamera({ camera }), size = { width: w, height: h };
  const at = () => { const p = new THREE.Vector3(0, 1.2, 0).project(camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; };
  const [, y] = at(); stageCamera.underBar(76, { ...size, right: 443 }); assert.ok(Math.abs(at()[0] - 483 / 2) < 1, `${at()}`); assert.ok(at()[1] < y, 'above the bar');
  stageCamera.underBar(0, size); assert.ok(Math.abs(at()[0] - w / 2) < 1);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'); assert.match(css, /max-height:560px\)\{html\[data-level-phase="show"\] \.show-choices\{left:auto;width:calc\(50% - 20px/);
});

test('issue 2070: an upright phone: what the bar covers counts the message line on top of it', () => {
  const canvas = rect(0, 0, 428, 926), panel = rect(12, 852, 416, 910), page = line => createBars({ defaultView: { getComputedStyle: (of, part) => (part === '::before' ? line : {}) }, getElementById: id => (id === 'level-panel' ? panel : null) });
  assert.equal(page({ content: '""', height: '72px' }).covers(canvas), 74 + 72); assert.equal(page({ content: 'none', height: 'auto' }).covers(canvas), 74, 'lying down there is none');
});
test('issue 2070: 看房: the stones of the path are under her soles, not 3 cm lower', () => {
  const code = readFileSync(new URL('../src/venues/house/build.js', import.meta.url), 'utf8'), [, high, middle] = code.match(/i < 9; i\+\+\) box\(1\.35, ([\d.]+), \.62, .*?1\.8, (-[\d.]+), \.9 \+ i \* \.82\)/), top = middle * 1 + high / 2;
  assert.ok(top > -.01 && top <= 0, `${top}`); assert.ok(middle - high / 2 < -.09, 'and stand in the ground');
});

test('issues 2070, 2133: the end of a level on an upright phone: all of her between the buttons as they really lie and the bar, never bigger, smaller only where she has to be', () => {
  for (const [w, h, clock, scaled] of [[360, 740, 12, null], [390, 844, 12, null], [400, 1000, 12, false], [360, 792, 32, true], [393, 852, 59, true], [430, 932, 59, null]]) {
    const top = clock + 48, camera = new THREE.PerspectiveCamera(PLAY_FOV, w / h, .1, 100), shot = closeShot(0, PLAY_FOV); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld();
    const canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h }, px = (x, y) => { const p = new THREE.Vector3(x, y, 0).project(camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; }, tall = () => px(0, 0)[1] - px(0, BODY)[1], was = tall();
    const bars = createBars({ defaultView: { getComputedStyle: () => ({ content: '""', height: '72px' }) }, getElementById: id => (id === 'level-panel' ? rect(12, h - 74, w - 12, h - 16) : id === 'camera-toggle' ? rect(160, clock, 208, top) : null) }), clear = createClearPicture({ stageCamera: createStageCamera({ camera }), picture: { canvas }, bars, now: () => 0 });
    assert.equal(bars.above(canvas), top); clear('result');
    const say = `${w}×${h}, ${clock} px: head ${px(0, BODY)[1].toFixed(0)}, feet ${px(0, 0)[1].toFixed(0)}, ${(tall() / was).toFixed(2)}`;
    assert.ok(px(0, BODY)[1] >= top + 4 && px(0, 0)[1] <= h - 146 - 4, say); assert.ok(Math.abs(px(0, 1)[0] - w / 2) < .5, `in the middle: ${say}`);
    assert.ok(tall() <= was + .5 && tall() > was * .8, say); if (scaled !== null) assert.equal(tall() < was - 1, scaled, say);
    clear('map'); assert.ok(Math.abs(tall() - was) < .5, 'the next place has the whole picture');
  }
});

test('issue 2147: in a room on an upright phone its name stays clear of the buttons, wherever the clock or a notch pushes them, on a short phone too', () => {
  for (const [w, h, above] of [[390, 844, 56], [390, 844, 103], [412, 915, 80], [430, 932, 103], [360, 640, 68], [320, 568, 64]]) {
    const canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h }, camera = view(w, h);
    createClearPicture({ stageCamera: createStageCamera({ camera }), picture: { canvas }, bars: { cardBeside: () => 0, cardUnder: () => 0, above: () => above }, now: () => 0 })('choose');
    const top = (1 - new THREE.Vector3(0, 3.01, -2.4).project(camera).y) / 2 * h;
    assert.ok(top - above >= 12, `${w} x ${h}: the buttons end at ${above}, the name begins at ${top.toFixed(0)}`);
  }
  const camera = view(390, 844); assert.ok(Math.abs((1 - new THREE.Vector3(0, 3.01, -2.4).project(camera).y) / 2 - nameSpan(390 / 844)) < .001, 'nameSpan is what the camera shows');
});

test('issue 2259: at a level\'s end she jumps with her hands up: hands and feet are in the picture at the top of the leap, on every screen; then it comes near again, smoothly', () => {
  for (const [w, h, bar, top] of [[844, 390, 66, 0], [926, 428, 76, 0], [390, 844, 146, 60], [430, 932, 146, 107]]) {
    const canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h }, camera = new THREE.PerspectiveCamera(PLAY_FOV, w / h, .1, 100), shot = closeShot(0, PLAY_FOV); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld();
    let t = 0, leaps = true; const px = y => (1 - new THREE.Vector3(0, y, 0).project(camera).y) / 2 * h, clear = createClearPicture({ stageCamera: createStageCamera({ camera }), picture: { canvas }, bars: { above: () => top, covers: () => bar, cardBeside: () => 0, cardUnder: () => 0 }, leaping: () => leaps, now: () => t });
    clear('result'); const say = `${w}×${h}: ${px(LEAP).toFixed(0)} to ${px(0).toFixed(0)}`; assert.ok(px(LEAP) >= top && px(0) <= h - bar, say); assert.ok(px(0) - px(BODY) > (h - bar - top) * .55, `still near: ${say}`);
    leaps = false; let was = px(0) - px(BODY); for (let i = 0; i < 60; i++) { t += 16.7; clear('result'); const tall = px(0) - px(BODY); assert.ok(tall >= was - .5 && tall < was * 1.04, `nearer a little at a time (${i})`); was = tall; }
    assert.ok(px(BODY) >= top && px(0) <= h - bar);
  }
});

test('issue 2150: a level\'s end: she stands between the buttons and the bar from its first frame on, also as her camera\'s window goes and the picture is as high as the screen again', () => {
  const [w, h] = [390, 844], canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: 466 }, camera = new THREE.PerspectiveCamera(PLAY_FOV, w / h, .1, 100), shot = closeShot(0, PLAY_FOV); camera.position.set(...shot.pos); camera.lookAt(...shot.target); camera.updateMatrixWorld();
  const px = y => (1 - new THREE.Vector3(0, y, 0).project(camera).y) / 2 * h, clear = createClearPicture({ stageCamera: createStageCamera({ camera }), picture: { canvas }, bars: { above: () => 60, covers: () => 146, cardBeside: () => 0, cardUnder: () => 0 }, leaping: () => true, now: () => 0 });
  clear('result'); canvas.clientHeight = h; clear('result'); assert.ok(px(LEAP) >= 60 && px(0) <= h - 146, `${px(LEAP).toFixed(0)} to ${px(0).toFixed(0)}`);
  // app.js: the lesson's own shift is taken off in the frame the lesson ends in; the end's is put on in the same one, and again as the new size is drawn.
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), off = app.indexOf('else if(framedLesson){framedLesson=false;'), on = app.indexOf('levels?.clearPicture();', off), drawn = app.indexOf('picture.draw(scene,camera)', off);
  assert.ok(off > 0 && on > off && on < drawn); assert.match(app, /new ResizeObserver\([^\n]*clearPicture\(\);[^\n]*picture\.draw\(scene, camera\)/);
  assert.match(readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), /doing === 'jump' \|\| Boolean\(busy && !doing\)/, 'told to jump, not in the air yet: the picture is as wide already');
});

test('issue 2647: a small upright phone: the card of choices lies under all of her, not over her trousers; a bigger one keeps the room\'s name', () => {
  for (const [w, h, top] of [[375, 667, 312], [320, 568, 213], [390, 844, 489]]) { // the card as measured in the Cosplay 館, 「想穿哪條褲子？」
    const camera = view(w, h), canvas = { ...rect(0, 0, w, h), clientWidth: w, clientHeight: h }, px = y => (1 - new THREE.Vector3(0, y, 0).project(camera).y) / 2 * h;
    const bars = createBars({ getElementById: id => (id === 'show-choices' ? rect(12, top, w - 12, h - 74) : id === 'camera-toggle' ? rect(173, 12, 217, 56) : null) });
    createClearPicture({ stageCamera: createStageCamera({ camera }), picture: { canvas }, bars, now: () => 0 })('choose');
    assert.ok(px(0) <= top + 1, `${w}×${h}: her feet at ${px(0).toFixed(0)}, the card from ${top}`); assert.ok(px(BODY) >= 56, `${w}×${h}: her head at ${px(BODY).toFixed(0)}`); assert.ok(px(0) - px(BODY) > 130, `${w}×${h}: big enough to see`);
    if (w === 390) { const name = (1 - new THREE.Vector3(0, 3.01, -2.4).project(camera).y) / 2 * h; assert.ok(name >= 56, `the room's name is under the buttons: ${name.toFixed(0)}`); }
  }
});
