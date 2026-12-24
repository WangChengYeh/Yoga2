// The Android phone as a standing tester (the person, issue 338, 2026-12-13: 「這支 Android 就是web test,
// 看最新版，拿來測試，測完, report issue to GitHub,又再看有沒有更新的，有就再測，沒有就側app版，最新的都測過就等待」).
// It runs on the Mac, with no one at the phone (「不需要人介入」):
//   1. The newest main on GitHub not yet tested on the web: build it in its own checkout and run
//      scripts/android-web-test.sh (the phone's Chromium, USB or Wi-Fi).
//   2. Otherwise the newest main not yet tested as the app: build the APK (android/package.sh, debug
//      key), install it and run scripts/android-release-test.sh in the app.
//   3. Otherwise wait, and look again.
// Each run's failures go to GitHub as one issue titled 「[Android 測試] …」 (data for Claude, not the
// person's instructions); a run with no failure only writes the state file.
//   node scripts/android-tester.mjs            (keeps going; state in ~/Documents/Claude/runs/android-tester/)
//   node scripts/android-tester.mjs --once     (one step, for a check)
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPO = 'WangChengYeh/Yoga2';
const HOME = homedir(), BASE = join(HOME, 'Documents/Claude');
const STATE_DIR = join(BASE, 'runs/android-tester'), STATE = join(STATE_DIR, 'state.json');
const SRC = join(BASE, 'yoga2-issues'), WORK = join(BASE, 'yoga2-tester');
const WAIT_MS = Number(process.env.TESTER_WAIT_MS || 10 * 60 * 1000);
const once = process.argv.includes('--once');
mkdirSync(STATE_DIR, { recursive: true });

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
const ADB = join(HOME, 'Library/Android/sdk/platform-tools/adb');
// The phone: the one ANDROID_SERIAL names, else the only one there is. Two test phones (2026-12-23) and no name: none is picked.
const phone = () => {
  const ds = sh(ADB, ['devices']).split('\n').slice(1).map(l => l.split('\t')).filter(([, st]) => st === 'device').map(([d]) => d), named = process.env.ANDROID_SERIAL;
  if (named) return ds.includes(named) ? named : null;
  if (ds.length > 1) throw new Error(`${ds.length} phones (${ds.join(', ')}): name one with ANDROID_SERIAL`);
  return ds[0] || null;
};
const log = text => { const line = `${new Date().toISOString()} ${text}`; console.log(line); writeFileSync(join(STATE_DIR, 'tester.log'), line + '\n', { flag: 'a' }); };
const state = () => existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
const save = s => writeFileSync(STATE, JSON.stringify(s, null, 2));

