// issue 2808: 「允許 Claude 操作？」 on Android (CloudLink.java, MCPTunnelKit docs/PROTOCOL.md 4), run against a relay of the test's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudJavaTest, noAndroidJson as skip } from './helpers/java.js';

test('issue 2808: Android and a sign-in: asks on each line, what is not as it should be is never shown, only a number that was shown is sent, gone with its time and with the line', { skip }, t => {
  const said = cloudJavaTest(t, 'SignIn', 'HostLine', 'CloudLink'); if (said !== null) assert.equal(said, 'ok');
});
