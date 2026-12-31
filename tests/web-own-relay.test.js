// The personal relay on the web page (issue 2808; docs/REMOTE.md 「網頁版的個人中轉站」): the same checks and proofs as ios/Yoga2/OwnRelay.swift, the key only to the address it was
// paired with, the sign-in asks, and the page and the policies saying plainly that a free ngrok address most likely does not connect.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { checkOwn, ngrokFree, pairOwn, proof, readOwn } from '../src/devices/net/own-relay.js';
import { createWebLine } from '../src/devices/net/web-line.js';
import { AGREED } from '../src/devices/platform/ai-consent.js';

const CODE = 'ABCDEFGHJKMN', KEY = `${'k'.repeat(22)}.${'s'.repeat(43)}`, read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const memory = (kept = new Map()) => ({ kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) });
const hmac = (who, origin, a, b, code = CODE) => createHmac('sha256', code).update(`${who}\n${origin}\n${a}\n${b}`).digest('base64url');
/** A relay made up here, by the protocol: knows its code, writes down all it is sent. */
const relayAt = (origin, knows = CODE) => { const got = [], second = 'm'.repeat(43); let first;
  const fetch = async (url, o) => { got.push({ url, o }); const said = JSON.parse(o.body); if (url.endsWith('/hello')) { first = said.nonce; return { status: 200, json: async () => ({ nonce: second, proof: hmac('relay', origin, first, second, knows) }) }; }
    const yes = said.nonce === second && said.proof === hmac('device', origin, first, second, knows); return { status: yes ? 200 : 403, json: async () => (yes ? { key: KEY, url: `${origin}/mcp` } : { error: 'no' }) }; };
  return { fetch, got };
};

test('issue 2808: the web page checks the address as the app does, and proves the code the protocol\'s way', async () => {
  assert.equal(await proof('relay', CODE, 'https://a.app', 'n'.repeat(43), 'm'.repeat(43)), 'T5nI9fggvu_mKDwrtMLCTKg71LXNKWeX8zHF6XAaoGo', 'the protocol\'s fixed answer, as in tests/own-relay.test.js');
  assert.equal(await proof('device', CODE, 'https://a.app', 'n'.repeat(43), 'm'.repeat(43)), 'G5hR1Qi_omjS0TPwLENEMtTI0RB3E56nkNt9X0k2vys');
  const good = { 'https://a.app ABCD-EFGH-JKMN': 'https://a.app', 'a.app abcd efgh jkmn': 'https://a.app', 'https://My-Mac.ngrok-free.app/mcp ABCDEFGHJKMN': 'https://my-mac.ngrok-free.app', 'https://a.app:8443/ ABCDEFGHJKMN': 'https://a.app:8443' };
  for (const [words, origin] of Object.entries(good)) assert.equal(readOwn(words).place.origin, origin, words);
  assert.equal(readOwn('https://xn--pple-43d.com ABCDEFGHJKMN').place.odd, true);
  const bad = { 'http://a.app ABCDEFGHJKMN': 'https', 'https://192.168.1.5 ABCDEFGHJKMN': 'public', 'https://localhost ABCDEFGHJKMN': 'public', 'https://mac.local ABCDEFGHJKMN': 'public', 'https://u:p@a.app ABCDEFGHJKMN': 'address', 'https://a.app/?x=1 ABCDEFGHJKMN': 'address', 'https://a.app/other ABCDEFGHJKMN': 'address', 'https://a.app ABCD': 'code', 'https://a.app ABCDEFGHJKLM': 'code', '': 'address', 'http://127.0.0.1:47810 ABCDEFGHJKMN': 'https' };
  for (const [words, why] of Object.entries(bad)) assert.throws(() => readOwn(words), { message: why }, words);
  assert.equal(checkOwn('http://127.0.0.1:47810', { tests: true }).origin, 'http://127.0.0.1:47810');
  assert.deepEqual(['a.ngrok-free.app', 'a.ngrok.app', 'a.ngrok-free.dev', 'a.trycloudflare.com', 'ngrok-free.app.example.com'].map(ngrokFree), [true, true, true, false, false]);
});

