// 讓雲端的 AI 操作 (docs/REMOTE.md): the menu's switch, the app's line to the host (ios/Yoga2/CloudLink.swift) and the host, how often they talk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupCloudSwitch } from '../src/devices/platform/cloud-switch.js';

test('issue 2150: a word of the host\'s is shown and not asked for again: nothing goes on while nobody touches the menu', async () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), quiet = [...link.matchAll(/case "(cloud-[\w-]+)": done\(state\)/g)].map(m => m[1]); // the ones that ask nobody
  const els = {}, document = { getElementById: id => (els[id] ??= { hidden: true, textContent: '', addEventListener() {} }), body: { classList: { toggle() {} } } }, events = {}, win = { addEventListener: (t, f) => { events[t] = f; } };
  let ais = [], up = false, toHost = 0; const heard = now => { up = true; ais = now; events['app-cloud'](); }, turn = () => new Promise(r => setTimeout(r));
  const cloud = setupCloudSwitch({ document, win, ask: async what => { const state = { offered: true, on: true, paired: true, up, ais, url: 'https://h.example/mcp' }; if (up && !quiet.includes(what)) { toHost++; setTimeout(() => heard(['Claude'])); } return state; } });
  await turn(); heard([]); for (let i = 0; i < 20; i++) await turn(); assert.equal(toHost, 0, 'the host spoke first: shown'); assert.match(els['cloud-status'].textContent, /還沒有 AI 登入/);
  await cloud.look(); for (let i = 0; i < 20; i++) await turn(); assert.equal(toHost, 1, 'the menu opened: asked once'); assert.match(els['cloud-status'].textContent, /Claude/);
});

test('issue 2808: the iPhone\'s line: another phone took over, off and not called again; a key that is no good is forgotten; the page is told that it came through a relay', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), heard = link.slice(link.indexOf('private func heard('), link.indexOf("/// A question of an AI's"));
  assert.match(heard, /said\["refused"\][\s\S]*hangUp\(\)[\s\S]*"moved" \{ on = false;[\s\S]*key\.forget\(\)[\s\S]*return changed\(\)/); assert.ok(heard.indexOf('refused') < heard.indexOf('up = true'), 'before it counts as on the line');
  assert.match(link, /"do": "has-key"/); assert.match(link, /"relay": true/); assert.match(link, /guard !had\.contains\(id\)/);
});

