// Said to the phone, with nobody there and nothing heard (ChengYeh, 2026-12-24: 「交給 Agent 2 先虛擬測」): recorded sentences
// go into the phone's own recognizer in place of its microphone, a drawn face whose jaw moves stands before the camera,
// and the lesson must do what was said.
//   ANDROID_SERIAL=… node scripts/android-voice-test.mjs [--package io.github.wangchengyeh.yoga2.dev] [--out test-results/android-voice]
// Needs the dev version (only it takes a recording: android/app/src/debug/…/TestSound.java), Android 13 or newer or a phone without Google's recognizer
// (the app's own listens there: OnePlus), a Mac with a
// Chinese voice (the recordings are written to files, never played), and the network if the phone has no offline Chinese.
// The media volume is 0 for the run and put back after, all the page plays goes out at 0 (silent-page.mjs), and the app is
// not in call mode: it may run at night.
// NOT covered: the real microphone, the room, the echo of her own voice (scripts/android-self-test.mjs, by day), a real person.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg as argIn, holdVolume, onEveryEnd } from './android-phone-parts.mjs';
import { SILENT_PAGE } from './silent-page.mjs';

const arg = (name, fallback) => argIn(process.argv, name, fallback), PKG = arg('package', 'io.github.wangchengyeh.yoga2.dev'), OUT = arg('out', 'test-results/android-voice');
const PORT = 9235, ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => spawnSync(ADB, a, { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 26 }).stdout || '', sh = c => adb('shell', c), sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
/** A sentence as the recognizer takes it (16 kHz, 16-bit mono), half a second of quiet before and a second after; a file, no sound. */
function recorded(text, voice) {
  const file = join(OUT, `${voice}-${text}.wav`); execFileSync('say', ['-v', voice, '-o', file, '--data-format=LEI16@16000', text]);
  const wav = readFileSync(file), from = wav.indexOf('data') + 8; return Buffer.concat([Buffer.alloc(16000), wav.subarray(from), Buffer.alloc(32000)]);
}
const volume = holdVolume(sh, 0); let closed = false;
const end = () => { if (closed) return; closed = true; sh(`am force-stop ${PKG}`); adb('forward', '--remove', `tcp:${PORT}`); volume.putBack(); };
onEveryEnd(process, end);
const VOICES = arg('voices', 'Meijia').split(','), results = [], check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${detail}`); };
const finish = code => { writeFileSync(join(OUT, 'result.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2)); end(); process.exit(code); };

for (const p of ['CAMERA', 'RECORD_AUDIO']) sh(`pm grant ${PKG} android.permission.${p}`);
sh(`am force-stop ${PKG}`); sh('input keyevent KEYCODE_WAKEUP');
sh(`am start -n ${PKG}/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true --ez testSound true`);
let target = null;
for (let i = 0; i < 30 && !target; i++) {
  await sleep(1000); const socket = sh('cat /proc/net/unix'), pid = sh(`pidof ${PKG}`).trim().split(/\s+/).find(p => p && socket.includes(`webview_devtools_remote_${p}`)); if (!pid) continue;
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {}
}
if (!target) { check('the app opens', false, 'its page did not come up for inspection'); finish(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => ws.addEventListener('open', ok, { once: true }));
let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async body => { const m = await send('Runtime.evaluate', { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'page error'); return m.result?.result?.value; };
const until = async (body, seconds) => { for (const t = Date.now(); Date.now() - t < seconds * 1000; await sleep(400)) { const v = await js(body).catch(() => null); if (v) return v; } return null; };

// The person before the camera: the app's own man (public/coaches/man-ref.jpg), his jaw going up and down while window.__talks.
const FACE = `(()=>{const md=navigator.mediaDevices,real=md.getUserMedia.bind(md);let stream=null;md.getUserMedia=async c=>{if(!c?.video)return real(c);if(!stream||!stream.active){
  const im=new Image();im.src='coaches/man-ref.jpg';await im.decode();const v=document.createElement('canvas');v.width=480;v.height=640;const g=v.getContext('2d');
  const K=480/300,X=362,Y=20,draw=()=>{g.drawImage(im,X,Y,300,400,0,0,480,640);const d=window.__talks?Math.max(0,Math.sin(performance.now()/130))*15:0;
    if(d>1){const y=(158-Y)*K,x=(480-X)*K,w=64*K,h=24*K;g.drawImage(im,480,158,64,24,x,y+d,w,h);g.fillStyle='#3a1414';g.beginPath();g.ellipse((512-X)*K,y+d/2,15*K,d/2+1,0,0,7);g.fill();}};
  setInterval(draw,50);draw();stream=v.captureStream(20);}return stream;};})()`;
await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `${FACE};${SILENT_PAGE}` }); await send('Page.reload'); await sleep(3000);
if (!await until(`return window.__yoga2Levels&&document.getElementById('loading').hidden`, 120)) { check('the app opens', false, 'still loading after 2 minutes'); finish(1); }
if (!await js(`return typeof window.Yoga2TestSound==='object'`)) { check('the app takes a recording', false, 'not this version: build the dev version from this code'); finish(1); }

const speed = () => js(`return Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed)`);
const clock = () => js(`const m=/(\\d+):(\\d\\d)/.exec(document.getElementById('stage-lesson')?.textContent||'');return m?+m[1]*60+ +m[2]:null`);
/** Seconds of the lesson for each second of the clock on the wall. */
const pace = async () => { const a = await clock(), t = Date.now(); await sleep(12000); const b = await clock(); return a == null || !b ? null : +((a - b) / ((Date.now() - t) / 1000)).toFixed(2); };
const silent = async when => { const m = await js(`return window.Yoga2SpeechNative.audioMode()`), v = sh('cmd media_session volume --stream 3 --get').match(/volume is (\d+)/)?.[1]; if (m === 'call' || v !== '0') { check('nothing can be heard', false, `${when}: ${m} mode, media volume ${v}: stopped at once`); finish(1); } };
await silent('at the start');
// The 瑜伽館's lesson, listening and camera on.
await js(`const into=[...document.querySelectorAll('button')].find(b=>/進入瑜伽館/.test(b.textContent));into?.click();return 1`);
await until(`return /離開瑜伽館/.test(document.body.innerText)`, 30);
await js(`const v=document.getElementById('voice-toggle');if(v.getAttribute('aria-pressed')!=='true')v.click();document.querySelector('[data-speed="1"]')?.click();const go=document.getElementById('stage-play');if(/開始|繼續/.test(go?.textContent||''))go.click();return 1`);
await js(`window.__heard=[];const r=window.__yoga2Speech,f=r.receive.bind(r);r.receive=m=>{if(m.type==='result')window.__heard.push(m.transcript);return f(m)};return 1`);
await js('window.__talks=true;return 1');
const seen = await until(`const m=window.__yoga2Camera()?.mouth;return m?.talking?m:null`, 60);
check('the camera sees the drawn face talk', Boolean(seen), JSON.stringify(seen ?? await js('return window.__yoga2Camera()?.mouth??null')));
await js('window.__talks=false;return 1'); await sleep(6000);

/** Says it (with the mouth moving or not) and gives what the recognizer wrote and the speed after. */
async function say(text, voice, talks = true) {
  await silent(`before 「${text}」`); await until(`return window.Yoga2TestSound.listening()`, 10);
  const from = await js(`window.__talks=${talks};return window.__heard.length`); if (talks) await sleep(1500);
  await js(`window.Yoga2TestSound.say(${JSON.stringify(recorded(text, voice).toString('base64'))});return 1`);
  await until('return window.Yoga2TestSound.left()===0', 20); await sleep(6000); await js('window.__talks=false;return 1');
  return { heard: await js(`return window.__heard.slice(${from}).pop()||''`), speed: await speed(), playing: await js(`return document.getElementById('stage-play')?.textContent`) };
}
/** From the beginning again before each sentence: a lesson that has ended stands still too, and says nothing about 「暫停」. */
const reset = async () => { await js(`document.querySelector('[data-speed="1"]').click();document.getElementById('restart').click();return 1`); await sleep(2000);
  if (await js(`return document.getElementById('stage-play')?.textContent`) !== '暫停') await js(`document.getElementById('stage-play').click();return 1`); await sleep(1500);
  const left = await clock(), says = await js(`return document.getElementById('stage-play')?.textContent`); if (!(left > 50) || says !== '暫停') { check('the lesson is on before the sentence', false, `${left} s left, the button says ${says}`); finish(1); } };
await reset(); const before = await pace(); check('the lesson runs at its own speed first', before > .8 && before < 1.2, `${before} s of the lesson a second`);
for (const voice of VOICES) {
  const r = await say('慢一點', voice), p = await pace();
  check(`「慢一點」 (${voice}): heard, and the lesson slows down`, r.speed === .5 && p > .3 && p < .7, `heard 「${r.heard}」, speed ${r.speed}, ${p} s of the lesson a second`); await reset();
}
{ const r = await say('慢一點', 'Meijia', false); check('「慢一點」 with the mouth shut changes nothing (what the room says is not the person)', r.speed === 1, `recognizer 「${r.heard}」, speed ${r.speed}`); await reset(); }
{ const r = await say('今天天氣很好', 'Meijia'); check('「今天天氣很好」, another sentence, does not slow her', Boolean(r.heard) && r.speed === 1, `heard 「${r.heard}」, speed ${r.speed}`); await reset(); }
// A round of listening ends after 8 s of nothing: a word begun just then belongs to the next one, whole. (The voice starts half a second into the recording.)
if (await js(`return window.Yoga2SpeechNative.microphone()==='recording'`)) for (const from of [7400, 7600, 7800]) {
  await silent('before a round ends'); await js(`const r=window.__yoga2Speech;if(!window.__rounds){window.__rounds=[];const f=r.receive.bind(r);r.receive=m=>{window.__rounds.push([performance.now(),m.type,m.transcript||'']);return f(m)};}window.__clip=${JSON.stringify(recorded('慢一點', 'Meijia').toString('base64'))};return 1`);
  const heard = await js(`const n=window.__rounds.length;let st;for(const t=performance.now();!(st=window.__rounds.slice(n).find(e=>e[1]==='start'));){if(performance.now()-t>25000)return null;await new Promise(r=>setTimeout(r,5));}
    await new Promise(r=>setTimeout(r,${from - 500}-(performance.now()-st[0])));window.Yoga2TestSound.say(window.__clip);await new Promise(r=>setTimeout(r,6500));return window.__rounds.slice(n).filter(e=>e[0]>st[0]&&e[1]==='result').pop()?.[2]||''`);
  check(`「慢一點」 begun ${from / 1000} s into a round of 8 s is heard whole`, heard === '慢一點', `heard 「${heard}」`);
}
await reset();
{ const r = await say('暫停', 'Meijia'), p = await pace(); check('「暫停」: the lesson stands still', p === 0, `heard 「${r.heard}」, ${p} s of the lesson a second`);
  const c = await say('繼續', 'Meijia'), q = await pace(); check('「繼續」: it goes on', q > .7, `heard 「${c.heard}」, ${q} s of the lesson a second`); }
await silent('at the end');
check('nothing could be heard', true, 'media volume 0 and no call mode, looked at before each sentence');
const png = spawnSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }).stdout; if (png?.length) writeFileSync(join(OUT, 'end.png'), png);
const bad = results.filter(r => !r.ok); console.log(`voice test by recording: ${bad.length ? `${bad.length} of ${results.length} FAILED` : `passed, ${results.length} checks`}; ${OUT}`);
finish(bad.length ? 1 : 0);
