// #1651 瘋狂測試 on a real Android phone: random taps (adb monkey, kept inside the app), out to the home screen and back,
// for a while (30 minutes by default), the app's memory every 30 s; at the end: did it crash, stop answering (ANR) or restart,
// and the app's own new failures (window.__yoga2Failures, each whole). Nobody touches the phone.
//   node scripts/android-stress.mjs [--minutes 30] [--package io.github.wangchengyeh.yoga2.dev] [--out test-results/android-stress] [--rotate]
// Needs the app installed (a dev build: its page can be inspected) and the phone on adb (USB or Wi-Fi), unlocked.
// Nothing leaves the app while it runs: a guard in the page refuses every request off the app's own files (no 回報問題 reaching
// the host and opening issues, no model download), in every page from its first moment (#2429: also after a reload), and in a restarted app as soon as its page answers. --rotate turns the screen
// (it changes the phone's auto-rotate setting for the run and puts it back), so it is off unless asked.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// What decides something is in android-phone-parts.mjs, run by tests/android-stress.test.js with made-up phone answers.
import { anrLines, crashLines, displayRotation as rotationIn, holdVolume, keepGuard, memoryMB as memoryIn, monkeyCommand, monkeyProblem, onEveryEnd, stressResult, stressSettings } from './android-phone-parts.mjs';

const { minutes: MINUTES, pkg: PKG, out: OUT, rotate: ROTATE } = stressSettings(process.argv), PORT = 9231;
const ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => spawnSync(ADB, a, { encoding: 'utf8', timeout: 120000 }).stdout || '';
const sh = (cmd) => adb('shell', cmd);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const pid = () => sh(`pidof ${PKG}`).trim();
/** The screen's rotation now (0 upright, 1 sideways), or null if the phone does not say. */
const displayRotation = () => rotationIn(sh('dumpsys window displays'));
const memoryMB = () => memoryIn(sh(`dumpsys meminfo ${PKG}`));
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
    const send = (method, params = {}) => new Promise((r) => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(() => r(undefined), 10000); });
    const js = async (body) => (await send('Runtime.evaluate', { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true }))?.result?.result?.value;
    return { js, send, pid: p, open: () => ws.readyState === WebSocket.OPEN, close: () => ws.close() };
  } catch { return null; }
}
let held = null;   // the connection the guard lives in: open for the whole run, a new one when the app restarted
async function guard() {
  if (held?.open() && held.pid === pid()) return true;
  held?.close(); held = await page(); if (!held) return false;
  if (await keepGuard(held.send)) return true;
  held.close(); held = null; return false;
}
/** After the app is opened again: asked twice a second, so a new page is quiet before it is done loading. */
async function guardSoon(ms) { const until = Date.now() + ms; let ok = false; while (!(ok = await guard()) && Date.now() < until) await sleep(500); await sleep(Math.max(0, until - Date.now())); return ok; }

