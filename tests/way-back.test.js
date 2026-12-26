import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWayBack } from '../src/coach/show/way-back.js';

const box = (w, h, d, at) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.position.set(...at); return m; };
const room = (...things) => { const g = new THREE.Group(); g.add(...things); return g; };
const at = new THREE.Vector3(0, 1, 0), back = new THREE.Vector3(0, 1, 5);

test('how far back the camera may go: to a wall, past a rope, a lamp post and the floor, as far as it likes in the open', () => {
  const wall = box(20, 4, .2, [0, 2, 6]), floor = box(60, .1, 60, [0, -.05, 0]), way = createWayBack(room(wall, floor))(at, back); assert.ok(way > 4.8 && way < 5.9, `${way}`);
  const thin = room(floor, box(.1, 4, .1, [0, 2, 6]), box(20, .05, .05, [0, 1.1, 3]), box(20, .05, .05, [0, .6, 3]));
  assert.equal(createWayBack(thin)(at, back), 40);
  const slope = createWayBack(room(wall))(at, new THREE.Vector3(3, 1, 5)); assert.ok(slope > 5.4 && slope < 7, `${slope}`);
});

test('a show\'s own shot is where its maker put it; the place may be moved after it was drawn', () => {
  const near = createWayBack(room(box(20, 4, .2, [0, 2, 1]))); assert.equal(near(at, back, { from: 2 }), 40);
  const g = room(box(20, 4, .2, [0, 2, 6])), way = createWayBack(g); g.position.z = 4; assert.ok(way(at, back) > 8.5);
});

test('turning past a wall the way grows bit by bit, and a corner is there at once', () => {
  const way = createWayBack(room(box(6, 4, .2, [0, 2, 5]), box(20, 4, .2, [0, 2, 5.6]))), first = way(at, back), then = way(at, new THREE.Vector3(4, 1, 5)); assert.ok(then > first);
  const side = createWayBack(room(box(2, 4, .2, [0, 2, 5]))); side(at, back); assert.equal(side(at, new THREE.Vector3(5, 1, 0)), 40);
});

test('it does not stand among the people who watch', () => {
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(.45, .7, .3), new THREE.MeshBasicMaterial(), 400), m = new THREE.Matrix4();
  for (let i = 0; i < 400; i++) crowd.setMatrixAt(i, m.makeTranslation((i % 40 - 20) * .5, .7 + Math.floor(i / 40) % 5 * .5, 8 + Math.floor(i / 200)));
  const way = createWayBack(room(crowd))(at, back); assert.ok(way > 6.5 && way < 8, `${way}`);
});

test('the picture before a show begins: a net post before her face is seen, one beside her is not in the way', () => {
  const way = createWayBack(room(box(.08, 2.4, .08, [.1, 1.2, 2]), box(60, .1, 60, [0, -.05, 0]))); assert.equal(way.clear({ x: 0, z: 0 }, new THREE.Vector3(0, 1.3, 4)), false);
  assert.equal(way.clear({ x: 0, z: 0 }, new THREE.Vector3(3.7, 1.3, 1.4)), true);
});

test('issue 584: a lesson\'s camera stands before a rail right in front of it, not behind it (第 4 關, a phone lying down); a rail far from it, or grass all the way, does not move it', () => {
  const rail = z => box(20, .06, .06, [0, 1.1, z]), to = (group, options) => createWayBack(group)(at, back, { most: 14.2, ...options });
  assert.equal(to(room(rail(13.9))), 14.2, 'a show\'s shot is its maker\'s'); const near = to(room(rail(13.9)), { thin: 2 }); assert.ok(near < 13.6 && near > 12.5, `${near}`);
  assert.equal(to(room(rail(9)), { thin: 2 }), 14.2); assert.equal(to(room(...Array.from({ length: 24 }, (_, i) => rail(1 + i * .55))), { thin: 2 }), 14.2);
});
test('issue 2150: with nothing behind the camera it goes as far as the finger asks, at once: in a show two fingers together did a third of it, and the rest was taken for a wall; before a wall the small steps are still glided over', () => {
  const open = createWayBack(room(box(60, .1, 60, [0, -.05, 0]))); for (const most of [6, 6, 6.4, 6.9, 7.6, 8.5, 8.1, 7.5]) assert.equal(open(at, back, { most }), most);
  const wall = () => createWayBack(room(box(40, 6, .1, [0, 3, 9]))), inside = wall(), ways = []; for (let x = 0; x < 6; x += .4) ways.push(inside(at, back.clone().add(new THREE.Vector3(x, 0, 0)), { most: 14 }));
  assert.ok(ways[0] > 7.5 && ways.at(-1) > ways[0] && ways.at(-1) < 14, ways.map(w => w.toFixed(2)).join(' ')); for (let i = 1; i < ways.length; i++) { const fresh = wall()(at, back.clone().add(new THREE.Vector3(i * .4, 0, 0)), { most: 14 }); if (Math.abs(fresh - ways[i - 1]) > .02 && Math.abs(fresh - ways[i - 1]) <= 1) assert.ok(Math.abs(ways[i] - ways[i - 1]) < .16, 'glided'); }
});
