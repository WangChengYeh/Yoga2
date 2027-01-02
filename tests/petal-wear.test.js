// Cosplay's 01 selection uses the same wardrobe on the web and in store builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PETAL } from '../src/coach/model/coaches.js';
import { OUTFIT_KEY } from '../src/coach/model/outfit.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { rows, setup } from './helpers/petal.js';

test('issue 3092: Luna selects 01 only in Cosplay, keeps trousers, shape and picture through poses, exit and restart, and resets in Cosplay', async () => {
  const a = await setup();
  assert.deepEqual(a.state.requests, []);
  assert.equal(await a.clothes.wear('top', PETAL.id), false);
  a.state.room = true;
  a.wardrobe.enter();
  assert.ok(!a.wardrobe.view.options.some(o => o.text === '我的造型'));
  const bottom = a.clothes.all('bottom')[0];
  await a.clothes.wear('bottom', bottom.id);
  await a.clothes.wear('top', 'star-tee');
  await a.pick('換衣服');
  assert.equal(await a.pick(PETAL.name), true);
  assert.equal(a.wardrobe.view.options.find(o => o.text === PETAL.name).lacks, '穿著');
  assert.equal(a.mesh.material.map.image, a.picture);
  assert.equal(a.mesh.material.emissiveMap.image, a.picture);
  assert.equal(a.storage.getItem(OUTFIT_KEY), PETAL.id);
  const changed = a.shape();
  assert.deepEqual(changed, rows.map(r => r.slice(1, 4)));
  assert.notDeepEqual(changed, a.before);
  // Compare the same rigged standing frame on each side of the squat.
  a.stand();
  const standing = a.shape();
  a.state.room = false;
  a.pose(13, 'y1-squat', coachMotionAt('y1-squat', 13));
  a.stand();
  assert.deepEqual(a.shape(), standing);
  assert.equal(await a.clothes.wear('top'), false);
  const b = await setup(a.storage);
  assert.deepEqual(b.clothes.worn('top'), PETAL);
  assert.equal(b.clothes.worn('bottom'), bottom);
  assert.deepEqual(b.shape(), changed);
  b.state.room = true;
  b.wardrobe.enter();
  await b.pick('換衣服');
  assert.equal(await b.pick('原本的衣服'), true);
  b.stand();
  assert.deepEqual(b.shape(), b.before);
  assert.deepEqual(b.normals(), b.beforeNormals);
  assert.equal(b.mesh.material.map.image, b.plain);
  assert.equal(b.clothes.worn('bottom'), bottom);
  assert.ok(!b.storage.getItem(OUTFIT_KEY));
});

test('issue 3092: leaving before a download finishes, offline, and other coaches never get the 01 changes', async () => {
  const a = await setup();
  a.state.room = true;
  a.state.fail = true;
  assert.equal(await a.clothes.wear('top', PETAL.id), false);
  a.state.fail = false;
  const pending = a.clothes.wear('top', PETAL.id);
  a.state.room = false;
  assert.equal(await pending, false);
  assert.deepEqual(a.shape(), a.before);
  assert.equal(a.mesh.material.map.image, a.plain);
  a.state.room = true;
  a.state.current = null;
  await a.clothes.arrive(a.model, '阿中');
  assert.ok(!a.clothes.all('top').some(g => g.id === PETAL.id));
  assert.equal(await a.clothes.wear('top', PETAL.id), false);
});
