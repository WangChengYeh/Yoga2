// What the 3D really holds on the graphics card: every texture, buffer and renderbuffer the page
// hands to WebGL, by size, until it is deleted. webgl-memory.js walks the scene and so cannot see a
// light's shadow map, a sky light's render target, or anything that left the scene without being
// freed — the three that made the iPhone drop the 3D in 第 2 關 (the person, 2026-12-12:
// 「現在iPhone 跑一跑都會」; 4096² shadow 67 MB, a sky map and 2 MB of buffers left per visit).
// Counts sizes only (no pixels, no GPU queries); wraps this one context's methods, nothing global.
const GL = { RGBA: 0x1908, RGB: 0x1907, RG: 0x8227, RED: 0x1903, ALPHA: 0x1906, LUMINANCE: 0x1909, LUMINANCE_ALPHA: 0x190A, DEPTH_COMPONENT: 0x1902, DEPTH_STENCIL: 0x84F9,
  UNSIGNED_BYTE: 0x1401, FLOAT: 0x1406, HALF_FLOAT: 0x140B, HALF_FLOAT_OES: 0x8D61, UNSIGNED_SHORT: 0x1403, UNSIGNED_INT: 0x1405, UNSIGNED_INT_24_8: 0x84FA };
// Bytes per pixel of a sized internal format (texStorage2D, renderbufferStorage); 4 when unknown.
const SIZED = { 0x8229: 1, 0x822B: 2, 0x8051: 4, 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8, 0x881B: 8, 0x8815: 16,
  0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8D48: 1, 0x8056: 2, 0x8057: 2, 0x8D62: 2, 0x8C3A: 4, 0x8C3D: 4, 0x8059: 4 };
const CHANNELS = { [GL.RGBA]: 4, [GL.RGB]: 3, [GL.RG]: 2, [GL.RED]: 1, [GL.ALPHA]: 1, [GL.LUMINANCE]: 1, [GL.LUMINANCE_ALPHA]: 2, [GL.DEPTH_COMPONENT]: 1, [GL.DEPTH_STENCIL]: 1 };
const PER_CHANNEL = { [GL.UNSIGNED_BYTE]: 1, [GL.FLOAT]: 4, [GL.HALF_FLOAT]: 2, [GL.HALF_FLOAT_OES]: 2, [GL.UNSIGNED_SHORT]: 2, [GL.UNSIGNED_INT]: 4, [GL.UNSIGNED_INT_24_8]: 4 };
export const pixelBytes = (format, type) => (CHANNELS[format] ?? 4) * (PER_CHANNEL[type] ?? 1);
export const sizedBytes = format => SIZED[format] ?? 4;
const size = s => ({ w: s?.videoWidth || s?.naturalWidth || s?.displayWidth || s?.width || 0, h: s?.videoHeight || s?.naturalHeight || s?.displayHeight || s?.height || 0 });

