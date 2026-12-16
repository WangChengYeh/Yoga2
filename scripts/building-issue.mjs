// When the town's own tools are in the way of someone adding a building (src/buildings/README.md 「卡住了」):
// (or making a coach, coaches/README.md: the same, with the recipe)
//   npm run building-issue -- <id> <title>   writes test-results/building/issue.md: the parts the AI fills in, and the facts
//                                            (versions, what the checks say, the building's files). Sends nothing.
//   npm run building-issue -- --send         after the person has read it and said yes: opens it as an issue, once.
// Issues are public: the person's folder, e-mail addresses and keys are taken out, at writing and again at sending.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { platform, release, arch } from 'node:os';
import { pathToFileURL } from 'node:url';

export const REPO = 'WangChengYeh/Yoga2', MARK = '（AI 填：', LIMIT = 60000;
const ASK = { 發生什麼: '看到什麼、錯誤訊息，一兩句', 原本想要: '想做到什麼', 怎麼重現: '改了哪裡、跑哪個指令', 試過什麼: '換過哪些寫法、結果如何；覺得是哪個檔案的問題' };

/** Nothing of whose computer it is: home folders, e-mail addresses, keys. */
export const clean = text => text
  .replace(/(\/(?:Users|home)\/|[A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s'"`:)]+/g, '$1<me>')
  .replace(/\b(?:gh[pousr]_|github_pat_|sk-|hf_|AIza)[\w-]{10,}/g, '<key>')
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g, '<e-mail>');

/** What stops it being sent, in words; null when it may be. */
export function notReady(text) {
  if (text.includes(MARK)) return `還有沒填的：${text.split('\n').find(l => l.includes(MARK))}`;
  if (!/^# \[(蓋樓|教練)\] \S/.test(text)) return '第一行要是「# [蓋樓] 標題」或「# [教練] 標題」';
  return text.length > LIMIT ? `太長（${text.length} 個字，最多 ${LIMIT}）` : null;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const root = new URL('../', import.meta.url), file = new URL('test-results/building/issue.md', root), args = process.argv.slice(2), stop = text => { console.error(text); process.exit(1); };
  const run = (cmd, ...a) => { const r = spawnSync(cmd, a, { cwd: root, encoding: 'utf8' }); return r.error ? '' : `${r.stdout}${r.stderr}`.trim(); };
  if (args[0] === '--send') {
    if (!existsSync(file)) stop('沒有要送的。先寫：npm run building-issue -- <id> <標題>');
    const text = clean(await readFile(file, 'utf8')), why = notReady(text); if (why) stop(why);
    const [first, ...rest] = text.split('\n'), title = first.slice(2).trim(), body = new URL('test-results/building/issue-body.md', root); await writeFile(body, rest.join('\n').trim() + '\n');
    const r = spawnSync('gh', ['issue', 'create', '--repo', REPO, '--title', title, '--body-file', 'test-results/building/issue-body.md'], { cwd: root, encoding: 'utf8' });
    if (r.error || r.status) stop(`沒有送出：${r.error ? '沒有 GitHub CLI' : r.stderr.trim()}\n可以請人自己開：https://github.com/${REPO}/issues/new ，把 test-results/building/issue.md 的內容貼上。`);
    await rename(file, new URL('test-results/building/issue-sent.md', root)); console.log(r.stdout.trim()); process.exit(0);
  }
  const [id, ...words] = args, title = words.join(' ').trim(); if (!/^[a-z][a-z0-9-]*$/.test(id || '') || !title) stop('usage: npm run building-issue -- <id> <title>   |   npm run building-issue -- --send');
  const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8')), code = []; let room = 36000;
  for (const dir of ['buildings', 'venues', 'shows']) { const at = new URL(`src/${dir}/${id}.js`, root); if (!existsSync(at)) continue; const text = await readFile(at, 'utf8'), part = text.slice(0, room); room -= part.length; code.push(`<details><summary>src/${dir}/${id}.js</summary>\n\n\`\`\`js\n${part}${part.length < text.length ? '\n// … (cut)' : ''}\n\`\`\`\n\n</details>`); }
  const recipe = new URL(`coaches/${id}.json`, root), coach = existsSync(recipe); if (coach) code.push(`\`\`\`json\n${(await readFile(recipe, 'utf8')).slice(0, 6000)}\n\`\`\``);
  const checks = coach ? run(process.execPath, 'scripts/coach.mjs', id).slice(-5000) : existsSync(new URL(`src/shows/${id}.js`, root)) ? run(process.execPath, 'scripts/building.mjs', id, '--no-pictures').slice(-5000) : '（還沒有這棟樓的檔案）';
  await mkdir(new URL('test-results/building/', root), { recursive: true });
  await writeFile(file, clean(`# [${coach ? '教練' : '蓋樓'}] ${title}\n\n${Object.entries(ASK).map(([head, what]) => `## ${head}\n\n${MARK}${what}）\n`).join('\n')}\n## 環境\n\n- 版本：${version}（${run('git', 'rev-parse', '--short', 'HEAD') || '?'}）\n- 系統：${platform()} ${release()} ${arch()}，Node ${process.version}\n- ${run('ffmpeg', '-version').split('\n')[0].slice(0, 60) || '沒有 ffmpeg'}\n\n## 檢查的結果\n\n\`\`\`text\n${checks}\n\`\`\`\n\n## 檔案\n\n${code.join('\n\n') || '（沒有）'}\n`));
  console.log(`test-results/building/issue.md is written, nothing is sent.\n1. Fill in what is marked 「${MARK}…）」.\n2. See whether it is told already: gh issue list --repo ${REPO} --state all --search "[${coach ? '教練' : '蓋樓'}] <words>"\n3. Show the person what it says and ask. After a yes: npm run building-issue -- --send`);
}
