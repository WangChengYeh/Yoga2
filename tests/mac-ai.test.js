// 「用我的 Mac 當 AI」 (docs/REMOTE.md): the owner's own Mac answers what the rules do not know.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMacAI, COMMAND_LIST, MAC_KEY, REST } from '../src/flow/mac-ai.js';
import { AGREED } from '../src/devices/platform/ai-consent.js';

const settle = () => new Promise(r => setTimeout(r)), store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };
function make({ said = { say: '好，慢一點。', steps: [{ name: 'speed', arguments: { rate: .5 } }] }, line = { up: true, mac: true }, on = true, storage = store(), run = async () => ({ ok: true, text: '好' }) } = {}) {
  const els = {}, document = { getElementById: id => (els[id] ??= { textContent: '' }) }, asked = [], ran = [], logs = [], timers = []; let time = 1e6;
  if (on) storage.setItem(MAC_KEY, 'on');
  const mac = createMacAI({ document, storage, line: () => line, ask: async (what, typed) => { asked.push([what, JSON.parse(typed)]); return typeof said === 'function' ? said() : said; }, commands: { call: async (n, a) => { ran.push([n, a]); return run(n, a); } },
    look: () => ({ now: { place: 'hall' } }), talk: () => Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'coach' : 'person', text: `第${i}句` })), picture: () => ({ base64: 'QUJD' }), onRuntime: (t, d) => logs.push([t, d]), now: () => time, setTimer: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearTimer() {} });
  return { mac, els, asked, ran, logs, timers, storage, later: ms => { time += ms; } };
}