test('issue 2808: through the developer\'s relay or one\'s own: chosen in the menu, the consent says which, nothing to pair at the relay, and it can be deleted', async () => {
  const els = {}, asked = [], node = id => (els[id] ??= { hidden: true, textContent: '', checked: false, dataset: {}, on: {}, addEventListener(t, f) { this.on[t] = f; } }), turn = () => new Promise(r => setTimeout(r)), ways = [];
  let state = { offered: true, way: 'relay', ways: ['relay', 'own'], on: false, paired: false, up: false, ais: [], url: '' };
  const cloud = setupCloudSwitch({ document: { getElementById: node, body: { classList: { toggle() {} } } }, win: { addEventListener() {} }, consent: async (_, way) => { ways.push(way); return true; }, ask: async (what, typed) => { asked.push([what, typed]); if (what === 'cloud-on') state = { ...state, on: true }; if (what === 'cloud-way') state = { ...state, way: typed, on: false }; return state; } });
  await turn(); assert.equal(node('cloud-ways').hidden, false); assert.equal(node('cloud-way-relay').checked, true); assert.equal(node('cloud-own').hidden, true); assert.equal(node('cloud-forget').hidden, false);
  await cloud.open(); assert.deepEqual(ways, ['relay']); assert.match(node('cloud-status').textContent, /中轉站/);
  node('cloud-forget').on.click(); await turn(); assert.equal(asked.some(a => a[0] === 'cloud-forget'), false, 'asked once more first'); node('cloud-forget').on.click(); await turn(); assert.ok(asked.some(a => a[0] === 'cloud-forget'));
  node('cloud-way-own').on.change(); await turn(); await turn(); const last = asked.map(a => a[0]); assert.deepEqual(asked.filter(a => a[0] === 'cloud-way'), [['cloud-way', 'own']]); assert.ok(last.indexOf('cloud-way') < last.lastIndexOf('cloud-on'), 'off first, then this one is opened'); assert.deepEqual(ways, ['relay', 'own'], 'and its own consent was asked'); assert.equal(node('cloud-own').hidden, false); assert.equal(node('cloud-forget').hidden, true);
});
test('issue 2808: the relay is in no app before its address is, and with it the privacy policy says so in the same change (RULES 23)', async () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), link = read('ios/Yoga2/CloudLink.swift'), base = link.slice(link.indexOf('fileprivate static func base('), link.indexOf('static let ways'));
  const open = Boolean(link.match(/private static let relayAt = "([^"]*)"/)[1]), policy = read('privacy.html');
  assert.equal((await import('../scripts/store-page.mjs')).RELAY, open, 'the page of an app from a store'); assert.match(base, /return relayAt\n/, 'the one address, in every kind of build');
  assert.equal(/中轉站/.test(policy) && /relay/.test(policy), open, 'the policy'); if (open) assert.doesNotMatch(policy, /商店版沒有這一項|The store versions do not have it/);
});
test('issue 2808: the invitation to a closed relay is only for an own build that was given it, and is in no file here', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), gate = link.slice(link.indexOf('private static let invite'), link.indexOf('fileprivate static func base('));
  assert.match(gate, /#if NO_LINE\s+return nil\s+#else\s+guard takesTestArguments else \{ return nil \}/); assert.doesNotMatch(link, /invite[^\n]*"[0-9a-f]{40,}"/);
  assert.match(link, /relay = CloudKey\("relay at " \+ CloudLink\.base\(\.relay\)\)/, 'a key for each address');
});
test('issue 2808: a relay of one\'s own in the menu: the address and code typed there, its own consent, deleted there', async () => {
  const els = {}, asked = [], ways = [], node = id => (els[id] ??= { hidden: true, textContent: '', value: '', dataset: {}, on: {}, addEventListener(t, f) { this.on[t] = f; } }), turn = () => new Promise(r => setTimeout(r));
  let state = { offered: true, way: 'own', ways: ['own', 'host'], on: true, paired: false, up: false, ais: [], url: '' };
  const cloud = setupCloudSwitch({ document: { getElementById: node, body: { classList: { toggle() {} } } }, win: { addEventListener() {} }, consent: async (_, way) => { ways.push(way); return true; }, ask: async (what, typed) => { asked.push([what, typed]); if (what === 'cloud-pair') state = typed.startsWith('https://a.app') ? { ...state, paired: true, up: true } : { ...state, problem: '看不懂' }; return state; } });
  await turn(); assert.deepEqual([node('cloud-own').hidden, node('cloud-forget').hidden], [false, true]); assert.match(node('cloud-status').textContent, /還沒連上電腦/);
  node('cloud-own-words').value = 'x'; node('cloud-own-form').on.submit({ preventDefault() {} }); await turn(); assert.equal(node('cloud-own-words').value, 'x', 'kept to be mended');
  node('cloud-own-words').value = 'https://a.app ABCD-EFGH-JKMN'; node('cloud-own-form').on.submit({ preventDefault() {} }); await turn(); assert.deepEqual(asked.at(-1), ['cloud-pair', 'https://a.app ABCD-EFGH-JKMN']); assert.deepEqual([node('cloud-own').hidden, node('cloud-own-words').value, node('cloud-forget').hidden], [true, '', false]);
  await cloud.open(); assert.deepEqual(ways, ['own']);
});
test('issue 2808: the Mac app is built from the same file and has none of it: no UIKit before the other half begins', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), [mac, phone] = link.split('\n#else\nimport UIKit'); assert.match(mac, /^#if os\(macOS\)\nimport WebKit\n/); assert.doesNotMatch(mac, /UIKit|ngrok|workers\.dev|URLSession/); assert.ok(phone.endsWith('\n#endif\n')); assert.match(readFileSync(new URL('../mac/build.sh', import.meta.url), 'utf8'), /CloudLink\.swift/);
});
test('issue 2898: 「刪掉這個連線」: the phone keeps its key till the relay says that all is gone, off or not; the menu says that it is under way, and when it was not done', async () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), forget = link.slice(link.indexOf('    private func forget() {'), link.indexOf('    private func dropKey()'));
  assert.doesNotMatch(forget.slice(0, forget.indexOf('private func notForgotten')).replace(/guard key\.current != nil else \{[^\n]*/, ''), /key\.forget|dropKey/, 'not on the press'); assert.match(forget, /if up \{ tellToForget\(\) \} else \{[^}]*call\(\) \}/); assert.match(link, /guard on \|\| leaving, let key = key\.current/);
  assert.match(link, /if leaving, !toldToForget \{ tellToForget\(\) \}/); assert.match(link, /let asked = leaving; forgotten\(\); hangUp\(\)/); assert.match(link, /guard !leaving else \{ return no\(/, 'an AI does nothing more meanwhile');
  const els = {}, node = id => (els[id] ??= { hidden: true, textContent: '', dataset: {}, on: {}, addEventListener(t, f) { this.on[t] = f; } }), turn = () => new Promise(r => setTimeout(r)); let heard, state = { offered: true, way: 'relay', ways: ['relay', 'own'], on: true, paired: true, up: false, ais: [], url: '' };
  setupCloudSwitch({ document: { getElementById: node, body: { classList: { toggle() {} } } }, win: { addEventListener() {} }, heard: f => { heard = f; }, ask: async what => (what === 'cloud-forget' ? state = { ...state, leaving: true } : state) });
  await turn(); node('cloud-forget').on.click(); node('cloud-forget').on.click(); await turn(); assert.equal(node('cloud-status').textContent, '正在刪掉…'); assert.equal(node('cloud-forget').disabled, true);
  state = { ...state, leaving: false, problem: '還沒刪掉：連不到中轉站。' }; heard(); await turn(); assert.match(node('cloud-status').textContent, /還沒刪掉/); assert.equal(node('cloud-forget').disabled, false);
});

