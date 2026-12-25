// The pictures the program draws itself (a street's paving, the signs over the doors, a scoreboard), kept so they can be
// put back. When an iPhone takes the graphics memory for the AI and gives it back, what was drawn on every canvas is gone
// too: three.js uploads them again, empty, and the street and all its signs were black (issue 796, 「街道黑了」; Luna herself
// in issue 533, whose pictures come from her file: display/scene.js refreshCoachTextures).
// The light of a room (scene.environment) is a picture the graphics card itself made: the same, and without it all is darker.
// Nobody has to ask for it: whatever is in the scene is found here, a building somebody else made too.
// Pictures from files are the same in the iPhone app (issue 1339, 「車變黑色了？」): its web view has no "Safari" in its name, so
// three.js decodes a model's pictures to ImageBitmaps, which live on the graphics card and are gone with it: the taxis were black.
// Their points are kept too (after the drawn ones, in the same memory), and put back the same way.
import * as THREE from 'three';

const EVERY = 500, SIDE = 1024, KEEP = 64e6, SLICE = 12, WAITS = 2000, BEHIND = 100, MOST = 20000; // ms between looks; the largest side; bytes in all; ms a look may take; while the card has a frame to finish a look waits so long, longer while that frame is older than BEHIND, never longer than MOST
// A picture is read STRIP rows at a time, a look as many as its SLICE holds, the rest on the next frames: one 1024² picture read
// in one go took far past its slice on the Android phone (0.20.3 sound check: 2.2 s of a level's first 10 s, a 2.6 s stall).
export const STRIP = 64;

/** renderer(): the 3D's renderer, for the rooms' light. behind(): how old (ms) the oldest frame is that the graphics card has not finished, 0 for none.
 *  Reading a drawn picture waits for all it still has to do: right after a place was put up the page stood still for seconds. */
