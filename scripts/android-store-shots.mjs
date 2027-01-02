// The five pictures of the app for Google Play (store/android/screenshots, docs/STORE_ANDROID.md), taken by the phone itself (screencap), 1080×1920: the
// page is laid out 412×732 for it, for a phone's own (1080×2400, 1440×3168) is longer than Play takes. No phone setting is changed.
//   ANDROID_SERIAL=… node scripts/android-store-shots.mjs [--only 01-lesson,03-beach] [--at 0.93,0.95,0.97] [--lang en] [--out test-results/android-store-shots]
// --at: other moments, from 0 to 1 of the show or the lesson, each a picture of its own, to choose from; not given: the moment chosen (SHOTS).
// --lang en: the app in English, for this run only (store/android/screenshots/en); the language chosen on the phone stays.
// Needs the dev version, a phone 1080 px wide or more, awake and unlocked. No sound: media volume 0 for the run and put back after. The camera and the microphone
// are off in the pictures; what the person keeps on the phone is neither read nor written. It takes pictures only: whether they may go to the store, a person says.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg as argIn, GUARD, holdVolume, mediaVolume, onEveryEnd } from './android-phone-parts.mjs';

/** What each picture is of: a level's show held at a moment (0 to 1 of it), the hall's lesson, or the town's map. */
export const SHOTS = Object.freeze({ '01-lesson': { lesson: .342 }, '02-map': {}, '03-beach': { level: 'beach-1', at: .35 }, '04-gym': { level: 'gym-1', at: .2 }, '05-ocean': { level: 'ocean', at: .99 } });
const arg = (name, fallback) => argIn(process.argv, name, fallback), PKG = 'io.github.wangchengyeh.yoga2.dev', OUT = arg('out', 'test-results/android-store-shots'), LANG = arg('lang', 'zh') === 'en' ? 'en' : 'zh';
const PORT = 9237, ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb'), WIDE = 1080, HIGH = 1920, PAGE = { width: 412, height: 732 };
const run = (a, o) => spawnSync(ADB, a, { timeout: 60000, maxBuffer: 1 << 27, ...o }).stdout, sh = c => run(['shell', c], { encoding: 'utf8' }) || '', sleep = ms => new Promise(r => setTimeout(r, ms));
const only = arg('only', Object.keys(SHOTS).join(',')).split(','), times = arg('at', '').split(',').filter(Boolean).map(Number); if (only.some(n => !SHOTS[n])) { console.error(`there is only ${Object.keys(SHOTS).join(', ')}`); process.exit(1); }
mkdirSync(OUT, { recursive: true }); const volume = holdVolume(sh, 0); let closed = false;
onEveryEnd(process, () => { if (closed) return; closed = true; sh(`am force-stop ${PKG}`); run(['forward', '--remove', `tcp:${PORT}`]); volume.putBack(); });
const stop = why => { console.error(`FAIL ${why}`); process.exit(1); };
if (mediaVolume(sh('cmd media_session volume --stream 3 --get'))?.now !== 0) stop('the media volume is not 0: nothing was started');
const [across, down] = [...sh('wm size').matchAll(/(\d+)x(\d+)/g)].at(-1)?.slice(1).map(Number) ?? [0, 0], tall = 2 * Math.round(across * HIGH / WIDE / 2); // the last one said is the size in use
const dots = Number([...sh('wm density').matchAll(/density: (\d+)/g)].at(-1)?.[1] ?? 420) / 160; // the phone draws a page's point with so many of its own: a page wider than its own is made smaller by it
if (across < WIDE || down < tall) stop(`the phone's screen, ${across}x${down}, is too small for a picture of ${WIDE}x${HIGH}`);

