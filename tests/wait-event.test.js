// The person talks with a connected AI through the app (ChengYeh, 2027-01-01: 「LLM 就是call blocking wait_event, MCP 有event 才會沒event 就讓LLM 等」, 「我說話，就應該暫停，然後等AI 回答完再繼續」,
// 「減少call llm 次數，但是event 資訊不能省，幾點幾分幾秒發生什麼事都要知道」, 「Wait event 可以拿到上次call 到這次call 中間的event」). Of #2477; no issue of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRemoteEvents, LINES as KEPT_LINES } from '../src/flow/remote-events.js';
import { createRemoteTalk, clockOf, ENDS, MOST_SECONDS, LISTENS, LINES, LETTERS } from '../src/flow/remote-talk.js';
import { createRemoteLog } from '../src/flow/remote-log.js';
import { createRemoteCommands, REMOTE_TOOLS } from '../src/flow/remote-commands.js';
import { createRemoteHttp } from '../src/flow/remote-http.js';
import { playGuide } from '../src/flow/remote-guide.js';
import { isSung } from '../src/devices/mic/echo.js';
import { harness, ask } from './helpers/voice-panel.js';

const settle = async () => { for (let i = 0; i < 12; i++) await null; };
function make({ reloaded = false, away = () => false } = {}) {
  let t = new Date(2027, 0, 1, 12, 27, 4).getTime(); const jobs = [], is = { speech_end: false, arrived: false };
  const clock = () => t, events = createRemoteEvents({ now: () => ({ screen: {}, lesson: null }), clock, epoch: 'abc' }), talk = createRemoteTalk({ events, talks: { is: { speech_end: () => is.speech_end, arrived: () => is.arrived } }, reloaded, away, clock, after: (f, ms) => jobs.push({ f, at: t + ms }) });
  const pass = async ms => { for (const end = t + ms; t < end;) { t += 100; for (const j of jobs.splice(0)) (j.at <= t ? j.f() : jobs.push(j)); await settle(); } };
  const wait = (args, who) => { const w = { got: null }; talk.wait(args, who).then(r => { w.got = r; }); return w; };
  /** The page does nothing for so long: it builds a 3D place, or sleeps. */ const still = ms => { t += ms; };
  return { events, talk, is, pass, wait, clock, still };
}

test('issue 2477: it waits with no argument, and what the person says ends it at once, with everything since the last call, each with its second', async () => {
  const { events, talk, pass, wait } = make(); let w = wait(); await pass(5000); assert.equal(w.got, null); events.note('screen', '換歌《甜心眨眼》，教練是大肥魚'); await pass(27000 - 20000); assert.equal(w.got, null, 'a song ends nothing');
  let answer; void talk.hears('這首歌叫什麼？').then(x => { answer = x; }); await pass(200); assert.deepEqual(w.got.ask, ['這首歌叫什麼？']); assert.deepEqual(w.got.events, ['12:27:09 換歌《甜心眨眼》，教練是大肥魚', '12:27:16 使用者：「這首歌叫什麼？」']);
  assert.equal(answer, undefined, 'all stands till she has the words'); assert.equal(talk.says('《甜心眨眼》。'), true); await settle(); assert.equal(answer, '《甜心眨眼》。'); talk.coach('《甜心眨眼》。'); talk.coach('膝蓋放鬆');
  w = wait(); await pass(MOST_SECONDS * 1000 - 200); assert.equal(w.got, null); await pass(400); assert.deepEqual(w.got.events.map(e => e.slice(9)), ['教練說出你的話', '教練：「膝蓋放鬆」'], 'her own words are not given back to the AI'); assert.equal(w.got.ask, undefined);
  w = wait(); await pass(MOST_SECONDS * 1000 + 100); assert.ok(JSON.stringify(w.got).length < 40, JSON.stringify(w.got));
});

test('issue 2477: what was said between two calls is not lost; each AI has its own place; an answer that was lost is asked for again by its cursor', async () => {
  const { events, talk, pass, wait } = make(); let a = wait({}, 'Claude'); await pass(20100); const first = a.got.cursor; events.note('screen', '到了小鎮'); void talk.hears('那是什麼？'); await pass(1000);
  a = wait({}, 'Claude'); await settle(); assert.deepEqual(a.got.ask, ['那是什麼？'], 'at once'); assert.equal(a.got.events.length, 2);
  let held = true; const p = talk.hears('再問一次').then(x => { held = x; }); const b = wait({ cursor: first }, 'Claude'); await settle(); assert.equal(b.got.events.length, 3); assert.equal(held, true, 'the words are given again, and it is still waited for'); void p;
  const other = wait({ seconds: 1 }, 'ChatGPT'); await pass(1100); assert.ok(other.got); events.note('screen', '到了瑜伽館'); const c = wait({ seconds: 1 }, 'Claude'); await pass(1100); assert.deepEqual(c.got.events.map(e => e.slice(9)), ['到了瑜伽館']);
});

