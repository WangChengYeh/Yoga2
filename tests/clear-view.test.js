import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { viewIsClear } from '../src/coach/show/clear-view.js';

const from = new THREE.Vector3(0, 1, 6), room = (...things) => { const g = new THREE.Group(); g.add(...things); return g; };
const box = (w, h, d, at, extra = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial(extra)); m.position.set(...at); return m; };
test('the lesson\'s view of her: a wall, a window or flowers at her feet are in the way; floor, back wall, glow and what is hidden are not', () => {
  assert.equal(viewIsClear(room(box(20, .1, 20, [0, -.05, 0]), box(20, 4, .2, [0, 2, -2]), box(1, 2, 1, [2, 1, 2])), from), true);
  assert.equal(viewIsClear(room(box(20, 4, .2, [0, 2, 3])), from), false);
  assert.equal(viewIsClear(room(box(20, 4, .05, [0, 2, 3], { transparent: true, opacity: .3 })), from), false);
  assert.equal(viewIsClear(room(box(3, .5, .3, [0, .25, 1])), from), false);
  assert.equal(viewIsClear(room(box(20, 4, .05, [0, 2, 3], { transparent: true, opacity: .3, blending: THREE.AdditiveBlending })), from), true);
  const away = box(20, 4, .2, [0, 2, 3]); away.visible = false; assert.equal(viewIsClear(room(away), from), true);
  const g = room(box(20, 4, .2, [0, 2, 3])); g.position.z = 10; assert.equal(viewIsClear(g, from), true, 'where the place stands now');
});
