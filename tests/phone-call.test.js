// Issue 1635: Android follows the phone's calls (PhoneCall.java, plain Java, run here): while one uses the audio the app
// does not listen or hold call mode, and listening comes back when it ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { javaTest } from './helpers/java.js';

test('issue 1635: a call takes the audio and gives it back; our own call mode is not a call', t => {
  const said = javaTest(t, 'PhoneCall'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
