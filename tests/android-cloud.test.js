// issue 2338: the Android app's line to the owner's host (docs/REMOTE.md), for 「讓雲端的 AI 操作」 and 「用我的 Mac 當 AI」: only in the dev version. The line itself is run
// here against a host of the test's own; CloudLink.java against the real host's code (report-server) on a Mac with the Android SDK's sources.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { javaTest } from './helpers/java.js';
import { remoteNative, takeLater } from '../src/devices/platform/remote-switch.js';

const DEBUG = 'android/app/src/debug/java/io/github/wangchengyeh/yoga2/', RELEASE = DEBUG.replace('/debug/', '/release/');
test('issue 2338: the phone\'s end of the line: whole messages both ways, masked; not let in, a stranger, a broken rule or silence end it (Android)', t => {
  const said = javaTest(t, 'HostLine', { source: `${DEBUG}HostLine.java` }); if (said !== null) assert.equal(said, 'ok');
});
test('issue 2338: the store\'s Android app has no line at all; the dev version\'s has a switch of its own, keeps the key out of backups and logs, and gives it to no test\'s host', () => {
  const store = readFileSync(`${RELEASE}CloudLink.java`, 'utf8'), dev = readFileSync(`${DEBUG}CloudLink.java`, 'utf8'), line = readFileSync(`${DEBUG}HostLine.java`, 'utf8'), bridge = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/RemoteBridge.java', 'utf8');
  assert.match(store, /String ask\([^)]*\) \{ return "\{\\"offered\\":false\}"; \}/); assert.doesNotMatch(store, /https?:|java\.net|Socket|Thread/); for (const [text, name] of [[dev, 'CloudLink'], [line, 'HostLine']]) assert.doesNotMatch(text, /\bLog\.|System\.(out|err)|printStackTrace/, name);
  assert.match(line, /setEndpointIdentificationAlgorithm\("HTTPS"\)/, 'the certificate is the host\'s'); assert.match(dev, /RemoteGuard\.AGREED\.equals\(typed\)/); assert.match(dev, /test\.isEmpty\(\) \? "cloud" : "cloud-test"/); assert.match(bridge, /new CloudLink\(context\.getNoBackupFilesDir\(\)/);
  assert.match(bridge, /if \(number < 0\) \{ cloud\.answer\(number, text\); return; \}/); assert.match(bridge, /void back\(\) \{ front = false; server\.stop\(\); cloud\.back\(\); \}/); assert.match(readFileSync(`${DEBUG}TestStart.java`, 'utf8'), /inspect\(i\) && at\.matches\("127\\\\\.0\\\\\.0\\\\\.1:/);
});
test('issue 2338: what takes seconds on Android comes later, by its number, once; what is known now comes now', async () => {
  const asked = [], ask = remoteNative({ Yoga2RemoteNative: { ask(...a) { asked.push(a); return a[0] === 'cloud-ask' ? '{"later":true}' : '{"offered":true}'; } } });
  assert.deepEqual(await ask('cloud-look'), { offered: true }); const one = ask('cloud-ask', '{"text":"a"}'), two = ask('cloud-ask', '{"text":"b"}'); await null; const [, [, , first], [, , second]] = asked;
  takeLater(second, { say: 'b' }); takeLater(first, { say: 'a' }); takeLater(first, { say: 'again' }); takeLater(1, { say: 'the page before' }); assert.deepEqual([await one, await two], [{ say: 'a' }, { say: 'b' }]); assert.notEqual(first, second);
  assert.match(readFileSync('src/flow/remote.js', 'utf8'), /window\.__yoga2Remote = \{ handle, handleFor: [^\n]*, later: takeLater \};/);
});
