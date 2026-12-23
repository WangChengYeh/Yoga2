// issue 1604: coach/watch/pose-engine.js had only a source-text test: the worker path, run with a stand-in worker.
import test from 'node:test';
import assert from 'node:assert/strict';

const workers = [];
class FakeWorker {
  constructor(url) { this.url = String(url); this.sent = []; this.terminated = false; this.reply = (m) => ({ id: m.id, ok: true }); workers.push(this); }
  postMessage(message, transfer) { this.sent.push({ message, transfer }); const r = this.reply(message); if (r) queueMicrotask(() => this.onmessage?.({ data: r })); }
  terminate() { this.terminated = true; }
}
globalThis.Worker = FakeWorker;
globalThis.OffscreenCanvas = class {};
globalThis.createImageBitmap = async () => ({ closed: false, close() { this.closed = true; } });
const { createPoseEngine } = await import('../src/coach/watch/pose-engine.js');

test('issue 1604: pose engine: the worker gets init, then each frame as a bitmap it owns, and closes on close()', async () => {
  workers.length = 0;
  const engine = await createPoseEngine({ modelUrl: 'pose.task' });
  const w = workers[0];
  assert.equal(engine.mode, 'worker');
  assert.match(w.url, /pose-worker\.js/);
  assert.deepEqual(w.sent[0].message, { type: 'init', config: { modelUrl: 'pose.task' }, id: 1 });
  w.reply = (m) => ({ id: m.id, landmarks: [[0.5, 0.5]] });
  const result = await engine.detect({}, 1234, { face: false });
  assert.deepEqual(result.landmarks, [[0.5, 0.5]]);
  const frame = w.sent[1];
  assert.equal(frame.message.type, 'frame'); assert.equal(frame.message.timestamp, 1234); assert.equal(frame.message.face, false);
  assert.equal(frame.message.pose, true, 'the body unless told not to (issue 1965)');
  assert.deepEqual(frame.transfer, [frame.message.bitmap], 'the bitmap is transferred, not copied');
  assert.equal(frame.message.bitmap.closed, true, 'closed after the frame');
  assert.equal(engine.diagnostics.stage, 'idle');
  engine.close();
  assert.equal(w.terminated, true); assert.equal(engine.diagnostics.stage, 'closed');
  await assert.rejects(engine.detect({}, 1), /closed/i);
});

test('issue 1604: pose engine: a worker error is kept in diagnostics and the pending frame fails, not hangs', async () => {
  workers.length = 0;
  const engine = await createPoseEngine({});
  const w = workers[0];
  w.reply = (m) => ({ id: m.id, error: 'model lost' });
  await assert.rejects(engine.detect({}, 1), /model lost/);
  assert.equal(engine.diagnostics.stage, 'error');
  w.reply = () => null;
  const pending = engine.detect({}, 2);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(engine.diagnostics.pending, 1);
  w.onerror({ preventDefault() {} });
  await assert.rejects(pending, /unavailable/);
  engine.close();
});

test('issue 1604: pose engine: aborting while it starts closes the worker and says AbortError', async () => {
  workers.length = 0;
  const ctl = new AbortController(); ctl.abort();
  await assert.rejects(createPoseEngine({}, { signal: ctl.signal }), { name: 'AbortError' });
  assert.equal(workers.length, 0, 'no worker made once aborted');
});
