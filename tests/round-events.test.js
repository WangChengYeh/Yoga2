// Issue 1745: a listening round says start and audiostart to the page once (RoundEvents.java, plain Java, run here).

import test from 'node:test';
import assert from 'node:assert/strict';
import { javaTest } from './helpers/java.js';

test('issue 1745: start and audiostart once a round', t => {
  const said = javaTest(t, 'RoundEvents'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
