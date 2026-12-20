// The person, 2026-12-16: 「如果別人 GitHub fork, 別人可以直接 tag release, GitHub page 直接看，這段沒有？」
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publish, address, badTag, ORIGINAL } from '../scripts/my-town.mjs';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
/** a pretend git and GitHub. on: what the account has already */
function world({ login = 'Mei', branch = 'building-aquarium', dirty = '', fork = null, pages = false, builds = ['building abc', 'built abc'] } = {}) {
  const done = [], ok = (out = '') => ({ ok: true, out }), no = out => ({ ok: false, out });
  const run = (...c) => {
    const line = c.join(' '); done.push(line);
    if (line === 'gh auth status') return ok(); if (line.startsWith('gh api user')) return ok(login);
    if (line.startsWith('git rev-parse --abbrev')) return ok(branch); if (line.startsWith('git stash create')) return ok('abc'); if (line.startsWith('git status')) return ok(dirty);
    if (line === 'git remote get-url fork') return fork ? ok(fork) : no('none'); if (line.startsWith('gh repo fork')) { fork = `https://github.com/${login}/Yoga2.git`; return ok(); }
    if (line.endsWith('/pages')) return pages ? ok('{}') : no('404'); if (line.includes('builds/latest')) return ok(builds.length > 1 ? builds.shift() : builds[0]);
    return ok();
  };
  return { done, run, say() {}, wait: async () => {}, tries: 5 };
}
test('a first time: the fork, the push, Pages on the site\'s own branch, then the address', async () => {
  const w = world(); assert.equal(await publish(w), 'https://mei.github.io/Yoga2/'); const at = part => w.done.findIndex(l => l.includes(part));
  assert.ok(at('gh repo fork') < at('git push -u fork building-aquarium')); assert.ok(at('build-levels-index') < at('git stash create') && at('git stash create') < at('git push -f fork abc:refs/heads/town-site')); // the lists are in the site, not in the branch a pull request comes from (issue 856)
  assert.ok(at('git push -f') < at('-X POST repos/Mei/Yoga2/pages -f source[branch]=town-site -f source[path]=/')); assert.ok(!w.done.some(l => l.includes('release')));
});
test('again, with a release: the site moves to this branch and the tag is in the fork', async () => {
  const w = world({ fork: 'git@github.com:Mei/Yoga2.git', pages: true }); await publish({ ...w, tag: 'aquarium-1' });
  assert.ok(w.done.some(l => l.includes('-X PUT repos/Mei/Yoga2/pages'))); assert.ok(w.done.some(l => l.startsWith('gh release create aquarium-1 --repo Mei/Yoga2 --target abc'))); assert.ok(!w.done.some(l => l.includes('gh repo fork')));
});
test('it never touches the original, another\'s fork, or work not committed', async () => {
  for (const [on, why] of [[{ login: 'WangChengYeh' }, /original/], [{ fork: `https://github.com/${ORIGINAL}.git` }, /not yours/], [{ dirty: ' M a' }, /commit/], [{ branch: 'HEAD' }, /branch/]]) {
    const w = world(on); await assert.rejects(publish(w), why); assert.ok(!w.done.some(l => /git push|-X|release/.test(l)), w.done.join('\n'));
  }
});
test('the old site is not taken for the new one', async () => { await assert.rejects(publish(world({ builds: ['built old'] })), /not on the web yet.*actions/s); });
test('a tag of one\'s own', () => { assert.ok(badTag('v0.17.100')); assert.ok(badTag('a b')); assert.equal(badTag('aquarium-1'), null); assert.equal(address('Mei/Yoga2'), 'https://mei.github.io/Yoga2/'); });
test('the site works under any address: nothing in its page begins at the root', () => { assert.doesNotMatch(read('index.html'), /(?:src|href)="\/(?!\/)/); });
// The README no longer tells people to build with Claude Code (the person, 2026-12-20: 「不要再有Claude code 建置」): the guide does.
test('the guide and Luna\'s terms say it', () => {
  const g = read('src/buildings/README.md'); for (const part of ['npm run my-town', '--release aquarium-1', 'Settings → Pages', 'Deploy from a branch', '先問人']) assert.ok(g.includes(part), part);
  assert.match(read('LICENSE-LUNA.md'), /GitHub Pages 和 Release/); assert.match(read('LICENSE-LUNA.md'), /fork's GitHub Pages/);
});
