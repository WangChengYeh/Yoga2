// 我的造型's reader on the host (scripts/outfit-job.mjs, scripts/coach/read_clothes.py): pictures of the coaches dressed by the app itself
// (scripts/coach/reference.mjs --wear) are read back, and the coach's bare picture is refused. Issues 1004 (a short top, a pink top, a white top
// and white shorts on a white wall: all refused as no clothes) and 1016 (a strap top made into a puffed vest with her own clothes showing).
// Needs a Mac (Vision), Blender and Chrome: skipped elsewhere. No person's photo is used here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBlender } from '../../scripts/coach/tools.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), can = process.platform === 'darwin' && findBlender() && spawnSync('xcrun', ['--find', 'swift']).status === 0;
const node = (...a) => spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 400000 });
const read = (picture, coach) => { const out = mkdtempSync(join(tmpdir(), 'yoga2-reader-')); try { const r = node('scripts/outfit-job.mjs', picture, out, coach); return { said: r.stdout.trim().split('\n').at(-1), result: r.status === 0 ? JSON.parse(readFileSync(join(out, 'result.json'), 'utf8')) : null }; } finally { rmSync(out, { recursive: true, force: true }); } };

test('what the app dressed is read back; the bare coach is refused', { skip: !can && 'needs a Mac with Blender', timeout: 900000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-dressed-'));
  try {
    const sun = join(dir, 'sun'), stars = join(dir, 'stars'); for (const d of [sun, stars]) spawnSync('mkdir', ['-p', d]);
    assert.equal(node('scripts/coach/reference.mjs', '--wear', 'sun-top,track-pants', '--out', sun).status, 0);
    assert.equal(node('scripts/coach/reference.mjs', '--wear', 'star-tee,check-shorts', '--out', stars).status, 0);
    // Long sleeves and long trousers on Luna, the cat with them; a short sleeve and shorts on 阿中.
    for (const [picture, coach, top, bottom] of [[join(sun, 'luna.jpg'), 'luna', { sleeve: [.8, 1] }, { length: [.8, .97] }], [join(sun, 'orange.jpg'), 'orange', { sleeve: [.8, 1] }, { length: [.8, .97] }], [join(stars, 'man.jpg'), 'man', { sleeve: [.3, .8] }, { length: [.32, .6] }]]) {
      const { said, result } = read(picture, coach); assert.match(said, /JOB_OK top bottom/, `${coach}: ${said}`);
      for (const [g, want] of [[result.top, top], [result.bottom, bottom]]) { assert.equal(g.shaped, 1, coach); for (const [k, [lo, hi]] of Object.entries(want)) assert.ok(g[k] >= lo && g[k] <= hi, `${coach} ${g.kind} ${k} ${g[k]}`); }
      assert.ok(result.top.loose > .1, `${coach}: loose clothes stay loose (${result.top.loose})`);
    }
    // Her own picture as it is: her own short pink top and yellow shorts are found (issue 1004: a top that ends above the ribs), and lie on her.
    const own = read(join(root, 'public/coaches/luna-ref.jpg'), 'luna'); assert.match(own.said, /JOB_OK top bottom/); assert.ok(own.result.top.hem >= .35, `short top: hem ${own.result.top.hem}`); assert.ok(own.result.top.loose < .1);
    // The GLB the host makes has the clothes in its own pictures: it is not the coach's file with notes only.
    const out = mkdtempSync(join(tmpdir(), 'yoga2-glb-')); try { const glb = join(out, 'coach.glb'); assert.equal(node('scripts/outfit-job.mjs', join(sun, 'luna.jpg'), join(out, 'work'), 'luna', '--glb', glb).status, 0); const made = readFileSync(glb), own = readFileSync(join(root, 'public/models/luna-v2.glb')); const pictures = b => { const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)); return j.images.map(i => j.bufferViews[i.bufferView].byteLength); }; assert.notDeepEqual(pictures(made), pictures(own)); assert.ok(made.length > own.length * .5); } finally { rmSync(out, { recursive: true, force: true }); }
    // The cat as he is wears nothing: refused, with the reason the player is told.
    const copy = join(dir, 'bare.jpg'); copyFileSync(join(root, 'public/coaches/orange-ref.jpg'), copy); assert.match(read(copy, 'orange').said, /JOB_FAIL clothes/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
