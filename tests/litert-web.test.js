import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createNet } from '../src/devices/net/index.js';
import { cachedModel, keepStorage, litertGenerate, loadLitert, corruptModel, forgetModel } from '../src/devices/ai/litert-web.js';
import { webCandidates } from '../src/devices/ai/choice.js';
import { generationOptions } from '../src/devices/ai/native.js';
import { aiErrorDetail, aiErrorCode, cleanAIText, aiFailureMessage } from '../src/devices/ai/diagnostics.js';
import { normalizeContextWindow } from '../src/devices/ai/context-settings.js';
import { transientFailure } from '../src/devices/ai/runner.js';

const manifest = JSON.parse(await readFile(new URL('../src/devices/ai/llm-models.json', import.meta.url), 'utf8'));
const entry = { ...manifest.web[0], bytes: 10, url: 'https://hf.test/gemma-web.litertlm', sha256: undefined }; // fake bytes: the sha256 check has its own test (model-sha256)

function fakeCaches() {
  const store = new Map();
  return { store, open: async () => ({
    match: async url => store.has(url) ? new Response(store.get(url)) : undefined,
    put: async (url, response) => { store.set(url, new Uint8Array(await response.arrayBuffer())); },
    delete: async url => store.delete(url),
  }) };
}

test('the web model downloads only after the person allowed it, once into the cache, then comes from it', async () => {
  const caches = fakeCaches(); let fetches = 0;
  const fetch = async () => { fetches++; return new Response(new Uint8Array(10)); };
  await assert.rejects(cachedModel(entry, { caches, fetch }), e => e.code === 'MODEL_NEEDS_OK');
  assert.equal(fetches, 0);
  assert.equal((await cachedModel(entry, { caches, fetch, allowDownload: true })).size, 10);
  assert.equal((await cachedModel(entry, { caches, fetch })).size, 10);
  assert.equal(fetches, 1);
});

test('a short download is not kept', async () => {
  const caches = fakeCaches();
  await assert.rejects(cachedModel(entry, { caches, allowDownload: true, fetch: async () => new Response(new Uint8Array(4)) }), /4 of 10 bytes/);
  assert.equal(caches.store.size, 0);
});

test('a model file from the app is read as it is: no download, nothing put in the cache', async () => {
  const caches = fakeCaches(), asked = [];
  const sdk = { loadLiteRtLm: async () => {}, Engine: { create: async ({ model }) => { let size = 0; for await (const c of model) size += c.byteLength; return { size }; } } };
  const fetch = async url => { asked.push(url); return new Response(new Uint8Array(7)); };
  const engine = await loadLitert({ ...entry, local: true, url: 'http://127.0.0.1:47123/local-models/gemma-4-E2B-it-web.litertlm' }, { sdk, caches, fetch, contextWindow: 1024 });
  assert.equal(engine.size, 7); assert.deepEqual(asked, ['http://127.0.0.1:47123/local-models/gemma-4-E2B-it-web.litertlm']); assert.equal(caches.store.size, 0);
  await assert.rejects(loadLitert({ ...entry, local: true, url: 'http://127.0.0.1/none' }, { sdk, caches, fetch: async () => new Response('', { status: 404 }) }), /local model: HTTP 404/);
});

test('a request becomes a conversation: system text and examples first, the last message sent', async () => {
  const seen = {};
  const engine = { createConversation: async config => { seen.config = config; return { sendMessage: async m => { seen.sent = m; return { content: [{ type: 'text', text: '慢一點' }] }; }, delete: async () => { seen.closed = true; } }; } };
  const text = await litertGenerate(engine, [{ role: 'system', content: 'S' }, { role: 'user', content: 'U1' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: '太快了' }], generationOptions('command'));
  assert.equal(text, '慢一點');
  assert.deepEqual(seen.config.preface.messages.map(m => m.role), ['system', 'user', 'assistant']);
  assert.deepEqual(seen.sent, { role: 'user', content: '太快了' });
  assert.equal(seen.config.sessionConfig.maxOutputTokens, 12);
  assert.equal(seen.config.sessionConfig.samplerParams.k, 1);
  assert.equal(seen.closed, true);
});