test('issue 2477: nobody is held up: no answer after a while, none wanted, or an AI that is gone, and it goes on; 「不聊了」 is the last', async () => {
  const { talk, pass, wait } = make(); assert.equal(talk.listens, false, 'no AI waits'); wait(); await settle(); assert.equal(talk.listens, true);
  let said = 1; void talk.hears('嗨 Luna').then(x => { said = x; }); await pass(200); await pass(29000); assert.equal(said, 1); await pass(1500); assert.equal(said, null, 'given the words, and no answer');
  wait(); said = 1; void talk.hears('好看嗎').then(x => { said = x; }); await pass(200); assert.equal(said, 1); wait(); await settle(); assert.equal(said, null, 'it waits again: it has nothing to say');
  await pass(21000); said = 1; void talk.hears('有人嗎').then(x => { said = x; }); await pass(26000); assert.equal(said, null, 'nobody fetched it'); await pass(LISTENS); assert.equal(talk.listens, false); assert.equal(talk.says('晚了'), false, 'said as a line like any other');
  for (const bye of ['不聊了', '好，不聊了。', 'Bye']) { wait(); void talk.hears(bye); await pass(200); assert.equal(talk.says('掰掰'), true, bye); assert.equal(talk.listens, false, bye); await pass(100); } wait(); await settle(); assert.equal(talk.listens, true); talk.end(); assert.equal(make().talk.listens, false);
});

test('issue 2477: too many for one answer: how many are left, and the next goes on with them; what is really gone is said', async () => {
  const { events, pass, wait } = make(); let w = wait({ seconds: 1 }); await pass(1100); for (let i = 0; i < 300; i++) events.note('speech', `教練：「第 ${i} 句」`);
  const all = []; for (let left = 300; left > 0;) { w = wait({ seconds: 1 }); await pass(1100); all.push(...w.got.events); left -= w.got.events.length; assert.ok(w.got.events.length <= LINES && w.got.events.join('').length <= LETTERS); assert.equal(w.got.more, left || undefined); assert.equal(w.got.lost, undefined); } assert.equal(all.length, 300); assert.match(all[299], /第 299 句/);
  for (let i = 0; i < KEPT_LINES + 5; i++) events.note('speech', 'x'); w = wait({ seconds: 1 }); await pass(1100); assert.match(w.got.lost, /太久沒拿/);
  const anew = make({ reloaded: true }); anew.events.note('state', '頁面重新載入了'); const n = anew.wait({ seconds: 1 }); await anew.pass(1100); assert.match(n.got.lost, /重新載入/); assert.equal(n.got.events.length, 1); const old = make(); old.events.note('said', 'a'); const o = old.wait({ cursor: 'zzz.9', seconds: 1 }); await old.pass(1100); assert.match(o.got.lost, /重新載入/); assert.equal(o.got.events.length, 1);
});

test('issue 2477: other things end it only when they are asked for; the one of before is answered and not listed', async () => {
  for (const kind of Object.keys(ENDS)) { const { events, is, pass, wait } = make(); const plain = wait(), w = wait({ kinds: [kind] }, 'b'); await pass(500); assert.equal(w.got, null, kind); if (kind in is) is[kind] = true; else events.note(kind, 'x'); await pass(200); assert.equal(w.got.happened, kind); assert.equal(plain.got, null); }
  const taken = [], commands = createRemoteCommands({ ready: () => true, wait: async (a, who) => { taken.push([a, who]); return { events: [], cursor: 'a.1' }; } }); assert.equal((await commands.call('wait_for', { what: 'arrived', seconds: 5 }, 'x')).ok, true); assert.deepEqual(taken, [[{ kinds: ['arrived'], seconds: 5 }, 'x']]);
  assert.equal((await commands.call('wait_event')).ok, true); assert.equal((await commands.call('wait_event', { kinds: ['song'] })).why, 'arguments'); assert.ok(REMOTE_TOOLS.some(t => t.name === 'wait_event') && !REMOTE_TOOLS.some(t => t.name === 'wait_for')); assert.equal(REMOTE_TOOLS.find(t => t.name === 'wait_event').inputSchema.required.length, 0);
  assert.equal((await commands.call('do_steps', { steps: [{ name: 'wait_for', args: { what: 'arrived', seconds: 5 } }] })).ok, true); assert.equal((await commands.call('do_steps', { steps: [{ name: 'wait_event' }] })).why, 'arguments', 'longer than all steps may wait');
  const http = createRemoteHttp({ commands }), call = (params, headers) => http.handle({ method: 'POST', path: '/mcp', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'wait_event', ...params } }) }); taken.length = 0; await call({}, { 'user-agent': 'Claude-User' }); await call({ _meta: { 'io.modelcontextprotocol/clientInfo': { name: 'ChatGPT' } } }, {}); assert.deepEqual(taken.map(x => x[1]), ['Claude-User', 'ChatGPT']);
});

