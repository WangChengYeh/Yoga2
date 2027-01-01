// 「基本檢查」 (docs/RULES.md): the list the full test runs (scripts/basic-checks.mjs), and that nobody is left out of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BASIC, basicChecks, filesOf } from '../scripts/basic-checks.mjs';
import { COACHES } from '../src/coach/model/coaches.js';

// Not made yet, with who makes it. Only ever shorter.
const COMING = ['scripts/mv-shots.mjs' /* Gemini, #3040 */];
const rules = readFileSync('docs/RULES.md', 'utf8').split('## 基本檢查')[1].split('\n## ')[0];

test('issue 3005: every one of the four has its checks, each is there or known to be coming, and docs/RULES.md names them', () => {
  assert.deepEqual([...new Set(BASIC.map(c => c.of))], ['鏡頭', '外型', '動作', '聲音']);
  assert.deepEqual([...new Set(BASIC.flatMap(filesOf))].filter(f => !existsSync(f)), COMING);
  for (const [, file] of rules.matchAll(/`((?:tests|scripts)\/[\w./-]+\.m?js)[^`]*`/g)) assert.ok(file === 'scripts/basic-checks.mjs' || BASIC.some(c => filesOf(c).includes(file)), `${file} is in the table and not in the list`);
});
test('issue 3005: every coach of the app is in the camera, looks and dance checks: a new one does not pass without', () => {
  const looks = readFileSync('tests/helpers/looks-lists.js', 'utf8'), dance = readFileSync('tests/dance-key-poses.test.js', 'utf8');
  for (const { id, ready } of COACHES) if (ready) { assert.ok(BASIC.some(c => c.run?.includes('--in-the-way') && c.run.includes(id)), `${id}: camera`); for (const [what, text] of Object.entries({ looks, dance })) assert.match(text, new RegExp(`\\b'?${id}'?: `), `${id}: ${what}`); }
});
test('issue 3005: a check that is not there is no pass and says who makes it; one that fails says what; only those asked for run', async () => {
  const list = [{ of: '鏡頭', what: 'a', by: 'Gemini', run: ['scripts/none.mjs'] }, { of: '外型', what: 'b', by: 'Claude', unit: ['tests/b.test.js'] }, { of: '聲音', what: 'c', by: 'Claude', unit: ['tests/c.test.js'] }], asked = [];
  const run = async args => { asked.push(args); return args[1] === 'tests/b.test.js' ? { ok: false, said: 'ok 1\nnot ok 2 - the skirt\nmore' } : { ok: true, said: '' }; }, all = async only => { const out = []; for await (const r of basicChecks({ list, run, only, there: f => !/none/.test(f) })) out.push(r); return out; };
  const [a, b, c] = await all(null); assert.equal(a.ok, false); assert.match(a.detail, /Gemini.*scripts\/none\.mjs/); assert.deepEqual([b.ok, b.detail, c.ok], [false, 'not ok 2 - the skirt', true]); assert.deepEqual(asked[0], ['--test', 'tests/b.test.js']);
  assert.deepEqual((await all(['聲音'])).map(r => r.ok), [true]);
});
