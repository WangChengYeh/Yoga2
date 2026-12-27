// 裝置層・語言 (docs/MODULES.md 「語言」): the app is written in Chinese; in English every word is changed where it leaves the app, and nowhere else.
//   the page       a watcher on the page changes each text as it is written, before it is painted (watchPage)
//   the voice      devices/sound-out/speaker.js says tr(text)
//   a canvas       words drawn on a sign or a board of the 3D town (drawInEnglish)
// Chinese is untouched: nothing is loaded, nothing watches, tr() gives back what it was given. The English is in en/*.js (en/index.js, asked for by
// src/index.html before app.js, and only in English); tests/english.test.js finds the Chinese that has none. Which one is on is settled by the page's
// first script (src/index.html, id="language"), so that the words before the app starts are right as well.
export const KEY = 'yoga2.language';
const HAN = /[\u3001-\u303f\u30fb\u3400-\u9fff\uff01-\uff5e]/, WORDS = /[\u3400-\u9fff]/;
/** Any Chinese in it? */
export const isChinese = text => WORDS.test(text);

let exact = null, patterns = [], cache = new Map();
const missing = new Set(); // what was shown or said and had no English: for the checks (scripts/english-check.mjs, window.yoga2Untranslated)
export const untranslated = () => [...missing];
/** True while the app speaks English. */
export const english = () => Boolean(exact);

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The words of the app, { Chinese: English }. {0}, {1}… stand for what the program puts there: 「{0} 秒」 → '{0} s'; {0:minute|minutes} by the number in {0};
    '_' at the start: in the middle of a sentence, no capital. null: Chinese again (the tests). */
export function learn(...books) {
  cache = new Map(); missing.clear();
  if (books[0] === null) { exact = null; patterns = []; return; }
  exact = new Map(); patterns = [];
  for (const book of books) for (const [zh, en] of Object.entries(book)) {
    exact.set(zh, en); if (zh !== zh.trim() && !exact.has(zh.trim())) exact.set(zh.trim(), en.trim()); if (!/\{\d\}/.test(zh)) continue;
    const parts = zh.split(/\{(\d+)\}/), order = parts.filter((_, i) => i % 2).map(Number), fixed = parts.filter((_, i) => !(i % 2)).join('');
    if (WORDS.test(fixed)) patterns.push({ test: new RegExp(`^${parts.map((p, i) => (i % 2 ? '([\\s\\S]*?)' : escape(p))).join('')}$`), order, en, weight: fixed.length, first: [...fixed].find(c => WORDS.test(c)) });
  }
  patterns.sort((a, b) => b.weight - a.weight);
}

const MARKS = { '，': ', ', '、': ', ', '；': '; ', '：': ': ', '。': '. ', '！': '! ', '？': '? ', '（': ' (', '）': ') ', '「': ' “', '」': '” ', '『': ' ‘', '』': '’ ', '～': '–', '／': ' / ', '・': ' · ', '｜': ' | ', '　': ' ' };
const tidy = s => s.replace(/[\uff01-\uff5e\u3000-\u303f・]/g, c => MARKS[c] ?? (c >= '！' && c <= '～' ? String.fromCharCode(c.charCodeAt(0) - 0xfee0) : c))
  .replace(/ {2,}/g, ' ').replace(/ +([,.;:!?)”’])/g, '$1').replace(/([(“‘]) +/g, '$1').replace(/([,.;:!?])(?:[,;:] ?)+(?= |$)/g, '$1');
const left = s => (s.match(/[\u3400-\u9fff]/g) || []).length;
const fill = (en, said) => en.replace(/\{(\d+)(?::([^|}]*)\|([^}]*))?\}/g, (_, i, one, more) => (one === undefined ? said[i] ?? '' : Number(said[i]) === 1 ? one : more));

function inner(text, depth) {
  if (!HAN.test(text)) return text;
  if (exact.has(text)) return exact.get(text);
  const [, before, body, after] = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (exact.has(body)) return before + exact.get(body) + after;
  let best = null; const better = s => { if (best === null || left(s) < left(best)) best = s; return left(s) === 0; };
  if (depth < 5) {
    for (const p of patterns) {
      if (!body.includes(p.first)) continue; const m = p.test.exec(body); if (!m || p.weight < 3 && m.slice(1).some(x => /[，、。；：（　]/.test(x)) /* 「左右{0}」 is a word, not a list */) continue;
      const said = {}; p.order.forEach((n, i) => { said[n] = inner(m[i + 1], depth + 1).replace(/^_/, ''); });
      if (better(fill(p.en, said))) return before + best + after;
    }
    if (exact.has(`${body}。`)) return before + exact.get(`${body}。`).replace(/\.$/, '') + after;
    // Sentences, each with its mark, then the parts of one between its commas: each on its own.
    const whole = body.match(/[^。！？；\n]*[。！？；\n]+|[^。！？；\n]+$/g) || [];
    if (whole.length > 1 || /[。！？；\n]$/.test(body)) {
      if (better(whole.map(p => { if (exact.has(p) && whole.length > 1) return `${exact.get(p)} `; const [, words, mark] = p.match(/^([\s\S]*?)([。！？；\n]*)$/); return words === body ? words : inner(words, depth + 1).replace(/^_/, '') + mark; }).join('').trimEnd())) return before + best + after;
    }
    const numbered = body.match(/^(\d+ +)([\s\S]+)$/); if (numbered) return before + numbered[1] + inner(numbered[2], depth + 1) + after;
    for (const at of [/^([^：]+)(：)([\s\S]*)$/, /( *[·・｜／　]+ *)/, /([，、]+)/, /([（）「」『』 ]+)/]) {
      const parts = body.split(at); if (parts.filter(Boolean).length < 2) continue;
      if (better(parts.map(p => (HAN.test(p) && WORDS.test(p) ? inner(p, depth + 1).replace(/^_/, '') : p)).join(''))) break;
    }
  }
  return before + (best ?? body) + after;
}

