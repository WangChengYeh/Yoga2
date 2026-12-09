import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeCandidates, webCandidates, renderMessages } from '../src/llm-choice.js';

const manifest = JSON.parse(readFileSync(new URL('../src/llm-models.json', import.meta.url), 'utf8'));
const GEMMA = 'gemma-4-E2B-it.litertlm', G5 = 'gemma-4-E2B-it_Google_Tensor_G5.litertlm';
const pairs = list => list.map(c => `${c.model}:${c.backend}`);

test('Gemma 4 E2B only; every file has a download address, size and checksum', () => {
  assert.deepEqual(manifest.native.map(m => m.id), ['gemma-4-e2b']);
  assert.deepEqual(manifest.web.map(m => m.id), ['gemma-4-e2b-web']);
  for (const file of [...manifest.native.flatMap(m => m.files), ...manifest.web]) {
    assert.match(file.url, /^https:\/\/huggingface\.co\/litert-community\/gemma-4-E2B-it-litert-lm\/resolve\/[0-9a-f]{40}\//);
    assert.ok(file.bytes > 1e9); assert.match(file.sha256, /^[0-9a-f]{64}$/);
  }
});

test('a phone without an NPU file for its chip (Pixel 4): Gemma 4 on the CPU', () => {
  assert.deepEqual(pairs(nativeCandidates(manifest, { soc: 'SM8150', ramMB: 5600 })), ['gemma-4-e2b:cpu']);
});

test('a phone with a Tensor G5: the NPU file first, then the CPU', () => {
  const list = nativeCandidates(manifest, { soc: 'Tensor G5', ramMB: 12000 });
  assert.deepEqual(pairs(list), ['gemma-4-e2b:npu', 'gemma-4-e2b:cpu']);
  assert.equal(list[0].file, G5);
});

test('no Gemma 4 possible means no AI: too little memory, no space, or it failed', () => {
  assert.deepEqual(nativeCandidates(manifest, { ramMB: 4000 }), []);
  assert.deepEqual(nativeCandidates(manifest, { ramMB: 8000, freeBytes: 2e9 }), []);
  assert.deepEqual(nativeCandidates(manifest, { ramMB: 8000, failed: [`${GEMMA}|cpu`] }), []);
  assert.deepEqual(pairs(nativeCandidates(manifest, { ramMB: 8000, freeBytes: 1e8, present: [GEMMA] })), ['gemma-4-e2b:cpu']);
});

test('the remembered winner comes first', () => {
  assert.deepEqual(pairs(nativeCandidates(manifest, { soc: 'Tensor G5', ramMB: 12000, remembered: { file: GEMMA, backend: 'cpu' } })), ['gemma-4-e2b:cpu', 'gemma-4-e2b:npu']);
});

test('a model file put in by hand runs first, on the CPU, with its own chat template', () => {
  const list = nativeCandidates(manifest, { ramMB: 8000, present: ['my-test.litertlm', 'notes.txt'] });
  assert.deepEqual(pairs(list), ['my-test:cpu', 'gemma-4-e2b:cpu']);
  assert.equal(list[0].template, null); assert.equal(list[0].url, null);
});

test('the web: Gemma 4 needs 16-bit WebGPU; otherwise, or after it failed here, no AI', () => {
  assert.deepEqual(webCandidates(manifest, { features: ['shader-f16'] }).map(e => e.id), ['gemma-4-e2b-web']);
  assert.deepEqual(webCandidates(manifest, { features: [] }), []);
  assert.deepEqual(webCandidates(manifest, { features: ['shader-f16'], failed: ['gemma-4-e2b-web'] }), []);
});

test('messages render in Gemma 4\'s chat format (same as LiteRT-LM renders them)', () => {
  const msgs = [{ role: 'system', content: 'SSS1' }, { role: 'user', content: 'UUU1' }, { role: 'assistant', content: 'AAA1' }, { role: 'user', content: 'UUU2' }];
  const gemma = renderMessages(manifest.native[0].template, msgs);
  // Rendered by litert_lm 0.20.1 (Conversation.render_message_to_string) on the Mac.
  assert.equal(gemma.prefix + gemma.prompt, '<|turn>system\nSSS1<turn|>\n<|turn>user\nUUU1<turn|>\n<|turn>model\nAAA1<turn|>\n<|turn>user\nUUU2<turn|>\n<|turn>model\n');
  assert.equal(gemma.prompt, '<|turn>user\nUUU2<turn|>\n<|turn>model\n');
  assert.equal(renderMessages(manifest.native[0].template, [{ role: 'user', content: 'a $& b' }]).prompt, '<|turn>user\na $& b<turn|>\n<|turn>model\n');
});