test('issue 2808: pairing from the web page: the relay shows first, the code is never sent, no cookie, no redirect; only an ngrok address gets the header that skips its warning page', async () => {
  for (const origin of ['https://my-mac.ngrok-free.app', 'https://relay.example.org']) {
    const r = relayAt(origin), got = await pairOwn(readOwn(`${origin} ${CODE}`).place, CODE, { fetch: r.fetch });
    assert.deepEqual(got, { key: KEY }); assert.equal(r.got.length, 2); assert.ok(r.got.every(x => !x.o.body.includes(CODE)), 'the code stays here');
    assert.ok(r.got.every(x => x.o.credentials === 'omit' && x.o.redirect === 'error' && x.url.startsWith(origin)));
    assert.equal(r.got[0].o.headers['ngrok-skip-browser-warning'], origin.includes('ngrok') ? '1' : undefined);
  }
  const wrong = relayAt('https://a.app', 'ZZZZZZZZZZZZ'), no = await pairOwn(readOwn(`https://a.app ${CODE}`).place, CODE, { fetch: wrong.fetch });
  assert.match(no.why, /這不是你那台電腦/); assert.equal(wrong.got.length, 1, 'a relay that does not know the code is told nothing more');
  assert.match((await pairOwn(readOwn(`https://a.app ${CODE}`).place, CODE, { fetch: async () => { throw new Error('offline'); } })).why, /連不到這個網址/);
});

/** web-line.js with the relay of the page (host) and one made up at `origin` for the personal relay. */
const lineOf = (origin = 'https://relay.example.org', keys = memory()) => { const sockets = [], r = relayAt(origin), parts = [], front = { away: false, on: p => parts.push(p) }; let ms = 0;
  class Socket { constructor(url) { this.url = url; this.readyState = 1; this.sent = []; sockets.push(this); } send(x) { this.sent.push(x === 'ping' ? x : JSON.parse(x)); } close() { this.closed = true; } }
  const line = createWebLine({ win: {}, handle: async () => ({ status: 200, body: '{}' }), agreed: AGREED, host: 'https://h.example', fetch: r.fetch, Socket, front, keys: () => keys, visit: () => memory(), now: () => ms, steady: () => ms, setTimer: () => ({}), clearTimer: () => {} });
  return { line, sockets, keys, r, tick: n => { ms += n; }, says: v => sockets.at(-1).onmessage({ data: JSON.stringify(v) }) };
};

test('issue 2808: on the web page the menu offers both ways; the personal relay\'s key goes to its own address only, and switching turns the one before off', async () => {
  const origin = 'https://relay.example.org', h = lineOf(origin, memory(new Map([['yoga2.web-relay.key', 'RELAYKEY']])));
  let s = await h.line.ask('cloud-now'); assert.deepEqual([s.way, s.ways], ['relay', ['relay', 'own']]);
  s = await h.line.ask('cloud-way', 'own'); assert.deepEqual([s.way, s.on, s.paired], ['own', false, false]); assert.equal(h.keys.getItem('yoga2.web-relay.way'), 'own');
  await h.line.ask('cloud-on', AGREED); assert.equal(h.sockets.length, 0, 'nothing to call before pairing'); assert.equal(h.r.got.length, 0, 'and no key asked of the developer\'s relay');
  s = await h.line.ask('cloud-pair', 'https://a.app ABCD'); assert.match(s.problem, /配對碼是 12 個字/);
  s = await h.line.ask('cloud-pair', `${origin} ${CODE}`); assert.equal(s.paired, true); assert.equal(h.sockets.length, 1);
  assert.equal(h.sockets[0].url, `wss://relay.example.org/api/remote/web?device=${'k'.repeat(22)}`); h.sockets[0].onopen(); assert.deepEqual(h.sockets[0].sent[0], { key: KEY }, 'its own key, not the relay\'s');
  assert.deepEqual([h.keys.getItem('yoga2.web-own.at'), h.keys.getItem('yoga2.web-own.key'), h.keys.getItem('yoga2.web-relay.key')], [origin, KEY, 'RELAYKEY']);
  h.says({ state: { ais: [], url: `${origin}/mcp`, asks: true } }); assert.deepEqual(h.sockets[0].sent.at(-1), { do: 'asks' }); s = await h.line.ask('cloud-now'); assert.deepEqual([s.up, s.url], [true, `${origin}/mcp`]);
  h.says({ ask: { id: 'i'.repeat(22), ai: 'Claude', back: 'claude.ai', numbers: [12, 34, 56], lasts: 60 } }); s = await h.line.ask('cloud-now'); assert.deepEqual(s.ask.numbers, [12, 34, 56]);
  await h.line.ask('cloud-allow', `${'i'.repeat(22)} 99`); assert.notDeepEqual(h.sockets[0].sent.at(-1).do, 'allow', 'a number that was not shown is not sent');
  await h.line.ask('cloud-allow', `${'i'.repeat(22)} 34`); assert.deepEqual(h.sockets[0].sent.at(-1), { do: 'allow', id: 'i'.repeat(22), number: 34 });
  h.says({ asked: { id: 'i'.repeat(22), said: 'yes' } }); assert.match((await h.line.ask('cloud-now')).asked, /回到登入頁/);
  s = await h.line.ask('cloud-way', 'relay'); assert.deepEqual([s.way, s.on], ['relay', false]); assert.equal(h.sockets[0].closed, true, 'the one before is hung up');
  assert.equal(h.sockets[0].onmessage, null, 'the old line says nothing any more');
  await h.line.ask('cloud-on', AGREED); assert.equal(h.sockets.at(-1).url, 'wss://h.example/api/remote/web?device=RELAYKEY'); h.sockets.at(-1).onopen(); assert.deepEqual(h.sockets.at(-1).sent[0], { key: 'RELAYKEY' }, 'and the relay\'s key to the relay');
});