test('issue 2477: what simply is so is told once, by the old name too: an AI that asks again and again waits', async () => {
  const { is, pass, wait } = make(); is.arrived = true; let w = wait({ kinds: ['arrived'] }); await settle(); assert.equal(w.got.happened, 'arrived', 'she stands already'); w = wait({ kinds: ['arrived'] }); await pass(MOST_SECONDS * 1000 - 200); assert.equal(w.got, null, 'not once more'); await pass(400); assert.equal(w.got.happened, undefined);
  w = wait({ kinds: ['arrived'] }); await pass(300); is.arrived = false; await pass(2000); assert.equal(w.got, null); is.arrived = true; await pass(200); assert.equal(w.got.happened, 'arrived', 'she went, and came'); const other = wait({ kinds: ['arrived'] }, 'b'); await settle(); assert.equal(other.got.happened, 'arrived');
});
test('issue 2477: the person looks at another app: what was answered meanwhile reached nobody, and is given again', async () => {
  let gone = false; const { events, talk, pass, wait } = make({ away: () => gone }); let w = wait({ seconds: 1 }); await pass(1100); w = wait(); await pass(1000); gone = true; events.note('state', 'App 到背景了'); await pass(21000); assert.equal(w.got.events.length, 1); gone = false;
  let said = 1; void talk.hears('我回來了').then(x => { said = x; }); w = wait(); await settle(); assert.deepEqual([w.got.ask, w.got.events.length], [['我回來了'], 2]); assert.equal(said, 1); w = wait({ seconds: 1 }); await pass(1100); assert.deepEqual(w.got.events, []);
});

test('issue 2477: a page that was only busy for some seconds has its line: a question is given once, and answered once', async () => {
  for (const ms of [6000, 12000]) { const { talk, pass, wait, still } = make(); let w = wait({ seconds: 1 }); await pass(1100); w = wait(); await pass(3000); void talk.hears('這是哪裡？'); still(ms); await pass(200); assert.deepEqual(w.got.ask, ['這是哪裡？']); assert.equal(talk.says('這是海邊。'), true); w = wait({ seconds: 1 }); await pass(1100); assert.deepEqual([w.got.ask, w.got.events], [undefined, []], `${ms}`); }
  const late = make(); let w = late.wait({ seconds: 1 }); await late.pass(1100); w = late.wait(); await late.pass(15000); void late.talk.hears('這是哪裡？'); late.still(11000); await late.pass(200); assert.deepEqual(w.got.ask, ['這是哪裡？']); const next = () => { w = late.wait({ seconds: 1 }); return late.pass(1100); };
  await next(); assert.deepEqual(w.got.ask, ['這是哪裡？'], '26 s: the relay had stopped waiting'); void late.talk.hears('那裡呢？'); w = late.wait(); await late.pass(300); assert.deepEqual(w.got.ask, ['那裡呢？']); late.talk.says('海邊。'); w = late.wait(); await late.pass(15000); void late.talk.hears('好玩嗎？'); late.still(11000); await late.pass(200); late.talk.says('好玩。'); await next(); assert.equal(w.got.ask, undefined, 'it answered: it had arrived');
});
test('issue 2477: a page the phone put to sleep loses nothing, also when it is in front again before it looks', async () => {
  const { talk, pass, wait, still } = make(); let w = wait({ seconds: 1 }); await pass(1100); w = wait(); await pass(3000); void talk.hears('這是哪裡？'); talk.left(); still(8000); await pass(200); assert.deepEqual(w.got.ask, ['這是哪裡？'], 'to nobody'); w = wait(); await pass(200); assert.deepEqual(w.got.ask, ['這是哪裡？']); talk.says('海邊。'); w = wait({ seconds: 1 }); await pass(1100); assert.equal(w.got.ask, undefined);
  w = wait(); await pass(3000); still(70000); void talk.hears('還在嗎？'); await pass(200); assert.deepEqual(w.got.ask, ['還在嗎？']); w = wait(); await pass(200); assert.deepEqual(w.got.ask, ['還在嗎？'], 'asleep with no word of it, a computer that was shut');
  assert.match(readFileSync(new URL('../src/flow/remote.js', import.meta.url), 'utf8'), /if \(!computer\) frontOf\(document, window\)\.on\(\{ away: talk\.left \}\)/);
});

