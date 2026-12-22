// Rule 1 and 2 of devices/mic/rules.js in a level's show: the camera is read once in SHOW_GAP (2 s), and a person who talks is heard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CameraSession } from '../src/devices/body-camera/session.js';
import { visionGap } from '../src/coach/watch/pose-panel.js';
import { createMouthActivity } from '../src/coach/watch/mouth-activity.js';
import { mayHear, micNeeded, mouthWanted } from '../src/devices/mic/index.js';
import { mediaActions } from '../src/devices/platform/media-wish.js';

// The real camera session, mouth and rules on a clock of their own: a show from 3 s on; the person is quiet, then talks from 10 s.
async function show({ ios, infer = 120, until = 30000 }) {
  let now = 0, mic = true, needed = true, frame = null, stale = 0, heard = 0, quietHeard = 0; const playing = () => now >= 3000, mouth = createMouthActivity({ now: () => now });
  const video = { readyState: 2, currentTime: 0, paused: false, play: async () => {}, pause() {} };
  const s = new CameraSession({ video, mediaDevices: {}, wantFace: () => mouthWanted({ listening: mic, wished: true, needed }), now: () => now, measureLight: () => 200, requestFrame: f => { frame = f; return 1; }, cancelFrame() {}, setTimer: () => 0, clearTimer() {},
    minInterval: () => visionGap({ fps: 3, show: playing() }), onStale: () => { stale++; }, onResult: d => mouth.add(d.jawOpen ?? null) });
  s.engine = { detect: async (v, t, { face }) => { now += infer; return { landmarks: [], jawOpen: face ? (now > 10000 ? .15 + .15 * Math.sin(now / 70) : .02) : null, timings: {} }; }, close() {} };
  s.phase = 'active'; s.lastResult = 0; s.nextAt = 0; s.lastVideoTime = -1; s.schedule(s.epoch);
  while (now < until) {
    const at = now; now += 33; video.currentTime = now; const f = frame; frame = null; await f?.();
    const mouthMoving = mouth.talking(now); needed = micNeeded({ silencesMusic: ios, musicPlaying: playing(), mouthMoving });
    for (const a of mediaActions({ wish: true, need: { mic: needed }, camera: { open: true }, mic: { open: mic } })) mic = a === 'mic-start' ? true : a === 'mic-stop' ? false : mic;
    if (mic && mayHear({ mouthMoving })) { if (now < 10000) quietHeard += now - at; else heard += now - at; }
  }
  return { heard, quietHeard, stale };
}
for (const ios of [false, true]) test(`issue 1806: in a show a person who talks is heard (${ios ? 'an iPhone, its microphone closed for the music' : 'the microphone open'})`, async () => {
  const r = await show({ ios });
  assert.ok(r.heard > 12000, `heard ${r.heard} ms of 20 s of talking`); assert.equal(r.quietHeard, 0, 'a still mouth opens nothing');
  assert.equal(r.stale, 0, 'a picture read every 2 s on purpose is not a stale one');
});
test('issue 1806: the mouth is read while the microphone listens, or while only the show holds it back (#1592 stays: no wish, no reading)', () => {
  assert.equal(mouthWanted({ listening: true, wished: true, needed: true }), true); assert.equal(mouthWanted({ listening: false, wished: true, needed: false }), true);
  assert.equal(mouthWanted({ listening: false, wished: false, needed: false }), false); assert.equal(mouthWanted({ listening: false, wished: true, needed: true }), false);
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /mouthWanted\(\{listening:voicePanel\?\.mediaStatus\?\.wanted,wished:defaultMedia\?\.micWish,needed:micNeed\}\)/);
});
