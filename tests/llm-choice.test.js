import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeCandidates, webCandidates, renderMessages } from '../src/devices/ai/choice.js';

const manifest = JSON.parse(readFileSync(new URL('../src/devices/ai/llm-models.json', import.meta.url), 'utf8'));
const GEMMA = 'gemma-4-E2B-it.litertlm', G5 = 'gemma-4-E2B-it_Google_Tensor_G5.litertlm';
const pairs = list => list.map(c => `${c.model}:${c.backend}`);

test('native Gemma 4 E2B, web Qwen3.5 0.8B (issue 328); every file has a pinned download address, size and checksum', () => {
  assert.deepEqual(manifest.native.map(m => m.id), ['gemma-4-e2b']);
  assert.deepEqual(manifest.web.map(m => m.id), ['qwen3.5-0.8b-web']);
  for (const file of [...manifest.native.flatMap(m => m.files), ...manifest.web]) {
    assert.match(file.url, /^https:\/\/huggingface\.co\/litert-community\/(gemma-4-E2B-it-litert-lm|Qwen3\.5-0\.8B)\/resolve\/[0-9a-f]{40}\//);
    assert.ok(file.bytes > 4e8); assert.match(file.sha256, /^[0-9a-f]{64}$/);
  }
});

test('a phone without an NPU file for its chip (Pixel 4): Gemma 4 on the GPU, then the CPU', () => {
  assert.deepEqual(pairs(nativeCandidates(manifest, { soc: 'SM8150', ramMB: 5600 })), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
});

test('a phone with a Tensor G5: the NPU file first, then the GPU, then the CPU', () => {
  const list = nativeCandidates(manifest, { soc: 'Tensor G5', ramMB: 12000 });
  assert.deepEqual(pairs(list), ['gemma-4-e2b:npu', 'gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.equal(list[0].file, G5);
});

test('the Mac and iPhone apps (backends gpu, cpu): Gemma 4 on the GPU, then the CPU; never an NPU file', () => {
  const apple = { soc: '', ramMB: 6000, backends: ['gpu', 'cpu'] };
  assert.deepEqual(pairs(nativeCandidates(manifest, apple)), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...apple, failed: [`${GEMMA}|gpu`] })), ['gemma-4-e2b:cpu']);
});

test('a web model file in the app folder is not tried as a native model', () => {
  const web = manifest.web[0].file;
  assert.ok(!nativeCandidates(manifest, { ramMB: 8000, present: [web], backends: ['gpu', 'cpu'] }).some(c => c.file === web));
});

test('the Android app (backends npu, gpu, cpu): the chip\'s NPU file, then Gemma 4 on the GPU, then the CPU', () => {
  const android = { soc: 'SM8750', ramMB: 15000, backends: ['npu', 'gpu', 'cpu'] };
  assert.deepEqual(pairs(nativeCandidates(manifest, android)), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...android, failed: [`${GEMMA}|gpu`] })), ['gemma-4-e2b:cpu'], 'a GPU that failed is not tried again');
});

