import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { packOne } from '../scripts/pack-bundles.mjs';
import { levelPrefetch } from '../src/flow/level-prefetch.js';
import { LEVELS, WITH_FILES } from '../src/levels/index.js';

const fakeFetch = (manifests, log, { gate, packs = {}, asked = [] } = {}) => async (url, opts = {}) => {
  asked.push(url); url = url.replace(/[?&]v=[^&]+$/, '');   // the version (src/versioned.js) is checked on its own below
  log.push(url);
  if (gate) await gate();
  if (opts.signal?.aborted) throw new Error('aborted');
  const id = url.match(/\/([^/]+)\/manifest\.json$/)?.[1];
  if (id) return manifests[id] ? { ok: true, json: async () => manifests[id] } : { ok: false };
  const pack = url.match(/^P\/(.+)$/)?.[1];
  if (pack) return packs[pack] ? { ok: true, arrayBuffer: async () => packs[pack].buffer.slice(packs[pack].byteOffset, packs[pack].byteOffset + packs[pack].byteLength) } : { ok: false };
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
};
const files = log => log.filter(u => !u.endsWith('manifest.json')).sort();

test('no pack: every file of the venue and the show, each once', async () => {
  const log = [], manifests = { shore: { files: [{ file: 'pool/tex/a.jpg', bytes: 5 }, { file: 'pool/model/m/m.bin', bytes: 7 }] }, beach: { files: [{ file: 'beach/audio.mp3', bytes: 3 }, { file: 'pool/tex/a.jpg', bytes: 5 }] } };
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch(manifests, log) });
  const got = await p.start({ venue: 'shore', show: 'beach' });
  assert.deepEqual(files(log), ['S/beach/audio.mp3', 'S/pool/model/m/m.bin', 'S/pool/tex/a.jpg', 'S/pool/tex/a.jpg']);
  assert.deepEqual([got.got, got.total, got.done], [20, 20, true]);
});

test('a venue and show with one id read one manifest', async () => {
  const log = [];
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch({ house: { files: [{ file: 'x' }] } }, log) });
  await p.start({ venue: 'house', show: 'house' });
  assert.deepEqual(log, ['S/house/manifest.json', 'S/x']);
});

test('with a pack: one download, its files kept as blob URLs under their own address', async () => {
  const log = [], kept = new Map();
  const pack = await packOne('public/shows', ['pool/tex/oak_veneer_01_diff.s.jpg', 'house/audio.mp3']);
  const manifests = { house: { files: [{ file: 'pool/tex/oak_veneer_01_diff.jpg' }, { file: 'house/audio.mp3' }], pack: { file: 'house.bin', bytes: 1 }, packSmall: { file: 'house.s.bin', bytes: pack.length } } };
  let n = 0; const URLs = { createObjectURL: b => { kept.set(`blob:${++n}`, b); return `blob:${n}`; } };
  const reg = new Map();
  const p = levelPrefetch({ base: 'S/', packs: 'P/', small: () => true, fetch: fakeFetch(manifests, log, { packs: { 'house.s.bin': pack } }), register: (u, b) => reg.set(u, b), URL: URLs });
  const got = await p.start({ venue: 'house', show: 'house' });
  assert.deepEqual(files(log), ['P/house.s.bin']);
  assert.deepEqual([...reg.keys()], ['S/pool/tex/oak_veneer_01_diff.s.jpg', 'S/house/audio.mp3']);
  const audio = kept.get(reg.get('S/house/audio.mp3'));
  assert.equal(audio.type, 'audio/mpeg');
  assert.deepEqual(Buffer.from(await audio.arrayBuffer()), readFileSync('public/shows/house/audio.mp3'));
  assert.equal(got.done, true);
});

test('a pack that fails is asked for again, never the small files', async () => {
  const log = [];
  const manifests = { a: { files: [{ file: 'f1' }, { file: 'f2' }], pack: { file: 'a.bin', bytes: 9 } } };
  const waits = []; await levelPrefetch({ base: 'S/', packs: 'P/', fetch: fakeFetch(manifests, log), wait: async ms => { waits.push(ms); }, URL: { createObjectURL: () => 'blob:x' } }).start({ venue: 'a' });
  assert.deepEqual(waits, [1000, 2000], 'a little longer each time');
  assert.deepEqual(files(log), ['P/a.bin', 'P/a.bin', 'P/a.bin']);
});

