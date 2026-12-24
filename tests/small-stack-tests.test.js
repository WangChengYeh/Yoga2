// An iPhone gives a page's JavaScript less stack than a computer does, and the page then has no coach (issue 2112).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 2112: the tests that open the whole page give it a phone\'s small stack', () => {
  for (const name of ['release-test', 'screen-pictures', 'random-person', 'scenario', 'run-loop-qa', 'pose-review', 'check-coach-render', 'building-pictures'])
    assert.match(readFileSync(new URL(`../scripts/${name}.mjs`, import.meta.url), 'utf8'), /'--js-flags=--stack-size=500'/, name);
});
