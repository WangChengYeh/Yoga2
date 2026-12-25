// #1651 a lesson recorded on the phone itself: the phone's own screen (adb screenrecord) while the yoga hall's course plays,
// then a frame every 2 s laid out as one tall picture for Claude to look at (her poses, clipping, the panels) — what the Mac's
// headless Chrome cannot show. Android's screen recording has no sound; the sound is checked by the phone's own microphone
// (scripts/android-sound-check.sh).
//   node scripts/android-lesson-video.mjs [--seconds 170] [--package io.github.wangchengyeh.yoga2.dev] [--out test-results/android-video]
// Needs a dev build installed (its page can be inspected) and the phone on adb, unlocked. Nobody touches the phone.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SILENT_PAGE } from './silent-page.mjs';
import { arg as argIn, frameFilter, holdVolume, keepGuard, lessonSeconds, onEveryEnd } from './android-phone-parts.mjs';   // run by tests/android-stress.test.js

const arg = (name, fallback) => argIn(process.argv, name, fallback);
const SECONDS = lessonSeconds(process.argv), PKG = arg('package', 'io.github.wangchengyeh.yoga2.dev'), OUT = arg('out', 'test-results/android-video');
const PORT = 9232, ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => spawnSync(ADB, a, { encoding: 'utf8', timeout: 300000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

// Quiet (the screen recording has no sound anyway): the media volume is 0 while it records (docs/RULES.md 9), put back
// however it ends (#1781); the volume before is in volume-before.json from the start.
const volume = holdVolume((cmd) => adb('shell', cmd).stdout || '', 0); onEveryEnd(process, volume.putBack);
writeFileSync(join(OUT, 'volume-before.json'), JSON.stringify({ before: volume.before, most: volume.most, leftFromAKilledTest: volume.leftover != null }) + '\n');
let pid = adb('shell', `pidof ${PKG}`).stdout.trim();
if (!pid) { adb('shell', `monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); await sleep(10000); pid = adb('shell', `pidof ${PKG}`).stdout.trim(); }
if (!pid) { console.log('FAIL: the app does not start'); process.exit(1); }
adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
const target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const waiting = new Map(); ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
const send = (method, params = {}) => new Promise((r) => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (body) => (await send('Runtime.evaluate', { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true })).result?.result?.value;

// Into the yoga hall, the course from its start (the Tour's own way in: flow/tour.js), then record.
for (let i = 0; i < 60 && !(await js('return Boolean(window.__yoga2Levels)')); i++) await sleep(1000);
if (!(await keepGuard(send, SILENT_PAGE))) { console.log('FAIL: the page could not be made silent'); process.exit(1); }   // and every page after it (#2429)
const title = await js(`const L = window.__yoga2Levels; if (L.tourRunning) L.stopTour(); L.yoga(); await new Promise(r => setTimeout(r, 15000)); return document.getElementById('lesson-title')?.textContent || ''`);
const on = `/sdcard/yoga2-lesson.mp4`, video = join(OUT, 'lesson.mp4'), sheet = join(OUT, 'frames.jpg');
console.log(`recording ${SECONDS} s of 「${title}」 on the phone…`);
adb('shell', `screenrecord --time-limit ${SECONDS} --bit-rate 6000000 ${on}`);
await js('window.__yoga2Levels.stopTour(); return true'); ws.close();
adb('pull', on, video); adb('shell', `rm ${on}`);
// A frame every 2 s, 5 across: a tall picture, as a phone is held.
const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vf', frameFilter(SECONDS), '-frames:v', '1', '-q:v', '4', sheet], { encoding: 'utf8' });
if (r.status !== 0) { console.log('FAIL: frames', r.stderr); process.exit(1); }
console.log(`lesson video: ${video}\nframes every 2 s: ${sheet}`);
