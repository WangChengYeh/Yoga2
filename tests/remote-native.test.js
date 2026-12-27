// issue 2271: who may work the iPhone app over the Wi-Fi: ios/Yoga2/RemoteGuard.swift built and run as it is on a Mac; elsewhere only that the
// server asks it is read from the code (RemoteServer.swift is run in the simulator).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8'), file = p => new URL(p, root).pathname;
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

test('issue 2271: no key, a wrong key, a web page, another network: refused', { skip: !swift && 'no swiftc here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'remote-'));
  try {
    copyFileSync(file('tests/helpers/remote-guard.swift'), join(dir, 'main.swift'));
    const built = spawnSync('xcrun', ['swiftc', '-Onone', join(dir, 'main.swift'), file('ios/Yoga2/RemoteGuard.swift'), '-o', join(dir, 't')], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
    const said = JSON.parse(spawnSync(join(dir, 't'), { encoding: 'utf8' }).stdout);
    assert.deepEqual(said.in, [200, 200, 200]); assert.deepEqual(said.key, [401, 401, 401, 401, 401, 401]); assert.deepEqual(said.page, [403, 403, 403, 403]);
    assert.deepEqual(said.bad, [400, 413, 400, 411, 400, 400, 400]); assert.equal(said.noKey, 401, 'no key made yet lets nobody in');
    assert.deepEqual(said.wifi, [true, false, false, false, false]); assert.equal(new Set(said.keys).size, 200); for (const k of said.keys) assert.match(k, /^[a-hjkmnp-z2-9]{26}$/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('issue 2271: the iPhone\'s server: off until asked, the rules before the page, the key kept from the page\'s requests and from logs', () => {
  const server = read('ios/Yoga2/RemoteServer.swift'), view = read('ios/Yoga2/PracticeView.swift');
  assert.match(server, /if on \{ start \{ \} \}/); assert.match(server, /UserDefaults\.standard\.bool\(forKey: Self\.wish\)/, 'nothing kept yet is off');
  assert.ok(server.indexOf('RemoteGuard.refuses(request') < server.indexOf('self.ask(connection, request')); assert.match(server, /RemoteGuard\.onWiFi\(net/); assert.match(server, /headers\["authorization"\] = nil/);
  assert.match(server, /#if targetEnvironment\(simulator\)\s*let right = name == "lo0"\s*#else\s*let right = name == "en0"\s*#endif/, 'on a phone the Wi-Fi only');
  assert.match(server, /kSecAttrAccessibleWhenUnlockedThisDeviceOnly/); assert.doesNotMatch(server, /\bprint\(|NSLog|os_log|Logger\(/); assert.match(server, /guard message\.frameInfo\.isMainFrame, isPage\(message\.frameInfo\)/);
  assert.match(server, /case "on": guard asked\["typed"\] as\? String == RemoteGuard\.agreed else \{ return answer\(\) \}/, 'not without the words about the outside AI'); assert.match(server, /wish = "remote\.on\.agreed-2"/, 'on before those words is off now');
  assert.match(read('ios/Yoga2/CloudLink.swift'), /case "cloud-on": guard typed == RemoteGuard\.agreed else/); assert.equal(read('ios/Yoga2/RemoteGuard.swift').match(/agreed = "([^"]+)"/)[1], read('src/devices/platform/ai-consent.js').match(/AGREED = '([^']+)'/)[1]);
  assert.match(view, /remote\.isPage = \{ \$0\.securityOrigin\.host == practiceURL\.host/); assert.match(view, /name: RemoteServer\.handlerName/);
  assert.equal(read('ios/Yoga2.xcodeproj/project.pbxproj').match(/NSLocalNetworkUsageDescription/g).length, 2);
});

test('issue 2297: the iPhone\'s line to the host: encrypted, off until asked, not in an App Store install, MCP only, the key in the keychain and in no log', () => {
  const link = read('ios/Yoga2/CloudLink.swift'), server = read('ios/Yoga2/RemoteServer.swift');
  assert.match(link, /return way == \.relay \? "[^"]*" : "s:\/\/clad-unreached-thrill\.ngrok-free\.dev"/, 'https and wss'); assert.match(link, /#if targetEnvironment\(simulator\)\s*if let at = CommandLine\.arguments\.firstIndex\(of: way == \.relay \? "--relay" : "--cloud-host"\)[^\n]*\n\s*#endif/, 'another host only in the simulator');
  assert.match(link, /#if !NO_LINE\s+if takesTestArguments \{ out \+= \[\.own, \.host\] \}/); assert.match(link, /guard Self\.offered else \{ return done\(\["offered": false\]\) \}/); assert.match(link, /UserDefaults\.standard\.bool\(forKey: wish\)/);
  assert.match(link, /guard said\["path"\] as\? String == "\/mcp", said\["method"\] as\? String == "POST"/); assert.match(link, /kSecAttrAccessibleWhenUnlockedThisDeviceOnly/); assert.doesNotMatch(link, /\bprint\(|NSLog|os_log|Logger\(/);
  assert.match(server, /didEnterBackgroundNotification[^\n]*self\?\.cloud\.back\(\)/); assert.match(server, /guard message\.frameInfo\.isMainFrame[\s\S]{0,260}cloud\.ask\(what/, 'the page alone may ask');
  const host = read('src/flow/remote.js'); assert.match(host, /setupCloudSwitch\(\{ document, win: window, before, onRuntime, /);
});

test('issue 2297: a phone whose keychain cannot be read now is not asked to pair again: another pairing would put the old one, and the AI, out', () => {
  const link = readFileSync('ios/Yoga2/CloudLink.swift', 'utf8');
  assert.match(link, /unread = got == errSecInteractionNotAllowed/, 'the locked phone, and no other answer'); assert.match(link, /"paired": key\.current != nil \|\| key\.unread/); assert.match(link, /if key\.unread \{ out\["problem"\] = "[^"]*不用重新配對/);
});
