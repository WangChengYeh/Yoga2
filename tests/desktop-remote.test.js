// issue 2783: 「讓 AI 操作」 in the Mac and the Windows app (docs/REMOTE.md 「電腦上」): what the page says and asks there, and each system's own part. The Mac's places and keys are built and
// run as they are on a Mac; the Windows server is opened and connected to by windows/Tests/RemoteTest.cs; the Mac's whole way by mac/test.sh --remote.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tempDir } from './helpers/temp-dir.js';
import { introduction, remoteNative, setupRemoteSwitch, takeLater } from '../src/devices/platform/remote-switch.js';
import { ofDevice, onComputer } from '../src/devices/platform/index.js';
import { agentGuide, createRemoteHttp } from '../src/flow/remote-http.js';
import { createRemoteCommands } from '../src/flow/remote-commands.js';
import { AGREED } from '../src/devices/platform/ai-consent.js';

const root = new URL('../', import.meta.url), file = p => new URL(p, root).pathname, read = p => readFileSync(new URL(p, root), 'utf8');
const mac = { __yoga2App: 'mac' }, windows = { __yoga2App: 'windows' }, phone = { __yoga2App: 'ios' };
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;
const settle = () => new Promise(r => setTimeout(r, 5));

test('issue 2783: words written for a phone are a computer\'s on a computer, and nowhere else', () => {
  const said = '這支手機在同一個 Wi-Fi，手機很熱';
  for (const win of [mac, windows]) { assert.equal(onComputer(win), true); assert.equal(ofDevice(said, win), '這台電腦在同一個網路，電腦很熱'); }
  for (const win of [phone, { __yoga2App: 'android' }, {}]) { assert.equal(onComputer(win), false); assert.equal(ofDevice(said, win), said); }
});

test('issue 2783: what is copied on a computer: this computer\'s own address first, the other one for another computer, a file and a name beside the phone\'s', () => {
  const now = { address: 'https://127.0.0.1:47200', network: 'https://192.168.1.5:47201', key: 'K', certificate: '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n' };
  const onMac = introduction(now, mac), onWindows = introduction(now, windows);
  for (const said of [onMac, onWindows]) { assert.match(said, /我電腦上的 Yoga 3D City/); assert.match(said, /另一台電腦上的 AI 用：https:\/\/192\.168\.1\.5:47201/); assert.doesNotMatch(said, /手機|yoga2-phone/); assert.match(said, /claude mcp add --transport http yoga-computer https:\/\/127\.0\.0\.1:47200\/mcp --header "Authorization: Bearer K"/); }
  assert.match(onMac, /cat > ~\/\.yoga2-computer\.pem <<'END'\n-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\nEND\n/); assert.match(onMac, /NODE_EXTRA_CA_CERTS=~\/\.yoga2-computer\.pem claude/);
  assert.match(onWindows, /@'\n-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n'@ \| Set-Content -Encoding ascii "\$HOME\\\.yoga2-computer\.pem"\n/); assert.match(onWindows, /\$env:NODE_EXTRA_CA_CERTS = "\$HOME\\\.yoga2-computer\.pem"\nclaude\n/); assert.doesNotMatch(onWindows, /cat >/);
  assert.doesNotMatch(introduction({ ...now, network: undefined }, mac), /另一台電腦上的 AI 用/); assert.match(introduction(now, phone), /我手機上的[\s\S]*yoga2-phone\.pem/);
});

test('issue 2783: the menu on a computer: both addresses, with a network and without; on a phone nothing of it', async () => {
  const shows = async (win, now) => { const els = {}, document = { defaultView: win, getElementById: id => (els[id] ??= { hidden: true, addEventListener() {} }), body: { classList: { toggle() {} } } }; setupRemoteSwitch({ document, ask: async () => now }); await settle(); return els; };
  const on = { on: true, key: 'K', certificate: 'PEM', address: 'https://127.0.0.1:47200' }, both = await shows(mac, { ...on, network: 'https://192.168.1.5:47200' }), alone = await shows(windows, on), wifi = await shows(phone, { ...on, address: 'https://192.168.1.9:47200' });
  assert.equal(both['remote-address'].textContent, on.address); assert.equal(both['remote-network'].textContent, 'https://192.168.1.5:47200'); assert.equal(both['remote-network-row'].hidden, false); assert.match(both['remote-status'].textContent, /這台電腦上或同一個網路裡/); assert.match(both['remote-line'].textContent, /這台電腦自己做的/);
  assert.equal(alone['remote-network-row'].hidden, true); assert.match(alone['remote-status'].textContent, /只有這台電腦上/); assert.equal(alone['remote-copy'].disabled, false);
  assert.equal(wifi['remote-network-row'], undefined); assert.match(wifi['remote-status'].textContent, /同一個 Wi-Fi/);
});