// The AI worker in a browser: the web model (Qwen3.5 0.8B, llm-models.json) or no AI (no WebLLM fallback).
async function worker({ f16 = true, load = async () => ({}), failed = [], forget = async () => 0, answer = async () => new Response(JSON.stringify(manifest)), modelFile = null, local = [] } = {}) {
  const source = (await readFile(new URL('../src/devices/ai/worker.js', import.meta.url), 'utf8')).replace(/^import .*;\n/gm, '');
  const sent = [], fetched = [], self = { postMessage: m => sent.push(m), location: { href: 'https://site.test/local-ai-worker.js' } };
  const context = { self, URL, setTimeout, clearTimeout, navigator: { gpu: { requestAdapter: async () => ({ features: new Set(f16 ? ['shader-f16'] : []) }) } },
    fetch: async (url, init) => { fetched.push({ url: String(url), cache: init?.cache }); return answer(); }, webCandidates, loadLitert: load, corruptModel, forgetModel: forget, litertGenerate: async () => '慢一點',
    aiErrorDetail, aiErrorCode, cleanAIText, normalizeContextWindow, generationOptions, trackWebGPU: () => ({ snapshot: null }), trackWebGPUCompletion: () => ({ flush() {}, snapshot: null }) };
  context.net = createNet({ caches: null, wait: async () => {}, fetch: (...a) => context.fetch(...a) });
  runInNewContext(source, context);
  await self.onmessage({ data: { type: 'load', contextWindow: 1024, webFailed: failed, localModels: local, ...(modelFile ? { modelFile } : {}) } });
  return { self, sent, fetched };
}

test('issue 1784: browser with 16-bit WebGPU: the web model loads and answers', async () => {
  const { self, sent } = await worker();
  assert.equal(sent.find(m => m.type === 'model-info').size, 'Qwen3.5 0.8B');
  assert.equal(sent.at(-1).type, 'ready');
  await self.onmessage({ data: { type: 'ask', id: 3, kind: 'command', messages: [{ role: 'user', content: '太快了' }] } });
  assert.equal(sent.find(m => m.type === 'reply').text, '慢一點');
});

test('issue 1784: browser without 16-bit WebGPU, or where the web model failed before: no AI, nothing downloaded', async () => {
  let loads = 0;
  const a = await worker({ f16: false, load: async () => { loads++; } });
  assert.equal(a.sent.at(-1).code, 'GEMMA_NO_F16');
  const b = await worker({ failed: ['qwen3.5-0.8b-web'], load: async () => { loads++; } });
  assert.equal(b.sent.at(-1).code, 'GEMMA_FAILED_BEFORE');
  assert.equal(loads, 0);
});

test('issue 1784: no network for the list of models is told as that, not as a model that failed before or a wrong file', async () => {
  const gone = async () => { throw new TypeError('Load failed'); };
  for (const o of [{ answer: gone }, { answer: gone, modelFile: new File(['x'], manifest.web[0].file) }, { answer: async () => new Response('', { status: 404 }) }]) {
    const { sent } = await worker(o), error = sent.at(-1); assert.equal(error.code, 'MODEL_LIST_UNREAD');
    const text = aiFailureMessage(error); assert.match(text, /網路連不上/); assert.doesNotMatch(text, /之前在這個瀏覽器|不是網頁版/);
    assert.ok(!sent.some(m => m.type === 'engine-failed'), 'nothing is remembered against the model');
  }
  assert.equal((await worker({ answer: gone, local: [{ file: 'own-web.litertlm', url: 'https://site.test/own-web.litertlm' }] })).sent.at(-1).type, 'ready', 'a file that is here needs no list');
});

test('issue 1784: the web model failing to load is remembered and leaves no AI (no WebLLM)', async () => {
  const { sent } = await worker({ load: async () => { throw new Error('Failed to allocate GPU buffer'); } });
  assert.equal(sent.find(m => m.type === 'engine-failed').id, 'qwen3.5-0.8b-web');
  assert.equal(sent.at(-1).type, 'error');
  assert.ok(!sent.some(m => m.type === 'ready'));
});

test('a chosen model file of the right size goes into the download cache; another file is refused', async () => {
  const { importModelFile } = await import('../src/devices/ai/litert-web.js');
  const stored = new Map();
  const caches = { open: async () => ({ put: async (url, response) => stored.set(url, await response.blob()) }) };
  const manifest = { web: [{ file: 'm-web.litertlm', url: 'https://x/m-web.litertlm', bytes: 5 }] };
  const entry = await importModelFile(new File(['12345'], 'm-web.litertlm'), manifest, { caches });
  assert.equal(entry.url, 'https://x/m-web.litertlm'); assert.equal(stored.get(entry.url).size, 5);
  await assert.rejects(importModelFile(new File(['123'], 'other.bin'), manifest, { caches }), e => e.code === 'MODEL_FILE_WRONG');
});

