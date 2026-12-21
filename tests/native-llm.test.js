import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeLLM, createNativeWorker, generationOptions } from '../src/devices/ai/native.js';
import { LocalCoachAI } from '../src/coach/talk/local-ai.js';
import { readFileSync } from 'node:fs';
const manifestData = JSON.parse(readFileSync(new URL('../src/devices/ai/llm-models.json', import.meta.url), 'utf8'));
const manifest = async () => manifestData;

const tick = () => new Promise(r => setTimeout(r, 0));

// A fake app: records calls, answers after `gate` resolves.
function fakeApp({ load = async () => ({ file: 'gemma-4-E2B-it.litertlm', backend: 'cpu', contextWindow: 1024 }), reply = '放慢速度', facts = { soc: 'SM8150', ramMB: 5600, present: ['gemma-4-E2B-it.litertlm'] } } = {}) {
  const calls = [];
  return {
    calls,
    probe: async () => facts,
    load: async (opts, onProgress) => { calls.push(['load', opts]); onProgress?.(0.5, '一半'); return load(opts); },
    generate: async req => { calls.push(['generate', req]); if (reply instanceof Error) throw reply; return { text: typeof reply === 'function' ? reply(req) : reply, usage: { promptTokens: 300, completionTokens: 4, totalTokens: 304 } }; },
    cancel: id => calls.push(['cancel', id]),
  };
}

function coach(app) {
  const states = [];
  const ai = new LocalCoachAI({ native: app, nativeManifest: manifest, gpu: null, onState: s => states.push(s) });
  return { ai, states };
}

test('nativeLLM finds the bridge only when load and generate exist', () => {
  assert.equal(nativeLLM({}), null);
  assert.equal(nativeLLM({ __yoga2NativeLLM: { load() {} } }), null);
  const bridge = { load() {}, generate() {} };
  assert.equal(nativeLLM({ __yoga2NativeLLM: bridge }), bridge);
});

test('generation limits per kind of request: commands short and exact, guidance and replies longer', () => {
  assert.deepEqual(generationOptions('command'), { maxTokens: 12, temperature: 0 });
  assert.deepEqual(generationOptions('guidance'), { maxTokens: 64, temperature: .3 });
  assert.deepEqual(generationOptions('reply'), { maxTokens: 160, temperature: .3 });
});

test('the coach loads the native AI without WebGPU and shows the model the app chose', async () => {
  const app = fakeApp();
  const { ai, states } = coach(app);
  await ai.enable();
  await tick(); await tick();
  assert.equal(ai.phase, 'ready');
  assert.match(states.at(-1).message, /本機 Gemma 4 E2B · CPU/);
  assert.equal(ai.diagnostics.model.id, 'gemma-4-e2b');
  assert.equal(ai.diagnostics.model.cacheBackend, 'native:cpu');
  const [, opts] = app.calls.find(c => c[0] === 'load');
  assert.deepEqual(opts.candidates.map(c => `${c.model}:${c.backend}`), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu'], 'the app is offered the GPU first');
  assert.ok(states.some(s => /50%/.test(s.message)), 'progress from the app is shown');
});

test('a voice command goes to the app with command limits and comes back as a phrase', async () => {
  const app = fakeApp({ reply: '放慢速度' });
  const { ai } = coach(app);
  await ai.enable(); await tick(); await tick();
  const answer = await ai.command('太快了我跟不上');
  const [, req] = app.calls.find(c => c[0] === 'generate');
  assert.equal(req.kind, 'command');
  assert.equal(req.maxTokens, 12);
  assert.equal(req.temperature, 0);
  assert.ok(req.messages.some(m => m.role === 'system'));
  assert.match(req.prefix, /^<\|turn>system\n/);
  assert.match(req.prompt, /^<\|turn>user\n太快了我跟不上<turn\|>\n<\|turn>model\n$/);
  assert.ok(answer === null || typeof answer === 'string');
  assert.equal(ai.diagnostics.usage.promptTokens, 300);
});

test('an app that cannot load the model fails with a NATIVE_LLM_ code and keeps fixed phrases', async () => {
  const app = fakeApp({ load: async () => { throw Object.assign(new Error('model file missing'), { code: 'MODEL_MISSING' }); } });
  const { ai } = coach(app);
  await ai.enable(); await tick(); await tick();
  assert.equal(ai.diagnostics.failure.code, 'NATIVE_LLM_MODEL_MISSING');
  assert.notEqual(ai.phase, 'ready');
});

test('a failed generation is reported, and a cancel reaches the app', async () => {
  const worker = createNativeWorker(fakeApp({ reply: new Error('out of memory') }), { manifest });
  const seen = [];
  worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'ask', id: 7, kind: 'reply', messages: [] });
  await tick(); await tick();
  assert.deepEqual(seen.filter(m => m.type !== 'stage').map(m => m.type), ['inference-done', 'error']);
  assert.equal(seen.at(-1).code, 'NATIVE_LLM_GENERATE_FAILED');

  const app = fakeApp();
  const w2 = createNativeWorker(app, { manifest });
  w2.postMessage({ type: 'cancel-reply', id: 9 });
  await tick();
  assert.deepEqual(app.calls, [['cancel', 9]]);
});

test('a stopped native worker sends nothing more', async () => {
  const worker = createNativeWorker(fakeApp(), { manifest });
  const seen = [];
  worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 1024 });
  worker.terminate();
  await tick(); await tick();
  assert.deepEqual(seen, []);
});