// Quiet: random taps start shows with music (ChengYeh, 2026-12-22: 「測試太吵了」). The media volume is 0 for the run
// (docs/RULES.md 9; the page too, GUARD) and put back however the run ends (#1781); the volume before is in
// volume-before.json from the start, so a run killed before its end still says it.
const volume = holdVolume(sh, 0); onEveryEnd(process, volume.putBack);
writeFileSync(join(OUT, 'volume-before.json'), JSON.stringify({ before: volume.before, most: volume.most, leftFromAKilledTest: volume.leftover != null }) + '\n');
const started = Date.now(), since = new Date().toISOString();
sh('logcat -b crash -c'); sh('logcat -b events -c');
open(); await guardSoon(8000);   // in front: a page in the background answers no inspector
const firstPid = pid(); if (!firstPid) { console.log('FAIL: the app does not start'); process.exit(1); }
const memory = [], events = []; let rotation = null, turns = 0, refused = 0;
if (ROTATE) rotation = { auto: sh('settings get system accelerometer_rotation').trim(), user: sh('settings get system user_rotation').trim() };
if (!(await guard())) { console.log('FAIL: cannot reach the page (a dev build is needed: its page can be inspected)'); process.exit(1); }
console.log(`stress: ${PKG} for ${MINUTES} min (pid ${firstPid})`);
let pids = new Set([firstPid]), round = 0, nextMemory = 0;
while (Date.now() - started < MINUTES * 60000) {
  round++;
  // Random taps and swipes, inside the app only; system keys left out (they would leave it).
  const problem = monkeyProblem(sh(monkeyCommand(PKG, round)));
  if (problem) events.push({ at: Date.now() - started, what: problem });
  if (round % 6 === 0) {   // out to the home screen a while, and back
    sh('input keyevent KEYCODE_HOME'); await sleep(5000 + (round % 3) * 10000); open(); await guardSoon(4000); events.push({ at: Date.now() - started, what: 'background and back' });
  }
  // #1651: counted only when the screen really turned (some phones, ColorOS, refuse settings from adb: said at the end, not passed by).
  if (ROTATE && round % 4 === 0) {
    const want = round % 8 === 0 ? 0 : 1;
    sh('settings put system accelerometer_rotation 0'); sh(`settings put system user_rotation ${want}`); await sleep(2000);
    if (displayRotation() === want) turns++; else refused++;
  }
  if (!pid()) { events.push({ at: Date.now() - started, what: 'app gone' }); open(); await guardSoon(8000); }
  const now = pid(); if (now) pids.add(now);
  if (Date.now() - started >= nextMemory) { nextMemory += 30000; memory.push({ s: Math.round((Date.now() - started) / 1000), mb: memoryMB(), pid: now || null }); if (!(await guard())) { open(); await guardSoon(3000); } }
  console.log(`  ${Math.round((Date.now() - started) / 60000)} min · round ${round} · ${memory.at(-1)?.mb ?? '?'} MB · pid ${now || 'none'}`);
}
if (rotation) { sh(`settings put system user_rotation ${rotation.user}`); sh(`settings put system accelerometer_rotation ${rotation.auto}`); }
volume.putBack();
// The end: the app's crash log, ANRs, and its own failures since the start, each whole (one bundle fixes it).
const crashes = crashLines(adb('logcat', '-b', 'crash', '-d'), PKG);
const anrs = anrLines(adb('logcat', '-b', 'events', '-d'), PKG);
open(); await guardSoon(4000); let failures = null; const p = held;
if (p) { failures = await p.js(`return (window.__yoga2Failures?.() || []).filter(f => f.at >= ${JSON.stringify(since)}).map(f => ({ what: \`\${f.module} \${f.code} \${f.stage || ''}\`.trim(), at: f.at, repeats: f.repeats || 1, error: f.error ? { name: f.error.name, message: f.error.message, stack: String(f.error.stack || '').slice(0, 800) } : null, context: f.context }))`); p.close(); }
const result = stressResult({ pkg: PKG, minutes: Math.round((Date.now() - started) / 60000), rounds: round, pids, crashes, anrs, events,
  rotations: ROTATE ? { turned: turns, refused } : null, memory, failures });
writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 2));
writeFileSync(join(OUT, 'memory.csv'), 'seconds,MB,pid\n' + memory.map((x) => `${x.s},${x.mb ?? ''},${x.pid ?? ''}`).join('\n') + '\n');
console.log(`${result.ok ? 'PASS' : 'FAIL'} stress ${result.minutes} min: restarts ${result.restarts}, crashes ${crashes.length}, ANR ${anrs.length}, memory ${result.memoryMB.first}→${result.memoryMB.last} MB (most ${result.memoryMB.most}), app failures ${failures?.length ?? '?'} — ${OUT}/result.json`);
if (ROTATE && !turns) console.log('NOTE: the screen never turned (this phone refuses rotation from adb): rotation not tested; turn the phone by hand, or use an emulator');
else if (ROTATE) console.log(`rotations: ${turns} turned${refused ? `, ${refused} refused` : ''}`);
process.exit(result.ok ? 0 : 1);
