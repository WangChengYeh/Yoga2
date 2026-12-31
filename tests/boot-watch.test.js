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
    { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, { origin: 'https://x', reload: () => reloads++ }, window.setTimeout);
  return { window, els, classes, run: ms => timers.filter(t => t.ms === ms).forEach(t => t.f()), missing: () => onerror({ target: { tagName: 'SCRIPT', src: 'https://x/app.js?v=1' } }), again: async () => { for (let i = 0; i < 8; i++) await null; timers.filter(t => t.ms <= 4000).forEach(t => t.f()); }, unfit: message => onerror({ target: window, message }), get reloads() { return reloads; } };
}
test('issue 839: a code file that is not there yet: the page starts again by itself, once', async () => {
  const p = page(); p.missing(); p.missing(); assert.equal(p.els.retry.hidden, true); p.run(20000); assert.equal(p.els['loading-title'].textContent, '正在重新載入'); await p.again(); assert.equal(p.reloads, 1);
  const again = page({ restarted: Date.now() - 5000 }); again.missing(); await again.again();
  assert.equal(again.reloads, 0, 'not in a circle'); assert.equal(again.els.retry.hidden, false); assert.ok(again.classes.has('not-started')); again.els.retry.onclick(); await again.again(); assert.equal(again.reloads, 1);
});
test('a slow network is told after 20 s, not started again; an app that is up is left alone', () => {
  const slow = page(); slow.run(20000); assert.equal(slow.reloads, 0); assert.equal(slow.els['loading-title'].textContent, '小鎮未能啟動');
  const up = page(); up.window.yogaAppStarted = true; up.missing(); up.run(20000); assert.equal(up.classes.size, 0); assert.equal(up.reloads, 0);
});
test('issue 2150: files that still come are no failure: on a slow network it says that it is downloading, and fails only after 45 s without one', t => {
  let now = 1e6, came; t.mock.method(Date, 'now', () => now); const before = globalThis.PerformanceObserver;
  globalThis.PerformanceObserver = class { constructor(f) { came = f; } observe(o) { assert.deepEqual(o, { type: 'resource', buffered: true }); } }; t.after(() => { globalThis.PerformanceObserver = before; });
  const els = {}, el = id => (els[id] ||= { hidden: id === 'retry', textContent: '' }), timers = [], window = { addEventListener() {}, setTimeout: (f, ms) => timers.push({ f, at: now + ms }) };
  new Function('window', 'document', 'sessionStorage', 'location', 'setTimeout', code)(window, { getElementById: el, querySelector: el, documentElement: { classList: { add() {} } } }, { getItem: () => null, setItem() {} }, {}, window.setTimeout);
  el('retry'); const start = now, until = s => { for (; now < start + s * 1000; now += 500) { if (now < start + 41000) came?.(); for (const w of timers.splice(0)) (w.at <= now ? w.f() : timers.push(w)); } };
  until(40); assert.equal(els.retry.hidden, true, '重新載入 over a download that goes on'); assert.match(els['loading-detail'].textContent, /還在下載/); assert.notEqual(els['loading-title']?.textContent, '小鎮未能啟動');
  until(84); assert.equal(els.retry.hidden, true); until(91); assert.equal(els['loading-title'].textContent, '小鎮未能啟動', 'nothing came for 45 s'); assert.equal(els.retry.hidden, false);
});
test('the whole page is the message\'s, so nothing lies on its button', async () => {
  const css = await readFile('src/style.css', 'utf8'); assert.match(css, /\.not-started body \*\{visibility:hidden\}/); assert.match(css, /\.not-started #loading\{[^}]*position:fixed;inset:0/);
});

// The card over the stage (devices/display/loading-screen.js) with the page's own elements.
const { createLoadingScreen, STARTING } = await import('../src/devices/display/loading-screen.js');
function card({ late = false } = {}) {
  const make = (textContent = '') => ({ textContent, hidden: false, addEventListener() {} });
  const els = { loading: make(), 'loading-title': make(late ? '小鎮未能啟動' : STARTING.title), 'loading-detail': make(late ? '請確認網路連線，再按「重新載入」。' : STARTING.detail), retry: { ...make(), hidden: !late }, '.spinner': { ...make(), hidden: late } }, classes = new Set(late ? ['not-started'] : []);
  const document = { getElementById: id => els[id], querySelector: q => els[q], documentElement: { classList: { contains: c => classes.has(c), remove: c => classes.delete(c) } } };
  return { screen: createLoadingScreen({ document, reload() {} }), says: () => [els.loading.hidden ? 'gone' : els['loading-title'].textContent, els['loading-detail'].textContent, els['.spinner'].hidden ? 'still' : 'turning', els.retry.hidden ? '' : 'reload'].join('|') };
}
test('issue 839: the code came after 20 s: the card says the town is getting ready again, not that it did not start', async () => {
  const c = card({ late: true }); assert.equal(c.says(), `${STARTING.title}|${STARTING.detail}|turning|`);
  c.screen.detail('正在載入 Luna：3.0 / 14.0 MB（21%）'); assert.equal(c.says(), `${STARTING.title}|正在載入 Luna：3.0 / 14.0 MB（21%）|turning|`);
  const html = await readFile('src/index.html', 'utf8'); assert.ok(html.includes(`<strong id="loading-title">${STARTING.title}</strong><p id="loading-detail">${STARTING.detail}</p>`), 'the same words as the page itself');
});
test('issue 372: the 3D lost and given back in the first load: the card is as it was, with how far the download is by now', () => {
  const c = card(); c.screen.detail('3 MB'); c.screen.away('3D 畫面正在恢復', '馬上'); assert.equal(c.says(), '3D 畫面正在恢復|馬上|turning|');
  c.screen.detail('9 MB'); assert.match(c.says(), /\|馬上\|/); c.screen.back(); assert.equal(c.says(), `${STARTING.title}|9 MB|turning|`);
  c.screen.away('3D 畫面正在恢復', '馬上'); c.screen.hide(); assert.match(c.says(), /^3D/, 'ready, but there is no 3D to show yet'); c.screen.back(); assert.match(c.says(), /^gone/);
  c.screen.away('3D 畫面正在恢復', '馬上'); c.screen.back(); assert.match(c.says(), /^gone/, 'later, over nothing');
  c.screen.away('3D 畫面正在恢復', '馬上'); c.screen.failed('下載失敗', '請重新載入'); c.screen.back(); assert.equal(c.says(), '下載失敗|請重新載入|still|reload');
  c.screen.away('3D 畫面正在恢復', '馬上'); assert.equal(c.says(), '3D 畫面正在恢復|馬上|turning|'); c.screen.back(); assert.equal(c.says(), '下載失敗|請重新載入|still|reload', 'what had failed still has its button');
});

test('issue 2398: an old file beside a new one, just after a change went out: every code file is asked for anew, then the page starts again, once', async t => {
  let came; const asked = [], had = { fetch: globalThis.fetch, seen: globalThis.PerformanceObserver }; t.after(() => { globalThis.fetch = had.fetch; globalThis.PerformanceObserver = had.seen; });
  globalThis.PerformanceObserver = class { constructor(f) { came = f; } observe() {} }; globalThis.fetch = async (url, how) => { asked.push([url, how.cache]); if (/b\.js/.test(url)) throw new Error('gone'); return { arrayBuffer: async () => {} }; };
  for (const message of ["Uncaught SyntaxError: The requested module './a.js' does not provide an export named 'x'", "SyntaxError: Importing binding name 'x' is not found.", 'SyntaxError: The requested module doesn\'t provide an export named: x']) {
    asked.length = 0; const p = page(); came({ getEntries: () => ['https://x/a.js?v=1', 'https://x/b.js', 'https://x/a.png', 'https://other/c.js'].map(name => ({ name })) }); p.unfit(message);
    assert.equal(p.els['loading-title'].textContent, '正在重新載入', message); assert.deepEqual(asked, [['https://x/a.js?v=1', 'no-cache'], ['https://x/b.js', 'no-cache']], 'this page\'s code, past what the browser has kept'); assert.equal(p.reloads, 0); await p.again(); assert.ok(p.reloads >= 1);
    const twice = page({ restarted: Date.now() - 5000 }); twice.unfit(message); await twice.again(); assert.equal(twice.reloads, 0, 'not in a circle'); assert.equal(twice.els.retry.hidden, false);
  }
  const other = page(); other.unfit('ResizeObserver loop completed'); await other.again(); assert.equal(other.reloads, 0); const up = page(); up.window.yogaAppStarted = true; up.unfit('does not provide an export named x'); assert.equal(up.classes.size, 0);
});