test('issue 2783: the AI is told of a computer: no phone in its guide or its commands, and what a covered window means', async () => {
  const words = text => ofDevice(text, mac), commands = createRemoteCommands({ words, ready: () => true, levels: () => null, state: () => ({}) });
  assert.doesNotMatch(JSON.stringify(commands.list()), /手機/); const http = createRemoteHttp({ commands, words, computer: true });
  const guide = await http.handle({ path: '/agent.md' }), hello = await http.handle({ method: 'POST', path: '/mcp', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) }), play = await commands.call('how_to_play', {});
  for (const said of [guide.body, hello.body, play.text]) { assert.doesNotMatch(said, /手機/); assert.match(said, /電腦/); }
  assert.match(guide.body, /window_hidden/); assert.doesNotMatch(agentGuide(), /window_hidden/); assert.match(agentGuide(), /App 要在手機的畫面上才有回應/); assert.match(read('src/flow/remote.js'), /computer \|\| web \? \{ window_hidden: Boolean\(document\.hidden\) \}/);
  const page = read('src/index.html'), consent = page.match(/<dialog id="ai-consent".*?<\/dialog>/s)[0]; assert.match(consent, /<p class="of-computer">電腦的防火牆可能會問/, 'said before it asks'); assert.match(read('src/style.css'), /\.of-computer,body\.on-computer \.of-phone\{display:none\}/);
});

test('issue 2783: Windows\' bridge is Android\'s, made of messages: the page asks and the answer comes by its number', async () => {
  const cs = read('windows/Yoga2/RemoteBridge.cs'), prefix = cs.match(/Prefix = "([^"]+)"/)[1], script = cs.match(/PageScript = "(.*)";/)[1].replace('" + Prefix + "', prefix).replaceAll('\\"', '"');
  const posted = [], window = { chrome: { webview: { postMessage: m => posted.push(m) } } }; new Function('window', script)(window);
  const said = () => JSON.parse(posted.at(-1).slice(prefix.length)); assert.deepEqual(said(), { fresh: true }, 'a new page says so first');
  const answer = remoteNative(window)('on', AGREED), asked = said(); assert.equal(asked.ask, 'on'); assert.equal(asked.typed, AGREED); takeLater(asked.number, { on: true }); assert.deepEqual(await answer, { on: true });
  window.Yoga2RemoteNative.answer(7, '{}'); assert.deepEqual(said(), { answer: 7, text: '{}' });
});

test('issue 2783: Windows: off until agreed, the app\'s own page only, the key sealed and in no log, no administrator, only the two addresses', () => {
  const cs = name => read(`windows/Yoga2/${name}.cs`), bridge = cs('RemoteBridge'), server = cs('RemoteServer'), form = cs('MainForm');
  assert.equal(cs('RemoteGuard').match(/Agreed = "([^"]+)"/)[1], AGREED); assert.match(bridge, /case "on": if \(typed == RemoteGuard\.Agreed\) store\.On = true/); assert.match(bridge, /if \(!source\.StartsWith\(origin \+ "\/", StringComparison\.Ordinal\)\) return;/); assert.match(form, /remote\.Receive\([^\n]*, e\.Source\)/);
  assert.match(bridge, /ProtectedData\.Protect\(secret, what, DataProtectionScope\.CurrentUser\)/); assert.match(bridge, /headers\.Remove\("authorization"\)/); assert.match(server, /SslProtocols\.Tls12 \| SslProtocols\.Tls13/); assert.match(server, /new TcpListener\(new IPAddress\(net\.Address\), port\)/); assert.doesNotMatch(bridge + server, /HttpListener|IPAddress\.Any\b/);
  for (const name of ['RemoteBridge', 'RemoteServer', 'RemoteStore', 'RemoteCertificate', 'RemoteGuard', 'RemotePlace']) assert.doesNotMatch(cs(name), /Console\.|Debug\.|Trace\.|File\.Append/, name);
  const tests = read('windows/Tests/RoundGateTest.csproj'); for (const name of ['RemoteGuard', 'RemoteCertificate', 'RemotePlace', 'RemoteStore', 'RemoteServer']) assert.ok(tests.includes(`../Yoga2/${name}.cs`), name); assert.match(read('windows/Tests/RoundGateTest.cs'), /await RemoteTest\.Run\(\)/);
});