test('the stored model asks the browser to keep the site storage, and says what it found', async () => {
  const caches = fakeCaches(), notes = []; let asked = 0;
  const storage = { persisted: async () => false, persist: async () => { asked++; return true; } };
  const fetch = async () => new Response(new Uint8Array(10));
  await assert.rejects(cachedModel(entry, { caches, fetch, storage, note: n => notes.push(n) }), e => e.code === 'MODEL_NEEDS_OK');
  await cachedModel(entry, { caches, fetch, storage, allowDownload: true, note: n => notes.push(n) });
  await cachedModel(entry, { caches, fetch, storage, note: n => notes.push(n) });
  assert.deepEqual(notes.map(n => n.cache), ['miss', 'miss', 'downloading', 'downloaded', 'hit']);
  assert.equal(notes.at(-1).storage, 'persisted'); assert.equal(asked, 2);
  caches.store.clear(); caches.store.set(entry.url, new Uint8Array(3)); notes.length = 0;
  await assert.rejects(cachedModel(entry, { caches, fetch, storage, note: n => notes.push(n) }), e => e.code === 'MODEL_NEEDS_OK');
  assert.deepEqual(notes[0], { cache: 'rejected', bytes: 3, wanted: 10 });
});

test('keepStorage: already kept, refused, or no storage API', async () => {
  assert.equal(await keepStorage({ persisted: async () => true, persist: async () => { throw new Error('not asked'); } }), 'persisted');
  assert.equal(await keepStorage({ persisted: async () => false, persist: async () => false }), 'denied');
  assert.equal(await keepStorage(undefined), 'unsupported');
});

// Issue 266: on iPhone the one-request download broke at random points and began again at 0.
function rangeServer(bytes, { breakAt = new Map() } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const [from, to] = init.headers.Range.match(/bytes=(\d+)-(\d+)/).slice(1).map(Number); calls.push(from);
    const data = new Uint8Array(to - from + 1).map((_, k) => (from + k) % 251);
    const cut = breakAt.get(from); if (cut) { breakAt.set(from, cut - 1); let sent = false; return new Response(new ReadableStream({ pull(c) { if (!sent) { sent = true; c.enqueue(data.slice(0, 2)); } else c.error(new TypeError('Load failed')); } }), { status: 206 }); }
    return new Response(data, { status: 206 });
  };
  return { fetch, calls };
}
test('the model comes in stored pieces: a broken piece is tried again; a new visit goes on from what is stored', async () => {
  const big = { ...entry, bytes: 25 }, caches = fakeCaches(), notes = [];
  const a = rangeServer(25, { breakAt: new Map([[10, 1]]) });
  const blob = await cachedModel(big, { caches, fetch: a.fetch, allowDownload: true, partBytes: 10, wait: async () => {}, note: n => notes.push(n) });
  assert.equal(blob.size, 25); assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [...Array(25).keys()].map(k => k % 251));
  assert.deepEqual(a.calls, [0, 10, 10, 20]); assert.ok(notes.some(n => n.cache === 'retrying'));
  // Next visit: everything from the cache, no network.
  const b = rangeServer(25); assert.equal((await cachedModel(big, { caches, fetch: b.fetch, partBytes: 10 })).size, 25); assert.equal(b.calls.length, 0);
  // Cut off for good after the first piece: the next try starts at the second piece.
  const c2 = fakeCaches(), cut = rangeServer(25, { breakAt: new Map([[10, 9]]) });
  await assert.rejects(cachedModel(big, { caches: c2, fetch: cut.fetch, allowDownload: true, partBytes: 10, retries: 1, wait: async () => {} }), /Load failed \(12 of 25 bytes received\)/);
  const d = rangeServer(25), resumed = [];
  assert.equal((await cachedModel(big, { caches: c2, fetch: d.fetch, allowDownload: true, partBytes: 10, note: n => resumed.push(n) })).size, 25);
  assert.deepEqual(d.calls, [10, 20]); assert.deepEqual(resumed[0], { cache: 'resuming', wanted: 25, received: 10 });
});

test('issue 251: each load step is reported before it runs, so a killed page says where', async () => {
  const steps = [], caches = fakeCaches();
  const sdk = { loadLiteRtLm: async () => { steps.push('(sdk)'); }, Engine: { create: async () => { steps.push('(engine)'); return {}; } } };
  await loadLitert({ ...entry, local: true, url: 'http://127.0.0.1:47123/m.litertlm' }, { sdk, caches, fetch: async () => new Response(new Uint8Array(3)), contextWindow: 1024, step: s => steps.push(s) });
  assert.deepEqual(steps, ['sdk-import', 'sdk-init', '(sdk)', 'model-read', 'engine-create', '(engine)']);
});

