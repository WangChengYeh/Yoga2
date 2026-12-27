// issue 2808: the Android app's line to the relay (CloudLink.java, docs/REMOTE.md 「經過哪裡」), run against a relay of the test's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudJavaTest, noAndroidJson as skip } from './helpers/java.js';

test('issue 2808: Android and the relay: a key by itself, nothing done twice or too late, a reason instead of 503, taken over once and not fought for, deleted whole', { skip }, t => {
  const said = cloudJavaTest(t, 'CloudLink', 'release', 'HostLine'); if (said !== null) assert.equal(said, 'ok');
});
