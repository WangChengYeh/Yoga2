import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HEARING, mayHear, createHearing } from '../src/devices/mic/rules.js';
import { createPause } from '../src/flow/pause.js';
import { Echo } from '../src/devices/mic/echo.js';
import { harness } from './helpers/voice-panel.js';

// The person, 2026-12-15: 「聲音的rule 很簡單：麥克風一直開、看到人開口、才看麥克風輸入、麥克風輸入會停止聲音輸出（避免兩邊同時）」.
const read = name => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

test('sound rule 1: the microphone is always on — a show no longer switches it off', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /holdMic\(true\)/, 'nothing holds the microphone for a show');
  assert.match(app, /pause: \(\) => \{ voicePanel\?\.quiet\(\{ others: true \}\); return true; \}/);
  const quiet = /quiet\(\{others=false\}=\{\}\)\{([^}]*)\}/.exec(read('coach/talk/voice-panel.js'))[1];
  assert.doesNotMatch(quiet, /session\.stop|disableListening/, 'quiet stops her lesson talk, not the listening');
});

test('issue 2477: sound rule 2: a mouth in sight decides; with none the microphone alone does', () => {
  assert.equal(mayHear({ mouthMoving: true }), true); assert.equal(mayHear({ mouthMoving: false }), false); assert.equal(mayHear({}), false);
  for (const mouthMoving of [true, false, undefined]) assert.equal(mayHear({ mouthMoving, seen: false }), true, 'no mouth to go by');
  for (const [thinking, unseen] of [[true, true], [true, false], [false, true]]) assert.equal(mayHear({ mouthMoving: false, thinking, unseen }), thinking && unseen, 'unless the AI thinks and the camera cannot tell');
  for (const [thinking, stops] of [[true, true], [true, false], [false, true]]) assert.equal(mayHear({ mouthMoving: false, thinking, stops }), thinking && stops, 'issue 2366: a word to stop, while the AI thinks');
  const listener = read('devices/mic/listener.js');
  assert.equal((listener.match(/if\(!this\.mayHear\(\)\)/g) || []).length, 2, 'the first sound and every result ask the rule');
  assert.doesNotMatch(listener, /if\(!this\.(p\.)?mouthOpen\(\)\)/); assert.match(read('app.js'), /mouthSeen:\(\)=>Boolean\(posePanel\?\.mouthSeen\?\.\(\)\)/);
});

// ChengYeh, 2027-01-01: 「看不到嘴巴，就只靠mic, echo cancel, 看到嘴巴的才是根據嘴巴決定要不要用聲音」. The real listener, in a conversation of the app's.
function room({ seen, moving = false, sung = '', outside = null }) {
  const h = harness(null, () => null, () => null, () => {}, { mouthOpen: () => moving, mouthSeen: () => seen, sung: () => sung, outside: () => outside }); h.dispatch({ type: 'play' }); h.panel.enableListening(); const rec = () => h.recognitions.at(-1);
  const all = [], hears = (text, isFinal = true, confidence = .9) => { const r = [{ transcript: text, confidence }]; r.isFinal = isFinal; all.push(r); rec().onresult({ resultIndex: all.length - 1, results: all }); };
  for (const u of h.spoken) { u.onstart?.(); u.onend?.(); } return { h, rec, hears, says: t => { const u = h.spoken.at(-1); u.text = t; }, plays: () => h.state.playing };
}
test('issue 2477: sound rule 2: the camera off, or no face in it: what is said is heard; a sound alone, a cough, a song and a mumble in the room are not', () => {
  const off = room({ seen: false }); try { off.rec().onspeechstart(); assert.equal(off.plays(), true, 'a sound'); off.hears('嗯'); assert.equal(off.plays(), true); off.hears('電視在說什麼', true, .3); assert.equal(off.plays(), true, 'not clear: nobody is asked to say it again'); off.hears('暫停'); assert.equal(off.plays(), false); } finally { off.h.close(); }
  const still = room({ seen: true }); try { still.hears('暫停'); assert.equal(still.plays(), true, 'a mouth in sight that is still: somebody else'); } finally { still.h.close(); }
  const talks = room({ seen: true, moving: true }); try { talks.hears('暫停'); assert.equal(talks.plays(), false); } finally { talks.h.close(); }
  const song = room({ seen: false, sung: '甜心對我眨眨眼 一起跳到天亮' }); try { song.hears('甜心推我跳到'); assert.equal(song.plays(), true, 'a song heard a little wrong'); song.hears('下一個動作是什麼'); assert.equal(song.h.element('voice-transcript').textContent.includes('下一個動作'), true); } finally { song.h.close(); }
});
test('issue 2477: sound rule 2: with no mouth to go by, half of her own words are hers; a short order is the person\'s', () => {
  let t = 0; const echo = new Echo({ timer: () => 1, cancelTimer() {}, now: () => t }); echo.remember('慢慢呼吸，腰側拉長，肩膀放鬆'); t += 1000;
  assert.equal(echo.hers('腰色拉長間放'), true); assert.equal(echo.hers('我想喝水'), false); assert.equal(echo.hers('暫停'), false); assert.equal(echo.hers('慢一點'), false); echo.expire(); t += 4000; assert.equal(echo.hers('腰側拉長'), false, 'long over');
});