test('issue 2477: what happens is told a line each: songs, places, the lesson, who stopped it and that it went on', () => {
  const lines = []; let s = { place: '瑜伽館', phase: '', coach: 'Luna', song: null, mode: '', hidden: false, question: null, lesson: { course: '基本', number: 1, name: '貓牛式', seconds: 0, playing: false, finished: false }, speed: 1, paused: [], doing: '', camera: false, microphone: false, voice: true, music: true };
  const log = createRemoteLog({ read: () => structuredClone(s), note: (kind, line) => lines.push(line) }), then = over => { lines.length = 0; s = { ...s, ...over }; log.look(); return [...lines]; }; log.look(); assert.deepEqual(lines, []);
  assert.deepEqual(then({ lesson: { ...s.lesson, playing: true } }), ['課從第 0 秒進行']); assert.deepEqual(then({ lesson: { ...s.lesson, number: 2, name: '嬰兒式', seconds: 40 } }), ['上課「基本」，第 2 個動作「嬰兒式」']);
  lines.length = 0; log.paused(['hearing']); log.paused(['hearing', 'her-line']); assert.deepEqual(lines, ['停住：使用者在說話'], 'told once'); assert.deepEqual(then({ paused: ['hearing'], lesson: { ...s.lesson, playing: false } }), []); log.paused([]); assert.deepEqual(lines, ['從停住的地方接著']); assert.deepEqual(then({ paused: [], lesson: { ...s.lesson, playing: true } }), []); assert.deepEqual(then({ lesson: { ...s.lesson, playing: false, seconds: 50 } }), ['課停在第 50 秒']);
  assert.deepEqual(then({ mode: 'MV', lesson: null, place: '第 15 關「夜總會」', phase: 'show', song: { title: '甜心眨眼' }, coach: '大肥魚' }), ['MV 開始', '到了第 15 關「夜總會」', '表演開始', '換歌《甜心眨眼》，教練是大肥魚']); assert.deepEqual(then({ song: { title: '花影霓裳' } }), ['換歌《花影霓裳》，教練是大肥魚']);
  assert.deepEqual(then({ camera: true, microphone: true }), ['相機開了', '麥克風開了']); assert.deepEqual(then({ mode: '', place: '小鎮', phase: '', song: null }), ['MV 停了', '到了小鎮', '表演結束']); assert.deepEqual(then({ doing: 'walk' }), ['教練開始走路']); assert.deepEqual(then({ doing: '' }), ['教練停下來了']); assert.deepEqual(then({}), []);
});