test('issue 2808: one scan (MCPTunnelKit docs/PROTOCOL.md 4-6): a QR code read by the app\'s own camera, Claude\'s own link to add it, and the sign-in asked on this phone by the number on the page', async () => {
  const { claudeLink } = await import('../src/devices/platform/cloud-switch.js');
  assert.equal(claudeLink('Yoga 3D City', 'https://quick-fox.ngrok-free.app/mcp'), 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Yoga%203D%20City&connectorUrl=https%3A%2F%2Fquick-fox.ngrok-free.app%2Fmcp', 'the example of section 6');
  const els = {}, asked = [], timers = [], node = id => (els[id] ??= { hidden: true, open: false, textContent: '', value: '', disabled: false, href: '', on: {}, addEventListener(t, f) { this.on[t] = f; }, showModal() { this.open = true; }, close() { this.open = false; }, removeAttribute() {} }), turn = () => new Promise(r => setTimeout(r));
  const id = 'AAAAAAAAAAAAAAAAAAAAAA'; let state = { offered: true, way: 'own', ways: ['relay', 'own'], on: true, paired: false, up: false, ais: [], url: '', scan: true };
  setupCloudSwitch({ document: { getElementById: node, body: { classList: { toggle() {}, contains: () => false } } }, win: { addEventListener() {} }, setTimer: (f, ms) => (timers.push([f, ms]), timers.length), clearTimer() {},
    ask: async (what, typed) => { asked.push([what, typed]); if (what === 'cloud-scan') state = { ...state, scan: false, paired: true, up: true, url: 'https://quick-fox.ngrok-free.app/mcp' }; if (['cloud-allow', 'cloud-refuse'].includes(what)) state = { ...state, ask: undefined }; if (what === 'cloud-seen') state = { ...state, asked: undefined }; return state; } });
  await turn(); assert.equal(node('cloud-own-scan').hidden, false, 'shown where the app can read it'); assert.equal(node('signin-ask').open, false);
  node('cloud-own-scan').on.click(); await turn(); assert.deepEqual(asked.at(-1), ['cloud-scan', undefined]); assert.equal(node('cloud-own').hidden, true, 'paired by the scan, nothing more to press');
  assert.equal(node('cloud-claude').hidden, false); assert.match(node('cloud-claude').href, /connectorName=Yoga%203D%20City&connectorUrl=https%3A%2F%2Fquick-fox\.ngrok-free\.app%2Fmcp$/); assert.equal(node('cloud-url-copy').disabled, false, 'the address to copy beside it');
  state = { ...state, ask: { id, ai: 'Claude', local: false, back: 'claude.ai', numbers: [27, 64, 81], lasts: 300 } }; node('cloud-code').on.click(); await turn();
  assert.equal(node('signin-ask').open, true); assert.equal(node('signin-ask-title').textContent, '允許 Claude 操作？'); assert.equal(node('signin-ask-back').textContent, 'claude.ai'); assert.equal(node('signin-ask-local').hidden, true);
  assert.deepEqual([0, 1, 2].map(i => node(`signin-ask-n${i}`).textContent), ['27', '64', '81'], 'in the order the relay sent them'); assert.equal(timers.at(-1)[1], 300500, 'closed by itself when its time is up');
  node('signin-ask-n1').on.click(); await turn(); assert.deepEqual(asked.at(-1), ['cloud-allow', `${id} 64`]); assert.equal(node('signin-ask').open, false, 'answered: gone');
  state = { ...state, asked: '好了，回到登入頁就行。' }; node('cloud-code').on.click(); await turn(); assert.equal(node('signin-ask').open, true); assert.equal(node('signin-ask-body').hidden, true); assert.equal(node('signin-ask-ok').hidden, false);
  node('signin-ask-ok').on.click(); await turn(); assert.deepEqual(asked.at(-1), ['cloud-seen', undefined]); assert.equal(node('signin-ask').open, false);
  state = { ...state, ask: { id, ai: 'Codex', local: true, back: 'localhost', numbers: [11, 22, 33], lasts: 60 } }; node('cloud-code').on.click(); await turn(); assert.equal(node('signin-ask-local').hidden, false, 'a name a program gave itself');
  node('signin-ask-n0').textContent = '99'; node('signin-ask-n0').on.click(); await turn(); assert.notEqual(asked.at(-1)[0], 'cloud-allow', 'only a number that was shown');
  node('signin-ask-no').on.click(); await turn(); assert.deepEqual(asked.at(-1), ['cloud-refuse', id]);
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), box = html.slice(html.indexOf('<dialog id="signin-ask"'), html.indexOf('</dialog>', html.indexOf('<dialog id="signin-ask"')));
  assert.equal((box.match(/<button /g) || []).length, 5, 'three numbers, 不是我 and 好: no yes without a number');
});
test('issue 2808: one scan: the iPhone holds what the relay asks only while the line is up, says asks on each line, and sends no number it did not show', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8');
  assert.match(link, /\(state\["asks"\] as\? Bool\) == true, !saidAsks \{ saidAsks = true; send\(\["do": "asks"\], on: line\) \}/);
  assert.match(link, /private func drop\(\) \{[^\n]*asks = \[\]; saidAsks = false;/, 'the line broke: the screen closes, and asks is said again on the next');
  assert.match(link, /one\.numbers\.contains\(n\) \{ asks\.removeAll \{ \$0\.id == one\.id \}; send\(\["do": "allow", "id": one\.id, "number": n\]\)/);
  assert.match(link, /numbers\.count == 3, Set\(numbers\)\.count == 3, numbers\.allSatisfy\(\{ \(10\.\.\.99\)\.contains\(\$0\) \}\)/); assert.match(link, /\^\[A-Za-z0-9_-\]\{22\}\$/);
  assert.match(link, /case "cloud-scan": guard way == \.own, on else[\s\S]{0,300}self\.pairOwn\(text, scanned: true\)/, 'paired at once'); assert.match(link, /out\.metadataObjectTypes = \[\.qr\]/);
  assert.match(link, /這個 QR 沒有配對碼，在電腦上按「顯示配對碼」。/); assert.match(link, /還少 12 個字的配對碼/);
});
test('issue 2808: one scan: Android holds what the relay asks by the same rules as the iPhone (run in tests/java/SignInTest.java), in the same words', () => {
  const link = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/CloudLink.java', import.meta.url), 'utf8'), iphone = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8');
  assert.match(link, /Boolean\.TRUE\.equals\(now\.opt\("asks"\)\) && !saidAsks\) \{ saidAsks = true; send\(say\("do", "asks"\)\); \}/); assert.match(link, /asks\.clear\(\); saidAsks = false;\n {4}\}\n {4}private void hangUp/, 'the line broke');
  assert.equal(link.split('"allow"').length, 2, 'one place alone says yes'); assert.match(link, /one\.numbers\(\)\.contains\(Integer\.valueOf\(parts\[1\]\)\)\) \{ asks\.remove\(one\); send\(say\("do", "allow"/, 'and only with a number that was shown');
  for (const words of ['好了，回到登入頁就行。', '數字不對，在登入頁再按一次。']) for (const app of [link, iphone]) assert.ok(app.includes(words), words);
});
test('issue 2808: the sign-in question: the numbers and 「不是我」 stay in sight without scrolling, upright and sideways, and the row of a hidden button covers nothing', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.signin-ask>\.ai-consent-actions:has\(>\[hidden\]\)\{display:none\}/); assert.match(css, /@media not all and \(orientation:landscape\) and \(max-height:480px\)\{\.signin-ask-numbers\{position:sticky;/);
  assert.match(css, /@media \(orientation:landscape\) and \(max-height:480px\)\{\.signin-ask\{[^@]*display:grid[^@]*>:is\(p:last-of-type,div\)\{grid-area:1\/2\/5\/3;position:sticky[^@]*>div\.signin-ask-numbers\{top:3rem;margin-top:3rem\}[^@]*>div\.ai-consent-actions\{top:7\.75rem;margin-top:7\.75rem/);
});