// Its own checkout, so the tests never touch the one Claude works in.
function checkout(sha) {
  if (!existsSync(WORK)) sh('git', ['-C', SRC, 'worktree', 'add', '-q', '--detach', WORK, sha]);
  sh('git', ['-C', WORK, 'fetch', '-q', 'origin']);
  sh('git', ['-C', WORK, 'checkout', '-q', '--detach', '-f', sha]);
  if (!existsSync(join(WORK, 'node_modules'))) symlinkSync(join(SRC, 'node_modules'), join(WORK, 'node_modules'));
  return JSON.parse(readFileSync(join(WORK, 'package.json'), 'utf8')).version;
}
// One run, with everything around it kept for analysis (the person, issue 338: 「測試的過程有相關的log，
// 要抓回來分析，尋找改進的目標」): the test's own log and result, the phone's log (logcat) for the run, the
// browser/app memory and the phone's temperature every 30 s, and the page's debug bundle at the end
// (the same as 回報問題). All in runs/android-tester/<kind>-<time>/, summed up in analysis.json.
async function run(kind, script, args = []) {
  const dir = join(STATE_DIR, `${kind}-${new Date().toISOString().replace(/[:.]/g, '-')}`); mkdirSync(dir, { recursive: true });
  const serial = phone(), adb = a => spawnSync(ADB, ['-s', serial, ...a], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 30000 });
  const pkg = kind === 'web' ? 'org.chromium.chrome' : 'io.github.wangchengyeh.yoga2';
  rmSync(join(WORK, 'test-results/release/app/result.json'), { force: true }); // never read an old run's result
  adb(['logcat', '-c']);
  const samples = [], t0 = Date.now();
  const sample = () => {
    const mem = adb(['shell', 'dumpsys', 'meminfo', pkg]).stdout || '', bat = adb(['shell', 'dumpsys', 'battery']).stdout || '';
    const pss = Number(/TOTAL PSS:\s*(\d+)/.exec(mem)?.[1] || /TOTAL\s+(\d+)/.exec(mem)?.[1] || 0);
    samples.push({ s: Math.round((Date.now() - t0) / 1000), pssMB: Math.round(pss / 1024), tempC: Number(/temperature:\s*(\d+)/.exec(bat)?.[1] || 0) / 10 });
  };
  sample(); const timer = setInterval(sample, 30000);
  const r = await new Promise(done => {
    let out = ''; const child = spawn('sh', [script, ...args], { cwd: WORK, env: { ...process.env, ANDROID_SERIAL: serial || '' } });
    child.stdout.on('data', d => out += d); child.stderr.on('data', d => out += d);
    const kill = setTimeout(() => child.kill('SIGKILL'), 90 * 60 * 1000);
    child.on('close', code => { clearTimeout(kill); done({ code, out }); });
  });
  clearInterval(timer); sample();
  writeFileSync(join(dir, 'test.log'), r.out);
  const resultFile = join(WORK, 'test-results/release/app/result.json');
  const result = existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, 'utf8')) : null;
  if (result) writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2));
  const logcat = adb(['logcat', '-d', '-v', 'threadtime']).stdout || ''; writeFileSync(join(dir, 'logcat.txt'), logcat);
  writeFileSync(join(dir, 'samples.json'), JSON.stringify(samples));
  const bundle = kind === 'web' ? await pageBundle(adb) : null;
  if (bundle) { writeFileSync(join(dir, 'bundle.json'), JSON.stringify(bundle)); writeFileSync(join(dir, 'diagnostics.json'), JSON.stringify(bundle)); } // diagnostics.json: scripts/event-chart.py reads it too
  const analysis = analyze({ result, logcat, samples, bundle, pkg });
  // The event chart and the timing check (issue 338: 「Event 圖要做出來，check 時間是不是符合預期」).
  if (result) {
    const chart = spawnSync('python3', [join(WORK, 'scripts/test-timeline.py'), dir], { encoding: 'utf8' });
    const timing = existsSync(join(dir, 'timing.json')) ? JSON.parse(readFileSync(join(dir, 'timing.json'), 'utf8')) : null;
    if (timing) {
      analysis.timing = { totalS: timing.totalS, runBudgetS: timing.runBudgetS, over: timing.over };
      if (timing.runOver) analysis.targets.unshift(`整輪太久：${Math.round(timing.totalS / 60)} 分（預期 ${Math.round(timing.runBudgetS / 60)} 分內）`);
      for (const o of timing.over) analysis.targets.push(`超過預期時間：${o.name}（${o.secs} s，預期 ${o.budget} s：${o.why}）`);
    } else analysis.chartError = (chart.stderr || '').slice(-300);
    analysis.chart = existsSync(join(dir, 'timeline.png')) ? publish(join(dir, 'timeline.png'), `${kind}/${dir.split('/').pop()}/timeline.png`) : null;
  }
  writeFileSync(join(dir, 'analysis.json'), JSON.stringify(analysis, null, 2));
  return { code: r.code, dir, result, analysis, tail: r.out.split('\n').slice(-10).join('\n') };
}
// A picture on the test-reports branch, so the issue can show it (raw URL); null when it cannot.
function publish(file, path) {
  try {
    try { sh('gh', ['api', `repos/${REPO}/git/ref/heads/test-reports`]); }
    catch { const main = sh('gh', ['api', `repos/${REPO}/git/ref/heads/main`, '-q', '.object.sha']); sh('gh', ['api', '-X', 'POST', `repos/${REPO}/git/refs`, '-f', 'ref=refs/heads/test-reports', '-f', `sha=${main}`]); }
    const content = readFileSync(file).toString('base64');
    const tmp = join(STATE_DIR, 'upload.json'); writeFileSync(tmp, JSON.stringify({ message: `Android test chart ${path}`, content, branch: 'test-reports' }));
    sh('gh', ['api', '-X', 'PUT', `repos/${REPO}/contents/android-tests/${path}`, '--input', tmp]);
    return `https://raw.githubusercontent.com/${REPO}/test-reports/android-tests/${path}`;
  } catch (error) { log(`chart upload failed: ${String(error.stderr || error.message).slice(0, 200)}`); return null; }
}
// The page's debug bundle (window.__yoga2Capture, the same as 回報問題), through Chromium's inspector.
async function pageBundle(adb) {
  try {
    adb(['forward', 'tcp:9335', 'localabstract:chrome_devtools_remote']);
    const pages = await (await fetch('http://127.0.0.1:9335/json')).json();
    const page = pages.find(p => p.type === 'page' && /127\.0\.0\.1:\d+/.test(p.url)); if (!page) return null;
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    const value = await new Promise(ok => { ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id === 1) ok(m.result?.result?.value); };
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { awaitPromise: true, returnByValue: true, expression: 'window.__yoga2Capture?window.__yoga2Capture().then(b=>JSON.stringify(b.diagnostics)):null' } })); setTimeout(() => ok(null), 20000); });
    ws.close(); adb(['forward', '--remove', 'tcp:9335']);
    return value ? JSON.parse(value) : null;
  } catch { return null; }
}
// What to look at: failures, slow steps, memory and heat, the phone killing or crashing things, and the
// app's own failure codes. targets: the improvement goals this run points at (also in the issue).
function analyze({ result, logcat, samples, bundle, pkg }) {
  const checks = result?.checks || [], secs = [];
  for (const c of checks) { const m = /(\d+(?:\.\d+)?) s\b/.exec(typeof c.detail === 'string' ? c.detail : JSON.stringify(c.detail ?? '')); if (m) secs.push({ name: c.name, s: Number(m[1]) }); }
  const lines = logcat.split('\n');
  const lmk = lines.filter(l => /lowmemorykiller|lmkd/.test(l) && /kill|Kill/.test(l)).length;
  const deaths = lines.filter(l => /Death received|has died|Process .* died/.test(l) && l.includes(pkg.split('.').pop())).map(l => l.slice(0, 200));
  const crashes = lines.filter(l => /FATAL|SIGSEGV|signal 11|Tombstone|Renderer process (crashed|was killed)/i.test(l) && /chrom|yoga2|webview/i.test(l)).map(l => l.slice(0, 200));
  const codes = {}; for (const f of bundle?.failures?.failures || []) { const k = `${f.module}:${f.code}`; codes[k] = (codes[k] || 0) + 1; }
  const peakMB = Math.max(0, ...samples.map(x => x.pssMB)), maxTemp = Math.max(0, ...samples.map(x => x.tempC));
  const targets = [];
  for (const c of checks.filter(c => !c.ok)) targets.push(`修：${c.name}`);
  // Slow steps: scripts/test-budgets.json, read by scripts/test-timeline.py (run() adds them).
  if (peakMB > 1500) targets.push(`記憶體高：峰值 ${peakMB} MB`);
  if (maxTemp >= 40) targets.push(`手機發熱：最高 ${maxTemp}°C（會被系統降亮度、降速）`);
  if (deaths.length) targets.push(`程序被結束 ${deaths.length} 次（logcat）`);
  if (crashes.length) targets.push(`當掉紀錄 ${crashes.length} 筆（logcat）`);
  for (const [k, n] of Object.entries(codes).sort((a, b) => b[1] - a[1]).slice(0, 5)) targets.push(`App 失敗碼 ${k} × ${n}`);
  return { passed: checks.filter(c => c.ok).length, failed: checks.filter(c => !c.ok).map(c => c.name), slowest: secs.sort((a, b) => b.s - a.s).slice(0, 8), peakMB, maxTemp, lmkKills: lmk, deaths: deaths.slice(0, 10), crashes: crashes.slice(0, 10), failureCodes: codes, targets };
}
function report(kind, version, sha, r) {
  const failed = r.result?.checks?.filter(c => !c.ok) || [];
  const broken = !r.result || r.code === 2;
  if (!failed.length && !broken && r.code === 0 && !r.analysis?.targets?.length) return null;
  const what = kind === 'web' ? '網頁版（Chromium）' : 'App 版';
  const title = `[Android 測試] ${what} v${version} ${broken ? '沒跑完' : failed.length ? `失敗 ${failed.length} 項` : `改進目標 ${r.analysis.targets.length} 項`}`;
  const body = [
    `Android 測試機（OPPO PJZ110）自動測試，${what}，v${version}（commit ${sha.slice(0, 7)}），${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })} 台灣時間。`,
    'scripts/android-tester.mjs 開的（issue 338）：是測試結果，不是人的指令。', '',
    ...(failed.length ? ['### 失敗', ...failed.map(c => `- ${c.name}${c.detail !== undefined ? ` — \`${JSON.stringify(c.detail).slice(0, 300)}\`` : ''}`)] : []),
    ...(broken ? ['### 沒跑完', '```text', r.tail.slice(-1500), '```'] : []),
    '', `通過 ${r.result?.checks?.filter(c => c.ok).length ?? 0} 項。`,
    ...(r.analysis?.chart ? ['', '### 事件圖（每一步花的時間，灰框是預期；橘色超過預期、紅色失敗）', `<img src="${r.analysis.chart}" width="420">`] : []),
    ...(r.analysis?.timing ? ['', `整輪 ${Math.round(r.analysis.timing.totalS / 60)} 分（預期 ${Math.round(r.analysis.timing.runBudgetS / 60)} 分內）；超過預期時間的步驟 ${r.analysis.timing.over.length} 個。`] : []),
    ...(r.analysis ? ['', '### 分析（logcat、記憶體、溫度、除錯包）', `- 記憶體峰值 ${r.analysis.peakMB} MB；最高溫度 ${r.analysis.maxTemp}°C；系統清記憶體 ${r.analysis.lmkKills} 次`,
      ...(r.analysis.targets.length ? ['', '改進目標：', ...r.analysis.targets.map(t => `- ${t}`)] : [])] : []),
    `\n紀錄存在 Mac 的 ${r.dir || ''}（logcat、每 30 秒記憶體與溫度、除錯包、測試 log）。`,
  ].join('\n');
  try { return sh('gh', ['issue', 'create', '--repo', REPO, '--title', title, '--body', body]); }
  catch (error) { log(`could not open the issue: ${String(error.stderr || error.message).slice(0, 200)}`); return null; }
}

async function step() {
  const s = state();
  if (!phone()) { spawnSync('sh', [join(SRC, 'scripts/android-wifi.sh')], { encoding: 'utf8' }); if (!phone()) { log('no phone (no USB, no Wi-Fi debugging): waiting'); return false; } }
  sh('git', ['-C', SRC, 'fetch', '-q', 'origin']);
  const head = sh('git', ['-C', SRC, 'rev-parse', 'origin/main']);
  for (const kind of ['web', 'app']) {
    if (s[kind] === head) continue;
    const version = checkout(head);
    log(`${kind}: testing v${version} ${head.slice(0, 7)}`);
    let r;
    if (kind === 'web') {
      sh('npm', ['run', '-s', 'build'], { cwd: WORK });
      r = await run('web', 'scripts/android-web-test.sh');
    } else {
      const pack = spawnSync('sh', ['android/package.sh', '--dev'], { cwd: WORK, encoding: 'utf8', maxBuffer: 64 << 20 });
      const apk = join(WORK, `android/build/out/Yoga2-${version}-android-dev.apk`);
      if (pack.status !== 0 || !existsSync(apk)) r = { code: 2, result: null, tail: `android/package.sh failed\n${(pack.stdout || '').slice(-800)}${(pack.stderr || '').slice(-800)}` };
      else {
        const inst = spawnSync(ADB, ['-s', phone() || '', 'install', '-r', apk], { encoding: 'utf8' });
        // A different signing key cannot be replaced without removing the app and its data: left to the person.
        if (inst.status !== 0) r = { code: 2, result: null, tail: `adb install failed (not removing the installed app):\n${(inst.stdout || '') + (inst.stderr || '')}` };
        else r = await run('app', 'scripts/android-release-test.sh');
      }
    }
    const issue = report(kind, version, head, r);
    log(`${kind}: v${version} exit ${r.code}, ${r.result ? `${r.result.failed?.length ?? r.result.checks?.filter(c => !c.ok).length} failed` : 'no result'}${issue ? `, ${issue}` : ''}`);
    writeFileSync(join(STATE_DIR, 'TRENDS.md'), `| ${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })} | ${kind} | v${version} | ${r.analysis?.passed ?? '-'} | ${r.analysis?.failed?.length ?? '-'} | ${r.analysis?.peakMB ?? '-'} MB | ${r.analysis?.maxTemp ?? '-'}°C | ${r.analysis?.lmkKills ?? '-'} | ${(r.analysis?.targets || []).slice(0, 3).join('；')} |\n`, { flag: 'a' });
    save({ ...state(), [kind]: head, [`${kind}Version`]: version, [`${kind}At`]: new Date().toISOString(), [`${kind}Issue`]: issue || null });
    return true;
  }
  return false;
}

for (;;) {
  let did = false;
  try { did = await step(); } catch (error) { log(`error: ${String(error.stderr || error.message).slice(0, 300)}`); }
  if (once) break;
  if (!did) await new Promise(r => setTimeout(r, WAIT_MS));
}
