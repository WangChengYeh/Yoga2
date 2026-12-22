// #1651 瘋狂測試 on a real Android phone: random taps (adb monkey, kept inside the app), out to the home screen and back,
// for a while (30 minutes by default), the app's memory every 30 s; at the end: did it crash, stop answering (ANR) or restart,
// and the app's own new failures (window.__yoga2Failures, each whole). Nobody touches the phone.
//   node scripts/android-stress.mjs [--minutes 30] [--package io.github.wangchengyeh.yoga2.dev] [--out test-results/android-stress] [--rotate] [--volume 0]
// Needs the app installed (a dev build: its page can be inspected) and the phone on adb (USB or Wi-Fi), unlocked.
// Nothing leaves the app while it runs: a guard in the page refuses every request off the app's own files (no 回報問題 reaching
// the host and opening issues, no model download), put back every 30 s in case the app restarted. --rotate turns the screen
// (it changes the phone's auto-rotate setting for the run and puts it back), so it is off unless asked.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const MINUTES = Number(arg('minutes', 30)), PKG = arg('package', 'io.github.wangchengyeh.yoga2.dev'), OUT = arg('out', 'test-results/android-stress');
const ROTATE = process.argv.includes('--rotate'), PORT = 9231;
const ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => spawnSync(ADB, a, { encoding: 'utf8', timeout: 120000 }).stdout || '';
const sh = (cmd) => adb('shell', cmd);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const pid = () => sh(`pidof ${PKG}`).trim();
/** The screen's rotation now (0 upright, 1 sideways), or null if the phone does not say. */
const displayRotation = () => { const m = sh('dumpsys window displays').match(/mCurrentRotation=ROTATION_(\d+)|cur=(\d+)x(\d+)/); if (!m) return null; return m[1] != null ? (Number(m[1]) / 90) % 2 : (Number(m[2]) > Number(m[3]) ? 1 : 0); };
const memoryMB = () => { const m = sh(`dumpsys meminfo ${PKG}`).match(/TOTAL PSS:\s*(\d+)|TOTAL\s+(\d+)/); return m ? Math.round(Number(m[1] || m[2]) / 1024) : null; };
const open = () => sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`);

// The page, through the WebView inspector of the app's current process.
async function page() {
  const p = pid(); if (!p) return null;
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${p}`);
  try {
    const target = (await (await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(8000) })).json()).find((t) => t.type === 'page');
    if (!target) return null;
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); setTimeout(() => fail(new Error('no answer')), 8000); });
    let id = 0; const waiting = new Map();
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); });
    const js = (body) => new Promise((r) => { const n = ++id; waiting.set(n, (m) => r(m.result?.result?.value)); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true } })); setTimeout(() => r(undefined), 10000); });
    return { js, close: () => ws.close() };
  } catch { return null; }
}
const GUARD = `if (!window.__yoga2StressGuard) { window.__yoga2StressGuard = true; const own = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
  const f = window.fetch; window.fetch = (u, ...a) => own(u?.url || u) ? f(u, ...a) : Promise.reject(new TypeError('stress test: nothing leaves the app'));
  const o = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...a) { if (!own(u)) throw new TypeError('stress test: nothing leaves the app'); return o.call(this, m, u, ...a); };
  window.open = () => null; } return true;`;
async function guard() { const p = await page(); if (!p) return false; const ok = await p.js(GUARD); p.close(); return ok === true; }