export function createDrawnPictures({ renderer = () => null, behind = () => 0, now = () => globalThis.performance.now(), everyMs = EVERY, keepBytes = KEEP,
  makeCanvas = (w, h) => { const c = globalThis.document.createElement('canvas'); c.width = w; c.height = h; return c; } } = {}) {
  const kept = new Map(), lights = new Map(); let next = 0, bytes = 0, putOff = null; // texture → { data, version, seen }; a room's light → its pixels
  const isCanvas = image => typeof image?.getContext === 'function';
  // A decoded picture: an ImageBitmap (it can be closed) or an <img>.
  const isFile = image => Boolean(image) && !isCanvas(image) && (typeof image.close === 'function' || image.tagName === 'IMG');
  const forget = event => { const k = kept.get(event.target); if (k) { bytes -= k.data?.data.length || 0; kept.delete(event.target); } };
  // → false while it is part read (the rest on the next looks).
  function save(texture, deadline = Infinity) {
    const { image } = texture, had = kept.get(texture);
    if (!had) { kept.set(texture, { data: null, version: -1, seen: texture.version }); texture.addEventListener('dispose', forget); }
    const k = kept.get(texture), { width, height } = image, size = width * height * 4;
    // One drawn over and over (a clock) is kept once it has stood still from one look to the next.
    const still = k.seen === texture.version; k.seen = texture.version; if (k.data && !still) return true;
    if (!(size > 0) || Math.max(width, height) > SIDE * 2 || size > SIDE * SIDE * 4 || bytes - (k.data?.data.length || 0) + size > keepBytes) return true;
    try {
      // Begun again when the picture changed meanwhile.
      if (!k.work || k.work.version !== texture.version) k.work = { version: texture.version, row: 0, data: null };
      const w = k.work;
      while (w.row < height) {
        const rows = Math.min(STRIP, height - w.row), part = strip(image, w.row, rows); if (!part) { k.work = null; return true; }
        if (rows === height) w.data = part; // the whole picture in one strip
        else { w.data ||= blank(width, height); w.data.data.set(part.data.subarray(0, width * rows * 4), w.row * width * 4); }
        w.row += rows;
        if (w.row < height && now() > deadline) return false;
      }
      bytes += size - (k.data?.data.length || 0); k.data = w.data; k.version = texture.version; k.work = null;
    } catch { /* a picture from elsewhere may not be read */ k.version = texture.version; k.work = null; }
    return true;
  }
  // rows of a picture from row on: a drawn one from its own canvas, a file's through a canvas of the strip's size (read once).
  function strip(image, row, rows) {
    const { width } = image;
    if (!isFile(image)) return image.getContext('2d')?.getImageData(0, row, width, rows);
    const c = makeCanvas(width, rows); c.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, row, width, rows, 0, 0, width, rows); return c.getContext('2d').getImageData(0, 0, width, rows);
  }
  const blank = (width, height) => (typeof globalThis.ImageData === 'function' ? new globalThis.ImageData(width, height) : { width, height, data: new Uint8ClampedArray(width * height * 4) });
  function saveLight(texture) {
    const target = texture?.renderTarget, r = renderer(); if (!target || lights.has(texture) || !r || texture.type !== THREE.HalfFloatType || texture.format !== THREE.RGBAFormat) return;
    const data = new Uint16Array(target.width * target.height * 4); lights.set(texture, null); if (bytes + data.byteLength > keepBytes) return;
    try { r.readRenderTargetPixels(target, 0, 0, target.width, target.height, data); bytes += data.byteLength; lights.set(texture, data); } catch { return; }
    const gone = () => { texture.removeEventListener('dispose', gone); target.removeEventListener('dispose', gone); if (lights.delete(texture)) bytes -= data.byteLength; };
    texture.addEventListener('dispose', gone); target.addEventListener('dispose', gone);
  }
  function restoreLight(texture, data) {
    const { width, height } = texture.renderTarget, r = renderer(), from = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType); from.needsUpdate = true;
    // Drawn into the target it was in, point for point.
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: from } },
      vertexShader: 'attribute vec3 position; attribute vec2 uv; varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'precision highp float; uniform highp sampler2D map; varying vec2 at; void main() { gl_FragColor = texture2D(map, at); }' }));
    quad.frustumCulled = false; const before = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    try { r.setRenderTarget(texture.renderTarget); r.render(quad, new THREE.Camera()); } finally { r.setRenderTarget(before); r.shadowMap.autoUpdate = shadows; }
    from.dispose(); quad.geometry.dispose(); quad.material.dispose();
  }
  function* pictures(scene) {
    const seen = new Set(), files = [], of = function* (t) { if (!t?.isTexture || seen.has(t)) return; if (isCanvas(t.image)) { seen.add(t); yield t; } else if (isFile(t.image)) { seen.add(t); files.push(t); } };
    yield* of(scene.background); const materials = new Set(), objects = []; scene.traverse(o => objects.push(o));
    for (const o of objects) for (const m of [o.material].flat()) if (m && !materials.has(m)) { materials.add(m); for (const key in m) yield* of(m[key]); if (m.uniforms) for (const u of Object.values(m.uniforms)) yield* of(u?.value); }
    yield* files; // after the drawn ones: those can be made again by nobody else
  }
  return {
    /** Each frame: now and then whatever is new in the scene is kept. all: everything, at once (before the AI is loaded). */
    look(scene, { all = false } = {}) {
      const start = now(); if (!all && start < next) return;
      const late = all ? 0 : behind(), waited = late > 0 ? start - (putOff ??= start) : MOST; if (waited < WAITS || waited < MOST && late > BEHIND) return; // begun, a round goes on to its end
      next = start + everyMs; saveLight(scene.environment);
      for (const texture of pictures(scene)) { const k = kept.get(texture); if (k && k.version === texture.version) continue; save(texture, all ? Infinity : start + SLICE); if (!all && now() - start > SLICE) { next = 0; if (now() - start > BEHIND) putOff = null; /* this one waited for the card: not again on the next frame */ return; } }
      putOff = null;
    },
    /** The graphics memory came back: every kept picture on its canvas again. → how many. */
    restore() {
      let count = 0;
      for (const [texture, k] of kept) if (k.data) {
        const { image } = texture; let there = false;
        try { if (isCanvas(image)) { const g = image.getContext('2d'); g.save?.(); g.setTransform?.(1, 0, 0, 1, 0, 0); g.putImageData(k.data, 0, 0); g.restore?.(); there = same(g, k.data); } } catch { /* the canvas itself is lost */ }
        if (!there) texture.image = k.data; // the pixels themselves go to the graphics card
        texture.needsUpdate = true; k.version = k.seen = texture.version; count++;
      }
      for (const [texture, data] of lights) if (data) try { restoreLight(texture, data); count++; } catch { /* darker, but there */ }
      return count;
    },
    get diagnostics() { return { pictures: kept.size, lights: lights.size, kept: [...kept.values()].filter(k => k.data).length, bytes }; },
  };
}
// The canvas took them: a few points along the diagonal are as kept.
function same(g, { data, width, height }) {
  for (const f of [.2, .5, .8]) { const x = Math.floor(width * f), y = Math.floor(height * f), a = g.getImageData(x, y, 1, 1).data, i = (y * width + x) * 4; for (let c = 0; c < 4; c++) if (Math.abs(a[c] - data[i + c]) > 3) return false; }
  return true;
}
