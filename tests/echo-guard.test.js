// Issues 1629 and 1630: Android drops short words heard while the coach speaks only when her voice can reach the
// microphone uncancelled (EchoGuard.java, plain Java, run here); with headphones on, the person's 「暫停」 is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { javaTest } from './helpers/java.js';

test('issue 1630, issue 1660: with headphones on, a short command while the coach speaks is the person\'s, and kept', t => {
  const said = javaTest(t, 'EchoGuard'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
