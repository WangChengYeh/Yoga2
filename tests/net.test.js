import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createNet, NOW, SOON, LATER } from '../src/devices/net/index.js';
import { createStore, PIECE } from '../src/devices/net/store.js';
import { askEarly } from '../src/flow/early.js';
import { poseFiles } from '../src/coach/watch/pose-files.js';

// The person, 2026-12-16: one module for every download; a big or broken one is its business; ask early, not at the end.
const tick = (ms = 1) => new Promise(r => setTimeout(r, ms));
const bytes = (n, seed) => new Uint8Array(n).map((_, i) => (i * 7 + seed) % 253);
const stamp = data => `h-${createHash('sha256').update(data).digest('hex').slice(0, 12)}`;
// A site: files by path, sent in steps; cut: { path: [bytes after which a request breaks, one per request] }.
function site(files, { step = 100, cut = {}, slow = 1 } = {}) {
  const asked = [], given = {}; // given: bytes of each path handed out so far
  const fetch = async (url, { headers = {}, signal } = {}) => {
    const path = String(url).split('?')[0], file = files[path], from = Number(/\d+/.exec(headers.Range || '')?.[0] || 0);
    asked.push(from ? `${path}@${from}` : path);
    if (!file) return { ok: false, status: 404, headers: new Headers() };
    const part = file.slice(from), stopAt = cut[path]?.shift() ?? Infinity; let sent = 0;
    const body = new ReadableStream({ async pull(c) {
      await tick(slow); if (signal?.aborted) return c.error(signal.reason);
      if (sent >= part.length) return c.close(); if (sent >= stopAt) return c.error(new TypeError('Load failed'));
      c.enqueue(part.slice(sent, sent += step)); given[path] = (given[path] || 0) + step;
    } }, { highWaterMark: 0 });
    return { ok: true, status: from ? 206 : 200, headers: new Headers(from ? { 'content-range': `bytes ${from}-${file.length - 1}/${file.length}` } : {}), body };
  };
  return { fetch, asked, given };
}
// Waits for what happened, not for a time (a busy computer is slower; issue 1753).
const until = async (done, most = 5000) => { for (let i = 0; i < most && !done(); i++) await tick(1); assert.ok(done(), 'never happened'); };
function browser() { // the Cache API, as much of it as the store uses
  const all = new Map();
  return { all, open: async name => { const m = all.get(name) || all.set(name, new Map()).get(name), k = u => u.url || String(u);
    return { match: async u => m.get(k(u))?.clone(), put: async (u, r) => void m.set(k(u), r), keys: async () => [...m.keys()].map(url => ({ url })), delete: async u => m.delete(k(u)) }; }, delete: async name => all.delete(name) };
}
const quick = { document: undefined, waits: [0, 0, 0] }, same = (a, b) => assert.deepEqual(new Uint8Array(a), b);

test('net: one big file at a time, the most wanted first; one pushed back goes on from what it had', async () => {
  const a = bytes(2000, 1), b = bytes(500, 2), c = bytes(300, 3), { fetch, asked, given } = site({ a, b, c });
  const net = createNet({ ...quick, fetch, caches: null });
  net.ahead('a'); await until(() => given.a >= 300); net.ahead('c', { priority: SOON }); await tick(4);
  same(await net.get('b', { priority: NOW }), b);
  same(await net.get('a'), a); same(await net.get('c'), c);
  assert.equal(asked.filter(x => x === 'a').length, 1, 'a is asked for from its start once'); assert.ok(asked.some(x => /^a@\d+/.test(x)), `${asked}`);
  assert.ok(asked.indexOf('b') < asked.findIndex(x => x.startsWith('a@')));
});

test('net: asked for ahead and then needed: the same download, its progress told; nothing is asked for twice', async () => {
  const a = bytes(1000, 1), { fetch, asked } = site({ a }), net = createNet({ ...quick, fetch, caches: null }), seen = [];
  net.ahead('a'); await tick(5);
  same(await net.get('a', { onProgress: p => seen.push(p.got) }), a);
  assert.deepEqual(asked, ['a']); assert.equal(seen.at(-1), 1000);
  const gone = createNet({ ...quick, fetch, caches: null }); gone.ahead('nothing'); await tick(5);
  await assert.rejects(gone.get('nothing'), /HTTP 404/);
});

