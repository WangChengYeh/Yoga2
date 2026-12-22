import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync, readdirSync } from 'node:fs';
import { seesHer, lineIsClear } from '../src/show-kit/sight.js';
const HOME = { x: 0, z: 0 };

const from = new THREE.Vector3(0, 1, 6), room = (...things) => { const g = new THREE.Group(); g.add(...things); return g; };
const box = (w, h, d, at, extra = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial(extra)); m.position.set(...at); return m; };
test('the lesson\'s view of her: a wall, a window or flowers at her feet are in the way; floor, back wall, glow and what is hidden are not', () => {
  assert.equal(seesHer(from, HOME, room(box(20, .1, 20, [0, -.05, 0]), box(20, 4, .2, [0, 2, -2]), box(1, 2, 1, [2, 1, 2]))), true);
  assert.equal(seesHer(from, HOME, room(box(20, 4, .2, [0, 2, 3]))), false);
  assert.equal(seesHer(from, HOME, room(box(20, 4, .05, [0, 2, 3], { transparent: true, opacity: .3 }))), false);
  assert.equal(seesHer(from, HOME, room(box(3, .5, .3, [0, .25, 1]))), false);
  assert.equal(seesHer(from, HOME, room(box(20, 4, .05, [0, 2, 3], { transparent: true, opacity: .3, blending: THREE.AdditiveBlending }))), true);
  const away = box(20, 4, .2, [0, 2, 3]); away.visible = false; assert.equal(seesHer(from, HOME, room(away)), true);
  const g = room(box(20, 4, .2, [0, 2, 3])); g.position.z = 10; assert.equal(seesHer(from, HOME, g), true, 'where the place stands now');
});

test('issue 907: a cat before her legs is in the way, wherever she stands; herself and what is put away are not', () => {
  const town = room(box(.3, .45, .3, [10, .22, 6])), her = { x: 10, z: 5 }, eye = new THREE.Vector3(10, 1.3, 9); assert.equal(seesHer(eye, her, town), false); assert.equal(seesHer(new THREE.Vector3(10, 1.3, 1), her, town), true);
  const cat = town.children[0], a = new THREE.Vector3(10, .2, 9), b = new THREE.Vector3(10, .2, 5.95); assert.equal(lineIsClear(a, b, [town]), false); assert.equal(lineIsClear(a, b, [town], { skip: cat }), true); assert.equal(lineIsClear(a, b, [town], { short: 1 }), true); cat.visible = false; assert.equal(lineIsClear(a, b, [town]), true);
});
test('issue 907: only sight.js says whether something is in the way', () => {
  const root = new URL('../src/', import.meta.url), asks = readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js') && /new THREE\.Raycaster\(/.test(readFileSync(new URL(f, root), 'utf8'))).sort();
  assert.deepEqual(asks, ['coach/show/player.js', 'flow/level-gates.js', 'show-kit/sight.js', 'venues/cosplay.js'], 'the other three ask what is under the finger (the show player: the floor tapped in a show, issue 1298)');
});

test('issue 1534: a glowing Sprite inside a solid does not throw (a line has no camera) and hides nothing', () => {
  const wall = box(20, 4, .2, [0, 2, -6]); const glow = new THREE.Sprite(new THREE.SpriteMaterial({ blending: THREE.AdditiveBlending }));
  glow.position.set(0, 1, 6); wall.add(glow); const inWay = new THREE.Sprite(); inWay.position.set(0, 1, 3);
  const g = room(wall, inWay); g.updateMatrixWorld(true);
  assert.doesNotThrow(() => lineIsClear(from, new THREE.Vector3(0, 1, 0), [g]));
  assert.equal(lineIsClear(from, new THREE.Vector3(0, 1, 0), [g]), true);
  assert.equal(lineIsClear(from, new THREE.Vector3(0, 1, -10), [g]), false, 'the wall still hides');
});
