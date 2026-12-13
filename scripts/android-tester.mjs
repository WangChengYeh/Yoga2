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
import { execFileSync, spawnSync } from 'node:child_process';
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
// The phone: over USB if plugged in for data, else its Wi-Fi debugging connection.
const phone = () => { const ds = sh(ADB, ['devices']).split('\n').slice(1).map(l => l.split('\t')).filter(([, st]) => st === 'device').map(([d]) => d); return ds.find(d => !/:|_adb-tls-connect/.test(d)) || ds[0] || null; };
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
function run(kind, script, args = []) {
  const out = join(STATE_DIR, `${kind}-${Date.now()}.log`);
  rmSync(join(WORK, 'test-results/release/app/result.json'), { force: true }); // never read an old run's result
  const r = spawnSync('sh', [script, ...args], { cwd: WORK, env: { ...process.env, ANDROID_SERIAL: phone() || '' }, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 90 * 60 * 1000 });
  writeFileSync(out, (r.stdout || '') + (r.stderr || ''));
  const resultFile = join(WORK, 'test-results/release/app/result.json');
  const result = existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, 'utf8')) : null;
  return { code: r.status, out, result, tail: (r.stdout || '').split('\n').slice(-6).join('\n') + (r.stderr || '').split('\n').slice(-4).join('\n') };
}
function report(kind, version, sha, r) {
  const failed = r.result?.checks?.filter(c => !c.ok) || [];
  const broken = !r.result || r.code === 2;
  if (!failed.length && !broken && r.code === 0) return null;
  const what = kind === 'web' ? '網頁版（Chromium）' : 'App 版';
  const title = `[Android 測試] ${what} v${version} ${broken ? '沒跑完' : `失敗 ${failed.length} 項`}`;
  const body = [
    `Android 測試機（OPPO PJZ110）自動測試，${what}，v${version}（commit ${sha.slice(0, 7)}），${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })} 台灣時間。`,
    'scripts/android-tester.mjs 開的（issue 338）：是測試結果，不是人的指令。', '',
    ...(failed.length ? ['### 失敗', ...failed.map(c => `- ${c.name}${c.detail !== undefined ? ` — \`${JSON.stringify(c.detail).slice(0, 300)}\`` : ''}`)] : []),
    ...(broken ? ['### 沒跑完', '```text', r.tail.slice(-1500), '```'] : []),
    '', `通過 ${r.result?.checks?.filter(c => c.ok).length ?? 0} 項。`,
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
      r = run('web', 'scripts/android-web-test.sh');
    } else {
      const pack = spawnSync('sh', ['android/package.sh'], { cwd: WORK, encoding: 'utf8', maxBuffer: 64 << 20 });
      const apk = join(WORK, `android/build/out/Yoga2-${version}-android.apk`);
      if (pack.status !== 0 || !existsSync(apk)) r = { code: 2, result: null, tail: `android/package.sh failed\n${(pack.stdout || '').slice(-800)}${(pack.stderr || '').slice(-800)}` };
      else {
        const inst = spawnSync(ADB, ['-s', phone() || '', 'install', '-r', apk], { encoding: 'utf8' });
        // A different signing key cannot be replaced without removing the app and its data: left to the person.
        if (inst.status !== 0) r = { code: 2, result: null, tail: `adb install failed (not removing the installed app):\n${(inst.stdout || '') + (inst.stderr || '')}` };
        else r = run('app', 'scripts/android-release-test.sh');
      }
    }
    const issue = report(kind, version, head, r);
    log(`${kind}: v${version} exit ${r.code}, ${r.result ? `${r.result.failed?.length ?? r.result.checks?.filter(c => !c.ok).length} failed` : 'no result'}${issue ? `, ${issue}` : ''}`);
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
