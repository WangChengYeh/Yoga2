import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createFile, contentStamp } from '../src/devices/net/file.js';
import { createStore } from '../src/devices/net/store.js';
import { downloadText } from '../src/devices/display/loading-screen.js';
const downloadCoach = (url, { caches, ...o }) => createFile(url, { subtle: null, what: 'Model', store: caches && contentStamp(url) ? createStore({ caches }) : null, ...o }).run();
import { staleFiles } from '../src/versioned.js';

// Issue 761 (the person's iPhone, 「Can not load」): Luna is 7.9 MB; a slow or broken download started from the first
// byte each time, and after 45 s the page gave up without a word.
const SIZE = 1000, GLB = new Uint8Array(SIZE).map((_, i) => i % 251);
new DataView(GLB.buffer).setUint32(0, 0x46546c67, true); new DataView(GLB.buffer).setUint32(8, SIZE, true);
const same = data => assert.deepEqual(new Uint8Array(data), GLB);
// plan: one entry per request: how many bytes arrive before it breaks (Infinity: all), 'hang', a status, 'ignore' (no Range),
// or 'part200' (the part asked for, under 200: Android's in-app file server).
function site(plan) {
  const asked = [];
  const fetch = async (url, { headers = {}, signal } = {}) => {
    const step = plan[asked.length] ?? Infinity, range = headers.Range; asked.push(range || 'all');
    if (typeof step === 'number' && step >= 400 && step < 600) return { ok: false, status: step, headers: new Headers() };
    const from = range && step !== 'ignore' ? Number(/\d+/.exec(range)[0]) : 0, part = GLB.slice(from); let sent = 0;
    const body = new ReadableStream({ pull(c) {
      if (step === 'hang') return new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
      if (sent >= part.length) return c.close();
      if (sent >= step) return c.error(new TypeError('Load failed'));
      c.enqueue(part.slice(sent, sent += 100));
    } });
    return { ok: true, status: from && step !== 'part200' ? 206 : 200, headers: new Headers(from && step !== 'part200' ? { 'content-range': `bytes ${from}-${SIZE - 1}/${SIZE}` } : {}), body };
  };
  return { fetch, asked };
}
const quick = { waits: [0, 0, 0], caches: null, document: undefined };

test('issue 761: a broken download goes on from the byte it had, and says so', async () => {
  const { fetch, asked } = site([400 - 100, 200]), events = [], seen = [];
  same(await downloadCoach('x.glb', { ...quick, fetch, onEvent: e => events.push(e.phase), onProgress: p => seen.push(p.got) }));
  assert.deepEqual(asked, ['all', 'bytes=300-', 'bytes=500-']);
  assert.deepEqual(events, ['start', 'broken', 'again', 'broken', 'again', 'done']);
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b)); assert.equal(seen.at(-1), SIZE);
});

test('issue 761: silence is a break too (no limit on the whole); nothing again and again is an error, never an endless wait', async () => {
  const events = [], one = site(['hang']);
  same(await downloadCoach('x.glb', { ...quick, stallMs: 20, fetch: one.fetch, onEvent: e => events.push(e.phase) }));
  assert.deepEqual(events, ['start', 'stalled', 'again', 'done']);
  const dead = site(Array(9).fill(503));
  await assert.rejects(downloadCoach('x.glb', { ...quick, fetch: dead.fetch }), /Model HTTP 503/);
  assert.equal(dead.asked.length, 4);
  const gone = site([404]);
  await assert.rejects(downloadCoach('x.glb', { ...quick, fetch: gone.fetch }), /Model HTTP 404/); assert.equal(gone.asked.length, 1);
});

test('issue 761: a site without Range, or one that answers 416, gives the whole file again', async () => {
  const no = site([300, 'ignore']); same(await downloadCoach('x.glb', { ...quick, fetch: no.fetch }));
  const zipped = site([300, 416]); same(await downloadCoach('x.glb', { ...quick, fetch: zipped.fetch }));
  assert.deepEqual(zipped.asked, ['all', 'bytes=300-', 'all']);
});

test('issue 761: broken in the background, it waits until the person is back', async () => {
  const doc = Object.assign(new EventTarget(), { hidden: true }), { fetch, asked } = site([300]);
  const job = downloadCoach('x.glb', { ...quick, document: doc, fetch });
  await new Promise(r => setTimeout(r, 30)); assert.equal(asked.length, 1);
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
  same(await job); assert.equal(asked.length, 2);
});

test('issue 761: the finished file is kept under its hash; another Luna replaces it; without a hash nothing is kept', async () => {
  const held = new Map(), base = 'https://app.test/luna.glb?v=';
  const caches = { open: async () => ({ match: async u => held.get(u)?.clone(), put: async (u, r) => void held.set(u, r), keys: async () => [...held.keys()].map(url => ({ url })), delete: async r => held.delete(r.url) }) };
  const tick = () => new Promise(r => setTimeout(r, 10));
  const first = site([]); await downloadCoach(`${base}h-aa`, { ...quick, caches, fetch: first.fetch }); await tick();
  same(await downloadCoach(`${base}h-aa`, { ...quick, caches, fetch: first.fetch })); assert.equal(first.asked.length, 1);
  await downloadCoach(`${base}h-bb`, { ...quick, caches, fetch: first.fetch }); await tick();
  await downloadCoach(`${base}0.17.1`, { ...quick, caches, fetch: first.fetch }); await tick();
  assert.deepEqual([...held.keys()], [`${base}h-bb&net-piece=0`]);
});

test('issue 761: the page asks for Luna by the hash of the file in the repo (changed her? node scripts/sync-pages.mjs)', () => {
  const url = /data-model-url="([^"]+)"/.exec(readFileSync('index.html', 'utf8'))[1];
  assert.equal(contentStamp(url), `h-${createHash('sha256').update(readFileSync('public/models/luna-v2.glb')).digest('hex').slice(0, 12)}`);
  const here = 'https://app.test/Yoga2/';
  assert.deepEqual(staleFiles({ here, version: '1.2.3', entries: [{ name: new URL(url, here).href }] }), []);
});

test('the loading card says how far she is', () => {
  assert.equal(downloadText({ got: 3.2e6, total: 8e6 }), '正在下載 Luna：3.2 / 8.0 MB（40%）');
});

// Found by the Android full test (release-test 761 in the app): the in-app file server sends the rest asked for as 200, not 206;
// started again at 0, it was taken for the file's start: 5.9 of 8 MB, its header other bytes. A 200 to a part is never trusted.
test('issue 761 (Android app): the part sent as 200 is not taken for the whole file: all of it again', async () => {
  const android = site([300, 'part200']); same(await downloadCoach('x.glb', { ...quick, fetch: android.fetch }));
  assert.deepEqual(android.asked, ['all', 'bytes=300-', 'all']);
});
