// The page's sentences in English, put together from their pieces (docs/VOICE.md 「英文」): a bold word, a link or a word for the app or the web
// only cuts a sentence up, and the space belongs to one side of each cut (#3054: 「App ’s information」 in the consent before 「讓 AI 操作」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const V = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, at = f => import(`../src/${f}?v=${V}`); // the very modules the app has
const L = await at('devices/language/index.js'), { BOOKS } = await at('devices/language/en/index.js');
const INLINE = /^<\/?(?:b|i|em|strong|span|a|code|small)\b/, plain = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Each line of the consent as it reads in the app (hides: the class the style sheet hides there) or on the web. */
function consent(hides) {
  const page = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8').match(/<dialog id="ai-consent".*?<\/dialog>/s)[0].replace(new RegExp(`<span class="${hides}">.*?</span>`, 'g'), '');
  let all = ''; for (const piece of page.match(/<[^>]+>|[^<]+/g)) all += piece[0] !== '<' ? L.tr(plain(piece)) : INLINE.test(piece) ? '' : '\n';
  return all.split('\n').map(line => line.trim()).filter(Boolean);
}

test('issue 3054: the consent before an outside AI reads as whole English sentences, in the app and on the web', t => {
  L.learn(...BOOKS); t.after(() => L.learn(null));
  for (const [hides, it, this_] of [['of-web', 'app', 'the app'], ['of-app', 'page', 'this page']]) {
    const lines = consent(hides), said = lines.join('\n');
    for (const words of [`Once on, the ${it}’s information, all of it, goes to the outside AI`, `The ${it}’s settings, the 3D picture, and any coach`, `The AI can also operate ${this_}, replace a coach`, `turn on or off the ${it}’s own AI. Turning this on`]) assert.ok(said.includes(words), `${words}\n${said}`);
    for (const line of lines) { assert.doesNotMatch(line, / [’,.;:!?)”]/, line); assert.doesNotMatch(line, /[a-z][.!?,;:][A-Z]/, line); assert.doesNotMatch(line, /[\u3400-\u9fff]/, line); }
  }
});
