// 「用我的 Mac 當 AI」 (docs/REMOTE.md): the owner's own Mac answers what the rules do not know.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMacAI, COMMAND_LIST, MAC_KEY, REST } from '../src/flow/mac-ai.js';
import { AGREED } from '../src/devices/platform/ai-consent.js';

const settle = () => new Promise(r => setTimeout(r)), store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };
function make({ said = { say: '好，慢一點。', steps: [{ name: 'speed', arguments: { rate: .5 } }] }, agrees = true, line = { up: true, mac: true }, on = true, storage = store(), run = async () => ({ ok: true, text: '好' }) } = {}) {
  const els = {}, heard = {}, document = { getElementById: id => (els[id] ??= { checked: false, textContent: '', addEventListener: (t, f) => { heard[id] = f; } }) }, asked = [], ran = [], logs = [], timers = []; let time = 1e6, consents = 0;
  if (on) storage.setItem(MAC_KEY, 'on');
  const mac = createMacAI({ document, storage, consent: async () => { consents++; return agrees; }, line: () => line, ask: async (what, typed) => { asked.push([what, JSON.parse(typed)]); return typeof said === 'function' ? said() : said; }, commands: { call: async (n, a) => { ran.push([n, a]); return run(n, a); } },
    look: () => ({ now: { place: 'hall' } }), talk: () => Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'coach' : 'person', text: `第${i}句` })), picture: () => ({ base64: 'QUJD' }), onRuntime: (t, d) => logs.push([t, d]), now: () => time, setTimer: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearTimer() {} });
  return { mac, els, heard, asked, ran, logs, timers, storage, later: ms => { time += ms; }, get consents() { return consents; } };
}

