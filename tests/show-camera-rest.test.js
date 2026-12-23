// issue 1965: a camera reading makes the show's picture wait (OnePlus: 0.2–0.36 s every 2.4 s). In a show no body model and no
// light reading run, and with the microphone not wanted no frame is read at all; a lesson is read as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CameraSession } from '../src/devices/body-camera/session.js';
import { createFrameProcessor } from '../src/coach/watch/pose-frame.js';
import { visionGap, SHOW_GAP } from '../src/coach/watch/pose-panel.js';

// The real camera session on its own clock: a lesson to 5 s, a show to 25 s, a lesson again.
async function run({ mouth, scheduler = null }) {
  let now = 0, frame = null; const inShow = () => now >= 5000 && now < 25000, seen = { reads: [], light: 0, lightInShow: 0, kept: 0, stale: 0, rests: 0 };
  const video = { readyState: 2, currentTime: 0, paused: false, play: async () => {}, pause() {} };
  const s = new CameraSession({ video, scheduler, mediaDevices: {}, wantFace: () => mouth, wantPose: () => !inShow(), onPoseRest: () => { seen.rests++; }, now: () => now,
    measureLight: () => { seen.light++; if (inShow()) seen.lightInShow++; return 200; }, keepFrame: () => { if (inShow()) seen.kept++; }, requestFrame: f => { frame = f; return 1; }, cancelFrame() {}, setTimer: () => 0, clearTimer() {},
    minInterval: () => visionGap({ fps: 3, show: inShow() }), onStale: () => { seen.stale++; } });
  s.engine = { detect: async (v, t, o) => { seen.reads.push({ at: now, show: inShow(), ...o }); now += 100; return { landmarks: [], timings: {} }; }, close() {} };
  s.phase = 'active'; s.jobAbort = new AbortController(); s.lastResult = 0; s.nextAt = 0; s.lastVideoTime = -1; s.schedule(s.epoch);
  while (now < 30000) { now += 33; video.currentTime = now; const f = frame; frame = null; await f?.(); }
  return { ...seen, show: seen.reads.filter(r => r.show), lesson: seen.reads.filter(r => !r.show) };
}
const places = { acquired: 0, async acquire() { this.acquired++; return () => {}; } };
for (const scheduler of [null, places]) test(`issue 1965: a show with the microphone off reads no frame; the lesson after it is read at once (${scheduler ? 'with' : 'without'} the scheduler)`, async () => {
  places.acquired = 0; const r = await run({ mouth: false, scheduler });
  assert.equal(r.show.length, 0); assert.equal(r.lightInShow, 0); assert.equal(r.kept, 0);
  assert.equal(r.stale, 0, 'not reading on purpose is not a stale picture'); assert.equal(r.rests, 1, 'told once that the body is no longer looked at');
  assert.ok(r.lesson.every(x => x.pose === true)); assert.ok(r.lesson.find(x => x.at >= 25000).at < 25100, 'no wait after the show');
  assert.ok(r.lesson.filter(x => x.at < 5000).length >= 10, 'a lesson is read at its own rate');
  if (scheduler) assert.equal(places.acquired, r.reads.length, 'and a frame not read takes no place');
});
test('issue 1965: a show with the microphone wanted reads the mouth alone, once in SHOW_GAP', async () => {
  const r = await run({ mouth: true });
  assert.ok(r.show.length >= 20000 / (SHOW_GAP + 200) - 1 && r.show.length <= 20000 / SHOW_GAP + 1, `${r.show.length} readings in 20 s`);
  assert.ok(r.show.every(x => x.pose === false && x.face === true)); assert.equal(r.lightInShow, 0); assert.equal(r.kept, 0); assert.equal(r.stale, 0);
  assert.ok(r.lesson.find(x => x.at >= 25000).at < 25200, 'no wait after the show');
});
test('issue 1965: a frame for the mouth alone never runs the body model', async () => {
  let body = 0, faces = 0;
  const p = createFrameProcessor({ now: () => 0, detector: { detectForVideo: () => { body++; return { landmarks: [], close() {} }; }, close() {} },
    face: { detectForVideo: () => { faces++; return { faceBlendshapes: [{ categories: [{ categoryName: 'jawOpen', score: .3 }] }] }; }, close() {} } });
  const r = await p.detect({}, 1, { face: true, pose: false });
  assert.deepEqual([body, faces, r.pose, r.jawOpen, r.landmarks.length], [0, 1, false, .3, 0]);
  await p.detect({}, 2, { face: true }); assert.deepEqual([body, faces], [1, 2], 'asked for by default');
});
test('issue 1965: the wish reaches the worker', () => {
  const read = f => readFileSync(new URL('../src/coach/watch/' + f, import.meta.url), 'utf8');
  assert.match(read('pose-panel.js'), /wantPose:\(\)=>!inShow\(\)/); assert.match(read('pose-worker.js'), /pose: data\.pose !== false/);
});
