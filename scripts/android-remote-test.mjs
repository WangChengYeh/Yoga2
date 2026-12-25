// 「讓 AI 操作」 on a real phone (issue 2271, docs/REMOTE.md): the switch pressed in the dev app's menu, then this machine is the AI and comes in over the
// Wi-Fi: who is refused, REST, MCP, and what the background, another page, another key and a restart do.
//   ANDROID_SERIAL=… node scripts/android-remote-test.mjs
// This machine and the phone must be on the same Wi-Fi. No sound: media volume 0 for the run and put back after, all the page plays at 0. Before the
// camera stands a picture, never the room, and neither the camera nor what was said is asked for. The key is never printed. At the end the switch is off.
import { spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { join } from 'node:path';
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
  js = async body => { const m = await send('Runtime.evaluate', { expression: `(async()=>{const $=x=>document.getElementById(x);${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (m.result?.exceptionDetails) throw new Error('page error'); return m.result?.result?.value; };
  await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `${PICTURE};(()=>{${GUARD}})()` }); await send('Page.reload'); await sleep(2000);
}
const until = async (f, seconds) => { for (const t = Date.now(); Date.now() - t < seconds * 1000; await sleep(300)) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; } return null; };
const ready = () => until(() => js(`return window.__yoga2Silent===true&&Boolean(window.__yoga2Remote)&&$('loading').hidden`), 120);
const native = (what, typed = '') => js(`return JSON.parse(Yoga2RemoteNative.ask(${JSON.stringify(what)},${JSON.stringify(typed)}))`);

/** One request as an AI on this machine sends it. status 0: not answered (refused, cut). */
const ask = (at, path, { key, method = 'GET', body, headers = {} } = {}) => new Promise(done => {
  const text = body === undefined ? '' : JSON.stringify(body), began = Date.now();
  const r = request(at + path, { method, agent: false, timeout: 35000, headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}), Accept: 'application/json, text/event-stream', ...headers } }, a => {
    const all = []; a.on('data', d => all.push(d)); a.on('error', () => done({ status: 0 })); a.on('end', () => { const data = Buffer.concat(all); let json = null; try { json = JSON.parse(data); } catch {} done({ status: a.statusCode, type: a.headers['content-type'], data, json, ms: Date.now() - began }); });
  }); r.on('timeout', () => r.destroy()); r.on('error', e => done({ status: 0, why: e.code })); r.end(text);
});

sh(`am force-stop ${PKG}`); adb('logcat', '-c'); sh('input keyevent KEYCODE_WAKEUP'); open(); await connect(); if (!await ready()) stop('the page is not ready after 2 minutes');
await native('off'); await send('Page.reload'); await sleep(2000); await ready();
ok('off: the menu shows the switch, off, and no key', await js(`return !$('remote-control').hidden&&!$('remote-toggle').checked&&$('remote-details').hidden`));
ok('on is refused without the words agreed to', (await native('on')).on === false && (await native('on', 'agreed-1')).on === false);
await js(`$('remote-toggle').click()`); await sleep(500); ok('the words come first', await js(`return $('ai-consent').open`)); await js(`$('ai-consent-no').click()`); await sleep(500); ok('取消: still off', (await native('look')).on === false);
await js(`$('remote-toggle').click()`); await sleep(500); await js(`$('ai-consent-yes').click()`); await sleep(1000);
let now = await native('look'); const at = now.address, key = now.key; if (!/^http:\/\/\d+\.\d+\.\d+\.\d+:4720\d$/.test(at) || !/^[a-hjkmnp-z2-9]{26}$/.test(key)) stop(`no address or key: ${now.problem ?? at}`);
ok(`同意並開啟: on at ${at.replace(/\d+\.\d+:/, 'x.x:')}`, true);
ok('the menu: the address, the key covered', await js(`return $('remote-toggle').checked&&$('remote-address').textContent===${JSON.stringify(at)}&&!document.body.innerText.includes(${JSON.stringify(key)})`));

const status = async (what, want, ...a) => { const r = await ask(...a); ok(`${what} → ${want}`, r.status === want, { status: r.status, why: r.why }); return r; };
await status('no key', 401, at, '/state'); await status('a wrong key', 401, at, '/state', { key: key.slice(1) + 'a' }); await status('a web page (Origin)', 403, at, '/state', { key, headers: { Origin: at } });
await status('another Host', 403, at, '/state', { key, headers: { Host: 'evil.example' } }); await status('a body over 64 KB', 413, at, '/mcp', { key, method: 'POST', body: 'x'.repeat(70000) });
adb('forward', `tcp:${USB}`, `tcp:${new URL(at).port}`); await status('with the key, but not over the Wi-Fi (USB debugging)', 0, `http://127.0.0.1:${USB}`, '/state', { key, headers: { Host: new URL(at).host } });

let r = await status('GET /state', 200, at, '/state', { key }); ok('it says where the coach is', r.json?.result?.place === 'hall' || JSON.stringify(r.json)?.includes('"hall"'), r.json);
r = await status('GET /agent.md', 200, at, '/agent.md', { key }); ok('in Chinese, whole', r.data?.toString().includes('教練'), r.type);
r = await status('GET /screenshot', 200, at, '/screenshot', { key }); ok(`a JPEG of the 3D (${r.data?.length} bytes)`, r.type === 'image/jpeg' && r.data[0] === 0xff && r.data[1] === 0xd8 && r.data.length > 5000, r.type);
const many = await Promise.all(Array.from({ length: 8 }, () => ask(at, '/state', { key }))); ok(`eight at once, all answered (${Math.max(...many.map(m => m.ms ?? 0))} ms)`, many.every(m => m.status === 200), many.map(m => m.status));
const mcp = (id, method, params, more = {}) => ask(at, '/mcp', { key, method: 'POST', body: { jsonrpc: '2.0', id, method, params }, headers: more });
r = await mcp(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'phone-test', version: '1' } }); ok('MCP initialize', r.status === 200 && r.json?.result?.serverInfo, r.json);
r = await mcp(2, 'tools/list', {}, { 'MCP-Protocol-Version': '2025-06-18' }); ok(`MCP tools/list: ${r.json?.result?.tools?.length} commands`, r.json?.result?.tools?.length > 10, r.json);
r = await mcp(3, 'tools/call', { name: 'start_lesson', arguments: { number: 2 } }, { 'MCP-Protocol-Version': '2025-06-18' }); ok('MCP starts lesson 2', r.json?.result && !r.json.result.isError, r.json);
r = await until(async () => { const s = JSON.stringify((await ask(at, '/state', { key })).json); return s.includes('"number":2') && s.includes('"playing":true') ? s : null; }, 20); ok('it runs on the phone', r, r);

// Another page meanwhile, asked at twelve moments of its coming: never left waiting, and there again by itself.
const during = []; for (let i = 0; i < 12; i++) { const reload = send('Page.reload'); await sleep(i * 25); during.push(await ask(at, '/state', { key })); await reload; await sleep(500); }
ok(`while a page loads: ${during.map(d => d.status).join(' ')}, the longest ${Math.max(...during.map(d => d.ms ?? 0))} ms`, during.every(d => [200, 503].includes(d.status) && d.ms < 5000), during.map(d => [d.status, d.ms])); ok('there again when it has loaded', await until(async () => (await ask(at, '/state', { key })).status === 200, 90)); await ready();
sh('input keyevent KEYCODE_HOME'); await sleep(2500); await status('the app in the background', 0, at, '/state', { key }); open(); ok('back: open again, the same key', await until(async () => (await ask(at, '/state', { key })).status === 200, 30));
now = await native('new-key'); await status('換一把 key: the old one', 401, at, '/state', { key }); await status('the new one', 200, at, '/state', { key: now.key });
sh(`am force-stop ${PKG}`); await sleep(1000); await status('the app closed', 0, at, '/state', { key: now.key }); open(); await connect(); await ready(); const again = await native('look');
ok('the app started again: still on, the same key', again.on && again.key === now.key, { on: again.on }); await status('and it answers', 200, again.address, '/state', { key: now.key });
await js(`$('remote-toggle').click()`); await sleep(800); ok('switched off in the menu', (await native('look')).on === false); ok('and the green dot is gone', await js(`return !document.body.matches('.remote-on,.cloud-on')`)); await status('nobody comes in', 0, again.address, '/state', { key: now.key });
await native('new-key'); const log = adb('logcat', '-d'); ok('neither key in the phone’s log', !log.includes(key) && !log.includes(now.key)); ok('no crash', !new RegExp(`FATAL EXCEPTION[\\s\\S]{0,300}${PKG}`).test(log));
console.log(`${good} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