test('issue 2338: off until turned on, and turned on only after the words that everything goes to an outside LLM', async () => {
  let h = make({ on: false, agrees: false }); assert.equal(h.mac.on, false); assert.equal(h.mac.ready, false); assert.deepEqual(await h.mac.answer('你好'), { ok: false, why: '' }); assert.equal(h.asked.length, 0);
  h.els['mac-ai-toggle'].checked = true; await h.heard['mac-ai-toggle'](); assert.equal(h.consents, 1); assert.equal(h.mac.on, false, 'not agreed'); assert.equal(h.els['mac-ai-toggle'].checked, false);
  h = make({ on: false }); h.els['mac-ai-toggle'].checked = true; await h.heard['mac-ai-toggle'](); assert.equal(h.mac.on, true); assert.equal(h.storage.getItem(MAC_KEY), 'on'); assert.ok(MAC_KEY.endsWith(AGREED), 'other words, asked again');
  h.els['mac-ai-toggle'].checked = false; await h.heard['mac-ai-toggle'](); assert.equal(h.mac.on, false); assert.equal(h.storage.m.size, 0);
});
test('issue 2338: what it says is said and its commands go through the one list, checked; the camera, the ears and unknown ones are not run', async () => {
  const h = make({ said: { say: '好。', steps: [{ name: 'speed', arguments: { rate: .5 } }, { name: 'camera_on' }, { name: 'set_microphone', arguments: { on: false } }, { name: 'rm -rf' }] } });
  assert.deepEqual(await h.mac.answer('太快了我跟不上啦'), { ok: true, text: '好。', ran: ['speed'] }); assert.deepEqual(h.ran, [['speed', { rate: .5 }]]);
  assert.doesNotMatch(COMMAND_LIST, /^(?:say|set_microphone|set_local_ai|camera_off|camera_on|get_|screenshot|camera_picture)/m); assert.match(COMMAND_LIST, /^speed\(rate: 0\.25\|0\.5\|1\|1\.5\)/m); assert.match(COMMAND_LIST, /^start_lesson\(/m); assert.ok(COMMAND_LIST.length < 8000, String(COMMAND_LIST.length));
  const [what, q] = h.asked[0]; assert.equal(what, 'cloud-ask'); assert.equal(q.text, '太快了我跟不上啦'); assert.equal(JSON.parse(q.context).talk.length, 8); assert.equal(q.commands, COMMAND_LIST);
  const no = make({ run: async () => ({ ok: false, error: '現在沒有在上課。' }) }); assert.equal((await no.mac.answer('慢慢來')).text, '現在沒有在上課。', 'it said it would, and nothing was done');
});
test('issue 2338: the camera\'s picture goes only with a sentence about what is seen; nothing that was said is in a log', async () => {
  const h = make(); await h.mac.answer('我最近睡不好'); assert.equal(h.asked[0][1].picture, undefined); await h.mac.answer('你看我的背有直嗎'); assert.equal(h.asked[1][1].picture, 'QUJD'); assert.doesNotMatch(JSON.stringify(h.logs), /睡不好|背有直|慢一點/);
});
test('issue 2338: no Mac, too slow or the use is up: said why, and it is left alone for a minute; a slow or a busy one is asked again at once', async () => {
  for (const [failed, why, waits] of [['away', /連不到/, true], ['limit', /額度/, true], ['login', /重新登入/, true], ['off', /沒有開/, true], ['slow', /太久/, false], ['busy', /上一句/, false]]) {
    const h = make({ said: { failed } }), a = await h.mac.answer('嗯'); assert.equal(a.ok, false); assert.match(a.why, why); assert.equal(h.mac.ready, !waits, failed); h.later(REST); assert.equal(h.mac.ready, true);
  }
  assert.equal(make({ line: { up: false } }).mac.ready, false); assert.equal(make({ line: { up: true, mac: false } }).mac.ready, false); assert.equal(make({ line: { up: true } }).mac.ready, false, 'a host from before this says nothing of it');
  let answer; const h = make({ said: () => new Promise(r => { answer = r; }) }), first = h.mac.answer('一'); await settle(); assert.match((await h.mac.answer('二')).why, /上一句/, 'one at a time'); h.timers[0][0](); assert.match((await first).why, /太久/); answer?.({ say: '晚了', steps: [{ name: 'speed', arguments: { rate: 1 } }] }); await settle(); assert.equal(h.ran.length, 0, 'an answer too late does nothing');
});
test('issue 2338: the person went on meanwhile: nothing is run and nothing is said', async () => { const h = make(); assert.deepEqual(await h.mac.answer('慢一點好嗎', () => false), { ok: true, text: null, ran: [] }); assert.equal(h.ran.length, 0); });
test('issue 2338: the fixed words are the rules\' first, in a lesson and in the town; the iPhone sends it only on the owner\'s line', () => {
  const voice = readFileSync('src/coach/talk/voice-panel.js', 'utf8'), swift = readFileSync('ios/Yoga2/CloudLink.swift', 'utf8'), host = readFileSync('report-server/cloud_remote.py', 'utf8');
  assert.match(voice, /const ruled=runRules\(text\);if\(ruled\.done\)\{ruleShown\(text,ruled\);return ruled\.reply;\}\n    return farFirst\(text,\(\)=>handleHere\(text\)\);/); assert.ok(voice.indexOf('if(!talk&&isFixedPhrase(text))return null;') < voice.indexOf('if(mac)return farFirst('));
  const bridge = readFileSync('ios/Yoga2/RemoteServer.swift', 'utf8').match(/hasPrefix\("([^"]+)"\)/)[1]; assert.ok('cloud-ask'.startsWith(bridge), 'only what begins so reaches the line to the host'); assert.match(swift, /case "cloud-ask": askMac/);
  assert.match(swift, /guard up, line != nil/); assert.match(swift, /let left = asks; asks = \[:\]; left\.values\.forEach/, 'the line broke: the phone\'s own AI answers'); assert.match(host, /said\.get\('do'\) == 'ask'/); assert.doesNotMatch(host, /path == '[^']*ask/, 'no address of its own');
});
test('issue 2338: in the voice panel: 「暫停」 never leaves the phone; free speech goes to the Mac; when it cannot, she says why once and the phone\'s AI answers', async () => {
  const { harness, ask } = await import('./helpers/voice-panel.js'), next = () => new Promise(r => setImmediate(r));
  const asked = [], here = []; let answer = { ok: true, text: '好，我陪你慢慢來。', ran: [] }, options; const mac = { ready: true, answer: async text => { asked.push(text); return answer; } };
  const ai = { phase: 'ready', ready: true, enable() {}, disable() {}, ask: async text => { here.push(text); return '手機的回答。'; } }, h = harness(o => { options = o; return ai; }, undefined, undefined, undefined, { outside: () => mac });
  try {
    h.dispatch({ type: 'play' }); ask(h, '暫停'); await next(); assert.equal(h.state.playing, false); assert.deepEqual(asked, [], 'the rules\' own');
    ask(h, '我昨天沒睡好'); await next(); await next(); assert.deepEqual(asked, ['我昨天沒睡好']); assert.match(h.spoken.at(-1).text, /陪你慢慢來/); assert.deepEqual(here, []);
    answer = { ok: false, why: '現在連不到 Mac' }; ask(h, '我昨天又沒睡好'); for (let i = 0; i < 5; i++) await next(); assert.deepEqual(here, ['我昨天又沒睡好']); assert.match(h.element('voice-reply').textContent, /^現在連不到 Mac，先用手機的 AI。手機的回答/);
    ask(h, '我還是沒睡好'); for (let i = 0; i < 5; i++) await next(); assert.match(h.element('voice-reply').textContent, /^手機的回答/, 'said once');
    mac.ready = false; const n = asked.length; ask(h, '那怎麼辦'); for (let i = 0; i < 5; i++) await next(); assert.equal(asked.length, n);
  } finally { h.close(); }
});
