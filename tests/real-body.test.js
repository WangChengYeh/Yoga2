// Every part of the coach beside real women (docs/REAL_BODY.md). It started with the shoulder of issue 2941. The coaches themselves: tests/real-body-coaches.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { cells, comparable, judge, PARTS, realBody, SOURCES, WAITING } from './helpers/real-body.js';

const LUNA = 'public/models/luna-v2.glb';

test('issue 2941: a leg enlarged beyond the measured limits fails, the leg as it is since #2945, as thick as a real one, passes', async () => {
  const legs = async (scale) => {
    const model = await loadCharacter(LUNA); let body; model.traverse((o) => { if (o.isSkinnedMesh && o.material.name === 'Body') body = o; });
    // about the middle of each leg, from the ankle up to the thigh (the mesh's own points are in metres, y up)
    const p = body.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > .2 && p.getY(i) < .5) { const c = p.getX(i) > 0 ? .1 : -.1; p.setX(i, c + (p.getX(i) - c) * scale); p.setZ(i, -.04 + (p.getZ(i) + .04) * scale); }
    return Object.fromEntries(realBody(model, { standing: false, waiting: { 'calf-girth': { right: 387, left: 387, fix: 'a test' } } }).map((r) => [r.id, r]));
  };
  const real = await legs(1);
  // Derive the negative control from each model's actual size. A 25%
  // enlargement of a 300 mm calf is still inside the 380 mm limit.
  const scale = Math.max(...['calf-girth', 'knee-girth'].map(id => {
    const { hi, right, left } = real[id];
    return (hi + 15) / Math.min(left,right);
  }));
  const thick = await legs(scale);
  for (const id of ['calf-girth','knee-girth']) assert.ok(Math.min(thick[id].left, thick[id].right) > real[id].hi);
  assert.equal(thick['calf-girth'].state, 'FAIL'); assert.equal(thick['knee-girth'].state, 'FAIL'); assert.equal(thick.elbow.state, 'ok');
  assert.equal(real['calf-girth'].state, 'ok'); assert.equal(real['calf-depth'].state, 'ok'); assert.equal(real['knee-depth'].state, 'ok');
});

test('issue 2941: what is known on Luna lets through the same or nearer, never further out or on the other side', () => {
  const part = { id: 'x', mean: 100, lo: 90, hi: 110 }, known = { x: { right: 120, left: 120, fix: 'a test' } }, at = (v, w = known) => judge(part, 'right', v, w);
  assert.deepEqual([90, 110, 115, 120, 121, 122, 85].map((v) => at(v)), ['ok', 'ok', 'wait', 'wait', 'wait', 'FAIL', 'FAIL']);
  assert.equal(at(115, {}), 'FAIL'); assert.equal(judge({ ...part, listed: 'why' }, 'right', 200, {}), 'list');
  for (const id of Object.keys(WAITING)) assert.ok(PARTS.some((p) => p.id === id && !p.listed), `${id} is not a part that is judged`);
});

test('issue 2941: docs/REAL_BODY.md has every part, with the suggested value and range the program uses, and every source', () => {
  const doc = readFileSync('docs/REAL_BODY.md', 'utf8'), rows = doc.split('\n').filter((l) => l.startsWith('| ')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  for (const p of PARTS) {
    const want = cells({ ...p, one: true, right: 0, diff: {}, state: 'ok' }), row = rows.find((r) => r[0] === want[0] && r[1] === want[1]);
    assert.ok(row, `docs/REAL_BODY.md: no line for ${p.part} ${p.what}; run node scripts/real-body.mjs --write`);
    assert.deepEqual(row.slice(3, 5), want.slice(3, 5), `docs/REAL_BODY.md, ${p.part} ${p.what}: run node scripts/real-body.mjs --write`);
    if (p.from) assert.ok(SOURCES[p.from], p.id);
  }
  for (const s of Object.values(SOURCES)) assert.ok(doc.includes(s), `docs/REAL_BODY.md: the source is missing: ${s}`);
});

test('issue 2941: the man and the two mascots are not held to the numbers of women', () => {
  assert.deepEqual(['public/coaches/man.glb', 'public/coaches/orange.glb', 'public/coaches/da-fei-yu.glb', LUNA, 'public/coaches/new.glb'].map(comparable), [false, false, false, true, true]);
});

test('issue 3093: shoulder and back measurements work without UVs and still reject a distorted shoulder', async () => {
  const measure = async (stretch) => {
    const model = await loadCharacter(LUNA);
    model.traverse(o => {
      if (!o.isSkinnedMesh || o.material.name !== 'Body' || !stretch) return;
      o.geometry.deleteAttribute('uv');
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i));
        if (x > .115 && x < .225 && p.getY(i) > 1.16) p.setZ(i, p.getZ(i) * stretch);
      }
    });
    return realBody(model).filter(r => r.id.startsWith('shoulder-') || ['back', 'arm-hang'].includes(r.id));
  };
  const original = await measure();
  assert.ok(original.every(r => Number.isFinite(r.left) && Number.isFinite(r.right)));
  assert.deepEqual(await measure(1), original);
  assert.equal((await measure(1.6)).find(r => r.id === 'shoulder-depth').state, 'FAIL');
});
