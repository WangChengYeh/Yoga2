// npm run building-commit -- <id> ["message"]
// Commits one building: its own files and nothing else. Two people who build at the same time then share no file, and
// their pull requests never need a merge by hand (issue 856). The app's lists (LISTS in building-scope.mjs) are made
// here for looking at the town and made again by the app's author at a release, so they are put back as main has them.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { changedHere, judge, LISTS, startOf } from './building-scope.mjs';

const [id, ...words] = process.argv.slice(2), root = fileURLToPath(new URL('../', import.meta.url));
const stop = text => { console.error(text); process.exit(1); };
const git = (...a) => { const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' }); if (r.status) stop(`git ${a[0]}: ${(r.stderr || r.stdout || String(r.error)).trim()}`); return r.stdout; };
if (!/^[a-z][a-z0-9-]*$/.test(id || '') || !existsSync(`${root}src/levels/${id}.js`)) stop('usage: npm run building-commit -- <id> ["message"]');
const from = startOf(root); if (!from) stop('This folder does not know the app\'s main. Once: git remote add upstream https://github.com/WangChengYeh/Yoga2.git && git fetch upstream main');
git('checkout', from, '--', ...LISTS);
const mine = (changedHere(root) || []).filter(f => !LISTS.includes(f.path)), { ids, outside } = judge(mine), others = outside.map(([path]) => path);
if (!ids.includes(id)) stop(`${id} is not a new building here: is it in the app already?`);
const own = mine.map(f => f.path).filter(f => !others.includes(f)); git('add', '--', ...own);
const list = git('diff', '--cached', '--name-only', '-z').split('\0').filter(Boolean), strange = list.filter(f => !own.includes(f) && !LISTS.includes(f));
if (strange.length) stop(`These are staged but do not belong to the building: ${strange.join(', ')}\nTake them out first: git restore --staged <file>`);
if (!list.length) { console.log('Nothing new to commit.'); process.exit(0); }
const name = readFileSync(`${root}src/levels/${id}.js`, 'utf8').match(/name: '([^']+)'/)?.[1] || '';
git('commit', '-q', '-m', words.join(' ') || `Building: ${id} ${name}`.trim());
console.log(`Committed ${list.length} files of ${id}.${others.length ? `\nLeft out, not part of the building:\n${outside.map(([path, why]) => `  ${path}: ${why}`).join('\n')}` : ''}`);
