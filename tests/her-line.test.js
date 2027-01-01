// What goes on stands while she says an AI's line, and goes on from where it stood (ChengYeh, 2027-01-01: 「要LLM 送文字，MCP 暫停MV , 出LLM 聲音，再回MV」, 「看起來這不只MV, all」). No issue of its own: #2477 asked that an AI's words are said by her.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHerLine, HER_LINE, QUIET, MUTE, AWAKE } from '../src/flow/her-line.js';
import { createPause } from '../src/flow/pause.js';
import { registerPauseParts } from '../src/flow/pause-parts.js';
import { createLines } from '../src/coach/talk/lines.js';
import { screenAwake } from '../src/flow/stage-rules.js';
import { playGuide } from '../src/flow/remote-guide.js';
import { levelFlow, her, standing } from './helpers/level-flow.js';

const make = () => {
  const s = { t: 0, heard: true, asked: false, aloud: false, ready: true }, pause = createPause({ now: () => s.t });
  const line = createHerLine({ pause, heard: () => s.heard, asked: () => s.asked, aloud: () => s.aloud, ready: () => s.ready, now: () => s.t });
  return { s, pause, line, run(ms, set = {}) { Object.assign(s, set); for (const end = s.t + ms; s.t < end;) { s.t += 20; line.look(); } return line.holds; } };
};

test('issue 2477: all stands from the moment a line comes to a breath after it; lines close together are one stop', () => {
  const { s, pause, line, run } = make(), changes = []; pause.register('show', { pause: () => changes.push('stop'), resume: () => changes.push('on') });
  assert.equal(run(1000), false); s.asked = true; line.lineComes(); assert.deepEqual(changes, ['stop'], 'before her first word, not a frame later');
  run(300); assert.equal(run(3000, { aloud: true }), true); assert.equal(run(QUIET - 100, { asked: false, aloud: false }), true);
  run(200, { asked: true }); run(2000, { aloud: true }); assert.deepEqual(changes, ['stop'], 'the next one came in time');
  assert.equal(run(QUIET + 40, { asked: false, aloud: false }), false); assert.deepEqual(changes, ['stop', 'on']);
});

test('issue 2477: no voice comes: it goes on, and stands again if the voice does begin; her voice off: nothing ever stands', () => {
  const a = make(); a.s.asked = true; a.line.lineComes(); assert.equal(a.run(MUTE - 100), true); assert.equal(a.run(300), false); assert.equal(a.run(5000), false); assert.equal(a.run(40, { aloud: true }), true);
  assert.equal(a.run(QUIET + 100, { asked: false, aloud: false }), false);
  const b = make(); Object.assign(b.s, { heard: false, asked: true }); b.line.lineComes(); assert.equal(b.run(100), false); Object.assign(b.s, { heard: true, aloud: true }); assert.equal(b.run(40), true); assert.equal(b.run(20, { heard: false }), false, 'turned off in the middle');
});

test('issue 2477: the music\'s clock that an iPhone stops while she speaks has time to run again, but not for ever', () => {
  const a = make(); Object.assign(a.s, { asked: true, aloud: true, ready: false }); a.line.lineComes(); a.run(500); assert.equal(a.run(QUIET + 500, { asked: false, aloud: false }), true); assert.equal(a.run(20, { ready: true }), false);
  const b = make(); Object.assign(b.s, { asked: true, aloud: true, ready: false }); b.line.lineComes(); b.run(500); assert.equal(b.run(QUIET + AWAKE + 40, { asked: false, aloud: false }), false);
});

test('issue 2477: a pause the person made is theirs: it is not ended by this, and the line waits through it without running out of time', () => {
  const { s, pause, line, run } = make(); pause.hold('show-button'); s.asked = true; line.lineComes(); run(MUTE * 3); assert.deepEqual(pause.reasons, ['show-button', HER_LINE]);
  pause.release('show-button'); assert.equal(pause.paused, true, 'her line first'); run(1000, { aloud: true }); pause.hold('show-button'); run(QUIET * 3, { asked: false, aloud: false }); pause.release(HER_LINE); assert.equal(pause.paused, true);
});

