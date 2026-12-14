import test from 'node:test';
import assert from 'node:assert/strict';
import { trackWebGL, pixelBytes } from '../src/devices/gpu/bytes.js';

// A WebGL context that only remembers calls: enough to count what the page hands it.
function fakeGL() {
  const calls = [];
  const gl = { drawingBufferWidth: 750, drawingBufferHeight: 1624 };
  for (const name of ['bindTexture', 'texImage2D', 'texStorage2D', 'compressedTexImage2D', 'generateMipmap', 'deleteTexture', 'bindBuffer', 'bufferData', 'deleteBuffer',
    'bindRenderbuffer', 'renderbufferStorage', 'renderbufferStorageMultisample', 'deleteRenderbuffer']) gl[name] = (...a) => { calls.push(name); return name; };
  return { gl, calls };
}

test('counts pictures, shadow maps, buffers and MSAA, and forgets what is deleted', () => {
  const { gl, calls } = fakeGL(), t = trackWebGL(gl, { now: () => 0 });
  const pic = {}, shadow = {}, buf = {}, msaa = {};
  gl.bindTexture(0x0DE1, pic); gl.texImage2D(0x0DE1, 0, 0x1908, 0x1908, 0x1401, { width: 1024, height: 1024 }); gl.generateMipmap(0x0DE1);
  gl.bindTexture(0x0DE1, shadow); gl.texStorage2D(0x0DE1, 1, 0x8058, 4096, 4096);   // 看房's old 4096² shadow map
  gl.bindBuffer(0x8892, buf); gl.bufferData(0x8892, new Float32Array(1000), 0x88E4);
  gl.bindRenderbuffer(0x8D41, msaa); gl.renderbufferStorageMultisample(0x8D41, 4, 0x8058, 100, 100);
  assert.equal(calls.length, 9, 'every call still reaches WebGL');
  let s = t.snapshot();
  assert.equal(s.textures.count, 2);
  assert.equal(s.textures.bytes, 1024 * 1024 * 4 + Math.round(1024 * 1024 * 4 / 3) + 4096 * 4096 * 4);
  assert.equal(s.buffers.bytes, 4000);
  assert.equal(s.renderbuffers.bytes, 100 * 100 * 4 * 4);
  assert.deepEqual(s.biggest[0], { kind: 'storage', width: 4096, height: 4096, mb: 67.1 });
  const peak = s.peakBytes;
  gl.deleteTexture(shadow); gl.deleteBuffer(buf); gl.deleteRenderbuffer(msaa);
  s = t.snapshot();
  assert.equal(s.totalBytes, 1024 * 1024 * 4 + Math.round(1024 * 1024 * 4 / 3), 'a freed shadow map no longer counts');
  assert.equal(s.peakBytes, peak, 'the peak stays');
  assert.deepEqual(s.canvas, { width: 750, height: 1624 });
});

test('half-float and float pictures count their real size', () => {
  assert.equal(pixelBytes(0x1908, 0x140B), 8);
  assert.equal(pixelBytes(0x1908, 0x1406), 16);
  assert.equal(pixelBytes(0x1907, 0x1401), 3);
});

test('a missing context is reported, not thrown', () => {
  assert.deepEqual(trackWebGL(null).snapshot(), { available: false });
});
