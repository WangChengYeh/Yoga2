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
