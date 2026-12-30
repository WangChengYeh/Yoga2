// docs/GLB_TESTS.md is what ChatGPT holds a new Luna to before it is merged (ChengYeh, 2026-12-31): its numbers are those the checks use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { WORSE } from './helpers/bent-body.js';
import { JUDGE, late, verdict } from '../scripts/luna-check.mjs';
import { ANKLE_LEAN, HIP_ROUND, KNEE_TURN } from './helpers/skin-check.js';

const of = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), doc = of('docs/GLB_TESTS.md'), rows = doc.split('\n').filter((l) => l.startsWith('| ')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

test('issue 2949: docs/GLB_TESTS.md: every limit it tells is written so in the test it names, and every file is there', () => {
  let told = 0;
  for (const r of rows) if (r.length === 4 && /^`/.test(r[0])) for (const [, name] of r[0].matchAll(/`([\w-]+)`/g)) {
    assert.ok(existsSync(new URL(`${name}.test.js`, import.meta.url)), name); const code = r[3].match(/^`(.+)`$/)?.[1]; if (code) { told++; assert.ok(of(`tests/${name}.test.js`).includes(code), `${name}: ${code}`); }
  }
  assert.equal(told, doc.split('\n').filter((l) => /^\| `[\w-]+` \|.*\| `.+` \|$/.test(l)).length); assert.ok(told >= 20, String(told));
  const gone = [...new Set([...doc.matchAll(/((?:tools|scripts|tests|docs|public|src)\/[\w./-]+\.(?:json|js|mjs|py|md|glb))\b/g)].map((m) => m[1]))].filter((f) => !f.startsWith('test-results/') && !existsSync(new URL(`../${f}`, import.meta.url))); assert.deepEqual(gone, []);
});

test('issue 2949: docs/GLB_TESTS.md: how much worse than today\'s Luna fails, and the skin in every hold, are as the checks have them', () => {
  const worse = Object.fromEntries(rows.flatMap((r) => { const id = r.length === 2 && r[0].match(/`([\w-]+)`$/)?.[1]; return id && /^\d/.test(r[1]) ? [[id, parseFloat(r[1])]] : []; }));
  assert.deepEqual(worse, { ...WORSE }); const line = doc.split('\n').find((l) => l.includes('每個停留的皮膚')); for (const v of [HIP_ROUND, KNEE_TURN, ANKLE_LEAN]) assert.ok(line.includes(` ${v} `), String(v));
});

test('issue 2949: scripts/luna-check.mjs: only a whole run with every step passed may be merged; not run is not passed; its steps are those of the page', () => {
  const row = (n, state) => ({ n, state }), code = (rows, all) => verdict(rows, all).code;
  assert.equal(code([row(1, '過'), row(2, '過')]), 0); assert.equal(code([row(1, '過'), row(2, '沒跑')]), 1); assert.equal(code([row(1, '沒過'), row(2, '過')]), 1); assert.equal(code([row(1, '過')], false), 1);
  assert.equal(JUDGE.tests({ code: 0, text: '# pass 9\n# fail 0\n' }), ''); assert.ok(JUDGE.tests({ code: 1, text: '# fail 2\n' })); assert.ok(JUDGE.tests({ code: 0, text: '' })); assert.ok(JUDGE.slow({ code: 0, text: '# fail 0\n# skipped 3\n' })); assert.equal(JUDGE.slow({ code: 0, text: 'ℹ fail 0\nℹ skipped 1\n' }), '');
  assert.equal(JUDGE.ok({ code: 0, text: "the coach's GLB is OK" }), ''); assert.ok(JUDGE.ok({ code: 1, text: '2 rule(s) not met' }));
  const out = (name, why) => `not ok 3 - ${name}\n  ---\n  failureType: '${why}'\n`, slow = out('tests/pets.test.js', 'testTimeoutFailure');
  assert.deepEqual(late(`${slow}# fail 0\n`), { late: ['tests/pets.test.js'], failed: false }); assert.ok(late(`${slow}${out('issue 1', 'testCodeFailure')}# fail 1\n`).failed); assert.ok(late('check-syntax: a file is broken').failed);
  const steps = [...of('scripts/luna-check.mjs').matchAll(/^  step\((\d+),/gm)].map((m) => m[1]); assert.deepEqual(rows.filter((r) => r.length === 3 && /^\d+$/.test(r[0])).map((r) => r[0]), steps); assert.equal(steps.length, 14);
});