sh(`am force-stop ${PKG}`); sh('input keyevent KEYCODE_WAKEUP'); sh(`am start -n ${PKG}/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true --es query '?lang=${LANG}'`);
let target = null; for (let i = 0; i < 30 && !target; i++) {
  await sleep(1000); const pid = sh(`pidof ${PKG}`).trim(); if (!pid) continue; run(['forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch { /* not yet */ }
}
if (!target) stop('the app’s page did not come up (the dev version?)');
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => ws.addEventListener('open', ok, { once: true })); ws.addEventListener('close', () => { if (!closed) stop('the app closed'); });
let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async body => { const m = await send('Runtime.evaluate', { expression: `(async()=>{const L=window.__yoga2Levels,$=i=>document.getElementById(i);${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'page error'); return m.result?.result?.value; };
const until = async (body, seconds) => { for (const t = Date.now(); Date.now() - t < seconds * 1000; await sleep(400)) { const v = await js(body).catch(() => null); if (v) return v; } return null; };
const need = async (body, seconds, what) => (await until(body, seconds)) || stop(what);
// No camera at all while it runs (never the room), its and the microphone's switch off, and the page laid out as the picture is. What the person keeps on the phone
// (clothes, pets, levels passed) is not read and nothing is written: the page keeps its own in memory, gone at its end, so every phone's picture is the app as it comes.
const OFF = `{const s=new Map(),of=t=>s.get(t)??s.set(t,new Map([['yoga2.language','${LANG}'],['yoga2.media.wish.v1','off'],['yoga2.mic.wish.v1','off']])).get(t),P=Storage.prototype;P.getItem=function(k){return of(this).get(String(k))??null;};P.setItem=function(k,v){of(this).set(String(k),String(v));};P.removeItem=function(k){of(this).delete(String(k));};P.clear=function(){of(this).clear();};P.key=function(i){return [...of(this).keys()][i]??null;};Object.defineProperty(P,'length',{configurable:true,get(){return of(this).size;}});navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('pictures','NotFoundError');};}`;
await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `${OFF}(()=>{${GUARD}})()` });
await send('Emulation.setDeviceMetricsOverride', { ...PAGE, deviceScaleFactor: across / PAGE.width, mobile: true, scale: across / PAGE.width / dots }); await send('Page.reload'); await sleep(3000);
await need(`return L&&$('loading').hidden`, 120, 'still loading after 2 minutes'); await sleep(3000);
// The coach as she is: no blue rings on her feet, no yellow on her muscles (「受力點和肌肉」; the page's storage is its own here, so the phone's switch stays).
await js(`if($('body-marks-toggle').checked)$('body-marks-toggle').click();return 1`); if (await js(`return $('body-marks-toggle').checked`)) stop('「受力點和肌肉」 stays on');
const version = await js(`return $('app-version')?.textContent||''`); console.log(version.trim());
/** The top of the phone's own picture, as wide as the screen; made smaller to 1080×1920 on a phone with more points. */
const snap = name => { const raw = run(['exec-out', 'screencap', '-p']), file = join(OUT, `${name}.png`); writeFileSync(file, raw); const cut = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-vf', `crop=${across}:${tall}:0:0,scale=${WIDE}:${HIGH}:flags=lanczos`, '-pix_fmt', 'rgb24', file], { input: raw }); if (cut.status) stop(`ffmpeg: ${cut.stderr}`); console.log(name); };
const named = (name, at) => (times.length ? `${name}-${at}` : name);
for (const name of only) {
  const shot = SHOTS[name];
  if (shot.lesson) {
    for (const at of times.length ? times : [shot.lesson]) {
      await js(`const s=$('seek');s.value=Number(s.max)*${at};s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));if(!/^(暫停|Pause)$/.test($('stage-play').textContent))$('stage-play').click();return 1`);
      await sleep(2300); snap(named(name, at));
    }
    await js(`if(/^(暫停|Pause)$/.test($('stage-play').textContent))$('stage-play').click();return 1`); continue;
  }
  // The town: L.state.phase is 'map' in the hall too, so the page's own play mode says it.
  await js(`if(L.state.phase!=='map')L.dispatch({type:'map'});else if(document.documentElement.dataset.playMode!=='on')$('play-mode').click();return 1`);
  await need(`return L.state.phase==='map'&&document.documentElement.dataset.playMode==='on'`, 40, 'the town did not open'); await sleep(6000);
  if (!shot.level) { snap(name); continue; }
  await js(`L.dispatch({type:'go',id:${JSON.stringify(shot.level)}});return 1`); await need(`return L.state.phase==='show'&&L.showTime>1`, 90, `${name}: its show`); const seconds = await js('return L.state.showSeconds');
  for (const at of times.length ? times : [shot.at]) { await js(`L.holdShow(${(seconds * at).toFixed(2)});return 1`); await sleep(2500); snap(named(name, at)); }
  await js(`L.holdShow(null);L.dispatch({type:'map'});return 1`); await sleep(2000);
}
process.exit(0);
