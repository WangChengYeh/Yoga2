// What is pasted into the two stores (docs/STORE_IOS.md, docs/STORE_ANDROID.md 「四」): each text fits its box, says what the app has, by the names on its buttons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOKS } from '../src/devices/language/en/index.js';
import { LEVELS } from '../src/levels/index.js';
import { learn } from '../src/devices/language/index.js';

learn(null); // en/index.js turns English on as it is read
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), app = new Map(BOOKS.flatMap(b => Object.entries(b))), shown = new Set([...app.values(), ...(read('src/index.html').includes('>Wi-Fi AI</label>') ? ['Wi-Fi AI'] : []) /* the same in both languages, so in no book */]);
const boxes = f => [...read(f).matchAll(/^\*\*([^*]+)\*\*（(\d+) (字元|位元組)內）\n\n```text\n([\s\S]*?)\n```/gm)].map(([, name, limit, unit, text]) => ({ name, limit: Number(limit), long: unit === '位元組' ? Buffer.byteLength(text) : [...text].length, text }));
const HAN = /[\u3400-\u9fff]/, ios = boxes('docs/STORE_IOS.md'), android = boxes('docs/STORE_ANDROID.md');

test('issue 2851: every text for the stores fits its box, in Chinese and in English', () => {
  assert.deepEqual(ios.map(b => b.name), ['副標', '宣傳文字', '關鍵字', '說明', '副標', '宣傳文字', '關鍵字', '說明', '備註']); assert.deepEqual(android.map(b => b.name), ['簡短說明', '完整說明', '簡短說明', '完整說明', '版本說明，每種語言']);
  for (const b of [...ios, ...android.slice(0, 4)] /* the release notes hold both languages in one box, 500 for each: measured apart below */) assert.ok(b.long <= b.limit, `${b.name}: ${b.long} of ${b.limit}: ${b.text.slice(0, 40)}`);
  for (const b of [...ios.slice(4), ...android.slice(2, 4)]) assert.ok(!HAN.test(b.text.replaceAll('中文', '')), `Chinese in the English: ${b.text.match(HAN)}`);
  assert.equal([...android[4].text.matchAll(/<(zh-TW|en-US)>\n[\s\S]*?\n<\/\1>/g)].length, 2);
  for (const [, half] of android[4].text.matchAll(/<(?:zh-TW|en-US)>\n([\s\S]*?)\n<\//g)) assert.ok([...half].length <= 500);
});

test('issue 2851: the stores name the buttons as the app does, and count its levels right', () => {
  const said = ['“pause”', '“slow down”', '“next pose”'];
  for (const { text } of [ios[7], ios[8], android[3], android[4]]) for (const [quoted, words] of text.matchAll(/[“"]([^“”"]+)[”"]/g)) if (!said.includes(quoted) && !['AI', '中文 / English'].includes(words)) assert.ok(shown.has(words) || words === 'Let an AI operate the app', `no such button: ${words}`);
  for (const f of ['privacy.html', 'privacy-web.html', 'support.html']) for (const [, words] of read(f).split('<div class="en">')[1].matchAll(/“([A-Z][^”]+)”/g)) assert.ok(shown.has(words) || ['Let an AI operate the app', 'Let an AI in the cloud operate the app', 'MCP', 'AI', 'An outside AI is looking at the camera'].includes(words), `${f}: no such button: ${words}`);
  assert.equal(app.get('回報這句'), 'Report this answer'); assert.equal(LEVELS.length, 15); assert.equal(LEVELS.filter(l => l.show).length, 11); assert.match(ios[1].text, /十五關，其中十一關有表演/); assert.match(ios[5].text, /Eleven of the 15 levels have a show/);
});

test('issue 2851: the Microsoft Store texts (docs/STORE.md) fit their boxes, name real buttons, and give one version for every store', () => {
  const doc = read('docs/STORE.md'), win = boxes('docs/STORE.md'), english = win.slice(2);
  assert.deepEqual(win.map(b => b.name), ['Windows 簡短描述', 'Windows 描述', 'Windows Short description', 'Windows Description', 'Windows runFullTrust 的理由', 'Windows 給認證人員的備註']);
  for (const b of win) assert.ok(b.long <= b.limit, `${b.name}: ${b.long} of ${b.limit}`);
  for (const b of english) assert.ok(!HAN.test(b.text.replaceAll('中文', '')), `${b.name}: Chinese in the English`);
  for (const b of english) for (const [quoted, words] of b.text.matchAll(/[“"]([^“”"]+)[”"]/g)) if (!['“pause”', '“slow down”', '“next pose”'].includes(quoted)) assert.ok(shown.has(words) || words === 'Let an AI operate the app', `no such button: ${words}`);
  for (const [, terms] of doc.matchAll(/（最多 7 個）\n\n```text\n([\s\S]*?)\n```/g)) assert.ok(terms.split('\n').length <= 7);
  const version = doc.match(/\*\*送審版：([\d.]+)\*\*/)[1];
  for (const f of ['docs/STORE_IOS.md', 'docs/STORE_ANDROID.md']) assert.ok(read(f).includes(`**送審版：${version}**`), f);
});
