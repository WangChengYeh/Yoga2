// Issue 935 (「哪裡有照片」): the photo from the tower shows, can be kept, and is gone with the level.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPhoto, cutFrom, ofHer, photoName } from '../src/flow/photo.js';
import { saveFile } from '../src/devices/platform/save-file.js';
import { createOverlook } from '../src/flow/overlook.js';
import { HILL_SPOT } from '../src/coach/roam/hill.js';
import { gateSpots, GATES_PER_MAP, TOWN } from '../src/coach/roam/level-layout.js';
import { SHOWS } from '../src/levels/index.js';

function page({ can = true } = {}) {
  const on = [], pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } }), drawn = [];
  const make = tag => (tag === 'canvas' ? { getContext: () => pen, toBlob: done => done(can ? new Blob(['jpg'], { type: 'image/jpeg' }) : null) } : { listeners: {}, addEventListener(k, f) { this.listeners[k] = f; }, remove() { on.splice(on.indexOf(this), 1); } });
  const model = new THREE.Group(), hips = new THREE.Bone(), place = { up: false }; hips.name = 'Hips'; model.add(hips);
  const canvas = { width: 1170, height: 2532, parentElement: { append: e => on.push(e) } }, saved = [], fails = []; let drawnBar = 0, wiped = 0;
  const photo = createPhoto({ document: { createElement: make }, scene: new THREE.Scene(), picture: { canvas, draw: (s, c) => drawn.push(c), wiped: () => wiped++ }, city: () => ({ pos: [0, 10, 9], look: [0, 0, 0], fov: 60 }), coach: () => ({ model }), up: () => place.up, changed: () => drawnBar++, onFailure: (...a) => fails.push(a[1]), save: async (b, n, o) => { saved.push([n, o]); return 'shared'; } });
  return { photo, model, place, on, drawn, saved, fails, get bar() { return drawnBar; }, get wiped() { return wiped; } };
}
test('a photo: the city and the coach are drawn, it is on the screen, saved when asked, put away by a tap, gone with the level', async () => {
  const p = page(); assert.equal(await p.photo.take(), true); assert.equal(p.drawn.length, 2); assert.equal(p.wiped, 1, 'the screen\'s own picture is drawn again'); assert.equal(p.photo.open, true); assert.equal(p.on.length, 1);
  await p.photo.save(); assert.match(p.saved[0][0], /^yoga-city-\d{4}-\d\d-\d\d-\d{4}\.jpg$/); assert.equal(p.saved[0][1].share, true); assert.match(p.photo.said, /已存好/);
  await p.photo.save(); assert.equal(p.saved.length, 1, 'issue 2150: tapped twice is one photo');
  p.on[0].listeners.click(); assert.equal(p.photo.open, false); assert.equal(p.on.length, 0); assert.equal(p.photo.show(), true); p.photo.leave(); assert.equal(p.on.length, 0); assert.equal(p.photo.show(), false, 'nothing is kept after the level');
});
test('a photo that cannot be made says so in the log, and nothing is left on the screen', async () => { const p = page({ can: false }); assert.equal(await p.photo.take(), false); assert.deepEqual(p.fails, ['PHOTO_FAILED']); assert.equal(p.on.length, 0); });
test('the part of the screen that is the photo has its shape and its lens, upright or lying', () => {
  for (const [w, h] of [[1170, 2532], [2532, 1170], [1000, 1000]]) { const c = cutFrom(w, h, .75, 60); assert.ok(Math.abs(c.w / c.h - .75) < 1e-9 && c.x >= 0 && c.y >= 0 && c.w <= w + 1e-9 && c.h <= h + 1e-9); assert.ok(Math.abs(Math.tan(c.fov * Math.PI / 360) * c.h / h - Math.tan(Math.PI / 6)) < 1e-9); }
  assert.equal(photoName(new Date(2026, 11, 7, 9, 5)), 'yoga-city-2026-12-07-0905.jpg');
});
test('the whole city is in the photo: every house, the beach and the tower\'s deck', () => {
  const world = new THREE.Group(), houses = new THREE.Group(), own = new THREE.Group(); own.name = 'Yoga2Gate-tower'; houses.add(own); world.add(houses);
  const o = createOverlook({ world, houses }); assert.equal(o.city(), null); o.step({ overTown: 26 }, { id: 'tower', spot: HILL_SPOT }); // where the tower stands (issue 1285: it moved with the road)
  const shot = o.city(), eye = new THREE.PerspectiveCamera(shot.fov, .75, .05, 400); eye.position.set(...shot.pos); eye.lookAt(...shot.look); eye.updateMatrixWorld(true);
  // Both blocks: the whole city.
  for (const { cx: x, cz: z } of [...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)]) { const p = world.localToWorld(new THREE.Vector3(x, 1.5, z)).project(eye); assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1, `${x},${z}: ${p.x.toFixed(2)},${p.y.toFixed(2)}`); }
  const deck = new THREE.Vector3(0, 1, 0).project(eye); assert.ok(Math.abs(deck.x) < .9 && Math.abs(deck.y) < .9); assert.ok(ofHer(new THREE.Vector3(), new THREE.Vector3(0, 0, 1)).pos[2] > 2);
});
test('the tower\'s show takes one by itself, when its camera flashes', async () => { const show = (await SHOWS.tower()).default; assert.ok(show.photoAt > 26 && show.photoAt < show.seconds - 2); });
test('on a phone\'s browser a photo goes to the share sheet; closed, it is not saved; anything else is a download as before', async () => {
  const made = [], win = (share, ua = 'iPhone') => ({ navigator: { userAgent: ua, canShare: () => true, share }, File: class { constructor(p, n) { this.name = n; } }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, setTimeout() {}, document: { createElement: () => ({ click() { made.push(this.download); }, remove() {} }), body: { append() {} } } }), blob = new Blob(['x'], { type: 'image/jpeg' });
  assert.equal(await saveFile(blob, 'a.jpg', { win: win(async () => {}), share: true }), 'shared'); assert.equal(await saveFile(blob, 'a.jpg', { win: win(async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }), share: true }), 'cancelled'); assert.equal(made.length, 0);
  assert.equal(await saveFile(blob, 'a.jpg', { win: win(async () => { throw new Error('x'); }), share: true }), 'download'); assert.equal(await saveFile(blob, 'a.zip', { win: win(async () => {}) }), 'download'); assert.equal(await saveFile(blob, 'b.jpg', { win: win(async () => {}, 'Macintosh'), share: true }), 'download'); assert.deepEqual(made, ['a.jpg', 'a.zip', 'b.jpg']);
});

