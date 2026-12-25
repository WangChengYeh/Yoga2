import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rememberKilledLoad, webFailures, firstWebFailure, clearWebFailures } from '../src/coach/talk/local-ai.js';

const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const log = kill => ({ last: (module, code) => module === 'ai' && code === 'INTERRUPTED' ? kill : null });
const kill = { at: '2026-12-12T23:43:04.678Z', version: '0.16.22', module: 'ai', code: 'INTERRUPTED', stage: 'model', context: { model: 'gemma-4-e2b-web', version: '0.16.19', step: 'engine-create', modelStore: { cache: 'hit', bytes: 2008432640, parts: 60 } } };

test('issue 251: a page killed while loading the model is not loaded again by itself', () => {
  const s = store();
  assert.equal(rememberKilledLoad(log(kill), s), true);
  assert.deepEqual(webFailures(s), ['gemma-4-e2b-web']);
  const first = firstWebFailure(s); assert.equal(first.error.name, 'Interrupted'); assert.equal(first.step, 'engine-create'); assert.equal(first.modelStore.cache, 'hit');
  // 「重試 AI 教練」 clears it, and the same kill does not count again.
  clearWebFailures(s); assert.equal(rememberKilledLoad(log(kill), s), false); assert.deepEqual(webFailures(s), []);
  // A new kill counts again.
  assert.equal(rememberKilledLoad(log({ ...kill, at: '2026-12-13T01:00:00.000Z' }), s), true); assert.deepEqual(webFailures(s), ['gemma-4-e2b-web']);
});

test('a kill during download or another stage does not turn the model off', () => {
  const s = store();
  assert.equal(rememberKilledLoad(log({ ...kill, stage: 'sdk' }), s), false);
  assert.equal(rememberKilledLoad(log(null), s), false);
  assert.equal(rememberKilledLoad(log({ ...kill, context: { ...kill.context, step: 'model-read', modelStore: { cache: 'downloading', received: 1990e6 } } }), s), false, 'killed mid-download: resumes next time');
  assert.equal(rememberKilledLoad(log({ ...kill, at: 'x', context: { ...kill.context, step: undefined, modelStore: { cache: 'resuming' } } }), s), false);
  assert.equal(rememberKilledLoad(log({ ...kill, context: { ...kill.context, model: null } }), s), false);
  assert.deepEqual(webFailures(s), []);
});

test('issue 313: a kill during engine-create says how much of the model the engine had copied', () => {
  const s = store(), read = { read: 1300e6, total: 2008432640, ms: 8000 };
  assert.equal(rememberKilledLoad(log({ ...kill, at: '2026-12-13T01:22:22.095Z', context: { ...kill.context, engineRead: read } }), s), true);
  const first = firstWebFailure(s); assert.deepEqual(first.engineRead, read); assert.match(first.error.message, /1300 of 2008 MB copied in 8 s/);
});
// Issue 347 (「系統崩潰」): after a new version the iPhone tried the 2 GB model again and the page was killed again.
test('issue 347: a killed load is remembered for later versions too; only 重試 AI 教練 clears it', () => {
  const store = new Map(), s = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  store.set('yoga2.llm.webFailed', JSON.stringify(['gemma-4-e2b-web@killed', 'other-web@0.0.1']));
  assert.deepEqual(webFailures(s), ['gemma-4-e2b-web'], 'the kill from an older version still counts; other old failures do not');
  clearWebFailures(s); assert.deepEqual(webFailures(s), []);
});

test('issue 2254: the browser\'s graphics process ends as the web AI answers (a Pixel 7): said plainly, not started again by itself, in no later version either (issue 2288); 「重試」 clears it; an earlier kill stays kept', async () => {
  const { LocalCoachAI, webFailures, clearWebFailures } = await import('../src/coach/talk/local-ai.js'), { aiFailureMessage } = await import('../src/devices/ai/diagnostics.js');
  const data = new Map([['yoga2.llm.webFailed', JSON.stringify(['another@killed'])]]), was = globalThis.localStorage; globalThis.localStorage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  try {
    const run = async (error, native) => {
      const w = { postMessage(m) { this.sent = m; }, terminate() {} }, ai = new LocalCoachAI({ native, gpu: { async requestAdapter() { return { features: new Set(['shader-f16']) }; } }, createWorker: () => w, setTimer: () => 0, clearTimer() {} });
      await ai.enable({ allowDownload: true }); w.onmessage({ data: { type: 'model-info', modelId: 'qwen-web', size: 'Qwen' } }); w.onmessage({ data: { type: 'ready' } });
      void ai.ask('你好', { time: 0, playing: false }); await new Promise(r => setTimeout(r, 0)); w.onmessage({ data: { type: 'error', stage: 'inference', error } }); return ai;
    };
    await run({ name: 'Error', message: 'something else' }, null); assert.deepEqual(webFailures(), ['another'], 'one bad answer is no reason to stop for good');
    const ai = await run({ name: 'AbortError', message: "Failed to execute 'mapAsync' on 'GPUBuffer': A valid external Instance reference no longer exists." }, null);
    assert.equal(ai.diagnostics.failure.code, 'GPU_PROCESS_GONE'); assert.match(aiFailureMessage(ai.diagnostics.failure), /跑不動 AI 對話[\s\S]*照常可以用/); assert.deepEqual(webFailures().sort(), ['another', 'qwen-web']);
    assert.ok(JSON.parse(data.get('yoga2.llm.webFailed')).includes('qwen-web@killed'), 'kept without a version');
    clearWebFailures(); assert.deepEqual(webFailures(), []);
  } finally { globalThis.localStorage = was; }
});

