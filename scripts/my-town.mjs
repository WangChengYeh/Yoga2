// One's own town on the web, to look at and to show: the branch one is on, in one's own fork, on GitHub Pages.
//   npm run my-town                      → https://<account>.github.io/Yoga2/
//   npm run my-town -- --release <tag>   the same, and a Release of it in the fork (a tag to come back to)
// It is public, so the person is asked before (src/buildings/README.md 「自己的網址」). Nothing of the original
// repository is changed. Only committed work is sent. The site is a branch of its own (town-site): the person's branch
// with the app's lists made for it, which the branch itself, the one a pull request comes from, does not carry (issue 856).
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { LISTS } from './building-scope.mjs';

export const ORIGINAL = 'WangChengYeh/Yoga2';
const SITE = 'town-site';
export const address = fork => { const [owner, name] = fork.split('/'); return `https://${owner.toLowerCase()}.github.io/${name}/`; };
/** A tag of one's own: the fork has the original's v1.2.3 tags already. */
export const badTag = tag => /^v?\d/.test(tag) ? 'a name of your own, not a version number: the original has those (aquarium-1)' : /^[a-z][\w.-]{0,60}$/i.test(tag) ? null : 'letters, numbers, - and . only (aquarium-1)';

/** run(program, ...args) → { ok, out }. Returns the site's address; throws what to tell, in words. */
export async function publish({ run, tag = null, say = console.log, wait = ms => new Promise(ok => setTimeout(ok, ms)), tries = 60 }) {
  const must = (what, ...cmd) => { const r = run(...cmd); if (!r.ok) throw new Error(`${what}: ${r.out}`); return r.out; };
  if (tag && badTag(tag)) throw new Error(`--release ${tag}: ${badTag(tag)}`);
  if (!run('gh', 'auth', 'status').ok) throw new Error('not signed in to GitHub: the person runs  gh auth login --web');
  const me = must('who you are', 'gh', 'api', 'user', '--jq', '.login');
  if (me.toLowerCase() === ORIGINAL.split('/')[0].toLowerCase()) throw new Error('this is the original\'s own account: its site comes from main (scripts/release.sh), not from here');
  const branch = must('the branch', 'git', 'rev-parse', '--abbrev-ref', 'HEAD'); if (branch === 'HEAD') throw new Error('not on a branch: git switch -c my-town');
  must('the lists', 'git', 'checkout', 'HEAD', '--', ...LISTS);
  if (must('git status', 'git', 'status', '--porcelain', '--untracked-files=no')) throw new Error('there are changes not committed yet: commit them, then run this again');
  if (!run('git', 'remote', 'get-url', 'fork').ok) { say('Making your fork on GitHub …'); must('the fork', 'gh', 'repo', 'fork', ORIGINAL, '--remote', '--remote-name', 'fork'); }
  const url = must('the fork\'s address', 'git', 'remote', 'get-url', 'fork'), fork = url.match(/github\.com[/:]([\w.-]+\/[\w.-]+?)(\.git)?$/)?.[1];
  if (!fork || fork.split('/')[0].toLowerCase() !== me.toLowerCase()) throw new Error(`the remote called fork is ${url}, not yours`);
  say(`Sending ${branch} to ${fork} …`); must('git push', 'git', 'push', '-u', 'fork', branch);
  must('the lists', 'node', 'scripts/build-levels-index.mjs');
  const commit = must('the site', 'git', 'stash', 'create', 'The town with its lists') || must('the commit', 'git', 'rev-parse', 'HEAD'); must('the lists', 'git', 'checkout', 'HEAD', '--', ...LISTS);
  must('git push', 'git', 'push', '-f', 'fork', `${commit}:refs/heads/${SITE}`);
  const source = ['-f', `source[branch]=${SITE}`, '-f', 'source[path]=/'], pages = `repos/${fork}/pages`;
  if (run('gh', 'api', pages).ok) must('changing the site\'s branch', 'gh', 'api', '-X', 'PUT', pages, ...source); else must('turning on GitHub Pages', 'gh', 'api', '-X', 'POST', pages, ...source);
  run('gh', 'api', '-X', 'POST', `${pages}/builds`); // a push before Pages was on starts nothing by itself
  if (tag) { must('the release', 'gh', 'release', 'create', tag, '--repo', fork, '--target', commit, '--title', tag, '--notes', `${address(fork)}`); say(`Release: https://github.com/${fork}/releases/tag/${tag}`); }
  say('Waiting for GitHub to put it on the web (1 to 10 minutes) …');
  for (let i = 0; i < tries; i++) {
    const r = run('gh', 'api', `${pages}/builds/latest`, '--jq', '.status + " " + .commit'), [status, built] = r.ok ? r.out.split(' ') : [];
    if (status === 'built' && built === commit) return address(fork);
    if (status === 'errored' && built === commit) throw new Error(`GitHub could not build it: https://github.com/${fork}/settings/pages`);
    await wait(10000);
  }
  throw new Error(`not on the web yet. Open https://github.com/${fork}/actions : if it asks, the person allows workflows there. Then run this again. The address will be ${address(fork)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), at = args.indexOf('--release'), tag = at < 0 ? null : args[at + 1] || '';
  const run = (program, ...a) => { const r = spawnSync(program, a, { encoding: 'utf8' }); return { ok: r.status === 0, out: (r.status === 0 ? r.stdout : `${r.stderr || r.error || ''}${r.stdout || ''}`).trim() }; };
  if (at >= 0 && !tag) { console.error('usage: npm run my-town -- --release <tag>   (aquarium-1)'); process.exit(1); }
  try { console.log(`\nYour town: ${await publish({ run, tag })}\nChanged it and see the old one? The browser keeps files for 10 minutes: wait, or open a private window.`); }
  catch (error) { console.error(`Could not: ${error.message}`); process.exit(1); }
}
