// Cosplay's 01 outfit after a reload, a lesson and a failed download.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PETAL } from '../src/coach/model/coaches.js';
import { OUTFIT_KEY } from '../src/coach/model/outfit.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { memory, rows, setup } from './helpers/petal.js';

test('issue 3144: both saved choices restore a single Petal entry, including outside Cosplay', async () => {
  for (const id of ['luna-petal', 'luna-curve']) {
    const storage = memory();
    storage.setItem(OUTFIT_KEY, id);
    const a = await setup(storage);
    assert.equal(a.outfit.petal, true);
    assert.deepEqual(a.clothes.worn('top'), PETAL);
    assert.equal(storage.getItem(OUTFIT_KEY), 'luna-petal');
    assert.deepEqual(a.shape(), rows.map(r => r.slice(1, 4)));
    assert.equal(a.mesh.material.map.image, a.picture);
    assert.equal(await a.clothes.wear('top'), false);
    a.state.room = true;
    a.wardrobe.enter();
    await a.pick('換衣服');
    const choices = a.wardrobe.view.options;
    assert.deepEqual(choices.filter(o => /^0[15] /.test(o.text)).map(o => o.text), ['01 花瓣胸貼']);
    assert.equal(choices.find(o => o.text === PETAL.name).lacks, '穿著');
    assert.equal(await a.clothes.wear('top', 'luna-curve'), false);
    assert.ok(await a.pick('原本的衣服'));
    assert.ok(!storage.getItem(OUTFIT_KEY));
  }
});

test('issue 3144: a failed download preserves the saved 05 for retry', async () => {
  const a = await setup();
  a.storage.setItem(OUTFIT_KEY, 'luna-curve');
  a.state.fail = true;
  assert.equal(await a.outfit.arrive(), false);
  assert.equal(a.storage.getItem(OUTFIT_KEY), 'luna-curve');
  a.state.fail = false;
  assert.ok(await a.outfit.arrive());
  assert.equal(a.storage.getItem(OUTFIT_KEY), PETAL.id);
});

test('issue 3113: the complete Petal fit survives a lesson and reload, and resets cleanly', async () => {
  const a = await setup();
  const fit = rows;
  assert.equal(new Set(fit.map(row => row[0])).size, fit.length);
  const snapshot = b => ['position', 'normal'].map(k => b.mesh.geometry.attributes[k].array.slice());
  const plain = snapshot(a);
  const fold = () => a.pose(48.5, 'y1-child', coachMotionAt('y1-child', 48.5));
  fold();
  const folded = snapshot(a);
  a.stand();
  assert.equal(await a.clothes.wear('top', PETAL.id), false);
  a.state.room = true;
  a.wardrobe.enter();
  await a.pick('換衣服');
  const first = snapshot(a);
  a.state.corrupt = PETAL.shape.file;
  assert.equal(await a.pick(PETAL.name), false);
  assert.deepEqual(snapshot(a), first);
  assert.ok(!a.storage.getItem(OUTFIT_KEY));
  a.state.corrupt = null;
  assert.ok(await a.pick(PETAL.name));
  assert.equal(a.wardrobe.view.options.find(o => o.text === PETAL.name).lacks, '穿著');
  const second = snapshot(a);
  assert.ok(fit.some(([i, , y]) => y < .9 && second[0][i * 3 + 2] !== first[0][i * 3 + 2]));
  assert.ok(fit.some(([i, , y]) => y > 1.28 && second[0][i * 3] !== first[0][i * 3]));
  for (const [i, x, y, z, nx, ny, nz] of fit) {
    const at = i * 3;
    assert.ok(Math.hypot(second[0][at] - x, second[0][at+1] - y, second[0][at+2] - z) < 1e-6);
    assert.ok(Math.hypot(second[1][at] - nx, second[1][at+1] - ny, second[1][at+2] - nz) < 1e-6);
  }
  a.state.room = false;
  assert.equal(await a.clothes.wear('top', PETAL.id), false);
  a.pose(13, 'y1-squat', coachMotionAt('y1-squat', 13));
  a.stand();
  const standing = snapshot(a);
  for (let i = 0; i < 2; i++) assert.ok(standing[i].every((v, k) => Math.abs(v - second[i][k]) < 1e-6));
  fold();
  // At full hip flexion the seat returns to the calibrated lesson surface.
  const child = snapshot(a);
  const seat = fit.filter(([i, , y]) => y < .84 && Math.abs(second[0][3*i+2] - plain[0][3*i+2]) > .01);
  assert.ok(seat.length);
  for (const [i] of seat) assert.ok(Math.abs(child[0][3*i+2] - folded[0][3*i+2]) < 1e-6);
  const b = await setup(a.storage);
  assert.equal(b.clothes.worn('top').id, PETAL.id);
  assert.deepEqual(snapshot(b), second);
  b.state.room = true;
  assert.ok(await b.clothes.wear('top', 'star-tee'));
  assert.deepEqual(snapshot(b), first);
  assert.ok(await b.clothes.wear('top', PETAL.id));
  assert.ok(await b.clothes.wear('top'));
  assert.deepEqual(snapshot(b), plain);
  assert.equal(b.mesh.material.map.image, b.plain);
  await b.clothes.arrive(b.model, '阿中');
  assert.equal(await b.clothes.wear('top', PETAL.id), false);
});