test('issue 2150: the page left while the web AI loads, and the phone ends its graphics process meanwhile: loaded again, this browser is not kept as one that cannot run the AI; a page in view still is', async () => {
  const { LocalCoachAI, webFailures } = await import('../src/coach/talk/local-ai.js');
  const data = new Map(), was = globalThis.localStorage; globalThis.localStorage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const error = { name: 'Error', message: 'A valid external Instance reference no longer exists.' };
  try {
    const workers = [], ai = new LocalCoachAI({ native: null, gpu: { async requestAdapter() { return { features: new Set(['shader-f16']) }; } }, createWorker: () => { const w = { postMessage(m) { this.sent = m; }, terminate() {} }; workers.push(w); return w; }, setTimer: () => 0, clearTimer() {} });
    const dies = w => { for (const m of [{ type: 'model-info', modelId: 'qwen-web', size: 'Qwen' }, { type: 'engine-failed', id: 'qwen-web', error }, { type: 'error', stage: 'model', error }]) w.onmessage?.({ data: m }); };
    await ai.enable({ allowDownload: true }); ai.left?.(); dies(workers[0]); await new Promise(r => setTimeout(r, 5));
    assert.deepEqual(webFailures(), [], 'a browser nobody looked at'); assert.equal(workers.length, 2); assert.equal(ai.phase, 'loading'); assert.deepEqual(workers[1].sent.webFailed, []);
    dies(workers[1]); assert.equal(ai.phase, 'error'); assert.deepEqual(webFailures(), ['qwen-web'], 'in view: this browser cannot run it');
  } finally { globalThis.localStorage = was; }
});

test('issue 2150: the page left while the web AI is read, and the phone closes it (no pagehide): tried again at the next visit; closed in view, or after coming back, it is kept as before', async () => {
  const { LocalCoachAI, webFailures } = await import('../src/coach/talk/local-ai.js'), { setupFailureLog } = await import('../src/logs/failure-log.js'), was = [globalThis.localStorage, globalThis.document];
  try { for (const [where, off] of [['left', []], ['in view', ['qwen-web']], ['back', ['qwen-web']]]) {
    const local = store(), session = store(), doc = { hidden: false }; globalThis.localStorage = local; globalThis.document = doc;
    const visit = async () => { let worker; const ai = new LocalCoachAI({ failureLog: setupFailureLog({ getStorage: () => local, getSession: () => session, every: () => 1, stop() {} }), native: null, gpu: { async requestAdapter() { return { features: new Set(['shader-f16']) }; } },
      createWorker: () => (worker = { postMessage(m) { this.sent = m; }, terminate() {} }), setTimer: () => 0, clearTimer() {} }); await ai.enable({ allowDownload: true }); return { ai, worker }; };
    const { ai, worker } = await visit(); for (const data of [{ type: 'stage', stage: 'model' }, { type: 'model-info', modelId: 'qwen-web', size: 'Qwen' }, { type: 'model-store', cache: 'hit', bytes: 487e6 }, { type: 'model-step', step: 'engine-create' }]) worker.onmessage({ data });
    if (where !== 'in view') { doc.hidden = true; ai.left(); } if (where === 'back') { doc.hidden = false; ai.back(); }
    doc.hidden = false; const next = await visit(); assert.deepEqual(next.worker.sent.webFailed, off, where); assert.deepEqual(webFailures(), off, where);
  } } finally { [globalThis.localStorage, globalThis.document] = was; }
});

test('issue 2288: the phone test takes the page\'s own word that this browser cannot run the AI, as it is said for a phone not tried and for one that failed', async () => {
  const { aiFailureMessage } = await import('../src/devices/ai/diagnostics.js'), test = readFileSync(new URL('../scripts/release-test.mjs', import.meta.url), 'utf8');
  const waits = new RegExp(test.match(/i<600&&!\/(.+?)\/\.test/)[1]), right = new RegExp(test.match(/cannot run the AI', \/(.+?)\/\.test/)[1]);
  for (const code of ['WEB_PHONE_UNFIT', 'GPU_PROCESS_GONE']) { const said = aiFailureMessage({ code }); assert.match(said, waits, code); assert.match(said, right, code); assert.match(said, /基本語音指令/, code); }
});
