// #1651 #1751: the parts of the phone scripts (android-stress.mjs, android-lesson-video.mjs) that decide something, kept apart
// from adb so tests/android-stress.test.js runs them with made-up phone answers instead of only reading the scripts' text.

import { SILENT_PAGE } from './silent-page.mjs';

/** --name value from the command line, or the fallback. */
export const arg = (argv, name, fallback) => { const i = argv.indexOf(`--${name}`); return i > 0 ? argv[i + 1] : fallback; };

/** The stress run's settings: 30 minutes, the dev build unless asked; the screen turned only when asked
 *  (it changes a phone setting for the run). */
export function stressSettings(argv) {
  return { minutes: Number(arg(argv, 'minutes', 30)), pkg: arg(argv, 'package', 'io.github.wangchengyeh.yoga2.dev'),
    out: arg(argv, 'out', 'test-results/android-stress'), rotate: argv.includes('--rotate') };
}

/** Random taps and swipes inside the app only: no system keys, no app switch, no other events (they would leave it). */
export const monkeyCommand = (pkg, round) => `monkey -p ${pkg} --throttle 120 --pct-syskeys 0 --pct-appswitch 0 --pct-anyevent 0 --ignore-security-exceptions -s ${round} -v 250`;

/** What monkey's own output says went wrong in a round, or null. */
export function monkeyProblem(output) {
  if (!/CRASH|NOT RESPONDING/.test(output)) return null;
  return 'monkey saw ' + (output.match(/\/\/ (CRASH|NOT RESPONDING)[^\n]*/)?.[0] || 'a problem');
}

/** The screen's rotation from `dumpsys window displays` (0 upright, 1 sideways), or null if the phone does not say. */
export function displayRotation(dumpsys) {
  const m = dumpsys.match(/mCurrentRotation=ROTATION_(\d+)|cur=(\d+)x(\d+)/); if (!m) return null;
  return m[1] != null ? (Number(m[1]) / 90) % 2 : (Number(m[2]) > Number(m[3]) ? 1 : 0);
}

/** The app's memory in MB from `dumpsys meminfo`, or null. */
export const memoryMB = (meminfo) => { const m = meminfo.match(/TOTAL PSS:\s*(\d+)|TOTAL\s+(\d+)/); return m ? Math.round(Number(m[1] || m[2]) / 1024) : null; };

/** The media volume from `cmd media_session volume --get`: { now, most }, or null. */
export const mediaVolume = (text) => { const m = text.match(/volume is (\d+) in range \[\d+\.\.(\d+)\]/); return m ? { now: Number(m[1]), most: Number(m[2]) } : null; };

/** The run's volume: percent of the most (0 for a test: docs/RULES.md 9). */
export const runVolume = (was, percent) => Math.round(was.most * percent / 100);

/** The phone shell command that sets the media volume. Both ways: ColorOS (OnePlus) accepts `cmd media_session volume
 *  --set`, says it set it, and leaves the volume as it was; `cmd audio set-volume` (AudioManager.setStreamVolume) works there
 *  but is not on every Android version. Used by scripts/android-volume.sh and android-self-test.mjs too. */
export const setVolumeCommand = (level) => `cmd media_session volume --stream 3 --set ${level} >/dev/null 2>&1; cmd audio set-volume 3 ${level} >/dev/null 2>&1; true`;

/** #1781: where the volume before a test is kept on the phone until it is put back (scripts/android-volume.sh, the same for
 *  the shell scripts). A test killed so hard it could not put it back leaves it there; the next test puts back that one. */
export const VOLUME_MARK = '/data/local/tmp/yoga2-volume-was';

/** #1781: the media volume at `percent` for the run. `sh` runs a command in the phone's shell and gives its output.
 *  { before, most, leftover, putBack }: before is what putBack sets (a mark a killed test left wins over the volume found,
 *  which is then that test's volume); putBack runs once. A phone that does not say its volume is left alone. */
export function holdVolume(sh, percent) {
  const found = mediaVolume(sh('cmd media_session volume --stream 3 --get'));
  if (!found) return { before: null, most: null, leftover: null, putBack: () => {} };
  const left = sh(`cat ${VOLUME_MARK} 2>/dev/null`).trim(), leftover = /^\d+$/.test(left) ? Number(left) : null;
  const before = leftover ?? found.now;
  if (leftover == null) sh(`echo ${before} > ${VOLUME_MARK}`);
  sh(setVolumeCommand(runVolume(found, percent)));
  let done = false;
  return { before, most: found.most, leftover, putBack: () => { if (done) return; done = true; sh(`${setVolumeCommand(before)} && rm -f ${VOLUME_MARK}`); } };
}

/** #1781: `putBack` however the script ends: its own end or process.exit, an exception, Ctrl-C (INT), kill (TERM), the
 *  terminal closed (HUP). kill -9 cannot be caught: VOLUME_MARK covers that, at the next test. */
