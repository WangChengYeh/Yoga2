import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HEARING, mayHear, createHearing } from '../src/devices/mic/rules.js';
import { createPause } from '../src/flow/pause.js';

// The person, 2026-12-15: 「聲音的rule 很簡單：麥克風一直開、看到人開口、才看麥克風輸入、麥克風輸入會停止聲音輸出（避免兩邊同時）」.
const read = name => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

test('sound rule 1: the microphone is always on — a show no longer switches it off', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /holdMic\(true\)/, 'nothing holds the microphone for a show');
  assert.match(app, /pause: \(\) => \{ voicePanel\?\.quiet\(\{ others: true \}\); return true; \}/);
  const quiet = /quiet\(\{others=false\}=\{\}\)\{([^}]*)\}/.exec(read('coach/talk/voice-panel.js'))[1];
  assert.doesNotMatch(quiet, /session\.stop|disableListening/, 'quiet stops her lesson talk, not the listening');
});

test('sound rule 2: what is heard is looked at only while the mouth moves', () => {
  assert.equal(mayHear({ mouthMoving: true }), true); assert.equal(mayHear({ mouthMoving: false }), false); assert.equal(mayHear({}), false);
  for (const [thinking, unseen] of [[true, true], [true, false], [false, true]]) assert.equal(mayHear({ mouthMoving: false, thinking, unseen }), thinking && unseen, 'unless the AI thinks and the camera cannot tell');
  for (const [thinking, stops] of [[true, true], [true, false], [false, true]]) assert.equal(mayHear({ mouthMoving: false, thinking, stops }), thinking && stops, 'issue 2366: a word to stop, while the AI thinks');
  const listener = read('devices/mic/listener.js');
  assert.equal((listener.match(/if\(!this\.mayHear\(\)\)/g) || []).length, 2, 'the first sound and every result ask the rule');
  assert.doesNotMatch(listener, /if\(!this\.(p\.)?mouthOpen\(\)\)/);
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
  assert.match(app, /createHearing\(\{hold:r=>pause\.hold\(r\),release:r=>pause\.release\(r\)\}\)/);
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
  assert.match(app, /setupDefaultMedia\(\{askPerson,need:\(\)=>\(\{camera:cameraNeeded\(\{.*\}\),mic:micNeededNow\(\)&&!soundSession\.call\}\)/);
  assert.match(app, /if \(need !== micNeed\) \{ micNeed = need;.*defaultMedia\?\.check\(\);/);
});