test('issue 289: a stored model that loads wrong is removed and not counted as the model failing', async () => {
  let forgot = 0;
  const { sent } = await worker({ load: async () => { throw new Error('Tensor size does not match: transformer.layer_7.attn.attn_vec_einsum.w.sum_i'); }, forget: async () => { forgot++; return 61; } });
  assert.equal(forgot, 1);
  assert.equal(sent.find(m => m.type === 'model-store' && m.cache === 'corrupt-removed').removed, 61);
  assert.equal(sent.find(m => m.type === 'engine-failed').corrupt, true);
  assert.equal(corruptModel(new Error('Failed to allocate GPU buffer')), false);
});

test('issue 289: a piece is checked against the range asked for; a wrong one is fetched again', async () => {
  const bytes = 10, e = { ...entry, url: 'https://hf.test/m.litertlm', bytes }, caches = fakeCaches(); let wrong = 1; const asked = [];
  const fetch = async (url, init) => {
    asked.push(init); const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range).map(Number);
    const shift = wrong-- > 0 ? 1 : 0; // the first answer is the wrong bytes
    return new Response(new Uint8Array(b - a + 1).fill(a + shift), { status: 206, headers: { 'content-range': `bytes ${a + shift}-${b + shift}/${bytes}` } });
  };
  const notes = [], blob = await cachedModel(e, { caches, fetch, allowDownload: true, partBytes: 4, wait: async () => {}, note: n => notes.push(n) });
  assert.equal(blob.size, bytes); assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())].slice(0, 5), [0, 0, 0, 0, 4]);
  assert.ok(asked.every(i => i.cache === 'no-store'), 'not through the HTTP cache');
  assert.match(notes.find(n => n.cache === 'retrying').error, /asked bytes 0-3\/10, got bytes 1-4\/10/);
  assert.deepEqual(notes.at(-1).ranges, { checked: 3, unseen: 0 });
  assert.ok(await forgetModel(e, { caches, partBytes: 4 }) >= 3);
});

test('issue 313: the engine reading the model is counted about every 100 MB (now from the stream it reads)', async () => {
  const { modelInput } = await import('../src/devices/ai/litert-web.js');
  const said = [], input = modelInput(new Blob([new Uint8Array(250)]), r => said.push(r), 100, () => 7);
  for await (const c of input) void c;
  assert.equal(said.at(-1).read, 250); assert.equal(said.at(-1).total, 250);
  const steps = [];
  await loadLitert({ ...entry, local: true, url: 'http://127.0.0.1:47123/m.litertlm' }, { sdk: { Engine: { create: async ({ model }) => { const r = model.getReader(); await r.read(); r.cancel(); return {}; } } }, caches: fakeCaches(), fetch: async () => new Response(new Uint8Array(3)), contextWindow: 1024, engineRead: r => steps.push(r) });
  assert.ok(steps.at(-1).read > 0, 'loadLitert hands the counter to the engine');
});

// Issue 359 (「沒有用對AI模型」): v0.16.39 read a cached old model list (Gemma 4) and never tried Qwen.
test('issue 359: the model list is read for this version with no cached copy; a refusal records what it held', async () => {
  const a = await worker();
  assert.match(a.fetched[0].url, /llm-models\.json\?v=\d+\.\d+\.\d+$/); assert.equal(a.fetched[0].cache, 'no-cache');
  const b = await worker({ failed: ['qwen3.5-0.8b-web'] });
  assert.deepEqual(b.sent.at(-1).listed, ['qwen3.5-0.8b-web']); assert.deepEqual(b.sent.at(-1).failed, ['qwen3.5-0.8b-web']);
});

test('iPhone memory: the model reaches the engine as a stream, so the engine does not keep the whole Blob', async () => {
  const { modelInput } = await import('../src/devices/ai/litert-web.js');
  const said = [], input = modelInput(new Blob([new Uint8Array(8)]), r => said.push(r.read), 4);
  assert.ok(input instanceof ReadableStream);
  let n = 0; for await (const c of input) n += c.byteLength; assert.equal(n, 8);
  assert.equal(said.at(-1), 8); // how far the engine read is still reported (issue 313)
});