test('sound rule 3: input stops output — everything stands still while the person is heard, except her answer', () => {
  const log = [], pause = createPause(), part = name => ({ pause: () => log.push(`pause ${name}`), resume: () => log.push(`resume ${name}`) });
  pause.register('lesson', part('lesson')); pause.register('levels', part('levels')); pause.register('voice', part('voice'), { except: [HEARING] }); pause.register('sound', part('sound'));
  const hearing = createHearing({ hold: r => pause.hold(r), release: r => pause.release(r) });
  assert.equal(hearing.started(), true); assert.equal(hearing.started(), false, 'a second word does not hold twice');
  assert.deepEqual(log, ['pause lesson', 'pause levels', 'pause sound']); assert.deepEqual(pause.reasons, ['hearing']); assert.equal(pause.isPaused('voice'), false);
  assert.equal(hearing.ended(), true); assert.equal(hearing.ended(), false);
  assert.deepEqual(log.slice(3), ['resume sound', 'resume levels', 'resume lesson']); assert.equal(pause.paused, false);
});

test('sound rule 3: the conversation tells the rule when it starts and at every way it can end', () => {
  const panel = read('coach/talk/voice-panel.js');
  assert.match(panel, /hearing\.started\(\);/);
  assert.equal((panel.match(/conversation=null;/g) || []).length, (panel.match(/conversation=null;hearing\.ended\(\);/g) || []).length, 'no end of a conversation without ended()');
  const app = read('app.js');
  // The parts the pause stops are in flow/pause-parts.js (#1785); tests/app-wiring.test.js runs them: voice is left out of 'hearing'.
  const parts = read('flow/pause-parts.js');
  assert.match(parts, /pause\.register\('voice',[^\n]*\{ except: \['hearing', HER_LINE\] \}\)/); assert.match(parts, /pause\.register\('sound',/); assert.match(app, /registerPauseParts\(pause,/);
  assert.match(app, /createHearing\(\{hold:r=>pause\.hold\(r\),release:r=>pause\.release\(r\),onChange:on=>tapToListen\.heard\(on\)\}\)/);
});

// Issue 609 (「表演沒有音樂」, iPhone, v0.17.65): an open microphone silences the page's music on an iPhone. The wish
// stays on; the program's need for the microphone during a show's music waits for the mouth to move.
test('issue 609: on an iPhone the microphone waits for the mouth while a show\'s music plays; elsewhere it stays on', async () => {
  const { micNeeded } = await import('../src/devices/mic/index.js');
  assert.equal(micNeeded({ silencesMusic: true, musicPlaying: true, mouthMoving: false }), false);
  assert.equal(micNeeded({ silencesMusic: true, musicPlaying: true, mouthMoving: true }), true, 'the person opens their mouth: the microphone opens');
  assert.equal(micNeeded({ silencesMusic: true, musicPlaying: false }), true);
  assert.equal(micNeeded({ silencesMusic: false, musicPlaying: true }), true, 'rule 1 where the phone allows it');
  assert.equal(micNeeded(), true);
});

test('issue 609: the need reaches the microphone without touching the wish, and at once', async () => {
  const { mediaActions } = await import('../src/devices/platform/media-wish.js');
  const open = { open: true }, shut = { open: false };
  assert.deepEqual(mediaActions({ wish: true, need: { camera: true, mic: false }, camera: open, mic: open }), ['mic-stop']);
  assert.deepEqual(mediaActions({ wish: true, need: { camera: true, mic: true }, camera: open, mic: shut }), ['mic-start']);
  const app = read('app.js');
  assert.match(app, /setupDefaultMedia\(\{tapToListen,askPerson,need:\(\)=>\(\{camera:cameraNeeded\(\{.*\}\),mic:micNeededNow\(\)&&!soundSession\.call\}\)/);
  assert.match(app, /if \(need !== micNeed\) \{ micNeed = need;.*defaultMedia\?\.check\(\);/);
});
