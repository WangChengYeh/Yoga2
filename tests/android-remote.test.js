// issue 2271: the Android app's server for 「讓 AI 操作」: RemoteServer.java and RemoteGuard.java opened on this machine and connected to; how the app
// is put together (the page, the key's place, the background) is read from the code and run on the phones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANDROID_JAVA, javaTest } from './helpers/java.js';

const code = name => readFileSync(`${ANDROID_JAVA}${name}.java`, 'utf8');

test('issue 2271: no key, a wrong key, a web page, another network, too much, too many: refused before the page hears of it (Android)', t => {
  const said = javaTest(t, 'RemoteServer', { source: ['RemoteServer', 'RemoteGuard', 'PhoneCertificate'].map(n => `${ANDROID_JAVA}${n}.java`) });
  if (said !== null) assert.equal(said, 'ok');
});

test('issue 2271: Android\'s switch is off until agreed to, the key is in no backup and no log, and the server stops with the screen', () => {
  const bridge = code('RemoteBridge'), guard = code('RemoteGuard'), server = code('RemoteServer'), phone = code('PhoneCertificate'), main = code('MainActivity');
  assert.equal(guard.match(/AGREED = "([^"]+)"/)[1], readFileSync('src/devices/platform/ai-consent.js', 'utf8').match(/AGREED = '([^']+)'/)[1], 'the words the page shows');
  assert.match(bridge, /case "on": if \(RemoteGuard\.AGREED\.equals\(typed\)/); assert.match(bridge, /"remote\.on\." \+ RemoteGuard\.AGREED/, 'on before those words is off now');
  assert.equal(bridge.match(/new File\(context\.getNoBackupFilesDir\(\)/g).length, 3); assert.match(guard, /new SecureRandom\(\)/); assert.match(bridge, /headers\.remove\("authorization"\)/);
  for (const text of [bridge, guard, server, phone]) assert.doesNotMatch(text, /\bLog\.|System\.(out|err)|printStackTrace/);
  assert.match(main, /addJavascriptInterface\(remote, "Yoga2RemoteNative"\)/); assert.match(main, /onStart\(\)[^\n]*remote\.front\(\)/); assert.match(main, /onStop\(\)[^\n]*remote\.back\(\)/); assert.match(main, /onDestroy\(\)[^\n]*remote\.release\(\)/);
  assert.match(bridge, /startsWith\("cloud-"\) \? cloud\.ask\(what, typed, number\) : wifiAsk\(what, typed\)/, 'the switch for the cloud is not this one: it said 「on」 for it');
  assert.match(main, /appScript = \("window\.Yoga2RemoteNative\.fresh\(\);" \+ flags/, 'a new page says so before anything else: what the old one was asked is not waited for'); assert.match(bridge, /@JavascriptInterface public void fresh\(\) \{ server\.pageGone\(\); cloud\.pageGone\(\); \}/);
});

test('issue 2271: Android answers over https only: its signing key stays in the key store, its certificate goes to the menu, and nothing trusts plain http', () => {
  const bridge = code('RemoteBridge');
  assert.match(bridge, /STORE = "AndroidKeyStore"/); assert.match(bridge, /PURPOSE_SIGN\)/); assert.match(bridge, /put\("certificate", certificate\)/); assert.match(bridge, /"https:\/\/" \+ net\.text\(\)/); assert.doesNotMatch(bridge, /"http:\/\//);
  assert.match(code('RemoteServer'), /setEnabledProtocols\(new String\[\]\{"TLSv1\.3", "TLSv1\.2"\}\)/);
});

test('issue 2271: the privacy policy says in both languages that the Android app too gives everything to an AI let in, and nowhere that the AI cannot see the camera', () => {
  const words = readFileSync('privacy.html', 'utf8'); assert.match(words, /四個 App（iPhone、Android、Mac、Windows）都可以讓你自己的 AI 操作它/); assert.match(words, /All four apps \(iPhone, Android, Mac and Windows\) can be operated by an AI of your own/); assert.match(words, /相機畫面（你本人）/); assert.match(words, /the camera image \(you\)/);
  for (const file of ['privacy.html', 'src/index.html', 'report-server/cloud_remote.py', 'src/flow/remote-http.js']) assert.doesNotMatch(readFileSync(file, 'utf8'), /看不到相機|聽不到麥克風|cannot see your camera/, file);
});
