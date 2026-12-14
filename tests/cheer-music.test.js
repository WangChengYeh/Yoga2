import test from 'node:test'; import assert from 'node:assert/strict';

test('issue 227: a tap wakes the cheer music; the page audio session is left alone (the microphone)', async () => {
  const { createCheerMusic } = await import('../src/devices/sound-out/cheer.js');
  let resumed = 0;
  class Ctx { constructor() { this.state = 'suspended'; this.sampleRate = 8000; this.destination = {}; this.currentTime = 0; }
    resume() { resumed++; this.state = 'running'; return Promise.resolve(); }
    createDynamicsCompressor() { return { connect() {} }; } createGain() { return { gain: { value: 0 }, connect() { return this; } }; }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; } }
  const nav = globalThis.navigator; const session = { type: 'auto' };
  Object.defineProperty(globalThis, 'navigator', { value: { audioSession: session }, configurable: true });
  try {
    const m = createCheerMusic({ AudioContextImpl: Ctx });
    assert.equal(m.state, 'none');
    assert.equal(m.prime(), true); assert.equal(resumed, 1); assert.equal(session.type, 'auto');
  } finally { Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true }); }
});