test('the level she walks to goes first; the one it pushed back finishes after', async () => {
  const log = [], many = Array.from({ length: 30 }, (_, i) => ({ file: `a${i}` }));
  const p = levelPrefetch({ base: 'S/', parallel: 1, fetch: fakeFetch({ a: { files: many }, b: { files: [{ file: 'g' }] } }, log, { gate: () => new Promise(r => setTimeout(r, 1)) }) });
  p.ahead([{ venue: 'a' }]);
  await new Promise(r => setTimeout(r, 8));
  await p.start({ venue: 'b' });
  const g = log.indexOf('S/g'), aBefore = log.slice(0, g).filter(u => /^S\/a\d/.test(u)).length;
  assert.ok(aBefore > 0 && aBefore < 30, `a was stopped for b after ${aBefore} files`);
  await p.start({ venue: 'a' });
  assert.ok(log.includes('S/a29'));
});

test('ahead: levels download one after another, each once', async () => {
  const log = [];
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch({ a: { files: [{ file: 'x' }] }, b: { files: [{ file: 'y' }] } }, log) });
  p.ahead([{ venue: 'a' }, { venue: 'b' }]); p.ahead([{ venue: 'a' }, { venue: 'b' }]);
  await p.start({ venue: 'b' }); await p.start({ venue: 'a' });
  assert.deepEqual(files(log), ['S/x', 'S/y']);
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
  assert.ok(house.files.some(f => f.file.startsWith('pool/')) && house.files.some(f => f.file === 'house/audio.mp3'));
});


test('a phone downloads the phone-size copy of each picture', async () => {
  const log = [], manifests = { house: { files: [{ file: 'pool/tex/a.jpg', small: { file: 'pool/tex/a.s.jpg' } }, { file: 'pool/model/m/m.bin' }] } };
  const p = levelPrefetch({ base: 'S/', fetch: fakeFetch(manifests, log), small: () => true });
  await p.start({ venue: 'house', show: 'house' });
  assert.deepEqual(files(log), ['S/pool/model/m/m.bin', 'S/pool/tex/a.s.jpg']);
});

test('every manifest has its two packs, and each pack holds exactly its files', async () => {
  for (const id of readdirSync('public/shows').filter(d => existsSync(`public/shows/${d}/manifest.json`))) {
    const m = JSON.parse(readFileSync(`public/shows/${id}/manifest.json`, 'utf8'));
    for (const [key, pick] of [['pack', f => f.file], ['packSmall', f => f.small?.file || f.file]]) {
      const buf = readFileSync(`packs/${m[key].file}`);
      assert.equal(createHash('sha256').update(buf).digest('hex'), m[key].sha256, `${id} ${key}`);
      assert.equal(buf.subarray(0, 4).toString(), 'YPK1');
      const head = JSON.parse(buf.subarray(8, 8 + buf.readUInt32LE(4)).toString());
      assert.deepEqual(head.files.map(f => f.file), m.files.map(pick), `${id} ${key}`);
    }
  }
});
// 2026-12-13 「沒聲音不對，立刻改」: the open-source Chromium (Android test phone) has no AAC; every show's music is MP3.
test('every show soundtrack is MP3 (plays in every browser), listed in its manifest and pack', async () => {
  const { readdirSync, existsSync, readFileSync } = await import('node:fs');
  for (const id of readdirSync('public/shows')) {
    const m = existsSync(`public/shows/${id}/manifest.json`) ? JSON.parse(readFileSync(`public/shows/${id}/manifest.json`, 'utf8')) : null;
    if (!m) continue;
    assert.ok(!m.files.some(f => /\.m4a$/.test(f.file)), `${id}: no AAC`);
    const audio = m.files.find(f => /\/audio\.mp3$/.test(f.file));
    if (audio) assert.ok(existsSync(`public/shows/${audio.file}`), `${id}: ${audio.file}`);
  }
});

test('the person, 2026-12-14 (after 點版號更新 some files were old): manifests and packs carry the release version', async () => {
  const { APP_VERSION } = await import('../src/release.js');
  const asked = [], pack = new Uint8Array(0);
  await levelPrefetch({ base: 'S/', packs: 'P/', fetch: fakeFetch({ a: { files: [{ file: 'x' }], pack: { file: 'a.bin' } } }, [], { asked }), wait: async () => {}, URL: { createObjectURL: () => 'blob:x' } }).start({ venue: 'a' }).catch(() => {});
  assert.ok(asked.length > 0);
  for (const url of asked.filter(u => /manifest\.json|\.bin/.test(u))) assert.match(url, new RegExp(`[?&]v=${APP_VERSION.replaceAll('.', '\\.')}$`), url);
});

