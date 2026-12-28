// The web page's two ways for an outside AI (docs/REMOTE.md 「網頁版」, issue 2784): WebMCP, or through the relay in the cloud (issue 2898).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupRemote } from '../src/flow/remote.js';
import { setupAIButton } from '../src/devices/platform/ai-button.js';
import { AGREED } from '../src/devices/platform/ai-consent.js';
import { createWebLine, relayOf } from '../src/devices/net/web-line.js';
import { registerAll, startTrial, webMcpOf } from '../src/devices/platform/web-mcp.js';
import { WEB_MCP_TOKEN } from '../src/devices/platform/web-mcp-token.js';

const KEY1 = `${'a'.repeat(22)}.${'b'.repeat(43)}`, settle = () => new Promise(r => setTimeout(r, 5));
const memory = (kept = new Map()) => ({ kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) });
/** A browser with WebMCP as Chrome has it. */
const chrome = ({ refuses = '' } = {}) => { const tools = new Map(); return { tools, async registerTool(tool, { signal } = {}) { if (tool.name === refuses) throw new Error('no'); if (tools.has(tool.name)) throw new Error('twice'); tools.set(tool.name, tool); signal?.addEventListener('abort', () => tools.delete(tool.name)); } }; };

/** The web page with flow/remote.js in it, a relay that is there or not (`web`), and sockets the test holds. */
function page({ modelContext = chrome(), web = true, visit = memory(), keys = memory(), shutSoon = true, more = {} } = {}) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: keys });
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { hidden: true, textContent: '', dataset: {}, on: {}, setAttribute() {}, removeAttribute() {}, getAttribute() {}, closest: () => null, addEventListener(t, f) { this.on[t] = f; } }); return nodes.get(id); };
  const sockets = [], asked = [], events = [], back = {};
  class Socket { constructor(url) { this.url = url; this.readyState = 1; this.sent = []; sockets.push(this); } send(text) { this.sent.push(JSON.parse(text)); } close() { this.readyState = 3; this.closed = true; } says(value) { this.onmessage({ data: JSON.stringify(value) }); } }
  const window = { location: { origin: 'http://localhost:8080', hostname: 'localhost', search: '?relay=127.0.0.1:8791', href: 'http://localhost:8080/' }, navigator: { userAgent: 'Chrome' }, localStorage: keys, sessionStorage: visit, WebSocket: Socket, addEventListener() {}, setInterval() {}, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, clearTimeout, ...more };
  const classes = new Set(), document = { hidden: false, defaultView: window, modelContext, createElement: () => ({}), head: { append() {} }, body: { classList: { toggle: (c, on) => classes[on ? 'add' : 'delete'](c) } }, getElementById: node, addEventListener(t, f) { back[t] = f; } }; window.document = document;
  const was = globalThis.fetch; globalThis.fetch = async (url, o = {}) => { asked.push(url); return { status: web ? 200 : 403, json: async () => (web ? { key: KEY1, url: 'http://127.0.0.1:8791/mcp' } : { error: 'closed' }), o }; };
  const media = { open: true, shut: false, shutOut() { events.push('shut'); if (shutSoon) this.shut = true; }, letGo() { events.push('let go'); }, wish: null };
  const remote = setupRemote({ document, window, web: true, version: '1', state: { ready: true, time: 0 }, dispatch() {}, lessonPanel: {}, menu: { open: false, close() {} }, levels: () => null, playMode: () => null, voice: () => ({ startAI() {}, stopAI() {}, notice() {} }), draw: () => null, media: () => media });
  const turn = async (id, on = true) => { const done = node(on ? id : 'ai-mode-local').on.change(); await settle(); return done; };
  return { node, window, document, remote, sockets, asked, events, media, classes, visit, keys, turn, tools: modelContext?.tools, consent: async yes => { node(yes ? 'ai-consent-yes' : 'ai-consent-no').onclick(); await settle(); await settle(); }, hide(h) { document.hidden = h; back.visibilitychange(); }, end() { globalThis.fetch = was; } };
}

