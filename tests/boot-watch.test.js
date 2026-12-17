import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Issue 839: a page opened in the minute a release went out: one code file was missing, and 重新載入 lay under other buttons.
const code = (await readFile('src/index.html', 'utf8')).match(/<script id="boot-watch">([\s\S]*?)<\/script>/)[1];
function page({ restarted = null } = {}) {
  const els = {}, el = id => (els[id] ||= { hidden: false, textContent: '' }), store = restarted ? { 'yoga2.restarts': JSON.stringify({ at: restarted }) } : {}, timers = [], classes = new Set();
  let onerror, reloads = 0;
  const window = { addEventListener: (type, f) => { onerror = f; }, setTimeout: (f, ms) => timers.push({ f, ms }) };
  new Function('window', 'document', 'sessionStorage', 'location', 'setTimeout', code)(window, { getElementById: el, querySelector: el, documentElement: { classList: { add: c => classes.add(c) } } },
    { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, { reload: () => reloads++ }, window.setTimeout);
  return { window, els, classes, run: ms => timers.filter(t => t.ms === ms).forEach(t => t.f()), missing: () => onerror({ target: { tagName: 'SCRIPT', src: 'https://x/app.js?v=1' } }), get reloads() { return reloads; } };
}
test('issue 839: a code file that is not there yet: the page starts again by itself, once', () => {
  const p = page(); p.missing(); p.missing(); assert.equal(p.els.retry.hidden, true); p.run(20000); assert.equal(p.els['loading-title'].textContent, '正在重新載入'); p.run(4000); assert.equal(p.reloads, 1);
  const again = page({ restarted: Date.now() - 5000 }); again.missing(); again.run(4000);
  assert.equal(again.reloads, 0, 'not in a circle'); assert.equal(again.els.retry.hidden, false); assert.ok(again.classes.has('not-started')); again.els.retry.onclick(); assert.equal(again.reloads, 1);
});
test('a slow network is told after 20 s, not started again; an app that is up is left alone', () => {
  const slow = page(); slow.run(20000); assert.equal(slow.reloads, 0); assert.equal(slow.els['loading-title'].textContent, '練習空間未能啟動');
  const up = page(); up.window.yogaAppStarted = true; up.missing(); up.run(20000); assert.equal(up.classes.size, 0); assert.equal(up.reloads, 0);
});
test('the whole page is the message\'s, so nothing lies on its button', async () => {
  const css = await readFile('src/style.css', 'utf8'); assert.match(css, /\.not-started body \*\{visibility:hidden\}/); assert.match(css, /\.not-started #loading\{[^}]*position:fixed;inset:0/);
});
