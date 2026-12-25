// issue 1571: the model's size was written by hand in several places and was wrong (「2.0 GB」, 「約 2 GB」; the web model is ~490 MB,
// the apps' 2.6 GB). The size comes from llm-models.json (the button shows it); no hand-written size is left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1571: no hand-written model size in the page, the model-file code or MODULES', () => {
  for (const f of ['src/index.html', 'src/devices/net/model-file.js', 'src/devices/ai/litert-web.js', 'docs/MODULES.md'])
    assert.doesNotMatch(read(f), /2\.0 GB|~2 GB|約 2 GB|The 2 GB model/, f);
  assert.match(read('src/index.html'), /檔案多大，按鈕上有寫/);
});
test('issue 2150: how big the AI model is does not read as 「大小寫」 (upper and lower case), in the menu and in why there is no AI yet', async () => {
  const { aiFailureMessage } = await import('../src/devices/ai/diagnostics.js'), said = aiFailureMessage({ code: 'MODEL_NEEDS_OK' });
  assert.match(said, /按鈕上有寫多大/); for (const text of [said, read('src/index.html')]) assert.doesNotMatch(text, /大小寫/);
});
test('issue 2150: 「受力點和肌肉」 is about whoever is the coach, not Luna alone', () => {
  const note = read('src/index.html').match(/受力點和肌肉<\/label><span>([^<]*)</)[1]; assert.match(note, /這是教練擺這個姿勢的估計/); assert.doesNotMatch(note, /Luna/);
});