test('issue 2783: the Mac is the iPhone\'s server, at two addresses, awake behind other windows; the self-test that presses 「同意」 is in no released app', () => {
  const build = read('mac/build.sh'), main = read('mac/Yoga2/main.swift'), server = read('ios/Yoga2/RemoteServer.swift'), keys = read('mac/Yoga2/RemoteKeys.swift');
  for (const f of ['../ios/Yoga2/RemoteServer.swift', '../ios/Yoga2/RemoteGuard.swift', '../ios/Yoga2/PhoneCertificate.swift', 'Yoga2/RemotePlace.swift', 'Yoga2/RemoteKeys.swift']) assert.ok(build.includes(f), f); assert.match(build, /-D NO_LINE/, 'no line to a host');
  assert.match(main, /name: RemoteServer\.handlerName/); assert.match(main, /remote\.isPage = \{ \$0\.securityOrigin\.host == siteURL\.host && \$0\.securityOrigin\.port == \(siteURL\.port \?\? 0\) \}/);
  assert.match(server, /#if os\(macOS\)[\s\S]{0,400}parameters\.requiredLocalEndpoint = \.hostPort\(host: \.ipv4\(mine\), port: at\)/); assert.match(server, /beginActivity\(options: \.userInitiatedAllowingIdleSystemSleep/); assert.doesNotMatch(keys, /\bprint\(|NSLog|os_log|Logger\(|kSecClass/);
  assert.match(read('ios/Yoga2/RemoteCheck.swift'), /^#if os\(iOS\) \|\| REMOTE_CHECK\n/); assert.match(build, /\$\{REMOTE_CHECK:\+-D REMOTE_CHECK\}/); assert.doesNotMatch(read('mac/package.sh') + read('mac/sign.sh') + read('scripts/release.sh'), /REMOTE_CHECK/); assert.match(read('mac/test.sh'), /REMOTE_CHECK=1 \.\/mac\/build\.sh/);
});

test('issue 2783: the Mac\'s network card is a real one, and what it keeps is this user\'s alone and the same the next time', { skip: !swift && 'no swiftc here' }, () => {
  const dir = tempDir('desktop-remote-'), made = join(dir, 't'); copyFileSync(file('tests/helpers/desktop-remote.swift'), join(dir, 'main.swift'));
  const built = spawnSync('xcrun', ['swiftc', '-Onone', join(dir, 'main.swift'), ...['mac/Yoga2/RemotePlace.swift', 'mac/Yoga2/RemoteKeys.swift', 'ios/Yoga2/RemoteGuard.swift', 'ios/Yoga2/PhoneCertificate.swift'].map(file), '-o', made], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
  const run = (...more) => JSON.parse(spawnSync(made, [dir, ...more], { encoding: 'utf8' }).stdout), first = run(), second = run('again');
  assert.deepEqual(first.cards, ['192.168.1.5', '192.168.1.6', '192.168.1.5', '192.168.1.5', 'none', 'none'], 'the one in use; behind a VPN the lowest; never a VPN, a virtual machine or no network'); assert.equal(first.now, '127.0.0.1', 'the Mac itself is always one');
  assert.match(first.key, /^[a-hjkmnp-z2-9]{26}$/); assert.equal(first.kept, first.key); assert.notEqual(first.next, first.key, 'a new one when asked for'); assert.equal(second.key, first.next, 'kept'); assert.equal(second.pem, first.pem, 'trusted once'); assert.match(first.pem, /^-----BEGIN CERTIFICATE-----/);
  assert.deepEqual(first.rights, [0o600, 0o600, 0o600]); assert.equal(first.folder, 0o700); assert.equal(first.backup, true); assert.deepEqual(first.made, [true, true], 'a certificate for each address, with no keychain');
});
