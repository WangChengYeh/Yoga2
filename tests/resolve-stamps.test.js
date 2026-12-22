// The first releases through --on (#1666) stopped at a conflict that was only main's new ?v= stamps beside the branch's code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStamps } from '../scripts/resolve-stamps.mjs';
const conflict = (ours, base, theirs) => `top\n<<<<<<< HEAD\n${ours}||||||| base\n${base}=======\n${theirs}>>>>>>> origin/main\nend\n`;
test('issue 1666: a side that changed only stamps gives way; a real conflict stays', () => {
  const base = "import { a } from './a.js?v=0.19.130';\nconst K=1;\n";
  const main = "import { a } from './a.js?v=0.19.131';\nconst K=1;\n";
  const branch = "import { a } from './a.js?v=0.19.131';\nconst K=1;\nexport const F=/x/;\n";
  assert.deepEqual(resolveStamps(conflict(branch, base, main)), { text: `top\n${branch}end\n`, left: 0 });
  assert.deepEqual(resolveStamps(conflict(main, base, branch)), { text: `top\n${branch}end\n`, left: 0 }, 'either way round');
  const added = '## v0.19.131\n\n- a\n\n', more = '## v0.19.132\n\n- b\n\n' + added;
  assert.deepEqual(resolveStamps(conflict(more, '', added)), { text: `top\n${more}end\n`, left: 0 }, 'CHANGELOG: both added a block, the branch one more');
  const real = conflict("const K=2;\n", "const K=1;\n", "const K=3;\n");
  assert.deepEqual(resolveStamps(real), { text: real, left: 1 });
});
test('issue 1666: release.sh --on resolves stamp-only conflicts and stops on real ones', async () => {
  const s = (await import('node:fs')).readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8');
  assert.match(s, /git -c merge\.conflictStyle=diff3 merge -q --no-edit origin\/main/);
  assert.match(s, /node scripts\/resolve-stamps\.mjs \$CONFLICTED && git add \$CONFLICTED && git commit -q --no-edit/);
  assert.match(s, /else git merge --abort;[^\n]*by hand first/);
});