// The real conversation of the app (voice-panel.js) with an AI outside in the place of its own.
function talked(extra = {}) {
  const m = make(), holds = [], h = harness(null, () => null, () => null, () => {}, { outside: () => m.talk, hearing: { started: () => holds.push('stop'), ended: () => holds.push('on') }, conversationResumeMs: 12000, ...extra });
  return { ...m, h, holds, last: () => h.spoken.at(-1), says: text => { if (!m.talk.says(text)) h.panel.notice(text, { stands: true }); } };
}
test('issue 2477: the lesson stands from the person\'s words until she has said the AI\'s answer, and goes on by itself', async () => {
  const x = talked(); try {
    x.h.dispatch({ type: 'play' }); x.holds.length = 0; const w = x.wait(); await settle(); ask(x.h, '這首歌叫什麼'); assert.equal(x.h.state.playing, false); assert.deepEqual(x.holds, ['stop']); await x.pass(200); assert.deepEqual(w.got.ask, ['這首歌叫什麼']); await x.pass(5000); assert.equal(x.h.state.playing, false, 'while the AI thinks');
    x.says('《甜心眨眼》。'); await settle(); assert.equal(x.last().text, '《甜心眨眼》。'); assert.equal(x.h.state.playing, false); x.last().onstart(); x.last().onend(); await settle(); assert.equal(x.h.state.playing, true); assert.deepEqual(x.holds, ['stop', 'on']);
  } finally { x.h.close(); }
});
test('issue 2477: 「暫停」 the app does at once, and the AI only hears of it; medicine has its fixed line; no answer: it goes on, at once', async () => {
  const x = talked(); try {
    x.h.dispatch({ type: 'play' }); let w = x.wait(); await settle(); ask(x.h, '暫停'); await x.pass(300); assert.equal(w.got, null); x.last().onstart(); x.last().onend(); assert.equal(x.h.state.playing, false, 'theirs, and it stays'); ask(x.h, '我高血壓要吃什麼藥'); await x.pass(300); assert.equal(w.got, null); assert.match(x.last().text, /醫/); x.last().onstart(); x.last().onend();
    ask(x.h, '繼續'); x.last().onstart(); x.last().onend(); assert.equal(x.h.state.playing, true); ask(x.h, '你覺得海邊好玩嗎'); await x.pass(300); assert.deepEqual(w.got.events.filter(e => e.includes('使用者')).map(e => e.slice(9)), ['使用者：「暫停」（App 已處理）', '使用者：「我高血壓要吃什麼藥」（App 已處理）', '使用者：「繼續」（App 已處理）', '使用者：「你覺得海邊好玩嗎」']);
    const lines = x.h.spoken.length; assert.equal(x.h.state.playing, false); x.wait(); await settle(); assert.equal(x.h.state.playing, true, 'the AI waits again with nothing to say'); assert.ok(x.h.spoken.slice(lines).every(u => /站姿/.test(u.text)), 'the lesson\'s own cue, and no word about it');
  } finally { x.h.close(); }
});
test('issue 2477: no AI waits: everything is as it was, and what nobody could answer is there for an AI that comes within the minute', async () => {
  const x = talked({ createAI: () => ({ ready: false, phase: 'off', ask() {}, disable() {}, prepare: async () => false, load: async () => false }) }); try {
    ask(x.h, '你覺得海邊好玩嗎'); await settle(); assert.ok(x.last().text); const w = x.wait(); await settle(); assert.deepEqual(w.got?.ask, ['你覺得海邊好玩嗎']);
  } finally { x.h.close(); }
});

test('issue 2477: while an AI listens, a sound alone stops nothing: the first word does, and a line the song sings is none', async () => {
  const x = talked({ mouthOpen: () => true, sung: () => '甜心對我眨眼睛' }), hears = (text, isFinal) => { const r = [{ transcript: text, confidence: .9 }]; r.isFinal = isFinal; x.h.recognitions.at(-1).onresult({ resultIndex: 0, results: [r] }); }; try {
    x.h.dispatch({ type: 'play' }); x.h.panel.enableListening(); for (const u of x.h.spoken.splice(0)) u.onend(); x.holds.length = 0; const w = x.wait(); await settle(); assert.ok(x.h.recognitions.length); x.h.recognitions.at(-1).onspeechstart(); assert.deepEqual(x.holds, []); assert.equal(x.h.state.playing, true);
    hears('甜心對我眨眼', false); assert.deepEqual(x.holds, [], 'the song'); hears('這首歌', false); assert.deepEqual(x.holds, ['stop']); hears('這首歌叫什麼', true); await x.pass(200); assert.deepEqual(w.got.ask, ['這首歌叫什麼']);
  } finally { x.h.close(); }
});

test('issue 2477: a song that sings is not the person; the guide teaches the talk, and where its words are', () => {
  assert.equal(isSung('甜心對我眨眼', '甜心 對我眨眼 一起跳'), true); assert.equal(isSung('這首歌叫什麼', '甜心 對我眨眼 一起跳'), false); assert.equal(isSung('暫停', '甜心 對我眨眼'), false); assert.equal(isSung('什麼', ''), false);
  const guide = playGuide({ levels: [] }); for (const said of [/再叫一次 `wait_event`/, /再按「同意」/, /不聊了/, /一句就好/]) assert.match(guide, said); assert.match(clockOf(new Date(2027, 0, 1, 9, 5, 7).getTime()), /^09:05:07$/);
});
