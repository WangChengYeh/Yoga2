// What Gemini found in the English page (issue 2852).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { books } from '../scripts/english-check.mjs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), panel = read('src/coach/talk/voice-panel.js'), html = read('src/index.html');
test('issue 2852: 「start」 answered while the page is behind another: the class begins as the person is back, unless something was done meanwhile', () => {
  const at = panel.slice(panel.indexOf('function finishConversation(){'), panel.indexOf('function cancelConversation(){')); assert.match(at, /if\(!document\.hidden\)return conversationDispatch\(\{type:'play',by:'voice-ended'\}\)/);
  assert.match(at, /if\(document\.hidden\)return;document\.removeEventListener\('visibilitychange',back\);if\(acted===was&&!conversation&&getState\(\)\.ready&&!getState\(\)\.playing\)conversationDispatch/); assert.match(at, /document\.addEventListener\('visibilitychange',back\)/);
});
test('issue 2852: one name for one thing: the group and the monitor in it, × for a factor, why the voice stopped only once, a class that loads', async () => {
  const en = Object.assign({}, ...await books()); assert.notEqual(en['效能'], en['效能監測']); assert.doesNotMatch(html, /<option[^>]*>[\d.]+x[（<]/); assert.match(panel, /`語音輸入暫停 \[\$\{inputCode\}\]`;/);
  assert.match(html, /course=\/\.test\(location\.search\)\)\$\('loading-title'\)\.textContent='正在準備課程'/); assert.match(html, /'正在準備課程':'Getting your class ready'/); assert.doesNotMatch(Object.values(en).join('\n'), /\bis let go when\b|also one you imported|shown by itself/);
});