// Issue 678: the blob: URLs of a pack are let go once its level is neither ahead nor the one last asked for.
test('issue 678: keep(levels) frees the packs of other levels; a freed level downloads again', async () => {
  const log = [], reg = new Map(), freed = [];
  const pack = await packOne('public/shows', ['house/audio.mp3']);
  const man = id => ({ files: [{ file: 'house/audio.mp3' }], pack: { file: `${id}.bin`, bytes: pack.length } });
  const manifests = { a: man('a'), b: man('b'), c: man('c') };
  let n = 0; const URLs = { createObjectURL: () => `blob:${++n}` };
  const p = levelPrefetch({ base: 'S/', packs: 'P/', fetch: fakeFetch(manifests, log, { packs: { 'a.bin': pack, 'b.bin': pack, 'c.bin': pack } }), register: (u, b) => reg.set(u, b), forget: urls => freed.push(...urls), URL: URLs });
  await p.start({ venue: 'a' }); await p.start({ venue: 'b' }); await p.start({ venue: 'c' });
  p.keep([{ venue: 'b' }]);
  assert.deepEqual(freed, ['S/house/audio.mp3'], 'a: neither ahead nor the last one asked for');
  freed.length = 0; p.keep([{ venue: 'b' }]); assert.deepEqual(freed, [], 'once');
  const before = log.filter(u => u === 'P/a.bin').length; await p.start({ venue: 'a' });
  assert.equal(log.filter(u => u === 'P/a.bin').length, before + 1, 'walking to a freed level downloads it again');
  p.keep([]); assert.equal(freed.length, 2, 'b and c go; a (asked for last) stays');
});
test('issue 678: the map lets go of other packs each time it lines up the next levels', () => {
  const src = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  assert.match(src, /register, forget \}\)/); assert.match(src, /prefetch\.keep\(two\);[^\n]*\n\s*if \(key === aheadKey\) return;/);
});

// Issue 678, second review: the real packed.js behind the prefetch. Three packs hold the same file: letting one go
// keeps it readable for the others; the last one frees it; each extra copy's blob is freed at once, nothing leaks.
import { register, forget, fromPack, packed } from '../src/show-kit/packed.js';
test('issue 678: a file shared by packs is freed only when the last pack holding it goes; no blob is left', async () => {
  const log = [], live = new Set(); let n = 0;
  const URLs = { createObjectURL: () => { const b = `blob:${++n}`; live.add(b); return b; }, revokeObjectURL: b => { assert.ok(live.has(b), 'revoked once'); live.delete(b); } };
  const realURL = globalThis.URL; globalThis.URL = Object.assign(function (...a) { return new realURL(...a); }, { revokeObjectURL: URLs.revokeObjectURL, createObjectURL: URLs.createObjectURL });
  try {
    const pack = await packOne('public/shows', ['house/audio.mp3']);
    const man = id => ({ files: [{ file: 'house/audio.mp3' }], pack: { file: `${id}.bin`, bytes: pack.length } });
    const p = levelPrefetch({ base: 'http://x/S/', packs: 'P/', fetch: fakeFetch({ a: man('a'), b: man('b'), c: man('c') }, log, { packs: { 'a.bin': pack, 'b.bin': pack, 'c.bin': pack } }), register, forget, URL: URLs });
    const file = 'http://x/S/house/audio.mp3';
    await p.start({ venue: 'a' }); const first = fromPack(file); assert.match(first, /^blob:/);
    await p.start({ venue: 'b' }); await p.start({ venue: 'c' });
    assert.equal(fromPack(file), first, 'the copy a loader may be reading stays the one handed out');
    assert.equal(live.size, 1, 'the other copies are freed at once');
    p.keep([{ venue: 'b' }]); assert.equal(fromPack(file), first, 'a goes; b and c still read it');
    p.keep([]); assert.equal(fromPack(file), first, 'b goes; c (asked for last) still reads it');
    await p.start({ venue: 'a' }); p.keep([]); assert.equal(fromPack(file), first, 'in and out again: still one copy');
    forget([file]); assert.equal(fromPack(file), file, 'the last holder gone: read from the network again');
    assert.equal(live.size, 0, 'no blob left'); assert.equal(packed.size, 0);
  } finally { globalThis.URL = realURL; }
});