// #1590 「取消的 AI 回答會一直跑到完」: the running answer's conversation is handed out, and the worker cancels it at once.
test('litertGenerate hands out its conversation; cancel() stops the answer and it is still closed', async () => {
  let closed = false, cancelled = false, finish;
  const conversation = { sendMessage: () => new Promise((_, reject) => { finish = reject; }), cancel() { cancelled = true; finish(new Error('Task cancelled')); }, close() { closed = true; } };
  const engine = { createConversation: async () => conversation };
  let got = null;
  const answer = litertGenerate(engine, [{ role: 'user', content: 'Q' }], { maxTokens: 10, temperature: 0 }, { started: c => { got = c; } });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(got, conversation); got.cancel();
  await assert.rejects(answer, /cancelled/); assert.equal(cancelled, true); assert.equal(closed, true);
  const worker = (await import('node:fs')).readFileSync(new URL('../src/devices/ai/worker.js', import.meta.url), 'utf8');
  assert.match(worker, /data\.id===activeInference\)\{try\{activeConversation\?\.cancel\?\.\(\)/);
});

// Logic round 1: told only every 20 MB, a 100 KB/s line was silent past the load's 3 minutes (runner.js), stopped, and began at zero again.
test('issue 1854: a slow download says something at least every 10 s, and once at its start', async () => {
  let clock = 0; const told = [], chunk = 100e3, chunks = 300, entry = { url: 'https://m.test/slow', bytes: chunk * chunks, label: 'AI' };
  const store = new Map(), cache = { match: async k => store.get(k)?.clone(), put: async (k, r) => { store.set(k, r); }, delete: async k => store.delete(k) };
  const body = () => { let i = 0; return new ReadableStream({ pull(c) { if (i++ === chunks) return c.close(); clock += 1000; c.enqueue(new Uint8Array(chunk)); } }, { highWaterMark: 0 }); };
  const blob = await cachedModel(entry, { caches: { open: async () => cache }, allowDownload: true, now: () => clock, fetch: async () => new Response(body()), progress: () => told.push(clock) });
  assert.equal(blob.size, entry.bytes); assert.equal(told[0], 0, 'at the start: the camera need not wait');
  const gaps = told.map((t, i) => t - (told[i - 1] ?? 0)); assert.ok(Math.max(...gaps) <= 11000, `the longest silence ${Math.max(...gaps)} ms`); assert.ok(told.length < 40, 'and not at every chunk');
});

test('issue 2390: a cut line, a file cut short, a busy server and a full browser are no failure of the model, and each is told as what it is', async () => {
  const stopped = async (fetch, { put = null } = {}) => { const caches = fakeCaches(); if (put) { const c = await caches.open(); c.put = put; caches.open = async () => c; } return cachedModel({ ...entry, bytes: 25 }, { caches, fetch, allowDownload: true, partBytes: 10, stallMs: 20, wait: async () => {} }).then(() => null, e => e); };
  let asked = 0; const full = await stopped(async (u, i) => { asked++; return rangeServer(25).fetch(u, i); }, { put: async () => { throw Object.assign(new Error('Quota has been exceeded'), { name: 'QuotaExceededError' }); } });
  assert.equal(asked, 1, 'no room: the same piece is not downloaded four times');
  const silent = await stopped((u, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))));
  const short = await stopped(async () => new Response(new Uint8Array(4), { status: 206 }));
  let busy = 0; const many = await stopped(async () => { busy++; return new Response('', { status: 429 }); }); assert.equal(busy, 4, 'too busy: asked again');
  for (const [error, code, words] of [[full, 'MODEL_NO_ROOM', /空間不夠/], [silent, 'MODEL_CUT', /不是模型壞掉/], [short, 'MODEL_CUT', /接著下載/], [many, 'MODEL_CUT', /伺服器太忙/]]) {
    const out = aiErrorDetail(error); // as it leaves the worker
    assert.equal(aiErrorCode(error, 'model'), code, error.message); assert.equal(transientFailure(out), true, error.message); assert.match(aiFailureMessage({ code, stage: 'model', error: out }), words);
  }
  for (const m of ['Failed to allocate GPU buffer', 'model download: HTTP 404', 'model download: sha256 does not match (a, wanted b)']) assert.equal(transientFailure(new Error(m)), false, m);
});
test('issue 2390: a piece that comes again on a slow line is told of at least every 10 s, so the load does not run out of time', async () => {
  let clock = 0, first = true; const told = [], chunk = 100e3, chunks = 250, one = { url: 'https://m.test/again', bytes: chunk * chunks, label: 'AI' };
  const body = () => { let i = 0; const cut = first; first = false; return new ReadableStream({ pull(c) { if (cut && i === 200) return c.error(new TypeError('Load failed')); if (i++ === chunks) return c.close(); clock += 1000; c.enqueue(new Uint8Array(chunk)); } }, { highWaterMark: 0 }); };
  await cachedModel(one, { caches: fakeCaches(), allowDownload: true, now: () => clock, wait: async () => {}, fetch: async () => new Response(body()), progress: () => told.push(clock) });
  const gaps = told.map((t, i) => t - (told[i - 1] ?? 0)); assert.ok(Math.max(...gaps) <= 11000, `the longest silence ${Math.max(...gaps)} ms`);
});