/** The English of a text of the app; in Chinese, and for a text that has no English, the text itself. */
export function tr(text) {
  if (!exact || typeof text !== 'string' || !HAN.test(text)) return text;
  const had = cache.get(text); if (had !== undefined) return had;
  let said = inner(text, 0);
  if (WORDS.test(said)) { if (missing.size < 500) missing.add(text); if (cache.size > 3000) cache.clear(); cache.set(text, said = said.replace(/^_/, '')); return said; } // a person's own words in it, or no English yet
  if (said.startsWith('_')) said = tidy(said.slice(1));
  else said = tidy(said).replace(/^(\s*[“‘(]?)([a-z])/, (_, a, b) => a + b.toUpperCase()).replace(/([.!?]”? +|\n)([a-z])/g, (_, a, b) => a + b.toUpperCase());
  if (cache.size > 3000) cache.clear(); cache.set(text, said); return said;
}

// ——— The page ———
const sources = new WeakMap(), ATTRIBUTES = ['aria-label', 'title', 'placeholder', 'alt'];
/** What the app wrote there, before it was changed to English: for code that reads a text back. */
export function sourceText(node) {
  if (!node) return ''; if (!exact) return node.textContent;
  if (node.nodeType === 3) { const kept = sources.get(node); return kept && kept.shown === node.data ? kept.text : node.data; }
  let all = ''; for (const c of node.childNodes || []) all += c.nodeType === 3 || c.nodeType === 1 ? sourceText(c) : ''; return node.childNodes ? all : node.textContent;
}
const own = node => { const e = node.nodeType === 1 ? node : node.parentElement; return Boolean(e?.closest?.('[translate="no"], script, style, textarea, pre')); };
function change(node) {
  if (node.nodeType === 3) {
    const text = node.data; if (!HAN.test(text) || sources.get(node)?.shown === text || own(node)) return;
    const shown = tr(text); if (shown === text) return; sources.set(node, { text, shown }); node.data = shown; return;
  }
  if (node.nodeType !== 1 || own(node)) return;
  for (const name of ATTRIBUTES) { const text = node.getAttribute(name); if (text && HAN.test(text)) { const said = tr(text); if (said !== text) node.setAttribute(name, said); } }
  for (const child of [...node.childNodes]) change(child);
}
/** From now on every text of the page is in English. */
export function watchPage(document) {
  if (!exact || !document?.body) return null;
  change(document.body); document.title = tr(document.title);
  const watcher = new document.defaultView.MutationObserver(changes => {
    for (const c of changes) { if (c.type === 'childList') c.addedNodes.forEach(change); else if (c.type === 'characterData') change(c.target); else { const text = c.target.getAttribute(c.attributeName); if (text && HAN.test(text) && !own(c.target)) { const said = tr(text); if (said !== text) c.target.setAttribute(c.attributeName, said); } } }
  });
  watcher.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES }); return watcher;
}

// ——— The signs ———
/** Words drawn on a picture (the signs and boards of the 3D town, a photo's line): in English from now on. A word drawn letter by letter, as the shop signs of
    the night market are, stays as it is: it is scenery. */
export function drawInEnglish(win = globalThis.window) {
  const pen = win?.CanvasRenderingContext2D?.prototype; if (!exact || !pen || pen.yoga2English) return; pen.yoga2English = true;
  for (const name of ['fillText', 'strokeText', 'measureText']) { const draw = pen[name]; pen[name] = function (text, ...rest) { return draw.call(this, [...String(text)].length > 1 ? tr(String(text)) : text, ...rest); }; }
}

// ——— The choice ———
/** 'zh' or 'en': the page starts again in it (every word, the voice and the signs in the 3D town at once). */
export function choose(language, win = globalThis.window) {
  try { win.localStorage.setItem(KEY, language); } catch { /* a browser that keeps nothing: this visit only */ }
  const url = new win.URL(win.location.href); url.searchParams.set('lang', language); win.location.replace(url.href);
}
