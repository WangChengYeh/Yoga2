// issue 1669: every new test's name says which issue it is for, as 「issue N」 (CLAUDE.md 「改程式」: 測試名字寫「issue N」).
// The names written before this check are listed in tests/test-names-legacy.json and only ever leave it: a test added
// without 「issue N」, or an old one renamed without it, fails here. Contributors' tests/buildings/<id>.test.js are left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const TITLE = /\btest\(\s*([`'"])((?:\\.|(?!\1).)*)\1/g;
const HAS_ISSUE = /\bissues? \d/;
export function namesWithoutIssue() {
  const out = [];
  for (const sub of ['', 'slow/']) {
    for (const f of readdirSync(new URL(sub, dir)).filter((f) => f.endsWith('.test.js')).sort()) {
      const src = readFileSync(new URL(sub + f, dir), 'utf8');
      for (const m of src.matchAll(TITLE)) if (!HAS_ISSUE.test(m[2])) out.push(`${sub}${f} :: ${m[2]}`);
    }
  }
  return out;
}

test('issue 1669: a new test is named 「issue N」; only the names listed before this check may go without', () => {
  const legacy = new Set(JSON.parse(readFileSync(new URL('test-names-legacy.json', dir), 'utf8')));
  const fresh = namesWithoutIssue().filter((n) => !legacy.has(n));
  assert.deepEqual(fresh, [], 'name these tests 「issue N: …」 (the issue they are for); a test with no issue of its own names the one that asked for it');
});

test('issue 1669: the list of old names only shrinks (a name that got its issue, or a test that is gone, comes off it)', () => {
  const now = new Set(namesWithoutIssue());
  const stale = JSON.parse(readFileSync(new URL('test-names-legacy.json', dir), 'utf8')).filter((n) => !now.has(n));
  assert.deepEqual(stale, [], 'take these lines out of tests/test-names-legacy.json');
});

// node tests/test-names.test.js --write: writes the list from this file's own rule (done once, for issue 1669).
if (process.argv.includes('--write')) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(new URL('test-names-legacy.json', dir), `[\n${namesWithoutIssue().map((n) => JSON.stringify(n)).join(',\n')}\n]\n`);
}
