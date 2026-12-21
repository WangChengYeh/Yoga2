// issue 1571: the model's size was written by hand in several places and was wrong (「2.0 GB」, 「約 2 GB」; the web model is ~490 MB,
// the apps' 2.6 GB). The size comes from llm-models.json (the button shows it); no hand-written size is left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1571: no hand-written model size in the page, the model-file code or MODULES', () => {
  for (const f of ['src/index.html', 'src/devices/net/model-file.js', 'src/devices/ai/litert-web.js', 'docs/MODULES.md'])
    assert.doesNotMatch(read(f), /2\.0 GB|~2 GB|約 2 GB|The 2 GB model/, f);
  assert.match(read('src/index.html'), /大小寫在按鈕上/);
});
