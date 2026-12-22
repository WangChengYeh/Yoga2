// #1632: Android offline listening keeps one recorder across rounds; a round starts with the sound since the last
// one ended (PcmRing, plain Java, run here), so a word said while the page starts the next round keeps its start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { javaTest } from './helpers/java.js';

test('issue 1632: the ring gives a new round the sound since the last round ended, never twice', t => {
  const said = javaTest(t, 'PcmRing'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