test('issue 2808: a personal relay that says another address is shut; a free ngrok address that never connected says why, honestly', async () => {
  let h = lineOf('https://relay.example.org'); await h.line.ask('cloud-way', 'own'); await h.line.ask('cloud-on', AGREED); await h.line.ask('cloud-pair', `https://relay.example.org ${CODE}`);
  h.says({ state: { ais: [], url: 'https://h.example/mcp' } }); let s = await h.line.ask('cloud-now'); assert.equal(s.on, false); assert.match(s.problem, /網址不對/);
  h = lineOf('https://my-mac.ngrok-free.app'); await h.line.ask('cloud-way', 'own'); await h.line.ask('cloud-on', AGREED); await h.line.ask('cloud-pair', `https://my-mac.ngrok-free.app ${CODE}`);
  h.sockets.at(-1).onclose(); s = await h.line.ask('cloud-now'); assert.match(s.problem, /免費 ngrok 的網址很可能被 ngrok 的警告頁擋住/); assert.match(s.problem, /Cloudflare Tunnel/);
  const html = read('src/index.html'), own = html.match(/<section id="cloud-own".*?<\/section>/s)[0]; assert.doesNotMatch(html.match(/<section id="cloud-ways"[^>]*>/)[0], /of-app/); assert.doesNotMatch(own.slice(0, 40), /of-app/);
  assert.match(html.match(/<section id="cloud-own-install".*?<\/section>/s)[0], /<p id="cloud-own-web" class="remote-note of-web">網頁版不一定連得上：免費 ngrok 的網址很可能被 ngrok 的警告頁擋住/);
  const { storePage } = await import('../scripts/store-page.mjs'); assert.doesNotMatch(storePage(html), /cloud-own-web|網頁版不一定連得上/, 'not in the apps');
});

test('issue 2808: both policies and the consent say the same about the personal relay, in Chinese and English (ChengYeh 2026-12-28)', () => {
  const zh = ['資料送到你自己電腦上的程式，再給你放進來的 AI。不經過我們，我們收不到。', '只填你自己電腦上看到的網址，架那個網址的人看得到資料。', '用 ngrok 或 Cloudflare Tunnel 這類服務的網址時，資料也會經過那家公司：那是你自己申請、自己設定的服務，不是我們提供的；加密會先在那裡解開，所以它有能力看到內容，怎麼處理照它自己的規定。', '連線 key 和登入的雜湊值、AI 的名稱和時間、指令清單；90 天沒用就刪掉。經過的內容不存。', '按「刪掉這個連線」；連不到電腦時只刪掉這一邊的', '選單的下載連結會打開 GitHub 的下載頁，照 GitHub 的規定。'];
  const en = ['It goes to the program on your own computer, then to the AI you let in; not through us, and we do not receive it.', 'With an address from a service such as ngrok or Cloudflare Tunnel, it also passes through that company, a service you sign up for and set up yourself, not one we provide. The encryption is opened there, so that company is able to see it; how it handles it is up to its own terms.', 'What passes through is not stored.', 'The download link in the menu opens GitHub’s download page, under GitHub’s terms.'];
  for (const f of ['privacy.html', 'privacy-web.html']) { const [cn, eng] = read(f).split('<div class="en">'); for (const w of zh) assert.ok(cn.includes(w), `${f}: ${w}`); for (const w of en) assert.ok(eng.includes(w), `${f}: ${w}`); }
  const [app, appEn] = read('privacy.html').split('<div class="en">'); assert.match(app, /掃 QR code/); assert.match(app, /允許 Claude 操作？/); assert.match(appEn, /Scan the QR code/);
  const [web, webEn] = read('privacy-web.html').split('<div class="en">'); assert.ok(web.includes('<b>雲端 AI，經過雲端中轉站</b>') && web.includes('<b>雲端 AI，經過個人中轉站</b>') && web.includes('你的瀏覽器裡存著那個網址和連線的 key。')); assert.ok(webEn.includes('Your browser keeps that address and the connection key.'));
  const consent = read('src/index.html').match(/<section id="ai-consent-own".*?<\/section>/s)[0]; assert.match(consent, /用 ngrok 或 Cloudflare Tunnel 這類服務的網址時，資料也會經過那家公司，它有能力看到內容。/); assert.match(consent, /<span class="of-app">[^<]*這個 App[^<]*<\/span><span class="of-web">[^<]*這個網頁[^<]*<\/span>/);
  assert.match(read('src/devices/language/en/page.js'), /With an address from a service such as ngrok or Cloudflare Tunnel, your information also passes through that company, which is able to see it\./);
});

