// 「讓 AI 操作」 on a real phone (issue 2271, docs/REMOTE.md): the switch pressed in the dev app's menu, then this machine is the AI and comes in over the
// Wi-Fi, over https with the phone's own certificate: who is refused, REST, MCP, and what the background, another page, another key and a restart do.
//   ANDROID_SERIAL=… node scripts/android-remote-test.mjs [--claude] [--wifi]
// --claude: the real Claude Code on this machine connects too (`claude mcp list` in a folder of its own: it asks no model, and the settings go with the
// folder). --wifi: the phone's Wi-Fi is turned off and on; only for a phone on USB, for over the Wi-Fi adb would be cut off with it.
// This machine and the phone must be on the same Wi-Fi. No sound: media volume 0 for the run and put back after, all the page plays at 0. Before the
// camera stands a picture, never the room, and neither the camera nor what was said is asked for. The key is never printed. At the end the switch is off.
import { spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as plain } from 'node:http';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect as tls } from 'node:tls';
import { arg as argIn, GUARD, holdVolume, mediaVolume, onEveryEnd } from './android-phone-parts.mjs';

const PKG = argIn(process.argv, 'package', 'io.github.wangchengyeh.yoga2.dev'), PORT = 9347, USB = 9348, ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => spawnSync(ADB, a, { timeout: 60000, maxBuffer: 1 << 27, encoding: 'utf8' }).stdout || '', sh = c => adb('shell', c), sleep = ms => new Promise(r => setTimeout(r, ms));
const volume = holdVolume(sh, 0); let ended = false;
onEveryEnd(process, () => { if (ended) return; ended = true; sh(`am force-stop ${PKG}`); for (const p of [PORT, USB]) adb('forward', '--remove', `tcp:${p}`); volume.putBack(); });
const stop = why => { console.error(`FAIL ${why}`); process.exit(1); };
if (mediaVolume(sh('cmd media_session volume --stream 3 --get'))?.now !== 0) stop('the media volume is not 0: nothing was started');
let good = 0, bad = 0; const ok = (what, right, saw) => { if (right) { good++; console.log(`ok   ${what}`); } else { bad++; console.log(`FAIL ${what}: ${JSON.stringify(saw)?.slice(0, 300)}`); } };

