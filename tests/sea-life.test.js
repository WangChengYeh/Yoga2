import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as SEA from '../src/show-kit/sea-life.js';
import { parseLevelPhrase } from '../src/coach/talk/coach-tools.js';

const box = a => { a.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(a.group, true).getSize(new THREE.Vector3()); };
test('海洋生物館: each animal has its size, longer than it is thick, and no broken point', () => {
  for (const [name, low, high] of [['penguin', [.3, .7, .25], [.6, .9, .5]], ['seaLion', [.6, 1.2, 1.2], [1.3, 1.7, 2]], ['whaleShark', [1.5, .9, 3.9], [3.1, 2, 5]], ['ray', [1.2, .1, 1.5], [1.8, .7, 2]], ['turtle', [.9, .2, .8], [1.5, .7, 1.2]], ['jellyfish', [.25, .6, .25], [.5, 1.1, .5]]]) {
    const animal = SEA[name](); animal.update(0, {}); const size = box(animal).toArray(); // the ray once stood as a round disc: its wings were flat the wrong way
    size.forEach((v, i) => assert.ok(v >= low[i] && v <= high[i], `${name}: ${size.map(x => x.toFixed(2))}`));
    animal.group.traverse(o => { if (o.geometry) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), name); });
  }
});
test('海洋生物館: the second alone says where they are; the ball leaves the sea lion\'s nose only when thrown', () => {
  const lion = SEA.seaLion(), y = o => { lion.update(5, o); return lion.ball.position.y; }, held = y({});
  assert.ok(Math.abs(y({ ball: 1 }) - held - 1) < 1e-6); assert.equal(y({}), held);
});
test('「去看企鵝」「去海洋館」 bring her to the 海洋生物館', () => {
  const levels = [{ name: '看房', number: 2 }, { name: '海洋生物館', number: 13 }];
  for (const said of ['去看企鵝', '去海洋館', '去海洋生物館', '去水族館', '我要去海生館', '看房'].slice(0, 5)) assert.deepEqual(parseLevelPhrase(said, levels)?.arguments, { number: 13 }, said);
});
