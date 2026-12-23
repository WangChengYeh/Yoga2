// issue 1751: 「選照片」 (devices/display/pick-picture.js) with a fake page: what comes back is drawn anew, small, and the hidden input never stays behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickPicture } from '../src/devices/display/pick-picture.js';

function page(t, { image = { width: 3200, height: 1600 }, blob = 'JPEG' } = {}) {
  const made = {}, body = [], asked = [], was = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async (file, options) => { asked.push(options); if (image instanceof Error) throw image; if (image.old && options) throw new TypeError('no such option'); return { ...image, close() { made.closed = true; } }; };
  t.after(() => { globalThis.createImageBitmap = was; });
  const document = { body: { append: e => body.push(e) }, createElement(tag) {
    const on = {}, e = { tag, on, files: null, addEventListener: (type, f) => { on[type] = f; }, remove: () => body.splice(body.indexOf(e), 1), click() { made.clicked = true; },
      getContext: () => ({ fillRect() { made.filled = this.fillStyle; }, drawImage(...a) { made.drawn = a.slice(1); } }), toBlob(f, type, quality) { made.as = [type, quality]; f(blob); } };
    return (made[tag] = e); } };
  const choose = file => { made.input.files = file ? [file] : []; return made.input.on.change(); };
  return { document, made, body, asked, choose };
}

test('issue 1751: a chosen picture comes back as a JPEG, no longer than max on a side, on white; the input is gone', async t => {
  const p = page(t), picked = pickPicture({ document: p.document, max: 800, quality: .7 });
  assert.equal(p.made.clicked, true, 'the picker opens inside the tap'); assert.deepEqual([p.made.input.type, p.made.input.accept, p.made.input.hidden], ['file', 'image/*', true]);
  p.choose({ name: 'a.heic' }); assert.equal(await picked, 'JPEG');
  assert.deepEqual([p.made.canvas.width, p.made.canvas.height], [800, 400]); assert.deepEqual(p.made.drawn, [0, 0, 800, 400]); assert.equal(p.made.filled, '#fff'); assert.deepEqual(p.made.as, ['image/jpeg', .7]);
  assert.deepEqual(p.asked, [{ imageOrientation: 'from-image' }], 'the way it was held'); assert.equal(p.made.closed, true); assert.equal(p.body.length, 0);
});

test('issue 1751: a small picture is not made larger; an older browser that knows no orientation still reads it', async t => {
  const p = page(t, { image: { width: 300, height: 200, old: true } }), picked = pickPicture({ document: p.document }); p.choose({}); await picked;
  assert.deepEqual([p.made.canvas.width, p.made.canvas.height], [300, 200]); assert.equal(p.asked.length, 2);
});

test('issue 1751: nothing chosen is null; a file that is no picture, or one that cannot be drawn, is an error; the input never stays', async t => {
  for (const end of [p => p.made.input.on.cancel(), p => p.choose(null)]) { const p = page(t), picked = pickPicture({ document: p.document }); end(p); assert.equal(await picked, null); assert.equal(p.body.length, 0); }
  for (const over of [{ image: new Error('not a picture') }, { blob: null }]) { const p = page(t, over), picked = pickPicture({ document: p.document }); p.choose({}); await assert.rejects(picked, e => e.unreadable === true); assert.equal(p.body.length, 0); }
});
