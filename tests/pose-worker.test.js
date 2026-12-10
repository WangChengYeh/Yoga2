import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Runs the classic worker script with a fake self; its two dynamic imports
// (pose-core.js, pose-frame.js) get the fakes instead of MediaPipe.
function worker(fakes) {
  const posted = [], self = { postMessage: (message, transfer) => posted.push({ message, transfer }) };
  const source = readFileSync(new URL('../src/pose-worker.js', import.meta.url), 'utf8');
  assert.equal(source.match(/\bimport\(/g).length, 2, 'the worker loads exactly two modules');
  const load = async (specifier) => fakes;
  new Function('self', 'OffscreenCanvas', '__load', source.replaceAll(/\bimport\(/g, '__load('))(self, class { constructor(w, h) { this.width = w; this.height = h; } }, load);
  const send = async (data) => { const before = posted.length; await self.onmessage({ data }); return posted.slice(before); };
  return { send, posted };
}
const bitmap = () => ({ closed: false, close() { this.closed = true; } });

test('pose worker: init builds the processor from the config, frames return results and close the bitmap', async () => {
  const seen = {};
  const { send } = worker({
    createDetector: async (config) => { seen.detector = config; return { name: 'detector' }; },
    createPortraitSegmenter: (config) => ({ name: 'segmenter', config }),
    createFrameProcessor: (options) => { seen.options = options; return { diagnostics: { frames: 1 },
      detect: async (b, timestamp, opts) => ({ landmarks: [[{ x: .5 }]], timestamp, opts, segmentation: { confidence: new Float32Array(4), frame: { rgba: new Uint8ClampedArray(16) } } }) }; },
  });
  assert.deepEqual((await send({ type: 'init', id: 1, config: { lite: true } }))[0].message, { id: 1, ready: true });
  assert.deepEqual(seen.detector, { lite: true });
  assert.equal(seen.options.createSegmenter().config.lite, true);
  assert.equal(seen.options.createCanvas().width, 1);
  const frame = bitmap(), [reply] = await send({ type: 'frame', id: 2, bitmap: frame, timestamp: 33, options: { mask: true } });
  assert.equal(reply.message.id, 2); assert.equal(reply.message.timestamp, 33); assert.deepEqual(reply.message.resources, { frames: 1 });
  assert.equal(reply.transfer.length, 2, 'the mask buffers are transferred, not copied');
  assert.equal(frame.closed, true);
});

test('pose worker: an error is sent back with the request id and the bitmap is still closed', async () => {
  const { send } = worker({
    createDetector: async () => ({}), createPortraitSegmenter: () => null,
    createFrameProcessor: () => ({ detect: async () => { throw new Error('model lost'); } }),
  });
  await send({ type: 'init', id: 1, config: {} });
  const frame = bitmap(), [reply] = await send({ type: 'frame', id: 7, bitmap: frame });
  assert.deepEqual(reply.message, { id: 7, error: 'model lost' });
  assert.equal(frame.closed, true);
  const broken = worker({ createDetector: async () => { throw new Error('no wasm'); }, createPortraitSegmenter: () => null, createFrameProcessor: () => ({}) });
  const [failed] = await broken.send({ type: 'init', id: 3, config: {} });
  assert.deepEqual(failed.message, { id: 3, error: 'no wasm' });
});
