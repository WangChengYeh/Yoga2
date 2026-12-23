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

test('issue 2074: she stops dancing while the person is heard (「停」, 「去看房」): the cheer music does not start again after her answer; a dance that goes on gets its music back', async () => {
  const { createCheerMusic } = await import('../src/devices/sound-out/cheer.js');
  const P = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, value: 0 }), node = () => ({ connect: x => x, disconnect() {}, gain: P(), frequency: P(), start() {}, stop() {} });
  const ctx = { currentTime: 0, sampleRate: 100, state: 'running', destination: {}, createDynamicsCompressor: node, createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node, createBuffer: () => ({ getChannelData: () => new Float32Array(100) }) };
  const m = createCheerMusic({ shared: () => ctx, wake() {} });
  m.start('homerun', 10); ctx.currentTime = 3; m.suspend(); ctx.currentTime = 5; m.resume(); assert.equal(m.playing, 'homerun');
  m.suspend(); m.stop(); ctx.currentTime = 7; m.resume(); assert.equal(m.playing, null); assert.equal(m.wants, false);
});