test('every app tries NPU, then GPU, then CPU; an app that does not list its backends gets all three', () => {
  assert.deepEqual(pairs(nativeCandidates(manifest, { soc: 'Tensor G5', ramMB: 12000 })), ['gemma-4-e2b:npu', 'gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  const here = nativeCandidates(manifest, { soc: 'Tensor G5', ramMB: 12000, present: [GEMMA] });
  assert.deepEqual(pairs(here), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu', 'gemma-4-e2b:npu'], 'a file already here comes before a download');
});

test('no Gemma 4 possible means no AI: too little memory, no space, or it failed', () => {
  assert.deepEqual(nativeCandidates(manifest, { ramMB: 4000 }), []);
  assert.deepEqual(nativeCandidates(manifest, { ramMB: 8000, freeBytes: 2e9 }), []);
  assert.deepEqual(nativeCandidates(manifest, { ramMB: 8000, failed: [`${GEMMA}|gpu`, `${GEMMA}|cpu`] }), []);
  assert.deepEqual(pairs(nativeCandidates(manifest, { ramMB: 8000, freeBytes: 1e8, present: [GEMMA] })), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
});

test('the remembered winner comes first', () => {
  assert.deepEqual(pairs(nativeCandidates(manifest, { soc: 'Tensor G5', ramMB: 12000, remembered: { file: GEMMA, backend: 'cpu' } })), ['gemma-4-e2b:cpu', 'gemma-4-e2b:npu', 'gemma-4-e2b:gpu']);
});

test('a model file put in by hand runs first, on the GPU then the CPU, with its own chat template', () => {
  const list = nativeCandidates(manifest, { ramMB: 8000, present: ['my-test.litertlm', 'notes.txt'] });
  assert.deepEqual(pairs(list), ['my-test:gpu', 'my-test:cpu', 'gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.equal(list[0].template, null); assert.equal(list[0].url, null);
});

test('the web: Gemma 4 needs 16-bit WebGPU; otherwise, or after it failed here, no AI', () => {
  assert.deepEqual(webCandidates(manifest, { features: ['shader-f16'] }).map(e => e.id), ['qwen3.5-0.8b-web']);
  assert.deepEqual(webCandidates(manifest, { features: [] }), []);
  assert.deepEqual(webCandidates(manifest, { features: ['shader-f16'], failed: ['qwen3.5-0.8b-web'] }), []);
});

test('messages render in Gemma 4\'s chat format (same as LiteRT-LM renders them)', () => {
  const msgs = [{ role: 'system', content: 'SSS1' }, { role: 'user', content: 'UUU1' }, { role: 'assistant', content: 'AAA1' }, { role: 'user', content: 'UUU2' }];
  const gemma = renderMessages(manifest.native[0].template, msgs);
  // Rendered by litert_lm 0.20.1 (Conversation.render_message_to_string) on the Mac.
  assert.equal(gemma.prefix + gemma.prompt, '<|turn>system\nSSS1<turn|>\n<|turn>user\nUUU1<turn|>\n<|turn>model\nAAA1<turn|>\n<|turn>user\nUUU2<turn|>\n<|turn>model\n');
  assert.equal(gemma.prompt, '<|turn>user\nUUU2<turn|>\n<|turn>model\n');
  assert.equal(renderMessages(manifest.native[0].template, [{ role: 'user', content: 'a $& b' }]).prompt, '<|turn>user\na $& b<turn|>\n<|turn>model\n');
});

test('a web model file put in the app by hand comes before the download; other files are ignored', () => {
  const f16 = ['shader-f16'];
  const local = [{ file: 'Qwen3.5-0.8B_mixed48_h1024.litertlm', url: 'http://127.0.0.1:47123/local-models/Qwen3.5-0.8B_mixed48_h1024.litertlm' }, { file: GEMMA, url: 'x' }, { file: 'notes.txt', url: 'y' }];
  const list = webCandidates(manifest, { features: f16, local });
  assert.deepEqual(list.map(c => c.id), ['local:Qwen3.5-0.8B_mixed48_h1024.litertlm', 'qwen3.5-0.8b-web']);
  assert.equal(list[0].local, true); assert.equal(list[0].url, local[0].url); assert.equal(list[0].bytes, manifest.web[0].bytes);
  // A newer web build the list does not know is tried too; a local file that failed falls back to the download.
  assert.deepEqual(webCandidates(manifest, { features: f16, local: [{ file: 'gemma-5-web.litertlm', url: 'z' }] }).map(c => c.id), ['local:gemma-5-web.litertlm', 'qwen3.5-0.8b-web']);
  assert.deepEqual(webCandidates(manifest, { features: f16, local, failed: ['local:Qwen3.5-0.8B_mixed48_h1024.litertlm'] }).map(c => c.id), ['qwen3.5-0.8b-web']);
  assert.deepEqual(webCandidates(manifest, { features: [], local }), []);
});

test('the system AI (Apple Intelligence, Gemini Nano) comes before Gemma, after a file put in by hand', () => {
  const apple = { ramMB: 8000, backends: ['gpu', 'cpu'], system: { available: true, name: 'Apple 內建 AI' } };
  const list = nativeCandidates(manifest, apple);
  assert.deepEqual(pairs(list), ['system:system', 'gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.equal(list[0].label, 'Apple 內建 AI'); assert.equal(list[0].file, 'system'); assert.equal(list[0].present, true);
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...apple, system: { available: false, status: 'off' } })), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  // Still getting ready: tried first, so the app waits for it instead of asking to download Gemma.
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...apple, system: { available: false, status: 'notReady' } })), ['system:system', 'gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...apple, failed: ['system|system'] })), ['gemma-4-e2b:gpu', 'gemma-4-e2b:cpu']);
  assert.equal(nativeCandidates(manifest, { ...apple, present: ['my-model.litertlm'] })[0].file, 'my-model.litertlm');
  // Gemma worked last time (the system AI was not ready then): the system AI still comes first.
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...apple, remembered: { file: GEMMA, backend: 'cpu' } })), ['system:system', 'gemma-4-e2b:cpu', 'gemma-4-e2b:gpu']);
  // Too little memory for Gemma: the system AI still runs.
  assert.deepEqual(pairs(nativeCandidates(manifest, { ...apple, ramMB: 4000 })), ['system:system']);
});
