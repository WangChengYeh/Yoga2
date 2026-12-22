import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCodeFiles } from '../src/devices/code/index.js';

// Logic round 1: with the site's storage blocked, the first look at localStorage throws and nothing started, at every visit.
const html = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const script = (text, id) => text.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))?.[1];
const blocked = () => { const w = {}; for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(w, k, { configurable: true, get() { throw new Error('SecurityError'); } }); return w; };

test('issue 1853: blocked storage: the page gets its own, in memory; a storage that works is left alone', () => {
  for (const file of ['src/index.html', 'index.html']) {
    const text = html(file), code = script(text, 'own-storage'); assert.ok(code, `${file} has it`);
    assert.ok(text.indexOf('id="own-storage"') < text.search(/<script type="(?:module|importmap)"/), 'before anything that reads it');
    const w = blocked(); new Function('window', code)(w);
    for (const s of [w.localStorage, w.sessionStorage]) {
      assert.equal(s.getItem('a'), null); s.setItem('a', 1); assert.equal(s.getItem('a'), '1'); assert.equal(s.length, 1); assert.equal(s.key(0), 'a'); assert.equal(s.getItem('toString'), null);
      s.removeItem('a'); assert.equal(s.getItem('a'), null); assert.equal(s.lasts, false);
    }
    const works = { localStorage: { real: 1 }, sessionStorage: { real: 2 } }; new Function('window', code)(works); assert.deepEqual(works, { localStorage: { real: 1 }, sessionStorage: { real: 2 } });
    const none = { localStorage: null }; new Function('window', code)(none); assert.equal(none.localStorage.getItem('x'), null, 'a WebView without it');
  }
});
test('issue 1853: a storage that a reload forgets never lets the page start itself again: it would go round for ever', () => {
  const w = blocked(); new Function('window', script(html('src/index.html'), 'own-storage'))(w);
  assert.equal(createCodeFiles({ storage: w.sessionStorage }).mayRestart, false);
  assert.equal(createCodeFiles({ storage: { getItem: () => null } }).mayRestart, true);
  const timers = [], els = {}, el = id => (els[id] ||= { textContent: '' }); let reloads = 0, onerror;
  const later = (f, ms) => timers.push({ f, ms }), page = { setTimeout: later, addEventListener: (t, f) => { onerror = f; } };
  new Function('window', 'document', 'sessionStorage', 'location', 'setTimeout', script(html('src/index.html'), 'boot-watch'))(page, { getElementById: el, querySelector: el, documentElement: { classList: { add() {} } } }, w.sessionStorage, { reload: () => reloads++ }, later);
  onerror({ target: { tagName: 'SCRIPT', src: 'https://x/app.js?v=1' } }); timers.filter(t => t.ms === 4000).forEach(t => t.f());
  assert.equal(reloads, 0); assert.equal(els.retry.hidden, false, 'the button is there instead');
});