test('net: stopping to wait keeps what has come', async () => {
  const a = bytes(2000, 1), { fetch, asked } = site({ a }), net = createNet({ ...quick, fetch, caches: null }), stop = new AbortController();
  const first = net.get('a', { signal: stop.signal }); await tick(12); stop.abort(); await assert.rejects(first);
  await tick(5); same(await net.get('a'), a); assert.equal(asked.length, 2); assert.match(asked[1], /^a@\d+$/);
});

test('net: the page killed half way: the next one goes on from the pieces in the browser; a new version of the file lets the old go', async () => {
  const data = bytes(PIECE * 2 + 5000, 1), base = 'https://app.test/luna.glb', url = `${base}?v=${stamp(data)}`, caches = browser();
  const one = site({ [base]: data }, { step: 200000, slow: 0, cut: { [base]: [PIECE + 400000, 0, 0, 0, 0] } });
  await assert.rejects(createNet({ ...quick, fetch: one.fetch, caches }).get(url), /Load failed/); await tick(5);
  const two = site({ [base]: data }, { step: 200000, slow: 0 }), net = createNet({ ...quick, fetch: two.fetch, caches });
  same(await net.get(url), data); assert.deepEqual(two.asked, [`${base}@${PIECE}`]);
  assert.equal(net.diagnostics.files[0].resumedFrom, PIECE); await tick(5);
  const three = site({}), again = createNet({ ...quick, fetch: three.fetch, caches }); same(await again.get(url), data); assert.deepEqual(three.asked, []);
  const other = bytes(800, 9), next = site({ [base]: other }); await createNet({ ...quick, fetch: next.fetch, caches }).get(`${base}?v=${stamp(other)}`); await tick(5);
  assert.deepEqual([...caches.all.get('yoga2-files').keys()], [`${base}?v=${stamp(other)}&net-piece=0`]);
});

test('net: parts that do not make the file are thrown away and it comes whole; a newer file on the site is used, not kept', async () => {
  const data = bytes(3000, 1), base = 'https://app.test/a.bin', url = `${base}?v=${stamp(data)}`, caches = browser(), store = createStore({ caches });
  await store.put(url, 0, bytes(3000, 5), true);
  const one = site({ [base]: data }); same(await createNet({ ...quick, fetch: one.fetch, caches }).get(url), data); assert.deepEqual(one.asked, [base]);
  const newer = bytes(2000, 7), c2 = browser(), two = site({ [base]: newer }); same(await createNet({ ...quick, fetch: two.fetch, caches: c2 }).get(url), newer); await tick(5);
  assert.equal([...c2.all.get('yoga2-files')?.keys() || []].length, 0);
});

test('net: Luna kept whole by v0.17.107 is not downloaded again', async () => {
  const data = bytes(PIECE + 10, 1), url = `https://app.test/luna.glb?v=${stamp(data)}`, caches = browser(); await (await caches.open('yoga2-coach')).put(url, new Response(data));
  const { fetch, asked } = site({}); same(await createNet({ ...quick, fetch, caches }).get(url), data); await tick(10);
  assert.deepEqual(asked, []); assert.equal(caches.all.get('yoga2-files').size, 2); assert.equal(caches.all.has('yoga2-coach'), false);
});

test('net: a report tells when each file was asked for, began, broke and ended', async () => {
  const a = bytes(1000, 1), { fetch } = site({ a }, { cut: { a: [300] } }), net = createNet({ ...quick, fetch, caches: null }), said = [];
  const job = net.get('a'); await tick(3); net.listen(e => said.push(e.phase)); await job;
  assert.deepEqual(said, ['start', 'broken', 'again', 'done']);
  const row = net.diagnostics.files[0]; assert.equal(row.last, 'done'); assert.equal(row.breaks[0].why, 'Load failed'); assert.ok(row.began >= row.asked);
});

