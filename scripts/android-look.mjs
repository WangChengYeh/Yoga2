// The phone's own pictures of every screen, to be looked at after a test (docs/RULES.md 19): the hall, the town, and each
// level's show, lesson and result (or its room), held upright and sideways. The full test's pictures are taken by the WebView and have no 3D in
// them on Android (no coach, no place); these are taken by the phone (screencap), as the person sees it.
//   ANDROID_SERIAL=… node scripts/android-look.mjs [--levels beach-1,house-1 (all if not given)] [--at 0.5,0.95] [--out test-results/android-look]
// --at: where in the show, from 0 to 1. Needs the dev version. No sound: media volume 0 for the run and put back after, all
// the page plays at 0. Before the camera stands a picture, never the room. Nothing leaves the app.
// Sideways the app asks for its screen that way round (the dev version's Yoga2TestTurn, #2293), so the phone really turns it, notch and all; no phone
// setting is changed. A hand turning the phone is not seen. It takes pictures only: whether they are right, a person or agent says.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEVELS as ALL } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { levelOrder, isLesson } from '../src/coach/roam/level-layout.js';
import { arg as argIn, GUARD, holdVolume, mediaVolume, onEveryEnd } from './android-phone-parts.mjs';

const arg = (name, fallback) => argIn(process.argv, name, fallback), PKG = arg('package', 'io.github.wangchengyeh.yoga2.dev'), OUT = arg('out', 'test-results/android-look');
const PORT = 9236, ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const run = (a, o) => spawnSync(ADB, a, { timeout: 60000, maxBuffer: 1 << 27, ...o }).stdout, adb = (...a) => run(a, { encoding: 'utf8' }) || '', sh = c => adb('shell', c), sleep = ms => new Promise(r => setTimeout(r, ms));
const only = arg('levels', '').split(',').filter(Boolean), LEVELS = levelOrder(ALL, CHAPTERS).filter(l => l.kind !== 'hall' && (!only.length || only.includes(l.id))), ids = LEVELS.map(l => l.id), AT = arg('at', '0.5').split(',').map(Number);
if (!LEVELS.length || only.some(x => !ids.includes(x))) { console.error(`no such level: ${only.join(', ')}`); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const volume = holdVolume(sh, 0); let closed = false;
onEveryEnd(process, () => { if (closed) return; closed = true; sh(`am force-stop ${PKG}`); adb('forward', '--remove', `tcp:${PORT}`); volume.putBack(); });
const stop = why => { console.error(`FAIL ${why}`); process.exit(1); };
const level = mediaVolume(sh('cmd media_session volume --stream 3 --get')); if (level?.now !== 0) stop(`the media volume is ${level?.now ?? 'not known'}, not 0: nothing was started`);

sh(`am force-stop ${PKG}`); sh('input keyevent KEYCODE_WAKEUP'); sh(`am start -n ${PKG}/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true`);
let target = null;
for (let i = 0; i < 30 && !target; i++) {
  await sleep(1000); const socket = sh('cat /proc/net/unix'), pid = sh(`pidof ${PKG}`).trim().split(/\s+/).find(p => p && socket.includes(`webview_devtools_remote_${p}`)); if (!pid) continue;
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {}
}
if (!target) stop('the app’s page did not come up for inspection (the dev version?)');
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => ws.addEventListener('open', ok, { once: true })); ws.addEventListener('close', () => { if (!closed) stop('the app closed'); });
let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async body => { const m = await send('Runtime.evaluate', { expression: `(async()=>{const L=window.__yoga2Levels;${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'page error'); return m.result?.result?.value; };
const until = async (body, seconds) => { for (const t = Date.now(); Date.now() - t < seconds * 1000; await sleep(400)) { const v = await js(body).catch(() => null); if (v) return v; } return null; };
const PICTURE = `(()=>{const md=navigator.mediaDevices,real=md.getUserMedia.bind(md);let s=null;md.getUserMedia=async c=>{if(!c?.video)return real(c);if(!s||!s.active){const im=new Image();im.src='coaches/man-ref.jpg';await im.decode();const v=document.createElement('canvas');v.width=480;v.height=640;const g=v.getContext('2d'),draw=()=>g.drawImage(im,362,20,300,400,0,0,480,640);setInterval(draw,50);draw();s=v.captureStream(20);}return s;};})()`;
await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `${PICTURE};(()=>{${GUARD}})()` }); await send('Page.reload'); await sleep(3000);
if (!await until(`return L&&document.getElementById('loading').hidden`, 120)) stop('still loading after 2 minutes');

const missed = []; let taken = 0; if (!await js(`return Boolean(window.Yoga2TestTurn)`)) stop('this dev version is too old: it cannot turn its screen'); await js(`Yoga2TestTurn.turn('portrait');return 1`); await sleep(2000);
const snap = name => { writeFileSync(join(OUT, `${name}.png`), run(['exec-out', 'screencap', '-p'])); taken++; };
async function both(name) {
  snap(`${name}-upright`);
  await js(`Yoga2TestTurn.turn('landscape');return 1`); if (!await until('return innerWidth>innerHeight', 10)) missed.push(`${name}: sideways`); await sleep(3000); snap(`${name}-sideways`);
  await js(`Yoga2TestTurn.turn('portrait');return 1`); await until('return innerWidth<innerHeight', 10); await sleep(2000); console.log(name);
}
await sleep(3000); await both('hall');
await js(`document.getElementById('play-mode').click();return 1`); if (!await until(`return L.state.phase==='map'`, 40)) stop('the town did not open'); await sleep(5000); await both('town');
for (const level of LEVELS) { const name = level.id; try {
  await js(`if(L.state.phase!=='map')L.dispatch({type:'map'});return 1`); await until(`return L.state.phase==='map'`, 20); await sleep(1500);
  await js(`L.dispatch({type:'go',id:${JSON.stringify(name)}});return 1`);
  // A room (Cosplay 館, 建築公司, 寵物店): no show, no lesson.
  if (!isLesson(level)) { if (!await until(`return !['map','walk','enter'].includes(L.state.phase)`, 60)) { missed.push(`${name}: its room`); continue; } await sleep(7000); console.log(`${name}: ${await js('return L.state.phase')}`); await both(`${name}-room`); continue; }
  if (!await until(`return L.state.phase==='show'&&L.showTime>1`, 90)) { missed.push(`${name}: its show`); continue; }
  const seconds = await js('return L.state.showSeconds||0');
  for (const at of AT) { if (seconds) await js(`L.holdShow(${(seconds * at).toFixed(1)});return 1`); await sleep(2500); await both(`${name}-show-${Math.round(at * 100)}`); }
  await js(`L.holdShow(null);L.dispatch({type:'skip',by:'pictures'});return 1`); if (!await until(`return L.state.phase==='lesson'`, 20)) { missed.push(`${name}: its lesson`); continue; }
  await sleep(9000); await both(`${name}-lesson`);
  await js(`L.dispatch({type:'lesson-done',by:'pictures'});return 1`); if (!await until(`return L.state.phase==='result'`, 10)) { missed.push(`${name}: its result`); continue; }
  await sleep(2000); await both(`${name}-result`);
} catch (e) { missed.push(`${name}: ${String(e.message).slice(0, 160)}`); }
}
console.log(`${taken} pictures in ${OUT}: look at every one. ${missed.length ? `NOT taken: ${missed.join('; ')}` : 'None missed.'}`);
process.exit(missed.length ? 1 : 0);
