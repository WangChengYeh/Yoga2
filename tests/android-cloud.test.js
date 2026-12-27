// issues 2338, 2808: the Android app's line for 「讓雲端的 AI 操作」 (docs/REMOTE.md): through the relay in every version, once it is open, and through the owner's host
// in the dev version only. The line is run here against a host of the test's own; CloudLink.java against a relay in android-relay.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANDROID_JAVA as MAIN, javaTest } from './helpers/java.js';
import { remoteNative, takeLater } from '../src/devices/platform/remote-switch.js';

const DEBUG = MAIN.replace('/main/', '/debug/'), RELEASE = MAIN.replace('/main/', '/release/'), read = f => readFileSync(f, 'utf8');
test('issue 2338: the phone\'s end of the line: whole messages both ways, masked; not let in, a stranger, a broken rule or silence end it (Android)', t => {
  const said = javaTest(t, 'HostLine'); if (said !== null) assert.equal(said, 'ok');
});
test('issues 2338, 2808: the owner\'s host is in the dev version only, the relay\'s address is the same as the iPhone\'s; a switch and a key for each way, the key out of backups and logs and never given to a test\'s host', () => {
  const link = read(`${MAIN}CloudLink.java`), line = read(`${MAIN}HostLine.java`), bridge = read(`${MAIN}RemoteBridge.java`), iphone = read('ios/Yoga2/CloudLink.swift');
  assert.match(read(`${RELEASE}OwnHost.java`), /AT = "";/); assert.doesNotMatch(link.replace(/String RELAY = "[^"]*";/, ''), /https:|ngrok-free/); assert.ok(iphone.includes(read(`${DEBUG}OwnHost.java`).match(/AT = "http(s:[^"]+)"/)[1]));
  const relay = link.match(/String RELAY = "([^"]*)"/)[1], theirs = iphone.match(/let relayAt = "([^"]*)"/)[1]; assert.equal(relay, theirs && `http${theirs}`); // open in both or in neither: the policy and the store's page go with it (tests/remote-cloud-line.test.js)
  for (const [text, name] of [[link, 'CloudLink'], [line, 'HostLine']]) assert.doesNotMatch(text, /\bLog\.|System\.(out|err)|printStackTrace/, name);
  assert.match(line, /setEndpointIdentificationAlgorithm\("HTTPS"\)/, 'the certificate is the host\'s'); assert.match(link, /RemoteGuard\.AGREED\.equals\(typed\)/); assert.match(link, /test\.isEmpty\(\) \? "" : "-test"/); assert.match(bridge, /new CloudLink\(context\.getNoBackupFilesDir\(\)/);
  assert.match(bridge, /if \(number < 0\) \{ cloud\.answer\(number, text\); return; \}/); assert.match(bridge, /void back\(\) \{ front = false; server\.stop\(\); cloud\.back\(\); \}/);
  assert.match(read(`${DEBUG}TestStart.java`), /inspect\(i\) && at\.matches\("127\\\\\.0\\\\\.0\\\\\.1:/); assert.match(read(`${RELEASE}TestStart.java`), /String cloudHost\(Intent i\) \{ return ""; \}\s+static String relay\(Intent i\) \{ return ""; \}/);
});
test('issue 2338: what takes seconds on Android comes later, by its number, once; what is known now comes now', async () => {
  const asked = [], ask = remoteNative({ Yoga2RemoteNative: { ask(...a) { asked.push(a); return a[0] === 'cloud-ask' ? '{"later":true}' : '{"offered":true}'; } } });
  assert.deepEqual(await ask('cloud-look'), { offered: true }); const one = ask('cloud-ask', '{"text":"a"}'), two = ask('cloud-ask', '{"text":"b"}'); await null; const [, [, , first], [, , second]] = asked;
  takeLater(second, { say: 'b' }); takeLater(first, { say: 'a' }); takeLater(first, { say: 'again' }); takeLater(1, { say: 'the page before' }); assert.deepEqual([await one, await two], [{ say: 'a' }, { say: 'b' }]); assert.notEqual(first, second);
  assert.match(readFileSync('src/flow/remote.js', 'utf8'), /window\.__yoga2Remote = \{ handle, handleFor: [^\n]*, later: takeLater \};/);
});
