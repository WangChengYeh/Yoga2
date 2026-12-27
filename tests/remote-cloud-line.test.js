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

test('issue 2808: through the relay or the owner\'s host: chosen in the menu, the consent says which, nothing to pair at the relay, and it can be deleted', async () => {
  const els = {}, asked = [], node = id => (els[id] ??= { hidden: true, textContent: '', checked: false, dataset: {}, on: {}, addEventListener(t, f) { this.on[t] = f; } }), turn = () => new Promise(r => setTimeout(r)), ways = [];
  let state = { offered: true, way: 'relay', ways: ['relay', 'host'], on: false, paired: false, up: false, ais: [], url: '' };
  const cloud = setupCloudSwitch({ document: { getElementById: node, body: { classList: { toggle() {} } } }, win: { addEventListener() {} }, consent: async (_, way) => { ways.push(way); return true; }, ask: async (what, typed) => { asked.push([what, typed]); if (what === 'cloud-on') state = { ...state, on: true }; if (what === 'cloud-way') state = { ...state, way: typed, on: false }; return state; } });
  await turn(); assert.equal(node('cloud-ways').hidden, false); assert.equal(node('cloud-way-relay').checked, true); assert.equal(node('cloud-pairing').hidden, true); assert.equal(node('cloud-forget').hidden, false);
  await cloud.open(); assert.deepEqual(ways, ['relay']); assert.match(node('cloud-status').textContent, /中轉站/);
  node('cloud-forget').on.click(); await turn(); assert.equal(asked.some(a => a[0] === 'cloud-forget'), false, 'asked once more first'); node('cloud-forget').on.click(); await turn(); assert.ok(asked.some(a => a[0] === 'cloud-forget'));
  node('cloud-way-host').on.change(); await turn(); await turn(); const last = asked.map(a => a[0]); assert.deepEqual(asked.filter(a => a[0] === 'cloud-way'), [['cloud-way', 'host']]); assert.ok(last.indexOf('cloud-way') < last.lastIndexOf('cloud-on'), 'off first, then this one is opened'); assert.deepEqual(ways, ['relay', ''], 'and its own consent was asked'); assert.equal(node('cloud-pairing').hidden, false); assert.equal(node('cloud-forget').hidden, true);
});
test('issue 2808: the relay is in no app before its address is, and with it the privacy policy says so in the same change (RULES 23)', async () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), link = read('ios/Yoga2/CloudLink.swift'), base = link.slice(link.indexOf('fileprivate static func base('), link.indexOf('static let ways'));
  const relays = [...base.matchAll(/return way == \.relay \? "([^"]*)"/g)].map(m => m[1]).concat([...base.matchAll(/#if NO_LINE\s+return "([^"]*)"/g)].map(m => m[1])), open = relays.some(Boolean), policy = read('privacy.html');
  assert.equal((await import('../scripts/store-page.mjs')).RELAY, open, 'the page of an app from a store'); assert.equal(relays.length, 2); assert.ok(relays.every(r => Boolean(r) === open), 'in both kinds of build, or in none'); assert.match(base, /#if NO_LINE\s+return "[^"]*"\s+#else[\s\S]*ngrok/, 'the host is in no app for review');
  assert.equal(/中轉站/.test(policy) && /relay/.test(policy), open, 'the policy'); if (open) assert.doesNotMatch(policy, /商店版沒有這一項|The store versions do not have it/);
});
test('issue 2808: the relay on trial is only for an own build that was given the invitation, which is in no file here', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), gate = link.slice(link.indexOf('private static let invite'), link.indexOf('fileprivate static func base('));
  assert.match(gate, /#if NO_LINE\s+return nil\s+#else\s+guard takesTestArguments else \{ return nil \}/); assert.match(link, /if way == \.relay, invite != nil \{ return "s:\/\/relay\.yoga3dcity\.workers\.dev" \}/);
  const at = link.indexOf('relay.yoga3dcity'); assert.match(link.slice(0, at), /#if NO_LINE\s+return "[^"]*"\s+#else(?:(?!#endif)[\s\S])*$/, 'not in the app sent in'); assert.doesNotMatch(link, /invite[^\n]*"[0-9a-f]{40,}"/);
  assert.match(link, /relay = CloudKey\("relay at " \+ CloudLink\.base\(\.relay\)\)/, 'a key for each address');
});
test('issue 2808: a relay of one\'s own in the menu: the address and code typed there, its own consent, deleted there', async () => {
  const els = {}, asked = [], ways = [], node = id => (els[id] ??= { hidden: true, textContent: '', value: '', dataset: {}, on: {}, addEventListener(t, f) { this.on[t] = f; } }), turn = () => new Promise(r => setTimeout(r));
  let state = { offered: true, way: 'own', ways: ['own', 'host'], on: true, paired: false, up: false, ais: [], url: '' };
  const cloud = setupCloudSwitch({ document: { getElementById: node, body: { classList: { toggle() {} } } }, win: { addEventListener() {} }, consent: async (_, way) => { ways.push(way); return true; }, ask: async (what, typed) => { asked.push([what, typed]); if (what === 'cloud-pair') state = typed.startsWith('https://a.app') ? { ...state, paired: true, up: true } : { ...state, problem: '看不懂' }; return state; } });
  await turn(); assert.deepEqual([node('cloud-own').hidden, node('cloud-pairing').hidden, node('cloud-forget').hidden], [false, true, true]); assert.match(node('cloud-status').textContent, /還沒連上電腦/);
  node('cloud-own-words').value = 'x'; node('cloud-own-form').on.submit({ preventDefault() {} }); await turn(); assert.equal(node('cloud-own-words').value, 'x', 'kept to be mended');
  node('cloud-own-words').value = 'https://a.app ABCD-EFGH-JKMN'; node('cloud-own-form').on.submit({ preventDefault() {} }); await turn(); assert.deepEqual(asked.at(-1), ['cloud-pair', 'https://a.app ABCD-EFGH-JKMN']); assert.deepEqual([node('cloud-own').hidden, node('cloud-own-words').value, node('cloud-forget').hidden], [true, '', false]);
  await cloud.open(); assert.deepEqual(ways, ['own']);
});
test('issue 2808: the Mac app is built from the same file and has none of it: no UIKit before the other half begins', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), [mac, phone] = link.split('\n#else\nimport UIKit'); assert.match(mac, /^#if os\(macOS\)\nimport WebKit\n/); assert.doesNotMatch(mac, /UIKit|ngrok|workers\.dev|URLSession/); assert.ok(phone.endsWith('\n#endif\n')); assert.match(readFileSync(new URL('../mac/build.sh', import.meta.url), 'utf8'), /CloudLink\.swift/);
});
