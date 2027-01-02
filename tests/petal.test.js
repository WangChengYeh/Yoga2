// Cosplay's 01 selection uses the same wardrobe on the web and in store builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Texture } from 'three';
import { PETAL } from '../src/coach/model/coaches.js';
import { createClothes } from '../src/coach/model/clothes.js';
import { createOutfit, OUTFIT_KEY } from '../src/coach/model/outfit.js';
import { createWardrobe } from '../src/flow/wardrobe.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { loadCharacter } from './helpers/character.js';

const asset = g => readFileSync('public/coaches/' + g.file);
const rows = JSON.parse(asset(PETAL.shape));
const j4Neck = JSON.parse(readFileSync("tests/helpers/sport01-neck.json"));
function memory() {
  const data = new Map();
  return { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
}

async function setup(storage = memory()) {
  const model = await loadCharacter();
  let mesh;
  model.traverse(o => { if (o.material?.name === 'Body') mesh = o; });
  const plain = { width: 4, height: 4 }, picture = { width: 8, height: 8 };
  mesh.material.map = mesh.material.emissiveMap = new Texture(plain);
  const pose = prepareStandingCoach(model);
  const stand = () => pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0));
  stand();
  const { position, normal } = mesh.geometry.attributes;
  const state = { room: false, current: model, requests: [], fail: false };
  const net = { async get(url) {
    state.requests.push(url);
    if (state.fail) throw new Error('offline');
    const file = [PETAL, PETAL.shape].find(g => url.includes(g.file));
    if (state.corrupt && state.corrupt === file?.file) return new TextEncoder().encode('[[-1,0,0,0,0,0,0]]');
    return file ? asset(file) : new Uint8Array();
  } };
  const outfit = createOutfit({ storage, net, room: () => state.room, coach: () => state.current, decode: async () => picture });
  const clothes = createClothes({ storage, net, lunaOutfit: () => outfit, decode: async () => new Texture() });
  const wardrobe = createWardrobe({ clothes });
  const pick = text => wardrobe.choose(wardrobe.view.options.findIndex(o => o.text === text));
  const shape = () => rows.map(([i]) => [position.getX(i), position.getY(i), position.getZ(i)]);
  const normals = () => rows.map(([i]) => [normal.getX(i), normal.getY(i), normal.getZ(i)]);
  const before = shape(), beforeNormals = normals();
  await clothes.arrive(model);
  await outfit.arrive();
  return { wardrobe, clothes, outfit, pick, model, state, pose, stand, shape, normals, before, beforeNormals, storage, mesh, plain, picture };
}

test('issue 3144: Petal ships the full fit and picture together', () => {
  assert.equal(PETAL.file, 'luna-curve.jpg');
  assert.equal(PETAL.shape.file, 'luna-curve.json');
  for (const g of [PETAL, PETAL.shape]) {
    const data = asset(g);
    assert.equal(data.length, g.bytes);
    assert.ok(createHash('sha256').update(data).digest('hex').startsWith(g.sha));
  }
  assert.equal(new Set(rows.map(r => r[0])).size, rows.length);
  for (const [, , , , nx, ny, nz] of rows) assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5);
});

test('issue 3092: the Sport 01 calibration surface matches the default torso and neck', async () => {
  const rows = JSON.parse(readFileSync('public/coaches/luna-petal.json'));
  assert.equal(new Set(rows.map(r => r[0])).size, 1019);
  for (const side of [-1, 1]) {
    const half = rows.filter(([, x]) => Math.sign(x) === side);
    const peak = half.reduce((a, b) => a[3] > b[3] ? a : b);
    assert.ok(peak[2] > 1.15 && peak[2] < 1.155);
    const abdomen = half.filter(([, x, y]) => Math.abs(x) < .016 && y >= 1.01 && y <= 1.08);
    assert.ok(new Set(abdomen.map(r => r[2])).size >= 2);
    const depths = abdomen.map(r => r[3]);
    assert.ok(Math.max(...depths) - Math.min(...depths) < .001);
  }
  const model = await loadCharacter();
  let body;
  model.traverse(o => { if (o.material?.name === 'Body') body = o.geometry.attributes.position; });
  for (const [i, x, y, z, nx, ny, nz] of rows) {
    assert.deepEqual([x, y, z], [body.getX(i), body.getY(i), body.getZ(i)]);
    if (body.getY(i) >= 1.305) {
      // Issue 3100: restrict the neck to a forward-only correction below the chin.
      const start = j4Neck[i];
      assert.equal(x, body.getX(i));
      assert.equal(y, body.getY(i));
      assert.ok(Math.abs(x) < .048 && y < 1.364 && start > -.012 && start < .02);
      assert.ok(z > start && z - start <= .017);
    } else {
      assert.ok(Math.abs(x) < .16 && y > .965 && y < 1.305 && z > .02);
    }
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5);
  }
});

