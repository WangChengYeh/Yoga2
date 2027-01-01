// Rule 1 and 2 of devices/mic/rules.js in a level's show: the camera is read once in SHOW_GAP (2 s), and a person who talks is heard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CameraSession } from '../src/devices/body-camera/session.js';
import { visionGap, SHOW_GAP, LOOK_AGAIN } from '../src/coach/watch/pose-panel.js';
import { createMouthActivity } from '../src/coach/watch/mouth-activity.js';
import { mayHear } from '../src/devices/mic/index.js';
import { harness } from './helpers/pose-panel.js';

// One short word, said once at some moment of a show, by the real panel's own pace: how often is the mouth seen by the time its words come?
async function short({ infer, hears = 250, still = false, seconds = .6, tries = 60 }) {
  let seen = 0;
  for (let k = 0; k < tries; k++) {
    let now = 0, frame = null, told = false; const start = 9000 + (k * 1373) % 4100, end = start + seconds * 1000, mouth = createMouthActivity({ now: () => now });
    const h = harness(undefined, null, { inShow: () => true, showStill: () => still, now: () => now }), video = { readyState: 2, currentTime: 0, paused: false, play: async () => {}, pause() {} };
    const s = new CameraSession({ video, mediaDevices: {}, wantPose: () => false, now: () => now, requestFrame: f => { frame = f; return 1; }, cancelFrame() {}, setTimer: () => 0, clearTimer() {}, minInterval: () => Math.max(333, h.options.minInterval()), slowest: h.options.slowest,
      onStale: () => assert.fail('a slow picture on purpose is not stale'), onResult: d => { h.options.onResult({ ...d, pose: false }, now); mouth.add(d.jawOpen); } });
    h.session.hurry = () => s.hurry(); Object.defineProperty(h.session, 'lastInferenceMs', { get: () => s.lastInferenceMs });
    s.engine = { detect: async () => { const jaw = now > start && now < end ? .16 + .14 * Math.sin(now / 45) : .02; now += infer; return { landmarks: [], jawOpen: jaw, timings: {} }; }, close() {} };
    s.phase = 'active'; s.lastResult = 0; s.nextAt = 0; s.lastVideoTime = -1; s.schedule(s.epoch);
    while (now < end + 700) { now += 33; if (!told && hears && now > start + hears) { told = true; if (!mouth.talking(now)) h.panel.heardVoice(); } video.currentTime = now; const f = frame; frame = null; await f?.(); }
    if (mayHear({ mouthMoving: mouth.talking(now) })) seen++; h.dispose();
  }
  return seen / tries;
}
test('issue 2128: 「暫停」 said once in a show, .6 s long, is heard most times, on a slow phone too', async () => {
  const slow = await short({ infer: 250 }), quick = await short({ infer: 45 }), none = await short({ infer: 250, hears: 0 }), still = await short({ infer: 250, hears: 0, still: true });
  assert.ok(slow > .65, `slow phone: ${slow}`); assert.ok(quick > .75, `quick one: ${quick}`); assert.ok(still > .6, `paused, or at a question: ${still}`); assert.ok(none < .4, `and without the recogniser's word a slow phone would miss it: ${none}`);
});
test('issue 2128: a voice that is not of the person (music, hers) brings only a few more readings', () => {
  let now = 0, hurried = 0; const h = harness(undefined, null, { inShow: () => true, now: () => now }); h.session.hurry = () => { hurried++; }; h.session.lastInferenceMs = 400; try {
    assert.equal(h.options.minInterval(), SHOW_GAP); for (now = 0; now < 20000; now += 100) h.panel.heardVoice(); assert.equal(hurried, Math.ceil(20000 / LOOK_AGAIN));
    assert.ok(h.options.minInterval() < 500); for (let i = 0; i < 3; i++) h.options.onResult({ pose: false, jawOpen: .02 }, now); assert.equal(h.options.minInterval(), SHOW_GAP, 'after three readings the slow pace again');
  } finally { h.dispose(); }
  assert.match(readFileSync('src/app.js', 'utf8'), /onVoiceUnseen:\(\)=>posePanel\.heardVoice\(\)/); assert.match(readFileSync('src/app.js', 'utf8'), /showStill:\(\)=>Boolean\(pause\.reasons\.length\|\|levels\?\.offered\(\)\.length\)/);
});
test('issue 2331: on the way into a level, as in a show, no pose is waited for: nobody is told that the phone is busy; in the lesson they are', async () => {
  const { BUSY, RESTING } = await import('../src/coach/watch/pose-panel.js'); let going = true; const h = harness(undefined, null, { inShow: () => going, now: () => 9000 }), said = () => h.nodes.get('camera-feedback').textContent;
  try { h.options.onStale({ frozen: false }); assert.equal(said(), RESTING); assert.equal(h.panel.displayHint, null); going = false; h.options.onStale({ frozen: false }); assert.equal(said(), BUSY); } finally { h.dispose(); }
  assert.match((await import('node:fs')).readFileSync('src/app.js', 'utf8'), /inShow:\(\)=>Boolean\(levels\?\.drivesCoach\(\)\|\|levels\?\.state\.phase==='enter'\)/);
});
test('issue 2331: before a lesson is begun nobody waits for a look either: the app just opened does not say it is busy; paused in the middle of one it does', async () => {
  const { BUSY, RESTING } = await import('../src/coach/watch/pose-panel.js'); let playing = false, frame = { index: 0, localTime: 0 }; const h = harness(undefined, null, { now: () => 9000, isPlaying: () => playing, getFrame: () => frame }), said = () => { h.options.onStale({ frozen: false }); return h.nodes.get('camera-feedback').textContent; };
  try { assert.equal(said(), RESTING); assert.equal(h.panel.displayHint, null); playing = true; assert.equal(said(), BUSY); playing = false; frame = { index: 1, localTime: 2 }; assert.equal(said(), BUSY); } finally { h.dispose(); }
});