test('issue 2477: the phone does not lock while all stands for her; only an AI\'s line is one to stand for, told before it is said, and not cleared with a show\'s own', () => {
  assert.equal(screenAwake({ show: true, held: [HER_LINE] }), true); assert.equal(screenAwake({ show: true, held: [HER_LINE, 'menu'] }), false);
  const log = [], lines = createLines({ comes: () => log.push('comes'), speak: t => { log.push(t); on = { t }; }, busy: () => Boolean(on), current: () => on, stop: () => { log.push('cut'); on = null; }, now: () => 0, setTimer: () => 1, clearTimer() {} }); let on = null;
  lines.say('自己的'); assert.equal(lines.standing, false); lines.say('AI 的', { stands: true }); assert.deepEqual(log, ['自己的', 'comes']); assert.equal(lines.standing, 'waits'); lines.say('也是自己的');
  lines.clear({ stop: true, others: true }); assert.deepEqual(log.slice(2), ['cut']); assert.deepEqual(lines.texts, ['AI 的']); lines.hold(); lines.go(); assert.equal(lines.standing, 'said'); lines.clear({ stop: true, others: true }); assert.equal(lines.standing, 'said', 'said on, over a show\'s end'); lines.clear({ stop: true }); assert.equal(lines.standing, false); assert.equal(log.at(-1), 'cut', '「安靜」 stops it');
});

// The whole way: the town's real flow, the one pause with its real parts, her real queue; only her voice is played here (so many ms a line).
const show = log => id => { const m = standing({ interactive: true, live: { create: o => ({ view: () => ({ mv: o.mv, options: [] }), choose: () => true, drag() {}, key() {}, hurry() {}, ended: false }) } })(id), build = m.default.build; m.default.build = async a => ({ ...await build(a), live: true, pause: () => log.push('stop'), resume: () => log.push('on') }); return m; };
function mv({ voiceMs = 1500 } = {}) {
  const log = [], now = () => performance.now(), pause = createPause({ now }), coach = her(); let said = null, flow = null, held = false;
  const over = () => { if (said && now() >= said.until) said = null; return said; };
  const lines = createLines({ comes: () => hers.lineComes(), speak: text => { log.push(text); said = { text, from: now() + 200, until: now() + 200 + voiceMs }; }, busy: () => (over() ? 'speaking' : false), current: () => over(), stop: () => { said = null; }, now, setTimer: (...a) => globalThis.setTimeout(...a), clearTimer: id => globalThis.clearTimeout(id) });
  const hers = createHerLine({ pause, asked: () => Boolean(lines.standing), aloud: () => Boolean(over() && now() >= said.from), now });
  const t = levelFlow({ getCoach: () => coach, show: show(log), pause, speaking: () => Boolean(over() && now() >= said.from), say: () => {}, voice: { pause: () => { lines.clear({ stop: true, others: true }); return true; }, resume() {}, over: () => lines.clear({ stop: true, others: true }) } });
  flow = t.flow; const update = flow.update; flow.update = () => { hers.look(); update(); }; /* as app.js animate() */ registerPauseParts(pause, { state: { playing: false }, dispatch() {}, levels: () => flow, voice: () => ({ holdLines: () => { held = true; lines.hold(); }, goLines: () => { held = false; lines.go(); }, hush: () => { log.push('hush'); said = null; }, unhush() {} }), soundOut: { pause() {}, resume() {} } });
  const say = text => lines.say(text, { keep: 30000, stands: true }); return { t, flow, log, pause, lines, hers, say, get held() { return held; }, on: async () => { void flow.mv(); assert.ok(await t.until(() => flow.state.level === 'nightclub' && flow.drivesCoach(), 20000)); await t.until(() => false, 1500); } };
}

test('issue 2477: in the MV: it stops, she says it, it goes on from the same second; two lines are one stop', async () => {
  const m = mv(); try {
    await m.on(); m.log.length = 0; const at = m.flow.showTime; m.say('喝口水'); m.say('再來一首'); assert.deepEqual(m.log, ['stop', '喝口水']); assert.equal(m.hers.holds, true); assert.equal(m.held, false, 'her voice is not stopped by it');
    assert.ok(await m.t.until(() => m.log.includes('on'), 15000)); assert.deepEqual(m.log, ['stop', '喝口水', '再來一首', 'on']); assert.ok(Math.abs(m.flow.showTime - at) < .1, `${at} → ${m.flow.showTime}`); assert.equal(m.pause.paused, false);
    await m.t.until(() => false, 1000); assert.ok(m.flow.showTime > at + .8, 'and it runs');
  } finally { m.flow.stopTour(); m.t.end(); }
});