test('issue 2784: both are off at first and nothing goes out: no command in the browser, no word to the host, no way in from outside the page', async t => {
  const p = page(); t.after(p.end); await settle(); assert.deepEqual([p.remote.control.on, p.remote.cloud.on, p.tools.size, p.asked.length, p.sockets.length], [false, false, 0, 0, 0]); assert.equal(p.window.__yoga2Remote, undefined); assert.ok(p.classes.has('on-web'));
  const turning = p.turn('cloud-toggle'); await settle(); await p.consent(false); assert.deepEqual([p.asked, p.sockets.length], [[], 0], 'the relay hears nothing before the yes'); await turning; assert.equal(p.node('ai-mode-local').checked, true);
});
test('issue 2784: WebMCP: the consent of that way, the camera and the microphone shut, then the same commands as over MCP; off, they are gone', async t => {
  const p = page(); t.after(p.end); await settle(); const turning = p.turn('webmcp-toggle'); await settle(); assert.equal(p.node('ai-consent').dataset.way, 'webmcp'); assert.equal(p.tools.size, 0, 'not before the yes'); await p.consent(true); await turning;
  assert.equal(p.events.at(-1), 'shut'); assert.deepEqual([...p.tools.keys()], p.remote.commands.list().map(x => x.name)); const state = p.tools.get('get_state'); assert.equal(state.annotations.readOnlyHint, true); assert.equal(p.tools.get('play').annotations.readOnlyHint, false); assert.equal(p.tools.get('get_talk').annotations.untrustedContentHint, true);
  const said = await state.execute({}); assert.equal(said.isError, false); const now = JSON.parse(said.content[0].text); assert.equal(now.app, 'Yoga 3D City'); assert.deepEqual([now.window_hidden, now.call_elsewhere], [false, false]); assert.equal((await p.tools.get('camera_picture').execute()).isError, true);
  await p.turn('webmcp-toggle', false); assert.equal(p.tools.size, 0); assert.equal(p.remote.control.on, false); await assert.rejects(state.execute({}), /關掉/, 'one held from before does nothing');
});
test('issue 2784: 「取消」 opens nothing, and a camera that cannot be shut keeps it off', async t => {
  let p = page(); t.after(p.end); await settle(); let turning = p.turn('webmcp-toggle'); await settle(); await p.consent(false); await turning; assert.deepEqual([p.tools.size, p.remote.control.on, p.events.includes('shut')], [0, false, false]);
  p = page({ shutSoon: false }); p.window.setTimeout = f => { queueMicrotask(f); }; await settle(); turning = p.turn('webmcp-toggle'); await settle(); await p.consent(true); await turning; assert.equal(p.tools.size, 0); assert.match(p.node('webmcp-status').textContent, /關不掉/);
});
test('issue 2784: one way at a time: the one before is shut, the camera and the microphone too, once the other is agreed to; who says no keeps the one before', async t => {
  const p = page(); t.after(p.end); await settle(); let turning = p.turn('webmcp-toggle'); await settle(); await p.consent(true); await turning; assert.ok(p.tools.size > 50); p.events.length = 0;
  turning = p.turn('cloud-toggle'); await settle(); assert.deepEqual([p.remote.control.on, p.remote.cloud.on, p.node('ai-consent').dataset.way], [true, false, 'relay']); await p.consent(false); await turning; assert.deepEqual([p.remote.control.on, p.remote.cloud.on, p.tools.size > 50, p.events.length], [true, false, true, 0], '取消: as it was'); assert.equal(p.node('webmcp-toggle').checked, true);
  turning = p.turn('cloud-toggle'); await settle(); await p.consent(true); await turning; assert.deepEqual([p.remote.cloud.on, p.remote.control.on, p.tools.size], [true, false, 0]); assert.ok(p.events.includes('shut')); turning = p.turn('webmcp-toggle'); await settle(); await p.consent(true); await turning; assert.deepEqual([p.remote.control.on, p.remote.cloud.on], [true, false]);
});
test('issues 2784, 2898: through the relay: a key of its own after the yes, nothing to type; it is the first thing said and stands in no address; an AI\'s question is answered; off, the line is cut', async t => {
  const p = page(); t.after(p.end); await settle(); const turning = p.turn('cloud-toggle'); await settle(); assert.equal(p.node('ai-consent').dataset.way, 'relay'); await p.consent(true); await turning; await settle(); assert.deepEqual(p.asked, ['http://127.0.0.1:8791/api/remote/enrol']);
  const [line] = p.sockets; assert.equal(line.url, `ws://127.0.0.1:8791/api/remote/web?device=${'a'.repeat(22)}`, 'which device, not its key'); line.onopen(); assert.deepEqual(line.sent, [{ key: KEY1 }]);
  line.says({ state: { url: 'http://127.0.0.1:8791/mcp', ais: ['Claude'] } }); await settle(); assert.match(p.node('cloud-status').textContent, /Claude 登入過/); assert.equal(p.node('cloud-url-copy').disabled, false);
  const ask = (id, more = {}) => line.says({ id, method: 'POST', path: '/mcp', headers: {}, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_state', arguments: {} } }), ...more }); ask('q1'); await settle(); const a = line.sent.at(-1); assert.deepEqual([a.id, a.status], ['q1', 200]); assert.match(a.body, /camera_on\\":false/);
  ask('q2', { path: '/state' }); await settle(); const no = () => JSON.parse(line.sent.at(-1).body); assert.match(no().result.content[0].text, /不收這樣的要求/, 'only MCP, with its reason (#2808)'); assert.equal(no().result.isError, true); ask('q3', { body: 'x'.repeat(65537) }); await settle(); assert.equal(no().error.code, -32000);
  // The same one twice is done once; one that comes too late by the relay's clock is not done, and says so.
  const sent = line.sent.length; ask('q1'); await settle(); assert.equal(line.sent.length, sent, 'done once'); line.says({ state: { now: 1e6, url: 'http://127.0.0.1:8791/mcp', ais: [] } }); ask('q4', { expiresAt: 1e6 - 1 }); await settle(); assert.match(no().result.content[0].text, /到得太晚/); ask('q5', { expiresAt: 1e6 + 6e4 }); await settle(); assert.match(line.sent.at(-1).body, /camera_on/);
  line.says({ key: 'KEY2', state: { url: 'http://127.0.0.1:8791/mcp', ais: [] } }); await settle(); assert.deepEqual(line.sent.at(-1), { do: 'has-key' });
  await p.turn('cloud-toggle', false); assert.equal(line.closed, true); assert.equal(line.onmessage, null); assert.equal(p.sockets.length, 1);
});
test('issue 2784: a relay that takes nobody new, and a browser without WebMCP: both are listed, neither is on, each says why', async t => {
  const p = page({ web: false, modelContext: null }); t.after(p.end); await settle(); for (const id of ['ai-row-webmcp', 'ai-row-cloud']) assert.equal(p.node(id).hidden, false, id); await p.turn('webmcp-toggle'); assert.match(p.node('webmcp-status').textContent, /這個瀏覽器沒有 WebMCP/); assert.equal(p.node('webmcp-toggle').checked, true, 'chosen, and it says why it is not on');
  const turning = p.turn('cloud-toggle'); await settle(); await p.consent(true); await turning; await settle(); assert.equal(p.remote.cloud.on, false); assert.match(p.node('cloud-status').textContent, /現在不收新的連線/); await p.remote.control.open(); assert.equal(p.remote.control.on, false);
  p.window.navigator.userAgent = 'iPhone'; await p.remote.control.look(); assert.match(p.node('webmcp-status').textContent, /iPhone/);
});
test('issue 2784: another course loads the page anew in the same tab: it goes on by itself; a new tab begins with both off', async t => {
  let p = page(); t.after(p.end); await settle(); const turning = p.turn('webmcp-toggle'); await settle(); await p.consent(true); await turning; const { visit, keys } = p; p = page({ visit, keys }); await settle(); assert.equal(p.remote.control.on, true); assert.ok(p.tools.size > 50); assert.equal(p.events.includes('shut'), false, 'what the person agreed to since stays');
  p = page({ keys }); await settle(); assert.deepEqual([p.remote.control.on, p.tools.size], [false, 0]);
});
test('issue 2784: a closed tab opened again, a copied tab, the whole browser restored: both off, and to open them the person agrees again; Back in the same tab goes on, unless it was turned off in between', async t => {
  const came = (type, from) => ({ performance: { getEntriesByType: () => [{ type }] }, navigation: { activation: { from } } });
  for (const [type, from, on] of [['back_forward', null, false], ['back_forward', { url: 'http://localhost:8080/?course=training' }, true], ['reload', { url: 'http://localhost:8080/' }, true], ['navigate', null, true]]) {
    const visit = memory(new Map([['yoga2.web-mcp.on', 'yes']])), p = page({ visit, more: came(type, from) }); t.after(p.end); await settle(); assert.deepEqual([p.remote.control.on, p.tools.size > 50], [on, on], `${type} ${from?.url}`); assert.equal(visit.kept.has('yoga2.web-mcp.on'), on);
    const hosts = memory(new Map([['yoga2.web-line.on', 'yes']])), q = page({ visit: hosts, keys: memory(new Map([['yoga2.web-relay.key', KEY1]])), more: came(type, from) }); t.after(q.end); await settle(); assert.deepEqual([q.remote.cloud.on, q.sockets.length], [on, on ? 1 : 0], `the relay's line, ${type}`); await q.turn('cloud-toggle', false);
  }
  // Kept whole by the browser and shown again, after the switch was turned off on the page in between.
  const visit = memory(new Map([['yoga2.web-mcp.on', 'yes']])), p = page({ visit }); t.after(p.end); await settle(); p.hide(true); p.hide(false); assert.equal(p.remote.control.on, true, 'behind another tab for a moment');
  p.hide(true); visit.kept.clear(); p.hide(false); assert.deepEqual([p.remote.control.on, p.tools.size], [false, 0]);
});

const HERE = { ais: [], url: 'https://h.example/mcp' };
const lineOf = (more = {}) => { const sockets = [], timers = []; class Socket { constructor() { this.readyState = 1; this.sent = []; sockets.push(this); } send(x) { this.sent.push(x === 'ping' ? x : JSON.parse(x)); } close() { this.closed = true; } } const parts = [], front = { away: false, on: part => parts.push(part) }, keys = memory(new Map([['yoga2.web-relay.key', 'K']])), visit = memory(); let ms = 0;
  const line = createWebLine({ win: {}, handle: async () => ({ status: 200, body: '{}' }), agreed: AGREED, host: 'https://h.example', Socket, front, keys: () => keys, visit: () => visit, now: () => ms, setTimer: (f, wait) => { const x = { f, wait }; timers.push(x); return x; }, clearTimer: x => { const i = timers.indexOf(x); if (i >= 0) timers.splice(i, 1); }, ...more }); return { line, sockets, timers, front, keys, visit, tick: n => { ms += n; }, go: what => { front.away = what === 'away'; parts.forEach(x => x[what]()); }, says: v => sockets.at(-1).onmessage({ data: JSON.stringify(v) }) }; };
test('issue 2784: the line: not without the consent\'s mark; broken, called again later and later; in the background hung up; silent too long, given up', async () => {
  const h = lineOf(); await h.line.ask('cloud-on', 'yes'); assert.equal(h.line.on, false); await h.line.ask('cloud-on', AGREED); assert.equal(h.sockets.length, 1); for (const wait of [1, 2, 5, 10, 30, 30]) { h.sockets.at(-1).onclose(); const next = h.timers.find(x => x.wait === wait * 1000); assert.ok(next, `${wait} s`); h.timers.splice(h.timers.indexOf(next), 1); next.f(); }
  h.says({ state: HERE }); const n = h.sockets.length; h.go('away'); assert.equal(h.sockets.at(-1).closed, true); assert.equal(h.timers.length, 0); assert.equal(h.sockets.length, n); h.go('back'); assert.equal(h.sockets.length, n + 1); h.says({ state: HERE }); h.tick(61000); h.timers.find(x => x.wait === 25000).f(); assert.equal(h.sockets.at(-1).closed, true); assert.match((await h.line.ask('cloud-now')).problem, /會自己再試/);
});
test('issue 2784: another tab took over: off here, and it does not fight for the line; the key is no good any more: forgotten and off; the next time a new one', async () => {
  let h = lineOf(); await h.line.ask('cloud-on', AGREED); h.says({ refused: 'moved' }); assert.deepEqual([h.line.on, h.timers.length, h.keys.getItem('yoga2.web-relay.key')], [false, 0, 'K']); assert.match((await h.line.ask('cloud-now')).problem, /另一個分頁/);
  h = lineOf(); await h.line.ask('cloud-on', AGREED); h.says({ refused: 'key' }); const s = await h.line.ask('cloud-now'); assert.deepEqual([s.on, s.paired, h.timers.length, h.keys.getItem('yoga2.web-relay.key')], [false, false, 0, null]); h = lineOf(); await h.line.ask('cloud-on', AGREED); h.says({ state: HERE }); h.says({ key: 'NEW', state: HERE }); assert.equal(h.keys.getItem('yoga2.web-relay.key'), 'NEW');
});
test('issue 2784: which relay: our own page the one address in the program, a page on this computer only one on this computer, any other page none', () => {
  const at = (url) => relayOf(new URL(url)); assert.equal(at('https://wangchengyeh.github.io/Yoga2/?relay=127.0.0.1:1234'), 'https://relay.yoga3dcity.workers.dev'); assert.equal(at('http://localhost:8080/'), ''); assert.equal(at('http://127.0.0.1:8080/?relay=127.0.0.1:8791'), 'http://127.0.0.1:8791'); for (const u of ['http://localhost/?relay=evil.example:80', 'https://someone.github.io/Yoga2/?relay=127.0.0.1:8791', 'http://localhost/?relay=127.0.0.1:80@evil.example']) assert.equal(at(u), '', u);
  assert.ok(readFileSync('ios/Yoga2/CloudLink.swift', 'utf8').includes(at('https://wangchengyeh.github.io/Yoga2/').replace('http', '')), 'the same as the app\'s');
});
test('issue 2898: 「刪掉這個連線」 on the web page: the key stays till the relay says that all is gone; not reached, it says so; off, it calls for this alone; an AI does nothing meanwhile', async () => {
  const h = lineOf(), key = () => h.keys.getItem('yoga2.web-relay.key'), now = () => h.line.ask('cloud-now'); await h.line.ask('cloud-on', AGREED); h.says({ state: HERE }); await h.line.ask('cloud-forget'); assert.deepEqual([h.sockets[0].sent.at(-1), key(), (await now()).leaving], [{ do: 'forget' }, 'K', true]);
  h.says({ id: 'q', method: 'POST', path: '/mcp', body: '{"id":1,"method":"tools/call"}' }); assert.match(h.sockets[0].sent.at(-1).body, /正在刪掉/); h.timers.find(x => x.wait === 10000).f(); let s = await now(); assert.match(s.problem, /還沒刪掉/); assert.deepEqual([s.leaving, s.paired, key()], [false, true, 'K']);
  await h.line.ask('cloud-off'); const n = h.sockets.length; await h.line.ask('cloud-forget'); assert.equal(h.sockets.length, n + 1); h.sockets.at(-1).onopen(); h.says({ state: HERE }); assert.deepEqual(h.sockets.at(-1).sent, [{ key: 'K' }, { do: 'forget' }]); h.says({ refused: 'key', forgotten: true }); s = await now(); assert.deepEqual([s.leaving, s.paired, s.on, s.problem, key()], [false, false, false, '', null]);
});
test('issue 2784: both shapes of WebMCP are known, the newer first; missing or forbidden is no error; one command refused, none is left', async () => {
  const api = chrome(), a = { name: 'a', description: 'A', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } }, b = { name: 'b', description: 'B', inputSchema: { type: 'object' } }; assert.equal(webMcpOf({}), null); assert.equal(webMcpOf({ get toolManager() { throw new Error('SecurityError'); }, document: {} }), null); assert.equal(webMcpOf(undefined), null);
  const newer = webMcpOf({ toolManager: api, document: { modelContext: chrome() } }); assert.equal(newer.api, api); const set = await registerAll({ found: newer, tools: [a, b], call: async (name, input) => ({ name, input }) }); assert.deepEqual(api.tools.get('a').naturalLanguageProperties.annotations.effectHint, 'none'); assert.equal(api.tools.get('b').naturalLanguageProperties.annotations.effectHint, 'modifies'); assert.deepEqual(await api.tools.get('b').execute({ x: 1 }), { name: 'b', input: { x: 1 } }); set.close(); assert.equal(api.tools.size, 0);
  const half = chrome({ refuses: 'b' }); await assert.rejects(registerAll({ found: webMcpOf({ document: { modelContext: half } }), tools: [a, b], call: async () => ({}) })); assert.equal(half.tools.size, 0);
});
test('issue 2784: the trial\'s token is for this site and for WebMCP, and the notes say when it ends', () => {
  const raw = Buffer.from(WEB_MCP_TOKEN, 'base64'), said = JSON.parse(raw.subarray(69, 69 + raw.readUInt32BE(65))), ends = new Date(said.expiry * 1000).toISOString().slice(0, 10);
  assert.equal(raw.length, 69 + raw.readUInt32BE(65)); assert.deepEqual([said.origin, said.feature], ['https://wangchengyeh.github.io:443', 'WebMCP']);
  for (const f of ['src/devices/platform/web-mcp-token.js', 'docs/REMOTE.md']) assert.ok(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes(ends), `${f}: ${ends}`);
});
test('issue 2784: the trial\'s token has one place; with one it is put into the page', () => {
  assert.equal(typeof WEB_MCP_TOKEN, 'string'); const put = [], doc = { createElement: () => ({}), head: { append: m => put.push(m) } }; assert.equal(startTrial(doc, ''), false); assert.equal(put.length, 0); assert.equal(startTrial(doc, 'T'), true); assert.deepEqual(put, [{ httpEquiv: 'origin-trial', content: 'T' }]);
});
test('issue 2784: the icon on the web: no way yet, or one that cannot be used now: the menu, for the person to choose; else the consent of the last one', async () => {
  const button = { dataset: {}, setAttribute() {}, addEventListener(t, f) { this.press = () => f({ isTrusted: true }); } }, way = () => ({ on: false, can: true, offered: true, opens: 0, async look() {}, async open() { this.opens++; this.on = true; }, async turn() { this.on = false; } }), wifi = way(), cloud = way(); let chose = 0; setupAIButton({ document: { getElementById: () => button }, storage: memory(), wifi, cloud, choose: () => { chose++; } });
  await button.press(); assert.deepEqual([chose, wifi.opens, cloud.opens], [1, 0, 0]); cloud.on = true; await button.press(); assert.equal(cloud.on, false); /* shown as on once: remembered */ await button.press(); assert.equal(chose, 2); wifi.on = true; setupAIButton({ document: { getElementById: () => button }, storage: memory(new Map([['yoga2.remote.last-way', 'cloud']])), wifi: Object.assign(wifi, { on: false }), cloud, choose: () => { chose++; } }); await button.press(); assert.equal(cloud.opens, 1); await button.press(); cloud.can = false; await button.press(); assert.equal(chose, 3);
});
test('issue 2784: the consent and the web\'s own policy say for each way who gets what; an app sent to a store has nothing of WebMCP', async () => {
  const html = readFileSync('src/index.html', 'utf8'), webmcp = /class="of-webmcp">(.*?)<\/p>/.exec(html)[1], relay = html.match(/<section id="ai-consent-relay".*?<\/section>/s)[0]; for (const w of ['這個瀏覽器裡的 AI', '那個 AI 的公司', '擴充功能', '不經過我們的主機']) assert.ok(webmcp.includes(w), w); for (const w of ['Cloudflare', '登入碼', '那個 AI 的公司', '不存內容，也不記']) assert.ok(relay.includes(w), w);
  const [zh, en] = readFileSync('privacy-web.html', 'utf8').split('<div class="en">'); for (const w of ['讓外部 AI 操作網頁', 'WebMCP', '<b>雲端 AI，經過雲端中轉站</b>', '<b>雲端 AI，經過個人中轉站</b>', '不是我們提供的', '你的瀏覽器裡存著那個網址和連線的 key', '外部 AI 正在看相機', '90 天沒用就刪掉', '最多 30 天', '例外有兩個']) assert.ok(zh.includes(w), w); for (const w of ['an outside AI works the page', 'WebMCP', '<b>Cloud AI, through the cloud relay</b>', '<b>Cloud AI, through a personal relay</b>', 'not one we provide', 'Your browser keeps that address and the connection key', 'An outside AI is looking at the camera', 'after 90 days without use', '30 more days', 'two exceptions']) assert.ok(en.includes(w), w); assert.doesNotMatch(readFileSync('privacy.html', 'utf8'), /WebMCP/);
  const { storePage } = await import('../scripts/store-page.mjs'), store = storePage(html); assert.doesNotMatch(store, /WebMCP|webmcp/);
});
test('issue 2808: why a thing was not done, as an MCP answer: a tool\'s own, an error for the rest, nothing for what waits for no answer', async () => {
  const { refusal } = await import('../src/devices/net/web-line.js'), said = (ask, r = refusal(JSON.stringify(ask), '忙')) => [r.status, r.body && JSON.parse(r.body)];
  assert.deepEqual(said({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: {} }), [200, { jsonrpc: '2.0', id: 7, result: { content: [{ type: 'text', text: '忙' }], isError: true } }]);
  assert.equal(said({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } })[1].result.resultType, 'complete');
  assert.deepEqual(said({ jsonrpc: '2.0', id: 8, method: 'tools/list' }), [200, { jsonrpc: '2.0', id: 8, error: { code: -32000, message: '忙' } }]); assert.deepEqual(said({ jsonrpc: '2.0', method: 'notifications/initialized' }), [202, '']); assert.equal(JSON.parse(refusal('no json', '忙').body).id, null);
});