test('issue 3100: 01 has a rounded side profile above a vertical abdominal wall', async () => {
  const a = await setup();
  a.state.room = true;
  assert.ok(await a.outfit.setPetal(true));
  const { index, attributes: { position } } = a.mesh.geometry;
  // Intersect triangle edges in the bind pose, independent of texture and lighting.
  for (const side of [-1, 1]) {
    const depth = Array(221).fill(-Infinity);
    for (let i = 0; i < index.count; i++) {
      const u = index.getX(i), v = index.getX(i % 3 === 2 ? i - 2 : i + 1);
      // Both halves include the shared centre seam, which sits up to 1 mm off x=0.
      const x = position.getX(u) * side, endX = position.getX(v) * side;
      if (Math.max(x, endX) < -.001 || Math.min(x, endX) > .16) continue;
      const y = position.getY(u) * 1000, end = position.getY(v) * 1000;
      if (end <= y) continue;
      for (let h = Math.max(1010, Math.ceil(y)); h <= Math.min(1230, end); h++) {
        const t = (h - y) / (end - y);
        if (x + t * (endX - x) < -.001) continue;
        const z = (1 - t) * position.getZ(u) + t * position.getZ(v);
        depth[h - 1010] = Math.max(depth[h - 1010], z * 1000);
      }
    }
    const wall = depth.slice(0, 71);
    assert.ok(Math.max(...wall) - Math.min(...wall) < 1);
    const at = h => depth[h - 1010];
    assert.ok(at(1200) > 115 && at(1200) < 122);
    assert.ok(at(1100) > 112 && at(1100) < 119);
    assert.ok(at(1152) > 139 && at(1152) < 141);
  }
});

test('issue 3105: lower ring of 01 dips in the middle and rises on both flanks', () => {
  for (const side of [-1, 1]) {
    // Measure the front vertices in millimetres, excluding the rib cage.
    const lower = (from, to) => {
      const band = rows.filter(([, x, y, z]) => x * side * 1000 > from && x * side * 1000 < to && y > 1.05 && z > .096);
      assert.ok(band.length > 0);
      return Math.min(...band.map(([, , y]) => y * 1000));
    };
    const centre = lower(36, 90);
    assert.ok(centre > 1080 && centre < 1090);
    assert.ok(lower(15, 34) - centre > 20);
    assert.ok(lower(92, 118) - centre > 20);
  }
});

test('issue 3108: both rib attachments return behind the vertical upper abdomen', () => {
  for (const side of [-1, 1]) {
    const rib = rows.filter(([, x, y, z]) => x * side > .060 && x * side < .070 &&
      y > 1.070 && y <= 1.080 && z > .070);
    assert.ok(rib.length > 0);
    for (const [, , , z] of rib) assert.ok(z < .078);
  }
});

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

test('issue 3116: Petal keeps the raised seat and shallower centre on both sides', () => {
  // Bind-space millimetres. Compare both crowns to the central seam at the
  // same height and the fixed posterior waist datum from the Body Lab scan.
  const back = rows.filter(([, x, y, z]) =>
    Math.abs(x) < .13 && y > .755 && y < .92 && z < -.08);
  const centre = back.filter(([, x, y]) => Math.abs(x) < .003 && Math.abs(y - .834) < .006);
  assert.ok(centre.length > 0);
  for (const side of [-1, 1]) {
    const peak = back.filter(([, x]) => x * side > 0).reduce((a, b) => a[3] < b[3] ? a : b);
    assert.ok(Math.abs(peak[2] * 1000 - 834) < 2);
    assert.ok(Math.abs(-peak[3] * 1000 - 78.8 - 80.4) < 1);
    for (const point of centre) assert.ok(Math.abs((point[3] - peak[3]) * 1000 - 16.9) < 2);
  }
});