test('issue 2930: in every app and on the web, with 個人中轉站 chosen under 雲端 AI, its download page and a button that copies the address: switch on or off, paired or not; with the other way, not', async () => {
  const html = read('src/index.html'), control = html.match(/<section id="cloud-control".*?<div id="cloud-details"/s)[0], install = html.match(/<section id="cloud-own-install".*?<\/section>/s)[0];
  assert.ok(control.includes('<section id="cloud-own-install" hidden>'), 'in 雲端 AI, outside cloud-details, which shows only when on'); assert.doesNotMatch(install.slice(0, 60), /of-app|of-web/);
  assert.match(install, /href="https:\/\/github\.com\/WangChengYeh\/MCPTunnelKit\/releases\/tag\/relay-v0\.4\.0"/); assert.match(install, /id="cloud-own-link-copy"/);
  const { storePage } = await import('../scripts/store-page.mjs'); assert.match(storePage(html), /id="cloud-own-download"/, 'in the apps too'); assert.doesNotMatch(storePage(html, false), /cloud-own-install/, 'with the relay shut, nothing of it');
  const nodes = new Map(), node = id => { if (!nodes.has(id)) nodes.set(id, { hidden: true, disabled: false, textContent: '', value: '', checked: false, href: id === 'cloud-own-download' ? 'https://github.com/WangChengYeh/MCPTunnelKit/releases/tag/relay-v0.4.0' : '', dataset: {}, on: {}, classList: { toggle() {} }, setAttribute() {}, removeAttribute() {}, addEventListener(t, f) { this.on[t] = f; } }); return nodes.get(id); };
  const { setupCloudSwitch } = await import('../src/devices/platform/cloud-switch.js'), copied = [], turn = () => new Promise(r => setTimeout(r, 10));
  let state = { offered: true, way: 'relay', ways: ['relay', 'own'], on: false, paired: false }, changed = () => {};
  setupCloudSwitch({ document: { getElementById: node, body: { classList: { contains: () => false, toggle() {} } } }, win: { addEventListener() {} }, heard: f => { changed = f; }, ask: async (what, typed) => { if (what === 'cloud-way') state = { ...state, way: typed }; return state; }, copy: async text => { copied.push(text); return true; } });
  await turn(); assert.equal(node('cloud-own-install').hidden, true, 'not with 雲端中轉站');
  node('cloud-way-own').checked = true; await node('cloud-way-own').on.change?.(); await turn(); assert.equal(node('cloud-own-install').hidden, false, 'with 個人中轉站, the switch off');
  state = { ...state, on: true, paired: true, up: true, url: 'https://relay.example.org/mcp' }; changed(); await turn(); assert.equal(node('cloud-own-install').hidden, false, 'paired, still there');
  await node('cloud-own-link-copy').on.click(); assert.deepEqual(copied, ['https://github.com/WangChengYeh/MCPTunnelKit/releases/tag/relay-v0.4.0']); assert.match(node('cloud-own-link-note').textContent, /複製好了/);
  assert.doesNotMatch(read('src/devices/display/fullscreen-tools.js'), /cloud-own-install/, 'it goes with 雲端 AI, not on its own');
});
