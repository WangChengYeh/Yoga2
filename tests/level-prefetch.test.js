import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { levelPrefetch } from '../src/level-prefetch.js';
import { LEVELS } from '../src/levels/index.js';

const fakeFetch = (manifests, log, gate) => async url => {
  log.push(url);
  if (gate) await gate();
  const id = url.match(/\/([^/]+)\/manifest\.json$/)?.[1];
  if (id) return manifests[id] ? { ok: true, json: async () => manifests[id] } : { ok: false };
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
};

test('downloads every file of the venue and the show, each once', async () => {
  const log = [], manifests = { shore: { files: [{ file: 'pool/tex/a.jpg' }, { file: 'pool/model/m/m.bin' }] }, beach: { files: [{ file: 'beach/audio.m4a' }, { file: 'pool/tex/a.jpg' }] } };
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch(manifests, log) });
  const run = await p.start({ venue: 'shore', show: 'beach' });
  assert.equal(run.got, 3);
  assert.deepEqual(log.filter(u => !u.endsWith('manifest.json')).sort(), ['S/beach/audio.m4a', 'S/pool/model/m/m.bin', 'S/pool/tex/a.jpg']);
});

test('a venue and show with one id read one manifest', async () => {
  const log = [];
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch({ house: { files: [{ file: 'x' }] } }, log) });
  await p.start({ venue: 'house', show: 'house' });
  assert.deepEqual(log, ['S/house/manifest.json', 'S/x']);
});

test('walking to another level stops the first list', async () => {
  const log = [], files = Array.from({ length: 20 }, (_, i) => ({ file: `f${i}` }));
  let release; const gate = () => new Promise(r => { release = r; setTimeout(r, 1); });
  const p = levelPrefetch({ base: 'S/', parallel: 1, fetch: fakeFetch({ a: { files }, b: { files: [{ file: 'g' }] } }, log, gate) });
  const first = p.start({ venue: 'a' });
  await new Promise(r => setTimeout(r, 5));
  await p.start({ venue: 'b' });
  const done = await first;
  assert.ok(done.got < 20, `first list stopped after ${done.got}`);
  assert.ok(log.includes('S/g'));
});

test('no manifest, no fetch, no base: nothing happens and nothing throws', async () => {
  const log = [];
  assert.equal((await levelPrefetch({ base: 'S/', fetch: fakeFetch({}, log) }).start({ venue: 'gone' })).got, 0);
  assert.equal(levelPrefetch({ base: '', fetch: fakeFetch({}, log) }).start({ venue: 'a' }), undefined);
});

test('every level with scanned files has a manifest listing them', () => {
  for (const level of LEVELS) for (const id of [level.venue, level.show].filter(Boolean)) {
    const file = `public/shows/${id}/manifest.json`;
    if (!existsSync(file)) continue;
    const m = JSON.parse(readFileSync(file, 'utf8'));
    for (const f of m.files) assert.ok(existsSync(`public/shows/${f.file}`), `${id}: ${f.file}`);
  }
  // Level 1's venue and show share the id house: the manifest keeps both.
  const house = JSON.parse(readFileSync('public/shows/house/manifest.json', 'utf8'));
  assert.ok(house.files.some(f => f.file.startsWith('pool/')) && house.files.some(f => f.file === 'house/audio.m4a'));
});

test('a phone downloads the phone-size copy of each picture', async () => {
  const log = [], manifests = { house: { files: [{ file: 'pool/tex/a.jpg', small: { file: 'pool/tex/a.s.jpg' } }, { file: 'pool/model/m/m.bin' }] } };
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch(manifests, log), small: () => true });
  await p.start({ venue: 'house', show: 'house' });
  assert.deepEqual(log.filter(u => !u.endsWith('manifest.json')).sort(), ['S/pool/model/m/m.bin', 'S/pool/tex/a.s.jpg']);
});
