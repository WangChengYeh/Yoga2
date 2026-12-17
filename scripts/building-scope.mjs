// Only one's own building (src/buildings/README.md 「規定」): tells which changed files are not part of a new building.
//   judge(files)                                  used by npm run building, on what is changed in this folder
//   node scripts/building-scope.mjs --pull N      used by .github/workflows/building-scope.yml on a pull request from a
//                                                 fork: it reads the list of files from GitHub and runs none of them
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const REPO = 'WangChengYeh/Yoga2', KIT = /^src\/(show-kit\/|buildings\/kit\.js$)|^templates\/building\//;
/** The app's lists of its buildings, made by scripts/build-levels-index.mjs: in no pull request (issue 856), or everyone who builds changes the same file. */
export const LISTS = ['src/levels/chapters.js', 'src/levels/index.js', 'src/buildings/index.js'];

/**
 * files: [{ path, status: 'added' | 'modified' | 'removed' | 'renamed' }]. A building is the new ids among
 * src/levels/. Gives { ids, outside: [[path, why]] }; why is for the person's AI, so it says what to do instead.
 */
export function judge(files) {
  const ids = files.map(f => f.status === 'added' && f.path.match(/^src\/levels\/([a-z][a-z0-9-]*)\.js$/)?.[1]).filter(id => id && !['index', 'chapters'].includes(id)), outside = [];
  const own = new RegExp(`^(src/(levels|buildings|venues|shows)/(${ids.join('|') || '-'})\\.js|public/shows/(${ids.join('|') || '-'})/(audio\\.mp3|manifest\\.json)|packs/(${ids.join('|') || '-'})(\\.s)?\\.bin|docs/buildings/(${ids.join('|') || '-'})\\.jpg|tests/buildings/(${ids.join('|') || '-'})\\.test\\.js)$`);
  for (const { path, status } of files) {
    if (LISTS.includes(path)) { outside.push([path, `名單由 App 自己產生，不放進 PR，才不會和別人衝突。跑 npm run building-commit -- ${ids[0] || '<id>'} 就會拿掉`]); continue; }
    if (own.test(path) && status === 'added') continue;
    outside.push([path, KIT.test(path) ? '這是大家共用的積木和介面：缺什麼請開 issue（npm run building-issue），由作者加'
      : /^(src\/(levels|buildings|venues|shows)|public\/shows|packs|docs\/buildings)\//.test(path) ? `不是這棟新樓（${ids.join('、') || '沒有找到新的 src/levels/<id>.js'}）的檔案`
        : 'App 的檔案：一棟樓不用改它；想要新功能請開 issue（npm run building-issue）']);
  }
  return { ids, outside };
}

const gitIn = root => (...a) => { const r = spawnSync('git', ['-c', 'core.quotePath=false', ...a], { cwd: root, encoding: 'utf8' }); return r.status === 0 ? r.stdout : null; };
/** The commit this folder left the app's main at; null when git cannot tell (no history, no git). */
export function startOf(root) {
  const git = gitIn(root), remote = (git('remote', '-v') || '').split('\n').find(l => new RegExp(`[:/]${REPO}(\\.git)?\\s`, 'i').test(l))?.split(/\s/)[0];
  return remote ? (git('merge-base', 'HEAD', `${remote}/main`) || '').trim() || null : null;
}
/** What is changed in this folder since then; null when git cannot tell. The lists count only when committed: the tools make them here. */
export function changedHere(root) {
  const git = gitIn(root), from = startOf(root); if (!from) return null;
  const names = { A: 'added', M: 'modified', D: 'removed', R: 'renamed', T: 'modified' };
  const tracked = (git('diff', '--name-status', '--no-renames', from) || '').split('\n').filter(Boolean).map(l => { const [s, path] = l.split('\t'); return { path, status: names[s[0]] || 'modified' }; });
  const fresh = (git('ls-files', '--others', '--exclude-standard') || '').split('\n').filter(Boolean).map(path => ({ path, status: 'added' }));
  const listed = new Set((git('diff', '--name-only', from, 'HEAD', '--', ...LISTS) || '').split('\n'));
  return [...tracked, ...fresh].filter(f => !LISTS.includes(f.path) || listed.has(f.path));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const n = process.argv[process.argv.indexOf('--pull') + 1]; if (!/^\d+$/.test(n || '')) { console.error('usage: node scripts/building-scope.mjs --pull <number>'); process.exit(2); }
  const r = spawnSync('gh', ['api', '--paginate', `repos/${REPO}/pulls/${n}/files?per_page=100`, '--jq', '.[] | {path: .filename, status}'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status) { console.error(r.stderr || 'GitHub CLI is not here'); process.exit(2); }
  const { ids, outside } = judge(r.stdout.split('\n').filter(Boolean).map(l => JSON.parse(l)));
  // Names come from the pull request: shown as plain text, never as commands to the workflow (::…::) or as markup.
  const plain = s => s.replace(/[^\p{L}\p{N} ._/()（）、：，；<>-]/gu, '?').replaceAll('::', '?');
  const text = outside.length ? `這個 PR 改到自己的樓以外的 ${outside.length} 個檔案：\n\n${outside.map(([path, why]) => `- ${plain(path)}\n  ${plain(why)}`).join('\n')}\n\n規定在 src/buildings/README.md 的「規定」。先 git fetch，再把這些檔案還原成 main 的樣子。`
    : `只加了自己的樓：${ids.map(plain).join('、')}`;
  console.log(text); if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, '```text\n' + text + '\n```\n');
  process.exit(outside.length ? 1 : 0);
}
