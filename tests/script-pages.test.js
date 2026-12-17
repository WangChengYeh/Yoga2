// The pages the checking scripts write into dist/ import the app's own files. When the files moved into their layers
// (step 9), the pose review and the closed loop went on asking for the old places and nobody saw it until they were run
// (2026-12-17, 「test all」). Every file a script names must be there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : /\.m?js$/.test(e.name) ? [join(dir, e.name)] : []));
test('every app file that a script names is where it says', () => {
  const lost = []; let seen = 0;
  for (const file of files('scripts')) for (const [, name] of readFileSync(file, 'utf8').matchAll(/(?:from |import\(|readFile\(join\(root, )\s*['"`]((?:\.{0,2}\/)?[\w./-]+\.m?js)(?=[?'"`$])/g)) {
    if (/vendor\/|^three\/|dist\//.test(name)) continue; seen++;
    const places = name.startsWith('/src/') ? [name.slice(1)] : [join(file, '..', name), join('src', name.replace(/^\.\//, '')), name]; // beside the script, or the built page's root (src)
    if (!places.some(p => existsSync(p))) lost.push(`${file}: ${name}`);
  }
  assert.ok(seen > 40, `only ${seen} names found`); assert.deepEqual(lost, []);
});
// The closed loop's page had half a deleted function in it from 2026-12-10 and could not even be read.
test('the closed loop page and the score check page are JavaScript that can be read', async () => {
  const { script } = await import('../scripts/prepare-loop-qa.mjs'), { page } = await import('../scripts/score-check.mjs'), { spawnSync } = await import('node:child_process');
  for (const input of [script, page]) { const r = spawnSync(process.execPath, ['--input-type=module', '--check', '-'], { input, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }
});
