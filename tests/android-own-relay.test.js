// issue 2808: a relay on the person's own computer (OwnRelay.java, docs/REMOTE.md 「經過哪裡」): the protocol's fixed answers and a relay made up in the test. The iPhone's: own-relay.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudJavaTest, noAndroidJson as skip } from './helpers/java.js';

test('issue 2808: Android and a relay of one\'s own: only a public https address is taken, the relay shows first that it knows the code, the code is never sent, the key goes to its address only', { skip }, t => {
  const said = cloudJavaTest(t, 'OwnRelay', 'debug', 'HostLine', 'CloudLink'); if (said !== null) assert.equal(said, 'ok');
});
