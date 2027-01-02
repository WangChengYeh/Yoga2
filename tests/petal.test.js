// The shape of Cosplay's 01 outfit. Wearing and saving it: petal-wear.test.js, petal-saved.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PETAL } from '../src/coach/model/coaches.js';
import { loadCharacter } from './helpers/character.js';
import { asset, rows, setup } from './helpers/petal.js';

const j4Neck = JSON.parse(readFileSync("tests/helpers/sport01-neck.json"));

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