export function trackWebGL(gl, { now = () => Date.now(), keep = 6 } = {}) {
  if (!gl || typeof gl.bindTexture !== 'function') return { available: false, snapshot: () => ({ available: false }) };
  const textures = new Map(), buffers = new Map(), renderbuffers = new Map(), bound = { texture: null, buffer: {}, renderbuffer: null };
  const arrays = new WeakMap(); // the page's own array → the buffer it was sent to (owners.js asks by it)
  let peak = 0, peakAt = null, since = 0, lost = null;
  const sum = m => { let t = 0; for (const v of m.values()) t += v.bytes; return t; };
  const total = () => sum(textures) + sum(buffers) + sum(renderbuffers);
  const grew = () => { const t = total(); if (t > since) since = t; if (t > peak) { peak = t; peakAt = new Date(now()).toISOString(); } };
  const wrap = (name, before) => { const f = gl[name]; if (typeof f !== 'function') return; gl[name] = function (...a) { try { before(...a); } catch { /* counting must never break drawing */ } return f.apply(gl, a); }; };
  const texture = () => { const t = bound.texture; if (!t) return null; let e = textures.get(t); if (!e) textures.set(t, e = { kind: 'texture', w: 0, h: 0, levels: new Map(), bytes: 0 }); return e; };
  const level = (e, l, w, h, bytes) => { e.levels.set(l, bytes); if (l === 0) { e.w = w; e.h = h; } e.bytes = [...e.levels.values()].reduce((a, b) => a + b, 0); grew(); };

  wrap('bindTexture', (target, t) => { bound.texture = t; });
  wrap('texImage2D', (target, l, internal, ...rest) => {
    const e = texture(); if (!e) return;
    if (rest.length >= 6) { const [w, h, , format, type] = rest; level(e, l, w, h, w * h * pixelBytes(format, type)); }
    else { const [format, type, source] = rest, { w, h } = size(source); level(e, l, w, h, w * h * pixelBytes(format, type)); }
  });
  wrap('texStorage2D', (target, levels, internal, w, h) => {
    const e = texture(); if (!e) return; e.levels.clear(); e.kind = 'storage';
    for (let l = 0, x = w, y = h; l < levels; l++, x = Math.max(1, x >> 1), y = Math.max(1, y >> 1)) e.levels.set(l, x * y * sizedBytes(internal));
    e.w = w; e.h = h; e.bytes = [...e.levels.values()].reduce((a, b) => a + b, 0); grew();
  });
  // Pictures in layers: what her face can do (three.js keeps the morphs of a shape so), 4 MB of Luna.
  wrap('texStorage3D', (target, levels, internal, w, h, d) => {
    const e = texture(); if (!e) return; e.levels.clear(); e.kind = 'layers';
    for (let l = 0, x = w, y = h; l < levels; l++, x = Math.max(1, x >> 1), y = Math.max(1, y >> 1)) e.levels.set(l, x * y * d * sizedBytes(internal));
    e.w = w; e.h = h; e.bytes = [...e.levels.values()].reduce((a, b) => a + b, 0); grew();
  });
  wrap('texImage3D', (target, l, internal, w, h, d, border, format, type) => { const e = texture(); if (e) { e.kind = 'layers'; level(e, l, w, h, w * h * d * pixelBytes(format, type)); } });
  wrap('compressedTexImage2D', (target, l, internal, w, h, border, data) => { const e = texture(); if (e) { e.kind = 'compressed'; level(e, l, w, h, data?.byteLength || 0); } });
  // three.js makes the smaller levels of a picture with generateMipmap: a third more.
  wrap('generateMipmap', () => { const e = texture(); if (e && e.levels.size === 1) { e.levels.set(1, Math.round((e.levels.get(0) || 0) / 3)); e.bytes = [...e.levels.values()].reduce((a, b) => a + b, 0); grew(); } });
  wrap('deleteTexture', t => { textures.delete(t); if (bound.texture === t) bound.texture = null; });

  wrap('bindBuffer', (target, b) => { bound.buffer[target] = b; });
  wrap('bufferData', (target, data) => { const b = bound.buffer[target]; if (b) { const e = { kind: 'buffer', bytes: typeof data === 'number' ? data : (data?.byteLength || 0) }; buffers.set(b, e); if (data && typeof data === 'object') arrays.set(data, b); grew(); } });
  wrap('deleteBuffer', b => { buffers.delete(b); });

  wrap('bindRenderbuffer', (target, r) => { bound.renderbuffer = r; });
  const storage = (samples, internal, w, h) => { const r = bound.renderbuffer; if (r) { renderbuffers.set(r, { kind: 'renderbuffer', w, h, bytes: w * h * sizedBytes(internal) * Math.max(1, samples) }); grew(); } };
  wrap('renderbufferStorage', (target, internal, w, h) => storage(1, internal, w, h));
  wrap('renderbufferStorageMultisample', (target, samples, internal, w, h) => storage(samples, internal, w, h));
  wrap('deleteRenderbuffer', r => { renderbuffers.delete(r); });

  // The system took the 3D's memory: all of it is gone, and nothing says so thing by thing. What there was is kept for the report (flow/memory-trace.js).
  gl.canvas?.addEventListener?.('webglcontextlost', () => { const by = {}; for (const m of [textures, buffers, renderbuffers]) for (const e of m.values()) by[e.owner || 'other'] = (by[e.owner || 'other'] || 0) + e.bytes; lost = { bytes: total(), peak: since, by, textures: textures.size }; textures.clear(); buffers.clear(); renderbuffers.clear(); since = 0; });

  const mb = b => Math.round(b / 1e5) / 10;
  return {
    available: true,
    /** What is on the card for a texture, a renderbuffer or an array of the page's: its entry ({ bytes, owner }), or null. owner: owners.js writes it. */
    of: thing => (thing && (textures.get(thing) || renderbuffers.get(thing) || buffers.get(arrays.get(thing)))) || null,
    get bytes() { return total(); },
    /** As it was when the system last took it: { bytes, peak (since it was last asked), by owner, textures }, or null. */
    get lost() { return lost; },
    /** The pictures alone. */
    get pictures() { return [...textures.values()]; },
    get entries() { return [...textures.values(), ...buffers.values(), ...renderbuffers.values()]; },
    /** The most there was since it was last asked. */
    takePeak() { const was = since; since = total(); return was; },
    snapshot() {
      const items = [...textures.values(), ...renderbuffers.values()].sort((a, b) => b.bytes - a.bytes).slice(0, keep);
      return {
        available: true,
        scope: 'bytes handed to WebGL (textures incl. mip levels, buffers, renderbuffers incl. MSAA); excludes the canvas and driver overhead',
        totalBytes: total(), peakBytes: peak, peakAt,
        textures: { count: textures.size, bytes: sum(textures) },
        buffers: { count: buffers.size, bytes: sum(buffers) },
        renderbuffers: { count: renderbuffers.size, bytes: sum(renderbuffers) },
        canvas: { width: gl.drawingBufferWidth || 0, height: gl.drawingBufferHeight || 0 },
        biggest: items.map(e => ({ kind: e.kind, width: e.w, height: e.h, mb: mb(e.bytes) })),
      };
    },
  };
}
