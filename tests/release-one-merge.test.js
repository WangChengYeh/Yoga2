// issue 1666: the code merged first and the version PR two minutes later; meanwhile GitHub Pages served new code under the
// old ?v= and a browser could mix two versions' modules. The version now goes on the change's own branch: one PR, one merge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('issue 1666: release.sh --bump --on puts the version on the change\'s branch, stamps as main\'s first, no second PR', () => {
  const s = read('scripts/release.sh');
  assert.match(s, /--on\) ON=\$2; shift ;;/);
  const on = s.slice(s.indexOf('if [ -n "$ON" ]; then'), s.indexOf('  else\n    git fetch -q origin main && git checkout -q -b "release/v$VERSION"'));
  assert.ok(on.indexOf('prepare-release.mjs') < on.indexOf('merge -q --no-edit origin/main'), 'stamps as main\'s before main is merged in');
  assert.match(on, /git merge --abort/, 'a real conflict stops the release, it is not resolved blindly');
  assert.match(s, /if \[ -n "\$ON" \]; then git push -q origin "HEAD:\$ON";[^\n]*exit 0; fi\n(  [^\n]*\n){1,3}  git push -qu --force-with-lease origin "release\/v\$VERSION"/, 'no release/ PR with --on');
  assert.match(s, /undo\(\) \{[^}]*\[ -n "\$ON" \] \|\| git branch -qD/, 'a stopped bump never deletes the change\'s own branch');
});

test('issue 1666: merge-release.sh bumps on the branch, then one squash merge, then publishes', () => {
  const m = read('scripts/merge-release.sh');
  const order = ['release.sh $V --bump --on $B', 'wait_checks "$SHA"', 'gh pr merge "$B" --squash', 'release.sh $V --publish --web'].map(x => m.indexOf(x));
  assert.ok(order.every(i => i > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'in this order');
  assert.doesNotMatch(m, /release\/v\$V"? --merge/, 'no separate version PR');
});

// The first release through --on (0.19.132) stopped at once: the CHANGELOG section was looked for on main, before the branch.
test('issue 1666: with --on the CHANGELOG section is looked for on the change\'s branch', () => {
  const s = read('scripts/release.sh');
  assert.match(s, /\[ -n "\$ON" \] \|\| grep -q "\^## v\$VERSION（[^"]*" CHANGELOG\.md/);
  const on = s.slice(s.indexOf('if [ -n "$ON" ]; then'));
  assert.ok(on.indexOf('merge -q --no-edit origin/main') < on.indexOf('CHANGELOG.md on $ON has no'), 'after the branch is checked out and main merged in');
});