test('issue 2477: in the MV: 暫停 of the person\'s own outlives her line; left in the middle of it, nothing stays held; said on the way in, the MV begins after it', async () => {
  const m = mv(); try {
    await m.on(); m.say('一'); await m.t.until(() => false, 400); m.pause.hold('show-button'); await m.t.until(() => false, 6000); assert.equal(m.pause.paused, true); m.log.length = 0;
    m.pause.release('show-button'); assert.equal(m.pause.paused, true, 'what was cut is said first'); assert.ok(await m.t.until(() => !m.pause.paused, 9000)); assert.deepEqual(m.log, ['一', 'on']);
    m.say('二'); assert.equal(m.hers.holds, true); m.log.length = 0; m.flow.stopTour(); m.flow.command({ name: 'back_to_map', arguments: {} }); assert.equal(await m.t.until(() => m.flow.state.phase === 'map' && !m.flow.leaving() && !m.pause.paused), true); assert.deepEqual(m.pause.reasons, []);
  } finally { m.flow.stopTour(); m.t.end(); }
  const w = mv({ voiceMs: 4000 }); try {
    void w.flow.mv(); assert.ok(await w.t.until(() => w.flow.state.phase === 'show', 20000)); w.say('放一首給你看'); assert.equal(w.hers.holds, true);
    await w.t.until(() => w.flow.drivesCoach(), 8000); await w.t.until(() => false, 1500); assert.ok(w.flow.showTime < .3, `it waits: ${w.flow.showTime}`); assert.equal(w.log.includes('hush'), false); assert.ok(await w.t.until(() => w.flow.showTime > .5, 9000)); assert.equal(w.log.filter(x => x === '放一首給你看').length, 1, 'said once, whole');
  } finally { w.flow.stopTour(); w.t.end(); }
});

test('issue 2477: in any other show it is the same; a show\'s own line does not stop it', async () => {
  const m = mv(); try {
    m.t.play.setMode(true); m.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await m.t.until(() => m.flow.drivesCoach())); await m.t.until(() => false, 300); m.log.length = 0;
    m.lines.say('開打！'); await m.t.until(() => false, 300); assert.deepEqual(m.log, ['開打！']); m.say('手放下來'); const at = m.flow.showTime; assert.deepEqual(m.log, ['開打！', 'stop']); assert.ok(await m.t.until(() => m.log.includes('on'), 9000)); assert.deepEqual(m.log, ['開打！', 'stop', '手放下來', 'on']); assert.ok(Math.abs(m.flow.showTime - at) < .1);
  } finally { m.t.end(); }
});

test('issue 2477: a lesson: its clock stands and it goes on by itself; to the AI it is on all the while; one that stood, or is stopped meanwhile, stays so', () => {
  const state = { playing: true }, pause = createPause(), dispatch = a => { if (a.type === 'play') state.playing = true; if (a.type === 'pause') state.playing = false; parts.course(a); };
  const parts = registerPauseParts(pause, { state, dispatch, levels: () => null, voice: () => null, soundOut: { pause() {}, resume() {} } });
  pause.hold(HER_LINE); assert.equal(state.playing, false); assert.equal(parts.goesOn, true); pause.hold('menu'); assert.equal(parts.goesOn, false); pause.release('menu'); pause.release(HER_LINE); assert.equal(state.playing, true); assert.equal(parts.goesOn, false);
  pause.hold(HER_LINE); dispatch({ type: 'pause', by: 'remote' }); pause.release(HER_LINE); assert.equal(state.playing, false); pause.hold(HER_LINE); pause.release(HER_LINE); assert.equal(state.playing, false, 'it stood before');
  pause.hold(HER_LINE); dispatch({ type: 'play', by: 'remote' }); assert.equal(state.playing, false, '「我們開始吧」, then start_lesson: after her words'); pause.release(HER_LINE); assert.equal(state.playing, true);
});

test('issue 2477: an AI is told so wherever it reads: text through say, no sound of its own, no music turned off, no pause by hand', () => {
  const read = f => readFileSync(new URL(`../src/flow/${f}`, import.meta.url), 'utf8'), guide = playGuide(), all = [guide, /INSTRUCTIONS = '([^']*)'/.exec(read('remote-http.js'))[1], /\['say', `([^`]*)`/.exec(read('remote-commands.js'))[1]];
  for (const text of all) for (const said of [/文字/, /不要出聲/, /停住/, /(?:從原處|從停下的地方)接著/, /音樂/]) assert.match(text, said);
  assert.match(guide, /不要用 `set_sound` 把音樂關掉，也不要自己 `pause`/);
});