export function onEveryEnd(proc, putBack) {
  proc.on('exit', putBack);
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) proc.on(signal, () => proc.exit(code));
}

/** Runs in the app's page: no sound, and nothing leaves the app (no 回報問題 reaching the host, no model download, no window opened). */
export const GUARD = SILENT_PAGE + `; if (!window.__yoga2StressGuard) { window.__yoga2StressGuard = true; const own = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
  const f = window.fetch; window.fetch = (u, ...a) => own(u?.url || u) ? f(u, ...a) : Promise.reject(new TypeError('stress test: nothing leaves the app'));
  const o = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...a) { if (!own(u)) throw new TypeError('stress test: nothing leaves the app'); return o.call(this, m, u, ...a); };
  window.open = () => null; } return true;`;

/** The app's lines in the crash log, and its ANRs in the events log. */
export const crashLines = (log, pkg) => log.split('\n').filter((l) => l.includes(pkg) || /FATAL/.test(l)).slice(0, 40);
export const anrLines = (log, pkg) => log.split('\n').filter((l) => /am_anr/.test(l) && l.includes(pkg)).slice(0, 10);

/** The run's verdict: one process all along (no restart), no crash, no ANR, never gone. */
export function stressResult({ pkg, minutes, rounds, pids, crashes, anrs, events, rotations, memory, failures }) {
  const mbs = memory.map((x) => x.mb).filter(Number.isFinite);
  return { package: pkg, minutes, rounds, restarts: pids.size - 1, crashes, anrs, events, rotations,
    memoryMB: { first: mbs[0] ?? null, last: mbs.at(-1) ?? null, most: mbs.length ? Math.max(...mbs) : null }, failures,
    ok: pids.size === 1 && !crashes.length && !anrs.length && !events.some((e) => /gone|CRASH|NOT RESPONDING/.test(e.what)) };
}

/** The lesson video: at most 180 s (screenrecord's limit), 170 by default. */
export const lessonSeconds = (argv) => Math.min(180, Number(arg(argv, 'seconds', 170)));

/** ffmpeg's filter: a frame every 2 s, 5 across, as many rows as needed: one tall picture, as a phone is held. */
export const frameFilter = (seconds) => 'fps=0.5,scale=216:-1,drawtext=text=%{pts\\:hms}:x=6:y=6:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.5,tile=5x' + Math.ceil(seconds / 10);

/** #2429: the guard (or SILENT_PAGE alone) in the page now, and in every page after it: a reload, or a course chosen by voice (its own address), made a page
 *  with sound and network again until the next 30 s. `send(method, params)` is one inspector connection; the promise holds only
 *  while that connection is open, so the caller keeps it open. True when the page that is there now has it. */
export async function keepGuard(send, what = GUARD) {
  await send('Page.enable');
  const kept = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { ${what} })();` });
  const now = await send('Runtime.evaluate', { expression: `(() => { ${what}; return true; })()`, returnByValue: true });
  return Boolean(kept?.result?.identifier) && now?.result?.result?.value === true;
}

/** #2433: questions no fixed rule answers (tests/android-ai-check.test.js holds them against the rules), so only the AI can. */
export const AI_QUESTIONS = ['瑜伽和跑步有什麼不一樣', '貓為什麼喜歡伸懶腰'];

/** In the page: what the app's own AI is asked and what it gives back, noted in window.__yoga2Asked. */
export const WATCH_AI = `const b = window.__yoga2NativeLLM; window.__yoga2Asked = [];
  if (b && !b.__watched) { b.__watched = true; const g = b.generate.bind(b); b.generate = async (r) => { const note = { kind: r?.kind ?? null, text: null }; window.__yoga2Asked.push(note);
    try { const a = await g(r); note.text = String(a?.text ?? ''); return a; } catch (e) { note.error = String(e?.code || e?.message || e); throw e; } }; } return Boolean(b);`;

/** Did the AI answer? Its own words are in the reply (four signs in a row at least), or it chose the command that ran. The
 *  coach's guidance, which the AI writes by itself, does not count. */
export function aiAnswered({ asked = [], reply = '', source = '' } = {}) {
  const plain = (t) => String(t ?? '').replace(/[^\p{L}\p{N}]/gu, ''), said = plain(reply);
  const gave = asked.filter((a) => a.kind !== 'guidance' && plain(a.text));
  if (!said || !gave.length) return false;
  if (source === 'ai') return true;
  return gave.some((a) => { const t = plain(a.text), n = Math.min(4, t.length); for (let i = 0; i + n <= t.length; i++) if (said.includes(t.slice(i, i + n))) return true; return false; });
}

/** The AI's load, by the words on the page: true, null (this device cannot have it, or nobody has agreed to the download) or false
 *  (it broke, or said nothing until the end: it was written down as skipped). */
export const aiLoaded = (status) => status?.startsWith('AI 對話已開啟') ? true : /需要先下載|空間不夠/.test(status ?? '') ? null : false;
