// Issue 778 (「語音與文字對不起來」): in a told story each line is said as it is written, in the same order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../src/show-kit/play.js';
import { linesOf, teller } from '../src/show-kit/teller.js';
import { createLevelGame } from '../src/flow/level-game.js';

// A voice that starts late and takes its time; the clock is the test's.
function voiceAt(clock, { late = .5, rate = .25 } = {}) {
  const said = [];
  return { said, say: text => { const from = clock.t; said.push(text); return { get state() { const e = clock.t - from; return e < late ? 'waiting' : e < late + text.length * rate ? 'speaking' : 'over'; } }; } };
}
const LINES = [{ text: '暴風雪夜，破屋裡好冷。' }, { text: '先把窗戶修好吧！', who: 'luna' }, { text: '解鎖成就：勇敢', silent: true }];
function run(tell, clock, to = 40) { const seen = []; for (clock.t = 0; clock.t < to && tell.end == null; clock.t += .05) { const words = tell.at(clock.t); if (words !== seen.at(-1)?.words) seen.push({ t: clock.t, words }); } return seen; }

test('the line on the screen is the line she is saying, from its first word to its end', () => {
  const clock = { t: 0 }, voice = voiceAt(clock), tell = teller(linesOf(LINES), voice.say), seen = run(tell, clock);
  assert.deepEqual(voice.said, [LINES[0].text, LINES[1].text], 'in the order they are written; a badge is not said');
  const first = seen.find(s => s.words), second = seen.find(s => s.words.startsWith('Luna'));
  assert.ok(first.t >= .5 && first.t < .7, 'it waits for her voice'); assert.ok(second.t >= .5 + 11 * .25 + .4, 'not before she has finished the one before');
  for (const s of seen) if (s.words.startsWith('暴')) assert.ok(s.words.length <= Math.ceil((s.t - .5) / .2) + 1 || s.t > 3.2, 'written at the pace of her voice');
  assert.ok(seen.some(s => s.words === LINES[0].text) && seen.some(s => s.words === 'Luna：「先把窗戶修好吧！」'));
});
test('without a voice, or when it does not start, the story goes on by itself', () => {
  for (const voice of [undefined, () => null, () => ({ state: 'over' }), () => ({ state: 'waiting' })]) {
    const clock = { t: 0 }, tell = teller(linesOf(LINES), voice), seen = run(tell, clock); assert.ok(tell.end > 6 && tell.end < 16, `${tell.end}`); assert.ok(seen.some(s => s.words === '解鎖成就：勇敢'));
  }
});
test('issue 2150: with the sound off a long line of 哲學課堂 stands as long as she would take to say it, and a short one no longer than before', async () => {
  const { default: show } = await import('../src/shows/philosophy.js'), told = show.play.rounds.flatMap(r => r.choices).flatMap(c => [c.tells, c.say]).flatMap(t => String(t || '').split(/(?<=[。！？])/)).filter(Boolean);
  assert.ok(told.some(t => t.length > 50) && told.some(t => t.length < 12));
  for (const text of told) for (const voice of [undefined, () => ({ state: 'over' })]) {
    const clock = { t: 0 }, tell = teller(linesOf([{ text }]), voice); run(tell, clock);
    assert.ok(tell.end >= text.length * .2, `${text.length} characters in ${tell.end.toFixed(1)} s: ${text}`); assert.ok(tell.end <= Math.max(5, text.length * .2 + .5), `${tell.end}`);
  }
});
test('words already written are never taken back when the voice comes late', () => {
  const clock = { t: 0 }, voice = voiceAt(clock, { late: 3 }), seen = run(teller(linesOf(LINES.slice(0, 1)), voice.say), clock);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i].words.length >= seen[i - 1].words.length || seen[i].words === '');
});
test('the game says nothing ahead: the story first, then what Luna says, each as its line comes', () => {
  const act = { keys: [{ t: 0, pose: 'stand' }, { t: 2, pose: 'stand' }] }, said = [], got = [];
  const show = play({ id: 'z', venue: 'z', name: 'z', rounds: [1, 2, 3].map(() => ({ ask: '?', choices: [{ text: 'a', act: 'a', tells: '旁白。', say: '台詞' }, { text: 'b', act: 'a', tells: '旁白。' }] })), acts: { a: act }, endings: [{ title: 'e', text: 'e', act: 'a' }] });
  const game = createLevelGame({ stage: () => ({ act: (n, o) => { got.push(o); return ''; }, finish() {}, know() {}, acting: true }), say: t => { said.push(t); return { state: 'over' }; } });
  game.start(show, 'z-1'); game.step(); assert.deepEqual(said.splice(0), ['?', '可以選：a。或是：b。'], 'the question itself is read'); game.choose(0); assert.deepEqual(said, []); assert.deepEqual(got[0].lines.map(l => l.text), ['旁白。', '台詞']);
  for (const l of got[0].lines) got[0].voice(l.text); assert.deepEqual(said, ['旁白。', '台詞']);
});
test('issue 2150: while a long story is told she does not stand as she was: her hands go on, she never stops in a bow or with her arms up, and nothing jumps', async () => {
  const [THREE, { loadCharacter }, { captureRest, createShowRig }, { default: show }] = await Promise.all([import('three'), import('./helpers/character.js'), import('../src/coach/show/show-rig.js'), import('../src/shows/philosophy.js')]);
  const model = await loadCharacter(), world = new THREE.Group(), stage = new THREE.Group(); stage.add(model); world.add(stage); const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await show.build({ THREE, rig });
  const at = b => rig.where(b, new THREE.Vector3()).clone(); let start = 0;
  for (const act of ['proud', 'bow', 'tell', 'hello', 'ask', 'think', 'show', 'review', 'stretch']) {
    player.act(act, { lines: [{ text: '雅典人告他不敬神、帶壞年輕人。他在法庭上說：未經檢視的人生，不值得活。每天問自己：我這樣活，對嗎？' }] }); let was = null, moved = 0, still = 0, n = 0;
    for (let e = 0; player.acting || !e; e += 1 / 30) { player.frame(start + e, .5); world.updateMatrixWorld(true); const now = ['LeftHand', 'RightHand', 'Head'].map(at); n = e;
      if (was) { const d = Math.max(...now.map((p, i) => p.distanceTo(was[i]))); assert.ok(d < .12, `${act} ${e.toFixed(2)} s: ${d.toFixed(3)} m in one frame`); still = d < 1e-4 ? still + 1 / 30 : 0; moved = Math.max(moved, still); } was = now; if (e > 5) assert.ok(now[2].y > 1.35, `${act} ${e.toFixed(1)} s: her head is at ${now[2].y.toFixed(2)} m`); }
    assert.ok(n > 9, `${act}: ${n}`); assert.ok(moved < 2.6, `${act}: still for ${moved.toFixed(1)} s`); start += n + 5; player.frame(start, .5);
  }
  player.dispose(); rig.end();
});