test('the button comes when she is up there; the show takes one by itself, once', async () => {
  const p = page(), show = { photoAt: 5 }; p.photo.step({ show, time: 1 }); assert.equal(p.bar, 0); assert.equal(p.photo.view.can, false); p.place.up = true; p.photo.step({ show, time: 2 }); assert.equal(p.bar, 1); assert.equal(p.photo.view.can, true);
  p.photo.step({ show, time: 5.1 }); p.photo.step({ show, time: 5.2 }); await new Promise(r => setTimeout(r, 5)); assert.equal(p.drawn.length, 2, 'one photo: the city and her'); assert.equal(p.photo.view.open, true);
  p.place.up = false; assert.equal(p.photo.view.open, false, 'the lesson begins: no 存照片 in its panel, before the next frame too (full test 2026-12-19)'); p.photo.step({}); assert.equal(p.photo.view.open, false, 'the lesson begins: the photo is not over her'); p.photo.leave();
});

test('issue 1333 (「拍照畫面怎麼有腳架」): what a show puts round her (the tower\'s camera on its legs) and her pet are left out of the city\'s photo, as the deck and she are', async () => {
  const { loadCharacter } = await import('./helpers/character.js'), { createShowRig, captureRest } = await import('../src/coach/show/show-rig.js');
  const model = await loadCharacter(), stage = new THREE.Group(), scene = new THREE.Scene(); stage.add(model); scene.add(stage);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  const { frame } = await (await SHOWS.tower()).default.build({ THREE, rig }); frame(20, .5); const { readFileSync } = await import('node:fs');
  const things = scene.getObjectsByProperty('name', 'Yoga2ShowThings'); assert.equal(things.length, 1, 'the show\'s things in one group');
  let legs = 0; things[0].traverse(m => { if (m.geometry?.parameters?.radiusTop === .012) legs++; }); assert.equal(legs, 3, 'the camera\'s three legs are in it');
  const levels = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  assert.match(levels, /near: \(\) => \[venue\?\.group, getCoach\(\)\?\.model, \.\.\.\['Yoga2ShowThings', 'Yoga2Pet'\]\.flatMap\(n => scene\.getObjectsByProperty\('name', n\)\)\]/);
  assert.match(readFileSync(new URL('../src/coach/roam/pet-follow.js', import.meta.url), 'utf8'), /group\.name = 'Yoga2Pet'/);
});
test('issue 1377 (「Luna 人呢？」): up on the tower\'s deck the small print looks at her there, not at the ground under the tower', async () => {
  const drawn = [], deck = 26; // her model stands on the deck
  const model = new THREE.Group(), hips = new THREE.Bone(); hips.name = 'Hips'; hips.position.y = .95; model.add(hips); model.position.set(3, deck, -4); model.updateMatrixWorld(true);
  const q = createPhoto({ document: { createElement: tag => (tag === 'canvas' ? { getContext: () => new Proxy({}, { get: () => () => {} }), toBlob: done => done(new Blob(['jpg'])) } : { addEventListener() {}, remove() {} }) }, scene: new THREE.Scene(), picture: { canvas: { width: 1170, height: 2532, parentElement: { append() {} } }, draw: (s, c) => drawn.push(c), wiped() {} }, city: () => ({ pos: [0, 40, 9], look: [0, 0, 0], fov: 60 }), coach: () => ({ model }) });
  assert.equal(await q.take(), true); const print = drawn[1]; assert.ok(print, 'her print is drawn');
  const her = new THREE.Vector3(3, deck + .9, -4).project(print); assert.ok(Math.abs(her.x) < .5 && Math.abs(her.y) < .5 && her.z < 1, `she is in the middle of her print: ${her.toArray().map(v => v.toFixed(2))}`);
  assert.ok(print.position.y > deck, 'the print is taken from over the deck');
});

test('issue 935: the photo the person took stays; the show\'s own does not take its place', async () => {
  for (const already of ['shown', 'being made']) {
    const p = page(), show = { photoAt: 5 }; p.place.up = true; const mine = p.photo.take(); if (already === 'shown') await mine; p.photo.step({ show, time: 5.1 }); assert.equal(await mine, true); const img = p.on[0]; p.photo.step({ show, time: 5.2 }); await new Promise(r => setTimeout(r, 5));
    assert.equal(p.drawn.length, 2, `${already}: one photo`); assert.equal(p.on[0], img); p.on[0].listeners.click(); p.photo.step({ show, time: 6 }); await new Promise(r => setTimeout(r, 5)); assert.equal(p.photo.open, false, 'nor after it is put away'); p.photo.leave();
  }
});

test('issue 2066: from her own eyes (「整個城市都在眼底」) she is not drawn; in her own small print she is, and after it she is put away again', async () => {
  const p = page(), was = []; p.model.visible = false; const push = p.drawn.push; p.drawn.push = function (c) { was.push(p.model.visible); return push.call(this, c); };
  assert.equal(await p.photo.take(), true); assert.deepEqual(was, [false, true]); assert.equal(p.model.visible, false);
});