test('Luna is asked for before the app\'s code: early.js runs first and needs few files; not for someone with a coach of their own', async () => {
  const html = readFileSync('index.html', 'utf8'), order = [...html.matchAll(/<script type="module"(?: async)? src="\.\/src\/([^?"]+)/g)].map(m => m[1]);
  assert.equal(order[0], 'flow/early.js'); assert.ok(html.indexOf('flow/early.js') < html.indexOf('</head>') && /async src="\.\/src\/flow\/early/.test(html), 'in the head, not waiting for the page');
  assert.ok(html.indexOf('type="importmap"') > 0 && html.indexOf('type="importmap"') < html.indexOf('<script type="module"'), 'Safari 17 (iOS 17): no module before the import map, or the app does not start'); assert.equal(order.at(-1), 'app.js');
  const seen = new Set(), walk = f => { if (seen.has(f)) return; seen.add(f); for (const m of readFileSync(`src/${f}`, 'utf8').matchAll(/from '(\.{1,2}\/[^'?]+)/g)) walk(new URL(m[1], `file:///${f}`).pathname.slice(1)); };
  walk('flow/early.js'); assert.ok(seen.size <= 8, [...seen].join(' '));
  assert.match(readFileSync('src/app.js', 'utf8'), /const coachModelUrl = coachUrl\(\)/, 'the same address, so app.js joins the download');
  const asked = [], ask = { ahead: (u, o) => asked.push([u, o.priority]) };
  assert.equal(await askEarly({ ask, url: 'L', store: { load: async () => null } }), true); assert.deepEqual(asked, [['L', NOW]]);
  assert.equal(await askEarly({ ask, url: 'L', store: { load: async () => ({}) } }), false); assert.equal(asked.length, 1);
});

test('the camera\'s models: from another site through the net, read from memory and let go; the app\'s own files as they are', async () => {
  const made = [], let_go = [], Url = Object.assign(class extends URL {}, { createObjectURL: () => { made.push(1); return `blob:${made.length}`; }, revokeObjectURL: b => let_go.push(b) });
  const asked = [], ask = { ahead: u => asked.push(u), get: async u => { if (u.includes('bad')) throw new Error('x'); return new ArrayBuffer(1); } };
  const files = poseFiles(['https://g.test/pose', 'https://g.test/bad', 'https://app.test/face'], { ask, here: 'https://app.test/', URL: Url });
  files.ahead(); assert.deepEqual(asked, ['https://g.test/pose', 'https://g.test/bad']);
  assert.deepEqual(await files.with(async (...at) => at), ['blob:1', 'https://g.test/bad', 'https://app.test/face']); assert.deepEqual(let_go, ['blob:1']);
});

// prepare-release.mjs rewrites every version written after ?v= in src/: a hash written there as text would be lost at each release.
test('no file in src writes a content hash after ?v= by hand (the release would rewrite it)', () => {
  for (const f of ['flow/level-prefetch.js', 'flow/early.js', 'devices/net/index.js', 'devices/net/file.js', 'devices/net/store.js']) assert.doesNotMatch(readFileSync(`src/${f}`, 'utf8'), /\?v=(?!\d+\.\d+\.\d+')/, f);
});
test('issue 2042: sooner: a file asked for ahead goes before the one coming down once it is wanted now; one nobody asked for is nothing', async () => {
  const a = bytes(3000, 1), b = bytes(300, 2), { fetch, asked, given } = site({ a, b }), net = createNet({ ...quick, fetch, caches: null }), done = [];
  const model = net.get('a', { priority: SOON }).then(d => { done.push('a'); same(d, a); }); await until(() => given.a >= 300);
  const pack = net.get('b', { priority: LATER }).then(d => { done.push('b'); same(d, b); }); net.sooner('b'); net.sooner('nothing'); await Promise.all([model, pack]);
  assert.deepEqual(done, ['b', 'a']); assert.equal(asked.includes('nothing'), false); assert.match(asked.at(-1), /^a@\d+$/, 'the other goes on from where it was');
});