// The person, 2026-12-16: the next level's pack is asked for while she is still in the yoga hall, by its own hash, into
// the browser's store; a pack that does not come is said, never taken for done.
test('stock: the pack into the store long before, nothing opened; a pack that fails says so and is asked for again', async () => {
  const asked = [], net = { diagnostics: { storing: true }, json: async u => /none/.test(u) ? null : { files: [], packSmall: { file: 'a.s.bin', bytes: 9, sha256: 'abcdef0123456789' } }, ahead: (u, o) => asked.push([u, o.bytes]), get: async () => { throw new TypeError('Load failed'); } };
  const p = levelPrefetch({ base: 'S/', packs: 'P/', small: () => true, net, URL: { createObjectURL: () => 'blob:x' } });
  await p.stock([{ venue: 'a', show: 'none' }]); assert.deepEqual(asked, [['P/a.s.bin?v=h-abcdef012345', 9]]);
  for (let i = 0; i < 2; i++) assert.equal((await p.start({ venue: 'a' })).failed.message, 'Load failed');
  net.diagnostics.storing = false; asked.length = 0; await p.stock([{ venue: 'b' }]); assert.deepEqual(asked, []);
});

test('issue 814: a place drawn by code has no files: nothing is asked for, and the door does not wait', async () => {
  const log = [], p = levelPrefetch({ base: 'S/', withFiles: WITH_FILES, fetch: fakeFetch({}, log) });
  const got = await p.start({ venue: 'cabin', show: 'cabin' }); p.ahead([{ venue: 'cosplay' }]);
  assert.deepEqual([log, got.done, got.failed], [[], true, null]);
  for (const id of WITH_FILES) assert.ok(existsSync(new URL(`../public/shows/${id}/manifest.json`, import.meta.url)), id);
});

test('walking into a level with no files (or all here) stops nothing: the pack downloading ahead comes once', async () => {
  const pack = await packOne('public/shows', ['robots/audio.mp3']), log = [], manifests = { robots: { files: [{ file: 'robots/audio.mp3' }], pack: { file: 'robots.bin', bytes: pack.length } } };
  let open, asked = false; const opened = new Promise(r => { open = r; });
  const p = levelPrefetch({ base: 'S/', packs: 'P/', withFiles: ['robots'], fetch: fakeFetch(manifests, log, { packs: { 'robots.bin': pack }, gate: () => (log.at(-1).startsWith('P/') ? (asked = true, opened) : null) }), wait: async () => {}, register: () => {}, URL: { createObjectURL: () => 'blob:x' } });
  p.ahead([{ venue: 'robots', show: 'robots' }]);
  for (let i = 0; i < 200 && !asked; i++) await new Promise(r => setImmediate(r)); // the promise chain, not the clock (issue 1753)
  assert.ok(asked, 'the pack is on its way');
  const got = await p.start({ venue: 'cosplay', show: 'cosplay' });
  assert.equal(got.done, true, 'the door does not wait');
  open(); await p.start({ venue: 'robots', show: 'robots' });
  assert.deepEqual(files(log).filter(u => u.startsWith('P/')), ['P/robots.bin'], 'once');
});
test('issue 2042: she walks to the level whose pack is coming ahead already: the net is told that it is wanted now', async () => {
  const told = [], asked = []; let give;
  const net = { json: async () => ({ pack: { file: 'a.bin', bytes: 9 } }), get: (url, o) => { asked.push([url.replace(/\?.*/, ''), o.priority]); return new Promise((_, no) => { give = () => no(new Error('over')); }); }, sooner: (url, p) => told.push([url.replace(/\?.*/, ''), p]) };
  const p = levelPrefetch({ base: 'S/', packs: 'P/', net, Blob: class {}, URL: { createObjectURL() {} } }); p.ahead([{ venue: 'a' }]); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(asked, [['P/a.bin', 2]]); assert.deepEqual(told, []);
  const at = p.start({ venue: 'a' }); assert.deepEqual(told, [['P/a.bin', 0]]); assert.equal(asked.length, 1, 'asked for once'); give(); await at;
});