const open = () => sh(`am start -n ${PKG}/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true`);
const PICTURE = `(()=>{const md=navigator.mediaDevices,real=md.getUserMedia.bind(md);let s=null;md.getUserMedia=async c=>{if(!c?.video)return real(c);if(!s||!s.active){const im=new Image();im.src='coaches/man-ref.jpg';await im.decode();const v=document.createElement('canvas');v.width=480;v.height=640;const g=v.getContext('2d'),draw=()=>g.drawImage(im,362,20,300,400,0,0,480,640);setInterval(draw,50);draw();s=v.captureStream(20);}return s;};})()`;
let js, send;
async function connect() {
  let target = null;
  for (let i = 0; i < 30 && !target; i++) {
    await sleep(1000); const socket = sh('cat /proc/net/unix'), pid = sh(`pidof ${PKG}`).trim().split(/\s+/).find(p => p && socket.includes(`webview_devtools_remote_${p}`)); if (!pid) continue;
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {}
  }
  if (!target) stop('the app’s page did not come up for inspection (the dev version?)');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
  send = (method, params = {}) => new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  js = async body => { const m = await send('Runtime.evaluate', { expression: `(async()=>{const $=x=>document.getElementById(x);${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (m.result?.exceptionDetails) throw new Error(`the page: ${m.result.exceptionDetails.exception?.description?.split('\n')[0]}`); return m.result?.result?.value; };
  await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `${PICTURE};(()=>{${GUARD}})()` }); await send('Page.reload'); await sleep(2000);
}
const until = async (f, seconds) => { for (const t = Date.now(); Date.now() - t < seconds * 1000; await sleep(300)) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; } return null; };
const ready = () => until(() => js(`return window.__yoga2Silent===true&&Boolean(window.__yoga2Remote)&&$('loading').hidden`), 120);
const native = (what, typed = '') => js(`return JSON.parse(Yoga2RemoteNative.ask(${JSON.stringify(what)},${JSON.stringify(typed)},0))`);

/** One request as an AI on this machine sends it, trusting the phone's certificate and no other. status 0: not answered (refused, cut). */
let ca; const ask = (at, path, { key, method = 'GET', body, headers = {}, trusts = ca, by = request, ...more } = {}) => new Promise(done => {
  const text = body === undefined ? '' : JSON.stringify(body), began = Date.now();
  const r = by(at + path, { method, agent: false, ca: trusts, ...more, timeout: 35000, headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}), Accept: 'application/json, text/event-stream', ...headers } }, a => {
    const all = []; a.on('data', d => all.push(d)); a.on('error', () => done({ status: 0 })); a.on('end', () => { const data = Buffer.concat(all); let json = null; try { json = JSON.parse(data); } catch {} done({ status: a.statusCode, type: a.headers['content-type'], data, json, ms: Date.now() - began }); });
  }); r.on('timeout', () => r.destroy()); r.on('error', e => done({ status: 0, why: e.code })); r.end(text);
});

sh(`am force-stop ${PKG}`); adb('logcat', '-c'); sh('input keyevent KEYCODE_WAKEUP'); open(); await connect(); if (!await ready()) stop('the page is not ready after 2 minutes');
await native('off'); await send('Page.reload'); await sleep(2000); await ready();
ok('off: the menu shows the switch, off, and no key', await js(`return !$('remote-control').hidden&&!$('remote-toggle').checked&&$('remote-details').hidden`));
ok('on is refused without the words agreed to', (await native('on')).on === false && (await native('on', 'agreed-1')).on === false);
await js(`$('remote-toggle').click()`); await sleep(500); ok('the words come first', await js(`return $('ai-consent').open`)); await js(`$('ai-consent-no').click()`); await sleep(500); ok('取消: still off', (await native('look')).on === false);
await js(`$('remote-toggle').click()`); await sleep(500); await js(`$('ai-consent-yes').click()`); await sleep(1000);
let now = await native('look'); const at = now.address, key = now.key; if (!/^https:\/\/\d+\.\d+\.\d+\.\d+:4720\d$/.test(at) || !/^[a-hjkmnp-z2-9]{26}$/.test(key)) stop(`no address or key: ${now.problem ?? at}`);
ca = now.certificate; const signer = new X509Certificate(ca), host = new URL(at).hostname, port = new URL(at).port;
ok(`the phone's certificate: ${signer.subject}, until ${signer.validTo}, signs for itself`, signer.ca && signer.verify(signer.publicKey) && signer.subject === 'CN=Yoga 3D City phone', signer.subject);
const shown = await new Promise(done => { const s = tls({ host, port, ca }, () => { const c = new X509Certificate(s.getPeerCertificate(true).raw); done({ san: c.subjectAltName, by: c.checkIssued(signer) && c.verify(signer.publicKey), how: s.getProtocol() }); s.destroy(); }); s.on('error', e => done({ why: e.code })); });
ok(`it signed one for this address, ${shown.how}`, shown.san === `IP Address:${host}` && shown.by, shown);
ok(`同意並開啟: on at ${at.replace(/\d+\.\d+:/, 'x.x:')}`, true);
ok('the menu: the address, the key covered', await js(`return $('remote-toggle').checked&&$('remote-address').textContent===${JSON.stringify(at)}&&!document.body.innerText.includes(${JSON.stringify(key)})`));

const status = async (what, want, ...a) => { const r = await ask(...a); ok(`${what} → ${want}`, r.status === want, { status: r.status, why: r.why }); return r; };
await status('no key', 401, at, '/state'); await status('a wrong key', 401, at, '/state', { key: key.slice(1) + 'a' }); await status('a web page (Origin)', 403, at, '/state', { key, headers: { Origin: at } });
await status('another Host', 403, at, '/state', { key, headers: { Host: 'evil.example' }, checkServerIdentity: () => undefined }); await status('a body over 64 KB', 413, at, '/mcp', { key, method: 'POST', body: 'x'.repeat(70000) });
await status('without the certificate', 0, at, '/state', { key, trusts: [] }); await status('plain http', 0, at.replace('https', 'http'), '/state', { key, by: plain });
await status('TLS 1.1', 0, at, '/state', { key, minVersion: 'TLSv1.1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' }); await status('TLS 1.2', 200, at, '/state', { key, maxVersion: 'TLSv1.2' });
adb('forward', `tcp:${USB}`, `tcp:${new URL(at).port}`); await status('with the key, but not over the Wi-Fi (USB debugging)', 0, `https://127.0.0.1:${USB}`, '/state', { key, servername: '', checkServerIdentity: () => undefined, headers: { Host: new URL(at).host } });

let r = await status('GET /state', 200, at, '/state', { key }); ok('it says where the coach is', r.json?.result?.place === 'hall' || JSON.stringify(r.json)?.includes('"hall"'), r.json);
r = await status('GET /agent.md', 200, at, '/agent.md', { key }); ok('in Chinese, whole', r.data?.toString().includes('教練'), r.type);
r = await status('GET /screenshot', 200, at, '/screenshot', { key }); ok(`a JPEG of the 3D (${r.data?.length} bytes)`, r.type === 'image/jpeg' && r.data[0] === 0xff && r.data[1] === 0xd8 && r.data.length > 5000, r.type);
const many = await Promise.all(Array.from({ length: 8 }, () => ask(at, '/state', { key }))); ok(`eight at once, all answered (${Math.max(...many.map(m => m.ms ?? 0))} ms)`, many.every(m => m.status === 200), many.map(m => m.status));
const mcp = (id, method, params, more = {}) => ask(at, '/mcp', { key, method: 'POST', body: { jsonrpc: '2.0', id, method, params }, headers: more });
r = await mcp(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'phone-test', version: '1' } }); ok('MCP initialize', r.status === 200 && r.json?.result?.serverInfo, r.json);
r = await mcp(2, 'tools/list', {}, { 'MCP-Protocol-Version': '2025-06-18' }); ok(`MCP tools/list: ${r.json?.result?.tools?.length} commands`, r.json?.result?.tools?.length > 10, r.json);
r = await mcp(3, 'tools/call', { name: 'start_lesson', arguments: { number: 2 } }, { 'MCP-Protocol-Version': '2025-06-18' }); ok('MCP starts lesson 2', r.json?.result && !r.json.result.isError, r.json);
r = await until(async () => { const s = JSON.stringify((await ask(at, '/state', { key })).json); return s.includes('"number":2') && s.includes('"playing":true') ? s : null; }, 20); ok('it runs on the phone', r, r);

// Another program, the one people use: it connects with the certificate and does not without.
if (process.argv.includes('--claude')) {
  const folder = mkdtempSync(join(tmpdir(), 'yoga2-claude-')), pem = join(folder, 'phone.pem'); writeFileSync(pem, ca);
  const claude = (more, ...a) => { const said = spawnSync('claude', a, { cwd: folder, timeout: 60000, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: join(folder, 'config'), ...more } }); return `${said.stdout}${said.stderr}`; };
  try {
    claude({}, 'mcp', 'add', '--transport', 'http', 'yoga', `${at}/mcp`, '--header', `Authorization: Bearer ${key}`);
    const line = said => said.split('\n').find(l => l.startsWith('yoga:'))?.replaceAll(key, '…').replace(host, 'x.x.x.x') ?? 'no line';
    const yes = line(claude({ NODE_EXTRA_CA_CERTS: pem }, 'mcp', 'list')), no = line(claude({ NODE_EXTRA_CA_CERTS: '' }, 'mcp', 'list'));
    ok(`Claude Code with the certificate: ${yes}`, /Connected/.test(yes), yes); ok(`Claude Code without it: ${no}`, !/Connected/.test(no) && /yoga/.test(no), no);
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

// Another page meanwhile, asked at twelve moments of its coming: never left waiting, and there again by itself.
const during = []; for (let i = 0; i < 12; i++) { const reload = send('Page.reload'); await sleep(i * 25); during.push(await ask(at, '/state', { key })); await reload; await sleep(500); }
ok(`while a page loads: ${during.map(d => d.status).join(' ')}, the longest ${Math.max(...during.map(d => d.ms ?? 0))} ms`, during.every(d => [200, 503].includes(d.status) && d.ms < 5000), during.map(d => [d.status, d.ms])); ok('there again when it has loaded', await until(async () => (await ask(at, '/state', { key })).status === 200, 90)); await ready();
sh('input keyevent KEYCODE_HOME'); await sleep(2500); await status('the app in the background', 0, at, '/state', { key }); open(); ok('back: open again, the same key', await until(async () => (await ask(at, '/state', { key })).status === 200, 30));
now = await native('new-key'); await status('換一把 key: the old one', 401, at, '/state', { key }); await status('the new one', 200, at, '/state', { key: now.key });
sh(`am force-stop ${PKG}`); await sleep(1000); await status('the app closed', 0, at, '/state', { key: now.key }); open(); await connect(); await ready(); const again = await native('look');
ok('the app started again: still on, the same key, the same certificate', again.on && again.key === now.key && again.certificate === ca, { on: again.on }); await status('and it answers', 200, again.address, '/state', { key: now.key });
if (process.argv.includes('--wifi')) {
  sh('svc wifi disable'); await sleep(4000); const none = await native('look'); ok('no Wi-Fi: no address, and the menu says why', !none.address && Boolean(none.problem), none.problem);
  sh('svc wifi enable'); const back = await until(async () => { const l = await native('look'); return l.address ? l : null; }, 60); ok('the Wi-Fi again: the same certificate', back?.certificate === ca, Boolean(back)); await status('and it answers', 200, back?.address ?? at, '/state', { key: now.key });
}
await js(`$('remote-toggle').click()`); await sleep(800); ok('switched off in the menu', (await native('look')).on === false); ok('and the green dot is gone', await js(`return !document.body.matches('.remote-on,.cloud-on')`)); await status('nobody comes in', 0, again.address, '/state', { key: now.key });
await native('new-key'); const log = adb('logcat', '-d'); ok('neither key in the phone’s log', !log.includes(key) && !log.includes(now.key)); ok('no crash', !new RegExp(`FATAL EXCEPTION[\\s\\S]{0,300}${PKG}`).test(log));
console.log(`${good} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