test('a device where no model fits says so', async () => {
  const app = fakeApp({ facts: { ramMB: 2000 } });
  const { ai } = coach(app);
  await ai.enable(); await tick(); await tick();
  assert.equal(ai.diagnostics.failure.code, 'NATIVE_LLM_NO_MODEL');
  assert.equal(app.calls.filter(c => c[0] === 'load').length, 0);
});

// The quality check, 2026-12-21: 「第一次打開連跳權限…2.6 GB 下載一起問，按「先不要」也不會被記住」. On iPhone and Mac a model that has
// to be downloaded is asked for in the page (the 「允許下載 AI 模型」 button, code MODEL_NEEDS_OK), not by the system at every start.
test('iPhone and Mac: nothing on the device and no OK yet → MODEL_NEEDS_OK, the app is not asked to load (no system question)', async () => {
  const apple = { platform: 'apple', soc: '', ramMB: 8000, freeBytes: 6e10, present: [], backends: ['gpu', 'cpu'], system: null };
  const app = fakeApp({ facts: apple }), seen = [], worker = createNativeWorker(app, { manifest });
  worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 4096 }); await tick(); await tick(); await tick();
  const error = seen.find(m => m.type === 'error');
  assert.equal(error?.code, 'MODEL_NEEDS_OK', 'the button\'s own code, no NATIVE_LLM_ before it');
  assert.equal(app.calls.filter(c => c[0] === 'load').length, 0, 'the app was never asked to load: it cannot put its question up');
});

test('iPhone and Mac: after the person\'s OK the app is told so and gets every candidate', async () => {
  const apple = { platform: 'apple', soc: '', ramMB: 8000, freeBytes: 6e10, present: [], backends: ['gpu', 'cpu'], system: null };
  const app = fakeApp({ facts: apple, load: async (o) => ({ file: o.candidates[0].file, backend: o.candidates[0].backend, contextWindow: 4096 }) }), seen = [], worker = createNativeWorker(app, { manifest });
  worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 4096, allowDownload: true }); await tick(); await tick(); await tick();
  const load = app.calls.find(c => c[0] === 'load')[1];
  assert.equal(load.allowDownload, true); assert.ok(load.candidates.length > 0 && load.candidates.some(c => !c.present));
  assert.ok(seen.some(m => m.type === 'ready'));
});

test('iPhone and Mac: a model already on the device loads without any OK; one that would need a download is not offered to the app', async () => {
  const file = manifestData.native.flatMap(m => m.files).find(f => !f.soc)?.file || manifestData.native[0].files[0].file;
  const apple = { platform: 'apple', soc: '', ramMB: 8000, freeBytes: 6e10, present: [file], backends: ['gpu', 'cpu'], system: null };
  const app = fakeApp({ facts: apple, load: async (o) => ({ file: o.candidates[0].file, backend: o.candidates[0].backend, contextWindow: 4096 }) }), seen = [], worker = createNativeWorker(app, { manifest });
  worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 4096 }); await tick(); await tick(); await tick();
  const load = app.calls.find(c => c[0] === 'load')[1];
  assert.ok(load.candidates.every(c => c.present || c.backend === 'system')); assert.equal(load.allowDownload, false);
  assert.ok(seen.some(m => m.type === 'ready'));
});

test('Android keeps its own question: every candidate goes to the app as before', async () => {
  const app = fakeApp({ facts: { soc: 'SM8150', ramMB: 5600, present: [] }, load: async (o) => ({ file: o.candidates[0].file, backend: o.candidates[0].backend, contextWindow: 1024 }) }), worker = createNativeWorker(app, { manifest });
  worker.onmessage = () => {};
  worker.postMessage({ type: 'load', contextWindow: 1024 }); await tick(); await tick(); await tick();
  assert.ok(app.calls.find(c => c[0] === 'load')[1].candidates.some(c => !c.present));
});

test('the app takes the page\'s OK as the answer (no second question)', () => {
  const swift = readFileSync(new URL('../mac/Yoga2/NativeLLM.swift', import.meta.url), 'utf8');
  assert.match(swift, /allowDownload = \(msg\["allowDownload"\] as\? Bool\)/); assert.match(swift, /if !allowDownload \{ guard await askDownload\(label, bytes\) else \{ return \.declined \} \}/);
});

// #1571: the button says the size of the download it asks for (it said 約 2 GB; the files are 0.5, 2.6, 3.2 and 3.5 GB).
test('the size the AI download button shows comes from the model asked for', async () => {
  const { downloadSize } = await import('../src/coach/talk/voice-panel.js');
  assert.equal(downloadSize(2588147712), '約 2.6 GB'); assert.equal(downloadSize(3453960202), '約 3.5 GB'); assert.equal(downloadSize(486539264), '約 0.5 GB'); assert.equal(downloadSize(0), '檔案很大');
  const apple = { platform: 'apple', soc: '', ramMB: 8000, freeBytes: 6e10, present: [], backends: ['gpu', 'cpu'], system: null };
  const seen = [], worker = createNativeWorker(fakeApp({ facts: apple }), { manifest });
  worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 4096 }); await tick(); await tick(); await tick();
  const error = seen.find(m => m.type === 'error'); assert.equal(error.code, 'MODEL_NEEDS_OK'); assert.ok(error.bytes > 2e9, 'the model\'s bytes go with it');
});