test('issue 2338: off until chosen; kept under the consent it was chosen with, so other words ask again', async () => {
  let h = make({ on: false }); assert.equal(h.mac.on, false); assert.equal(h.mac.ready, false); assert.deepEqual(await h.mac.answer('你好'), { ok: false, why: '' }); assert.equal(h.asked.length, 0);
  h.mac.turn(true); assert.equal(h.mac.on, true); assert.equal(h.storage.getItem(MAC_KEY), 'on'); assert.ok(MAC_KEY.endsWith(AGREED)); h.mac.turn(false); assert.equal(h.mac.on, false); assert.equal(h.storage.m.size, 0);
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
  for (const [failed, why, waits] of [['away', /連不到/, false], ['limit', /額度/, true], ['login', /重新登入/, true], ['off', /沒有開/, true], ['slow', /太久/, false], ['busy', /上一句/, false]]) {
    const h = make({ said: { failed } }), a = await h.mac.answer('嗯'); assert.equal(a.ok, false); assert.match(a.why, why); assert.equal(h.mac.ready, !waits, failed); h.later(REST); assert.equal(h.mac.ready, true);
  }
  assert.equal(make({ line: { up: false } }).mac.ready, false); assert.equal(make({ line: { up: true, mac: false } }).mac.ready, false); assert.equal(make({ line: { up: true } }).mac.ready, false, 'a host from before this says nothing of it');
  let answer; const h = make({ said: () => new Promise(r => { answer = r; }) }), first = h.mac.answer('一'); await settle(); assert.match((await h.mac.answer('二')).why, /上一句/, 'one at a time'); h.timers[0][0](); assert.match((await first).why, /太久/); answer?.({ say: '晚了', steps: [{ name: 'speed', arguments: { rate: 1 } }] }); await settle(); assert.equal(h.ran.length, 0, 'an answer too late does nothing');
});
test('issue 2338: the person went on meanwhile: nothing is run and nothing is said', async () => { const h = make(); assert.deepEqual(await h.mac.answer('慢一點好嗎', () => false), { ok: true, text: null, ran: [] }); assert.equal(h.ran.length, 0); });
test('issue 2338: the fixed words are the rules\' first, in a lesson and in the town; the iPhone sends it only on the owner\'s line', () => {
  const voice = readFileSync('src/coach/talk/voice-panel.js', 'utf8'), swift = readFileSync('ios/Yoga2/CloudLink.swift', 'utf8'), host = readFileSync('report-server/cloud_remote.py', 'utf8');
  assert.match(voice, /const ruled=runRules\(text\);if\(ruled\.done\)\{ruleShown\(text,ruled\);return ruled\.reply;\}\n    return farFirst\(text,\(\)=>handleHere\(text\)\);/); assert.ok(voice.indexOf('if(!talk&&(isFixedPhrase(text)||') < voice.indexOf('if(mac)return farFirst('));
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
test('issue 2150: in the town what is on the screen is the rules\' too: 「回報問題」 and its line, 「打開相機」, 「截圖」 do not go to the Mac; free speech does', async () => {
  const { harness, ask } = await import('./helpers/voice-panel.js'), next = () => new Promise(r => setImmediate(r)), asked = [];
  const mac = { ready: true, answer: async text => { asked.push(text); return { ok: true, text: '這個我做不到。', ran: [] }; } };
  const play = { setMode() {}, active: () => true, run: () => null, level: () => null, levels: () => [], inLevel: () => false, showing: () => null, tourWait: () => false, offered: () => [] };
  const h = harness(() => ({ phase: 'off', ready: false, enable() {}, disable() {} }), undefined, undefined, undefined, { outside: () => mac, play });
  try {
    ask(h, '打開相機'); await next(); assert.deepEqual(asked, []);
    ask(h, '回報問題'); await next(); assert.deepEqual(asked, []); assert.match(h.spoken.at(-1).text, /發生什麼事/);
    ask(h, '地板有一塊黑黑的'); await next(); assert.deepEqual(asked, [], 'the report\'s line is not a question');
    ask(h, '我昨天沒睡好'); await next(); await next(); assert.deepEqual(asked, ['我昨天沒睡好']);
  } finally { h.close(); }
});
test('issue 2150: the Mac asleep, or its switch off: nothing is sent, and she says so once; then the phone\'s own answer alone, till the Mac answered again', async () => {
  const line = { up: false, mac: true }, m = make({ line }); assert.deepEqual([m.mac.ready, m.mac.why, (await m.mac.answer('嗯')).why, m.asked.length], [false, '現在連不到 Mac', '現在連不到 Mac', 0]);
  line.up = true; line.mac = false; assert.match(m.mac.why, /沒有開/); line.mac = true; assert.deepEqual([m.mac.ready, m.mac.why], [true, '']); m.mac.turn(false); line.up = false; assert.equal(m.mac.why, '', 'the phone\'s own AI was chosen');
  const { harness, ask } = await import('./helpers/voice-panel.js'), next = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); }; line.up = false; m.mac.turn(true);
  const h = harness(() => ({ phase: 'ready', ready: true, enable() {}, disable() {}, ask: async () => '手機的回答。' }), undefined, undefined, undefined, { outside: () => m.mac }), says = () => h.element('voice-reply').textContent;
  try {
    ask(h, '我昨天沒睡好'); await next(); assert.match(says(), /^現在連不到 Mac，先用手機的 AI。手機的回答/); ask(h, '我還是沒睡好'); await next(); assert.match(says(), /^手機的回答/, 'said once'); assert.equal(m.asked.length, 0);
    ask(h, '暫停'); await next(); assert.doesNotMatch(says(), /Mac/, 'the rules\' own');
    line.up = true; ask(h, '我又沒睡好'); await next(); assert.match(says(), /好，慢一點/); line.up = false; ask(h, '我又又沒睡好'); await next(); assert.match(says(), /^現在連不到 Mac/, 'again, after it had answered');
  } finally { h.close(); }
});
test('issue 2150: a lesson the Mac\'s LLM began waits till she has said its answer; the menu it opened stays open; no command\'s name is said to the person', async () => {
  const { harness, ask } = await import('./helpers/voice-panel.js'), next = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); }; let moved = 0, doing, answer;
  const mac = { ready: true, answer: async (text, stands, hands = f => f()) => { hands(() => doing?.()); return answer; } }, h = harness(() => ({ phase: 'off', ready: false, enable() {}, disable() {} }), undefined, undefined, undefined, { outside: () => mac, onMove: () => { moved++; } });
  try {
    answer = { ok: true, text: '好，換到深蹲。', ran: ['start_lesson'] }; doing = () => h.dispatch({ type: 'play', by: 'remote' }); ask(h, '我想練腿的那個動作好了'); await next();
    assert.equal(h.state.playing, false, 'not under her words'); assert.match(h.element('voice-reply').textContent, /換到深蹲/); assert.match(h.spoken.at(-1).text, /換到深蹲/); h.spoken.at(-1).onend(); await next(); assert.equal(h.state.playing, true, 'then it goes on'); assert.equal(moved, 1);
    answer = { ok: true, text: '休息一下。', ran: ['pause'] }; doing = () => h.dispatch({ type: 'pause', by: 'remote' }); ask(h, '等我倒個水喔'); await next(); assert.match(h.spoken.at(-1).text, /休息一下/); h.spoken.at(-1).onend(); await next(); assert.equal(h.state.playing, false);
    answer = { ok: true, text: '選單幫你打開了。', ran: ['open_menu'] }; doing = null; ask(h, '設定在哪裡啊幫我叫出來'); await next(); assert.equal(moved, 2);
  } finally { h.close(); }
  for (const [why, error, says] of [['now', '現在沒有在上課。先用 start_lesson。', '現在沒有在上課。'], ['now', '現在在瑜伽館，這個指令是在小鎮用的。先用 go_to_town。', '現在在瑜伽館，這個指令是在小鎮用的。'], ['arguments', '沒有「warrior」這堂課。用 list_lessons 看有哪些。', '這個我沒做成，換個說法再試一次。'], ['now', '這是上課用的；在小鎮用 camera。', '這個我沒做成，換個說法再試一次。']])
    assert.equal((await make({ run: async () => ({ ok: false, why, error }) }).mac.answer('慢慢來')).text, says);
});
test('issue 2150: the camera\'s picture goes with a question about the pose or the looks, not with every 「看」', async () => {
  for (const [text, goes] of [['我想去看海', false], ['看起來好好玩喔', false], ['最近在看一部電影', false], ['我看不懂這個動作', false], ['晚一點再說好不好', false], ['你看我的背有直嗎', true], ['你看得到我嗎', true], ['幫我看一下', true], ['看看我做得怎麼樣', true], ['我看起來會不會很累', true], ['這樣的姿勢對嗎', true], ['我的手有舉高嗎', true], ['你可以看一下我嗎', true]]) {
    const h = make(); await h.mac.answer(text); assert.equal(h.asked[0][1].picture !== undefined, goes, text);
  }
});
test('issue 2338: the line broke while the Mac was thinking and came back: it is asked again at once, and the card says so; after another failure the card changes by itself when the rest is over', async () => {
  const line = { up: true, mac: true }, answers = [{ failed: 'away' }, { say: '回來了。', steps: [] }, { failed: 'limit' }], h = make({ line, said: () => answers.shift() }), card = () => h.els['mac-ai-status'].textContent;
  assert.match((await h.mac.answer('你好')).why, /連不到/); line.up = false; h.mac.show(); assert.match(card(), /連不到 Mac/); assert.equal(h.mac.ready, false);
  line.up = true; h.mac.show(); assert.match(card(), /^開著。固定口令之外/); assert.equal(h.mac.ready, true); assert.equal((await h.mac.answer('你好')).text, '回來了。');
  assert.match((await h.mac.answer('你好')).why, /額度/); assert.match(card(), /額度/); assert.equal(h.mac.ready, false); h.later(REST + 100); const [f, ms] = h.timers.at(-1); assert.ok(ms >= REST); f(); assert.match(card(), /^開著。固定口令之外/);
});
test('issue 2150: 「背有直嗎」, 「我蹲得夠低嗎」, 「哪裡做錯了」 carry the picture as 「我的背有直嗎」 does; what hurts and what is about a place do not', async () => {
  const pictured = async t => { const h = make(); await h.mac.answer(t); return Boolean(h.asked[0][1].picture); };
  for (const t of ['我的背有直嗎', '背有直嗎', '膝蓋有彎嗎', '我蹲得夠低嗎', '這樣可以嗎', '這樣夠低嗎', '哪裡做錯了', '我有駝背嗎', '肩膀有放鬆嗎', '我站太遠了嗎', '我穿什麼顏色的衣服', '我做對了嗎', '动作标准吗', '背有直吗']) assert.equal(await pictured(t), true, t);
  for (const t of ['想去看海', '看起來好好玩', '我腰痛可以做嗎', '我的背很痠', '我膝蓋不舒服，可以蹲低嗎', '這堂課多久', '今天天氣好嗎', '海邊好看嗎', '我好累', '還要多久']) assert.equal(await pictured(t), false, t);
});
