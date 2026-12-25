import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Runs the classic worker script with a fake self; its two dynamic imports
// (pose-core.js, pose-frame.js) get the fakes instead of MediaPipe.
function worker(fakes) {
  const posted = [], self = { postMessage: (message, transfer) => posted.push({ message, transfer }) };
  const source = readFileSync(new URL('../src/coach/watch/pose-worker.js', import.meta.url), 'utf8');
  assert.equal(source.match(/\bimport\(/g).length, 2, 'the worker loads exactly two modules');
  const load = async (specifier) => fakes;
  new Function('self', '__load', source.replaceAll(/\bimport\(/g, '__load('))(self, load);
  const send = async (data) => { const before = posted.length; await self.onmessage({ data }); return posted.slice(before); };
  return { send, posted };
}
const bitmap = () => ({ closed: false, close() { this.closed = true; } });

test('pose worker: init builds the processor from the config, frames return results and close the bitmap', async () => {
  const seen = {};
  const { send } = worker({
    createDetector: async (config) => { seen.detector = config; return { name: 'detector' }; },
    createFrameProcessor: (options) => { seen.options = options; return { diagnostics: { frames: 1 },
      detect: async (b, timestamp) => ({ landmarks: [[{ x: .5 }]], timestamp }) }; },
  });
  assert.deepEqual((await send({ type: 'init', id: 1, config: { lite: true } }))[0].message, { id: 1, ready: true });
  assert.deepEqual(seen.detector, { lite: true });
  const frame = bitmap(), [reply] = await send({ type: 'frame', id: 2, bitmap: frame, timestamp: 33 });
  assert.equal(reply.message.id, 2); assert.equal(reply.message.timestamp, 33); assert.deepEqual(reply.message.resources, { frames: 1 });
  assert.equal(frame.closed, true);
});

test('pose worker: an error is sent back with the request id and the bitmap is still closed', async () => {
  const { send } = worker({
    createDetector: async () => ({}),
    createFrameProcessor: () => ({ detect: async () => { throw new Error('model lost'); } }),
  });
  await send({ type: 'init', id: 1, config: {} });
  const frame = bitmap(), [reply] = await send({ type: 'frame', id: 7, bitmap: frame });
  assert.deepEqual(reply.message, { id: 7, error: 'model lost' });
  assert.equal(frame.closed, true);
  const broken = worker({ createDetector: async () => { throw new Error('no wasm'); }, createFrameProcessor: () => ({}) });
  const [failed] = await broken.send({ type: 'init', id: 3, config: {} });
  assert.deepEqual(failed.message, { id: 3, error: 'no wasm' });
});

// Round 72: while a place is put up the graphics card is busy for seconds; reading the camera's picture on the page itself (its brightness) waited for it, and the page stood still.
test('issue 2150: the picture\'s brightness is measured in the worker, of the frame the pose is read from; not in a show, and null where it cannot be', async () => {
  const was = globalThis.OffscreenCanvas; let drawn = [];
  try {
    globalThis.OffscreenCanvas = class { getContext() { return { drawImage: (b) => { if (b.bad) throw new Error('no'); drawn.push(b); }, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(20) }) }; } };
    const { send } = worker({ createDetector: async () => ({}), createFrameProcessor: () => ({ detect: async () => ({ landmarks: [] }) }) }); await send({ type: 'init', id: 1, config: {} });
    const frame = bitmap(), [reply] = await send({ type: 'frame', id: 2, bitmap: frame }); assert.ok(Math.abs(reply.message.brightness - 20) < .01); assert.deepEqual(drawn, [frame]); assert.equal(frame.closed, true);
    assert.equal((await send({ type: 'frame', id: 3, bitmap: bitmap(), pose: false }))[0].message.brightness, null); assert.equal(drawn.length, 1);
    assert.equal((await send({ type: 'frame', id: 4, bitmap: { ...bitmap(), bad: true } }))[0].message.brightness, null);
  } finally { globalThis.OffscreenCanvas = was; }
});
test('issue 2150: with the pose model in its worker the page does not read the camera\'s picture itself; without a worker it does, as before', async () => {
  const { CameraSession } = await import('../src/devices/body-camera/session.js');
  for (const [light, brightness, reads, given] of [[true, 40, 0, 40], [true, null, 0, null], [undefined, undefined, 1, 200]]) {
    let measured = 0, result = null; const s = new CameraSession({ video: { readyState: 2, currentTime: 1, paused: false }, now: () => 1000, measureLight: () => { measured++; return 200; }, onResult: (r) => { result = r; }, requestFrame: () => 1, setTimer: () => 0, clearTimer() {} });
    s.engine = { light, detect: async () => ({ landmarks: [], timings: {}, brightness }) }; s.phase = 'active'; s.lastResult = 1000; s.nextAt = 0; await s.processFrame(s.epoch);
    assert.equal(measured, reads); assert.equal(result.brightness, given);
  }
  assert.match(readFileSync(new URL('../src/coach/watch/pose-engine.js', import.meta.url), 'utf8'), /mode: 'worker', light: true/);
});
