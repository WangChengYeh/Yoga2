// #1505 「相機frame數跟骨骼偵測frame 數要一致」「會有畫面跟骨架對不上的問題」 (2026-12-21): the camera gives 20 pictures a
// second, the skeleton 2 or 3, each ~0.1 s late. Under the skeleton is the very picture it was found in, and it changes
// only when the skeleton does: as many pictures as skeletons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPoseDebugOverlay, frameStill } from '../src/coach/watch/pose-debug.js';

function fakeCanvas(log, name) {
  const ctx = { clearRect() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, fillText() {},
    drawImage: (src) => log.push([name, src.picture ?? src.name]) };
  const classes = new Set();
  return { name, width: 640, height: 480, getContext: () => ctx, closest: () => ({ classList: { toggle: (c, on) => on ? classes.add(c) : classes.delete(c) } }), classes };
}

test('issue 1505: the skeleton is drawn on the picture it was found in, not the live one', () => {
  const log = [], screen = fakeCanvas(log, 'screen'); let n = 0, time = 0;
  const overlay = createPoseDebugOverlay({ canvas: screen, enabled: () => true, now: () => time, makeCanvas: () => fakeCanvas(log, `kept${n++}`) });
  const video = { videoWidth: 640, videoHeight: 480, picture: 'A' };
  const body = Array.from({ length: 33 }, (_, i) => ({ x: .3 + (i % 5) * .1, y: .1 + i * .025, visibility: .99 }));
  overlay.keep(video, 100);                          // detection starts on picture A
  assert.ok(log.some(([to, what]) => to === 'kept0' && what === 'A'), 'kept0 holds picture A');
  video.picture = 'B'; video.picture = 'C';          // the live video moves on while it runs
  time = 210; log.length = 0;
  overlay.update({ capturedAt: 100, landmarks: [body] }, 210);
  const under = log.filter(([to]) => to === 'screen').map(([, what]) => what);
  assert.deepEqual(under, ['kept0'], 'the kept picture (A) is drawn under the skeleton');
  assert.ok(screen.classes.has('camera-still'), 'the live video is hidden behind it');
  assert.equal(overlay.still, 100);
  // A redraw between skeletons (the ring pulsing) keeps the same picture: one picture per skeleton.
  log.length = 0; overlay.refresh(400);
  assert.deepEqual(log.filter(([to]) => to === 'screen').map(([, w]) => w), ['kept0']);
  // No fresh skeleton: the live video again.
  overlay.refresh(5000); assert.ok(!screen.classes.has('camera-still'));
});

test('issue 1505: a skeleton only takes its own picture', () => {
  assert.equal(frameStill({ at: 5 }, { capturedAt: 6 }), null);
  assert.deepEqual(frameStill({ at: 5 }, { capturedAt: 5 }), { at: 5 });
  const session = readFileSync(new URL('../src/devices/body-camera/session.js', import.meta.url), 'utf8');
  assert.ok(session.indexOf('this.keepFrame(this.video, stamp)') < session.indexOf('await this.engine.detect(this.video, stamp'), 'kept before the detection reads it');
  assert.match(readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), /\.camera-still video\{visibility:hidden\}/);
});
