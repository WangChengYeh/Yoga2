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

// Agent 2's Android full test of 0.20.21: the file was there, a load cut off on the GPU and one on the CPU, and the AI said that no model fits.
test('issue 1986: every way marked as failed is not 「no model」: it says so, and 重試 tries them again', async () => {
  const { aiFailureMessage } = await import('../src/devices/ai/diagnostics.js'), facts = { failed: ['gemma-4-E2B-it.litertlm|npu', 'gemma-4-E2B-it.litertlm|gpu', 'gemma-4-E2B-it.litertlm|cpu'], present: ['gemma-4-E2B-it.litertlm'] };
  const app = fakeApp({ facts }), { ai } = coach(app); await ai.enable(); await tick(); await tick();
  assert.equal(ai.diagnostics.failure.code, 'NATIVE_LLM_FAILED_BEFORE'); assert.equal(app.calls.filter(c => c[0] === 'load').length, 0, 'not tried by itself: it may be what closed the app');
  const said = aiFailureMessage(ai.diagnostics.failure); assert.match(said, /重試 AI 教練/); assert.match(said, /不用重新下載/); assert.doesNotMatch(said, /未分類/);
  facts.failed = []; await ai.enable(); await tick(); await tick(); await tick();
  assert.equal(app.calls.filter(c => c[0] === 'load').length, 1, 'the marks cleared (forget): it loads');
  assert.match(aiFailureMessage({ code: 'NATIVE_LLM_NO_MODEL' }), /記憶體或剩餘空間不夠/);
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

// issue 1661: Android and Windows showed a dialog of their own and 「先不要」 was asked again at every start. All four apps now
// go through the page's 「允許下載 AI 模型」: without it nothing is downloaded, whatever the app.
for (const facts of [{ soc: 'SM8150', ramMB: 5600, present: [] }, { platform: 'windows', ramMB: 16000, freeBytes: 6e10, present: [], backends: ['gpu', 'cpu'] }]) {
  test(`issue 1661: ${facts.platform || 'Android'} without the OK: MODEL_NEEDS_OK, the app is not asked to load`, async () => {
    const app = fakeApp({ facts }), seen = [], worker = createNativeWorker(app, { manifest });
    worker.onmessage = ({ data }) => seen.push(data);
    worker.postMessage({ type: 'load', contextWindow: 1024 }); await tick(); await tick(); await tick();
    assert.equal(seen.find(m => m.type === 'error')?.code, 'MODEL_NEEDS_OK');
    assert.equal(app.calls.filter(c => c[0] === 'load').length, 0);
  });
}

test('issue 1661: 「從本機檔案載入模型」 in an app: the app\'s picker copies the file in, then it loads (the page never holds it)', async () => {
  const picked = [];
  const app = { ...fakeApp({ facts: { soc: 'SM8150', ramMB: 5600, present: [] }, load: async (o) => ({ file: o.candidates[0].file, backend: o.candidates[0].backend, contextWindow: 1024 }) }),
    pickFile: async (c, progress) => { picked.push(c); progress(1, 'copied'); return { file: c.file }; } };
  const seen = [], worker = createNativeWorker(app, { manifest }); worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 1024, pickFile: true }); await tick(); await tick(); await tick(); await tick();
  assert.equal(picked.length, 1); assert.ok(picked[0].file && picked[0].bytes > 0 && picked[0].sha256, 'what to pick: file, bytes, sha256');
  const load = app.calls.find(c => c[0] === 'load')?.[1];
  assert.ok(load, 'loaded after the pick'); assert.equal(load.allowDownload, false); assert.ok(load.candidates.every(c => c.present || c.backend === 'system'), 'nothing to download');
  assert.ok(seen.some(m => m.type === 'ready'));
});

