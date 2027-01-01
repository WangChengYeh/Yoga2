// Everything a new Luna must pass before she is merged, in one command (docs/GLB_TESTS.md; ChengYeh, 2026-12-31: 「Checker 你寫，ChatGPT 跑過就merge」).
//   node scripts/luna-check.mjs --again second.glb [--may 'below the chin' …] [--pictures folder] [--smile] [--only 2,6]
//   --again     the GLB the program made the second time: it must be the same file
//   --may       what was meant to change, one --may for each (tools/coach-glb/same_but.py)
//   --pictures  the folder with ai-front.png, ai-45.png and ai-side.png (default: those of the last face)
//   --smile     the pictures smile
//   --only      these numbers alone, while mending; that is never a pass
// Prints a table for the pull request, also in test-results/luna-check/result.md; what each step said is beside it. Exit code 0 only when all passed.
// What a step cannot run is 「沒跑」, and that is not a pass either. PYTHON names another python3.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LUNA = 'public/models/luna-v2.glb', OUT = 'test-results/luna-check';
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const count = (text, what) => Number(text.match(new RegExp(`^(?:#|ℹ) ${what} (\\d+)`, 'm'))?.[1] ?? NaN);
/** Did it pass? { code, text } of a command → '' when it did, else why not. */
export const JUDGE = {
  exit: ({ code }) => (code === 0 ? '' : `結束碼 ${code}`),
  ok: ({ code, text }) => (code === 0 && text.includes("the coach's GLB is OK") ? '' : text.match(/^\d+ rule\(s\) not met$/m)?.[0] || `結束碼 ${code}`),
  tests: ({ code, text }) => { const fail = count(text, 'fail'); return code === 0 && fail === 0 ? '' : Number.isNaN(fail) ? `結束碼 ${code}` : `fail ${fail}`; },
  slow: (r) => JUDGE.tests(r) || (count(r.text, 'skipped') <= 1 ? '' : `skipped ${count(r.text, 'skipped')}`),
};
/** What npm run check left: { late: files that only took over their 5 s (a busy or slow computer), failed: whether anything really failed }. */
export function late(text) {
  const bad = [...text.matchAll(/^not ok \d+ - (.*)\n[\s\S]*?failureType: '(\w+)'/gm)].map(([, name, why]) => ({ name, slow: why === 'testTimeoutFailure' && /^tests\/.*\.test\.js$/.test(name) }));
  return { late: [...new Set(bad.filter((b) => b.slow).map((b) => b.name))], failed: !bad.length || bad.some((b) => !b.slow) || /^# fail [1-9]/m.test(text) };
}
/** The last line: may she be merged? Only when every step was run and passed. */
export function verdict(rows, all = true) {
  const bad = rows.filter((r) => r.state === '沒過'), not = rows.filter((r) => r.state === '沒跑');
  if (bad.length) return { code: 1, text: `不能合併：${bad.map((r) => `第 ${r.n} 項`).join('、')}沒過` };
  if (not.length) return { code: 1, text: `還不能合併：${not.map((r) => `第 ${r.n} 項`).join('、')}沒跑` };
  return all ? { code: 0, text: '全部過了，可以合併' } : { code: 1, text: '這幾項過了，還要不加 --only 全部跑一次' };
}

function main(args) {
  const all = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : [])), one = (name) => all(name)[0];
  const known = new Set(['--again', '--may', '--pictures', '--only']); for (let i = 0; i < args.length; i++) { if (args[i] === '--smile') continue; if (!known.has(args[i]) || args[i + 1] === undefined) { console.error(`不認得：${args[i]}`); process.exit(2); } i++; }
  const only = one('only')?.split(',').map(Number), pictures = one('pictures') || 'tools/coach-glb/luna_chin_2230', smile = args.includes('--smile') || !one('pictures'), python = process.env.PYTHON || 'python3';
  const env = { ...process.env }; delete env.PYTHONPATH; mkdirSync(OUT, { recursive: true });
  const before = join(OUT, 'before.glb'), git = spawnSync('git', ['show', `origin/main:${LUNA}`], { maxBuffer: 1 << 28 }); if (git.status !== 0) { console.error('讀不到 origin/main 的 Luna：先跑 git fetch origin main'); process.exit(2); } writeFileSync(before, git.stdout);
  const now = sha(LUNA), pic = (n) => join(pictures, `ai-${n}.png`), views = join(OUT, 'views'), rows = [];
  // One step: its commands one after another; the first that does not pass is told.
  const step = (n, what, commands, { judge = JUDGE.exit, missing = '', excuse = null, again = null } = {}) => {
    if (only && !only.includes(n)) return; let state = '過', why = '', log = '';
    if (missing) { state = '沒跑'; why = missing; } else for (const [bin, ...rest] of commands) {
      const r = spawnSync(bin, rest, { env, encoding: 'utf8', maxBuffer: 1 << 28 }), text = `${r.stdout || ''}${r.stderr || ''}`; log += `$ ${[bin, ...rest].join(' ')}\n${text}\n`;
      if (r.error || /ModuleNotFoundError|Set CHROMIUM_BIN/.test(text)) { state = '沒跑'; why = r.error?.message || text.match(/ModuleNotFoundError.*|Set CHROMIUM_BIN.*/)[0]; break; }
      let bad = judge({ code: r.status, text }); if (bad && again) { const more = again(text); if (more) { log += more.log; bad = more.bad; why = more.why; } }
      if (bad) { const let_ = excuse?.(); state = let_ ? '過' : '沒過'; why = let_ ? `${let_}（${bad}）` : bad; break; }
    }
    writeFileSync(join(OUT, `${n}.log`), log); rows.push({ n, what, state, why }); console.log(`${state}　${n} ${what}${why ? `：${why}` : ''}`);
  };
  const again = one('again');
  step(1, '同一支程式做兩次，檔案相同', [], { missing: again ? '' : '沒有給 --again <第二次做的.glb>' });
  if (again && rows[0]?.n === 1 && sha(again) !== now) Object.assign(rows[0], { state: '沒過', why: '兩次的 SHA-256 不同' }), console.log('沒過　1 兩次的 SHA-256 不同');
  step(2, '模型的規則（glb-ok）', [['node', 'scripts/glb-ok.mjs', LUNA]], { judge: JUDGE.ok });
  step(3, '只改了打算改的（same_but）', [[python, 'tools/coach-glb/same_but.py', before, LUNA, ...all('may').flatMap((m) => ['--may', m])]]);
  step(4, '嘴唇片', [[python, 'tools/coach-glb/luna_chin_2230/lip_cover.py', LUNA]]);
  step(5, '牙齒', [[python, 'tools/coach-glb/teeth_rays.py', LUNA]]);
  step(6, '站姿：前傾和手臂', [['node', 'scripts/coach/stand.mjs', before, LUNA, join(OUT, 'stand')]]);
  step(7, '跟真人比', [['node', 'scripts/real-body.mjs', LUNA, '--write'], ['node', 'scripts/bent-body.mjs', LUNA, '--write']]);
  step(8, '臉的輪廓', [['node', 'scripts/coach-outline.mjs', '--record', '--pictures', `${pic('45')},${pic('side')}`]], { missing: [pic('45'), pic('side')].filter((f) => !existsSync(f)).join('、') && `沒有參考圖 ${pictures}` });
  step(9, '跟三張參考圖比頭', [['node', 'tools/coach-glb/render_views.mjs', LUNA, views, ...(smile ? ['--smile'] : [])], [python, 'tools/coach-glb/compare_views.py', views, '--pic-front', pic('front'), '--pic45', pic('45'), '--pic90', pic('side'), '--record']],
    { missing: existsSync(pic('front')) ? '' : `沒有參考圖 ${pictures}`, excuse: () => readFileSync('tests/face-match.test.js', 'utf8').includes(`BEFORE = '${now}'`) && '有沒過的，照 GLB_TESTS.md 第四節放行' });
  step(10, '網頁做得起來', [['npm', 'run', 'build']]);
  step(11, '每個姿勢和第二個人的顏色', [['npm', 'run', 'test:pose-sheet']]);
  step(12, '要看的圖都出來了', [['npm', 'run', 'coach', '--', LUNA], ['npm', 'run', 'test:pose-review'], ['node', 'scripts/building-pictures.mjs', 'ring-1']]);
  // The 5 s are for GitHub's machines, which hold her to them again: here a file that was only late is run once more, alone and with a minute.
  const alone = (text) => { const l = late(text); if (l.failed) return null; let log = '', wrong = []; for (const f of l.late) { const r = spawnSync(process.execPath, ['--test', '--test-timeout=60000', f], { env, encoding: 'utf8', maxBuffer: 1 << 28 }); log += `$ once more alone: ${f}\n${r.stdout}${r.stderr}\n`; if (r.status !== 0) wrong.push(f); } return { log, bad: wrong.length ? `單獨重跑還是沒過：${wrong.join('、')}` : '', why: `${l.late.length} 個檔案太慢，單獨重跑都過` }; };
  step(13, '單元測試（npm run check）', [['npm', 'run', 'check']], { judge: ({ code, text }) => (code === 0 ? '' : `結束碼 ${code}，${count(text, 'fail') || '有'}沒過`), again: alone });
  step(14, '慢的測試（test:slow）', [['npm', 'run', 'test:slow']], { judge: JUDGE.slow });
  step(15, '全身關節、瑜伽與舞蹈（Lean 4）', [['node', 'tools/coach-glb/body-lab/joints/release.mjs']],
    { judge: ({ code, text }) => code === 0 && text.includes('LUNA_JOINTS_VERIFIED ' + now) ? '' : '完整報告或 Lean 4 驗證未通過' });
  if (sha(LUNA) !== now) { console.error('跑到一半 Luna 被換掉了，重跑'); process.exit(1); }
  const end = verdict(rows, !only), table = `Luna \`${now}\`\n\n| # | 檢查 | 結果 | 說明 |\n|---|---|---|---|\n${rows.map((r) => `| ${r.n} | ${r.what} | ${r.state} | ${r.why.replaceAll('|', '／')} |`).join('\n')}\n\n**${end.text}**\n`;
  writeFileSync(join(OUT, 'result.md'), table); console.log(`\n${table}\n每一項說了什麼：${resolve(OUT)}`); process.exit(end.code);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