// Quiet: random taps start shows with music (ChengYeh, 2026-12-22: 「測試太吵了」). The media volume is 0 for the run
// (--volume N: N % of the maximum) and put back at the end, also when the run is stopped.
const VOLUME = Number(arg('volume', 0)), volumeWas = sh('cmd media_session volume --stream 3 --get').match(/volume is (\d+) in range \[\d+\.\.(\d+)\]/);
const setVolume = (v) => sh(`cmd media_session volume --stream 3 --set ${v}`);
const putVolumeBack = () => { if (volumeWas) setVolume(volumeWas[1]); };
if (volumeWas) setVolume(Math.round(Number(volumeWas[2]) * VOLUME / 100));
process.on('SIGINT', () => { putVolumeBack(); process.exit(130); });
const started = Date.now(), since = new Date().toISOString();
sh('logcat -b crash -c'); sh('logcat -b events -c');
open(); await sleep(8000);   // in front: a page in the background answers no inspector
const firstPid = pid(); if (!firstPid) { console.log('FAIL: the app does not start'); process.exit(1); }
const memory = [], events = []; let rotation = null, turns = 0, refused = 0;
if (ROTATE) rotation = { auto: sh('settings get system accelerometer_rotation').trim(), user: sh('settings get system user_rotation').trim() };
if (!(await guard())) { console.log('FAIL: cannot reach the page (a dev build is needed: its page can be inspected)'); process.exit(1); }
console.log(`stress: ${PKG} for ${MINUTES} min (pid ${firstPid})`);
let pids = new Set([firstPid]), round = 0, nextMemory = 0;
while (Date.now() - started < MINUTES * 60000) {
  round++;
  // Random taps and swipes, inside the app only; system keys left out (they would leave it).
  const m = sh(`monkey -p ${PKG} --throttle 120 --pct-syskeys 0 --pct-appswitch 0 --pct-anyevent 0 --ignore-security-exceptions -s ${round} -v 250`);
  if (/CRASH|NOT RESPONDING/.test(m)) events.push({ at: Date.now() - started, what: 'monkey saw ' + (m.match(/\/\/ (CRASH|NOT RESPONDING)[^\n]*/)?.[0] || 'a problem') });
  if (round % 6 === 0) {   // out to the home screen a while, and back
    sh('input keyevent KEYCODE_HOME'); await sleep(5000 + (round % 3) * 10000); open(); await sleep(4000); events.push({ at: Date.now() - started, what: 'background and back' });
  }
  // #1651: counted only when the screen really turned (some phones, ColorOS, refuse settings from adb: said at the end, not passed by).
  if (ROTATE && round % 4 === 0) {
    const want = round % 8 === 0 ? 0 : 1;
    sh('settings put system accelerometer_rotation 0'); sh(`settings put system user_rotation ${want}`); await sleep(2000);
    if (displayRotation() === want) turns++; else refused++;
  }
  if (!pid()) { events.push({ at: Date.now() - started, what: 'app gone' }); open(); await sleep(8000); }
  const now = pid(); if (now) pids.add(now);
  if (Date.now() - started >= nextMemory) { nextMemory += 30000; memory.push({ s: Math.round((Date.now() - started) / 1000), mb: memoryMB(), pid: now || null }); if (!(await guard())) { open(); await sleep(3000); await guard(); } }
  console.log(`  ${Math.round((Date.now() - started) / 60000)} min · round ${round} · ${memory.at(-1)?.mb ?? '?'} MB · pid ${now || 'none'}`);
}
if (rotation) { sh(`settings put system user_rotation ${rotation.user}`); sh(`settings put system accelerometer_rotation ${rotation.auto}`); }
putVolumeBack();
// The end: the app's crash log, ANRs, and its own failures since the start, each whole (one bundle fixes it).
const crashes = adb('logcat', '-b', 'crash', '-d').split('\n').filter((l) => l.includes(PKG) || /FATAL/.test(l)).slice(0, 40);
const anrs = adb('logcat', '-b', 'events', '-d').split('\n').filter((l) => /am_anr/.test(l) && l.includes(PKG)).slice(0, 10);
open(); await sleep(4000); let failures = null; const p = await page();
if (p) { failures = await p.js(`return (window.__yoga2Failures?.() || []).filter(f => f.at >= ${JSON.stringify(since)}).map(f => ({ what: \`\${f.module} \${f.code} \${f.stage || ''}\`.trim(), at: f.at, repeats: f.repeats || 1, error: f.error ? { name: f.error.name, message: f.error.message, stack: String(f.error.stack || '').slice(0, 800) } : null, context: f.context }))`); p.close(); }
const mbs = memory.map((x) => x.mb).filter(Number.isFinite);
const result = { package: PKG, minutes: Math.round((Date.now() - started) / 60000), rounds: round, restarts: pids.size - 1, crashes, anrs, events,
  rotations: ROTATE ? { turned: turns, refused } : null,
  memoryMB: { first: mbs[0] ?? null, last: mbs.at(-1) ?? null, most: mbs.length ? Math.max(...mbs) : null }, failures, ok: pids.size === 1 && !crashes.length && !anrs.length && !events.some((e) => /gone|CRASH|NOT RESPONDING/.test(e.what)) };
writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 2));
writeFileSync(join(OUT, 'memory.csv'), 'seconds,MB,pid\n' + memory.map((x) => `${x.s},${x.mb ?? ''},${x.pid ?? ''}`).join('\n') + '\n');
console.log(`${result.ok ? 'PASS' : 'FAIL'} stress ${result.minutes} min: restarts ${result.restarts}, crashes ${crashes.length}, ANR ${anrs.length}, memory ${result.memoryMB.first}→${result.memoryMB.last} MB (most ${result.memoryMB.most}), app failures ${failures?.length ?? '?'} — ${OUT}/result.json`);
if (ROTATE && !turns) console.log('NOTE: the screen never turned (this phone refuses rotation from adb): rotation not tested; turn the phone by hand, or use an emulator');
else if (ROTATE) console.log(`rotations: ${turns} turned${refused ? `, ${refused} refused` : ''}`);
process.exit(result.ok ? 0 : 1);