test('issue 1661: a pick the person cancels says so, and is no failure', async () => {
  const app = { ...fakeApp({ facts: { soc: 'SM8150', ramMB: 5600, present: [] } }), pickFile: async () => { throw Object.assign(new Error('cancelled'), { code: 'PICK_CANCELLED' }); } };
  const seen = [], worker = createNativeWorker(app, { manifest }); worker.onmessage = ({ data }) => seen.push(data);
  worker.postMessage({ type: 'load', contextWindow: 1024, pickFile: true }); await tick(); await tick(); await tick();
  assert.equal(seen.find(m => m.type === 'error')?.code, 'NATIVE_LLM_PICK_CANCELLED');
  const { aiFailureMessage } = await import('../src/devices/ai/diagnostics.js');
  assert.match(aiFailureMessage({ code: 'NATIVE_LLM_PICK_CANCELLED' }), /沒有選模型檔/);
  const runner = readFileSync(new URL('../src/devices/ai/runner.js', import.meta.url), 'utf8');
  assert.match(runner, /if\(!\['MODEL_NEEDS_OK','IOS_USE_APP','WEB_PHONE_UNFIT','NATIVE_LLM_PICK_CANCELLED'\]\.includes\(code\)\)try\{this\.failureLog/, 'not recorded as a failure');
});

test('issue 1661: Windows has no dialog of its own; without the page\'s OK it answers MODEL_NEEDS_OK', () => {
  const cs = readFileSync(new URL('../windows/Yoga2/NativeLLM.cs', import.meta.url), 'utf8');
  assert.doesNotMatch(cs, /MessageBox/); assert.match(cs, /bool allowDownload = \(bool\?\)msg\["allowDownload"\] \?\? false;/);
  assert.match(cs, /if \(!allowDownload\) \{ Send\(new JsonObject \{[^}]*\["code"\] = "MODEL_NEEDS_OK"/);
  const panel = readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8');
  assert.match(panel, /\$\('local-ai-file-pick'\)\.addEventListener\('click',event=>\{if\(!ai\.native\)return;event\.preventDefault\(\);[^\n]*pickFile:true/);
});

test('the app takes the page\'s OK as the answer (no second question)', () => {
  const swift = readFileSync(new URL('../mac/Yoga2/NativeLLM.swift', import.meta.url), 'utf8');
  assert.match(swift, /allowDownload = \(msg\["allowDownload"\] as\? Bool\)/); assert.match(swift, /if !allowDownload \{ return \.declined \}/); assert.doesNotMatch(swift, /askDownload|NSAlert|UIAlertController/, 'issue 1786: no dialog of its own: the page asks (#1661)');
});

// #1586: a 6 GB iPhone with the 3D, the camera's pose and a 2.6 GB model: room is looked at first, a memory warning lets the model go,
// and the app asks iOS for the increased memory limit.
test('iPhone: the model is loaded only when it fits, let go on a memory warning, and the app has the increased memory limit', () => {
  const swift = readFileSync(new URL('../mac/Yoga2/NativeLLM.swift', import.meta.url), 'utf8');
  assert.match(swift, /os_proc_available_memory\(\)/); assert.match(swift, /size \+ NativeLLM\.spare > room/); assert.match(swift, /didReceiveMemoryWarningNotification[\s\S]{0,300}self\.unload\(\)/);
  assert.match(readFileSync(new URL('../ios/Yoga2/Yoga2.entitlements', import.meta.url), 'utf8'), /com\.apple\.developer\.kernel\.increased-memory-limit<\/key>\s*<true\/>/);
  assert.equal((readFileSync(new URL('../ios/Yoga2.xcodeproj/project.pbxproj', import.meta.url), 'utf8').match(/CODE_SIGN_ENTITLEMENTS = Yoga2\/Yoga2\.entitlements;/g) || []).length, 2, 'Debug and Release');
});

// Logic round 1: she left the yoga hall while the app was still asked what it has; `unload` had gone out, then `load` followed.
test('issue 1847: an AI shut off during the probe or the file picker never asks the app to load', async () => {
  for (const at of ['probe', 'pickFile']) {
    let answer; const app = { ...fakeApp({}), unload: () => app.calls.push(['unload']) }, asked = new Promise(r => { app[at] = () => { r(); return new Promise(done => { answer = done; }); }; });
    const worker = createNativeWorker(app, { manifest }); worker.postMessage({ type: 'load', contextWindow: 1024, allowDownload: true, pickFile: at === 'pickFile' });
    await asked; worker.terminate(); answer({ soc: 'SM8150', ramMB: 5600, present: ['gemma-4-E2B-it.litertlm'] }); await tick(); await tick();
    assert.deepEqual(app.calls, [['unload']], at);
  }
});
test('issue 1855: the app let go of the model (iPhone short of memory): it is loaded again, twice in a visit, then an error', async () => {
  let gone = true; const app = { ...fakeApp({}), generate: async () => { if (gone) throw Object.assign(new Error('no engine'), { code: 'NOT_LOADED' }); return { text: '好' }; } };
  const { ai } = coach(app), settle = async () => { for (let i = 0; i < 12; i++) await tick(); }, loads = () => app.calls.filter(c => c[0] === 'load').length;
  await ai.enable(); await settle(); assert.equal(ai.ready, true);
  assert.equal(await ai.ask('你好', { time: 0 }), null); await settle(); assert.equal(ai.ready, true, 'back by itself'); assert.equal(loads(), 2);
  gone = false; assert.equal(await ai.ask('你好', { time: 0 }), '好'); gone = true;
  await ai.ask('你好', { time: 0 }); await settle(); assert.equal(ai.ready, true); await ai.ask('你好', { time: 0 }); await settle();
  assert.equal(ai.phase, 'error'); assert.equal(ai.diagnostics.failure.code, 'NATIVE_LLM_NOT_LOADED'); assert.equal(loads(), 3);
});
