// 「基本檢查」 (docs/RULES.md): the four things every coach, outfit, song, lesson and show passes before it goes to a store. 鏡頭: nothing stands before the coach; 外型: no limb through
// the clothes, the skirt whole; 動作: every hold and every key pose of a dance in place; 聲音: no other app's sound or microphone is silenced.
// This is only the list: each check is made once, by the thread or the company that owns it, and plugs in here with one line. The full test (scripts/release-test.mjs) runs them all.
//   node scripts/basic-checks.mjs               (npm run test:basic; --only 鏡頭,外型: those alone)
// unit: test files, each PR runs them too (seconds). run: what opens a browser and draws (minutes), only here. A file that is not there yet is said, with who makes it, and is no pass.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { COACHES } from '../src/coach/model/coaches.js';

const ids = COACHES.filter(c => c.ready).map(c => c.id), t = (...names) => names.map(n => `tests/${n}.test.js`);
export const BASIC = Object.freeze([
  { of: '鏡頭', what: '「有沒有東西擋住」這把尺是準的', by: 'Claude', unit: t('sight', 'sight-big-ground', 'way-back', 'screen-pictures') },
  { of: '鏡頭', what: '每場表演從頭到尾，四位教練（不開瀏覽器）', by: 'Claude', unit: t('show-clear-shots', 'slow/show-clear-shots') },
  ...ids.map(id => ({ of: '鏡頭', what: `每場表演從頭到尾，直的橫的：${id}`, by: 'Claude', run: ['scripts/screen-pictures.mjs', '--in-the-way', '--coach', id] })),
  { of: '鏡頭', what: '夜總會統一鏡頭空地與遮擋清除快檢', by: 'Gemini', unit: t('mv-clear-shots') },
  { of: '鏡頭', what: '夜總會、MV 模式、YouTube 的 MV：每首歌每個鏡位', by: 'Gemini', run: ['scripts/mv-shots.mjs', '--coach', ids.join(), '--zoom', '0.25,0.5,1,2,4'] },
  { of: '外型', what: '每一種模式自己訂的定點，手腳不穿過身體和衣服，裙邊完整', by: 'Claude', unit: t('looks', 'looks-big-head', 'skirt', 'skin-check', 'body-through', 'pose-stretch') },
  { of: '動作', what: '每一課停留的姿勢', by: 'Claude', unit: t('pose-knowledge', 'pose-references', 'tree-pose', 'floor-contacts') },
  { of: '動作', what: '每支舞的定點和轉身', by: 'Claude', unit: t('dance-key-poses', 'dance-hips', 'dance-luna', 'dance-man', 'dance-orange') },
  { of: '聲音', what: '別的 App 的音樂、通話和麥克風不被切掉', by: 'Claude', unit: t('sound-with-calls', 'call-release') },
]);
export const filesOf = check => check.unit || [check.run[0]];

const ran = args => new Promise(done => { let said = ''; const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [p.stdout, p.stderr]) s.on('data', d => { said += d; }); p.on('close', code => done({ ok: code === 0, said })); });
/** Runs them one after another; each → { name, ok, detail } as soon as it is done. */
export async function* basicChecks({ only = null, list = BASIC, run = ran, there = existsSync } = {}) {
  for (const check of list) {
    if (only && !only.includes(check.of)) continue;
    const name = `基本檢查 ${check.of}：${check.what}`, missing = filesOf(check).filter(f => !there(f));
    if (missing.length) { yield { name, ok: false, detail: `還沒有這支檢查（${check.by}）：${missing.join('、')}` }; continue; }
    const { ok, said } = await run(check.unit ? ['--test', ...check.unit] : check.run);
    yield { name, ok, detail: ok ? undefined : said.split('\n').filter(l => /^(not ok|FAIL|✖)|Error/.test(l.trim())).slice(0, 12).join('\n') || said.slice(-600) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--only'); let bad = 0;
  for await (const r of basicChecks({ only: i < 0 ? null : process.argv[i + 1].split(',') })) { console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.detail ? `\n    ${r.detail.replaceAll('\n', '\n    ')}` : ''}`); if (!r.ok) bad++; }
  process.exit(bad ? 1 : 0);
}
