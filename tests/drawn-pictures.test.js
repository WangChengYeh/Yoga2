// Issue 796 (「街道黑了」): the phone took the 3D's memory for the AI and gave it back; what the program had drawn itself was gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDrawnPictures } from '../src/devices/gpu/drawn.js';

// A canvas of one colour that a phone can empty; dead: it takes nothing any more.
function canvas(colour, side = 8) {
  const c = { width: side, height: side, data: null, dead: false, fill(v) { c.data = new Uint8ClampedArray(side * side * 4).fill(v); } }; c.fill(colour);
  const g = { getImageData: (x, y, w, h) => ({ width: w, height: h, data: w === 1 ? c.data.slice((y * side + x) * 4, (y * side + x) * 4 + 4) : c.data.slice() }), putImageData: d => { if (!c.dead) c.data = d.data.slice(); } };
  c.getContext = () => g; return c;
}
const thing = (scene, texture) => { scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: texture }))); return texture; };

test('the street and the signs are there again after the phone gave the 3D back', () => {
  const scene = new THREE.Scene(), street = thing(scene, new THREE.CanvasTexture(canvas(200))), sign = thing(scene, new THREE.CanvasTexture(canvas(90))), drawn = createDrawnPictures();
  drawn.look(scene, { all: true }); street.image.fill(0); sign.image.fill(0); sign.image.dead = true; const was = street.version;
  assert.equal(drawn.restore(), 2); assert.equal(street.image.data[0], 200); assert.ok(street.version > was, 'uploaded again');
  assert.equal(sign.image.data[0], 90, 'its canvas is lost for good: the pixels themselves');
});
test('what is built later is kept too, one drawn anew is kept as it is now, and one thrown away is forgotten', () => {
  let now = 0; const scene = new THREE.Scene(), drawn = createDrawnPictures({ now: () => now }), board = thing(scene, new THREE.CanvasTexture(canvas(10)));
  drawn.look(scene); board.image.fill(50); board.needsUpdate = true; now = 600; drawn.look(scene); now = 1200; drawn.look(scene); board.image.fill(0); drawn.restore(); assert.equal(board.image.data[0], 50);
  const later = thing(scene, new THREE.CanvasTexture(canvas(7))); now = 1800; drawn.look(scene); assert.equal(drawn.diagnostics.kept, 2); later.dispose(); assert.equal(drawn.diagnostics.kept, 1);
});
test('no more memory than it may use, and pictures from files are left alone', () => {
  const scene = new THREE.Scene(), drawn = createDrawnPictures({ keepBytes: 300 }); thing(scene, new THREE.CanvasTexture(canvas(1))); thing(scene, new THREE.CanvasTexture(canvas(2))); thing(scene, new THREE.Texture({ width: 8, height: 8 }));
  drawn.look(scene, { all: true }); assert.deepEqual(drawn.diagnostics, { pictures: 2, lights: 0, kept: 1, bytes: 256 });
});
test('issue 1339: the pictures from a model\'s file (ImageBitmaps in the iPhone app) are put back too, after the drawn ones', () => {
  // A decoded picture of one colour: read through a canvas of its size; gone with the graphics card.
  const bitmap = colour => ({ width: 4, height: 4, colour, close() {} });
  const makeCanvas = (w, h) => { let px = null; return { width: w, height: h, getContext: () => ({ drawImage: b => { px = new Uint8ClampedArray(w * h * 4).fill(b.colour); }, getImageData: (x, y, ww, hh) => ({ width: ww, height: hh, data: px.slice(0, ww * hh * 4) }) }) }; };
  const scene = new THREE.Scene(), taxi = thing(scene, new THREE.Texture(bitmap(77))), drawn = createDrawnPictures({ makeCanvas });
  drawn.look(scene, { all: true }); assert.equal(drawn.diagnostics.kept, 1);
  const was = taxi.version; assert.equal(drawn.restore(), 1);
  assert.equal(taxi.image.data[0], 77, 'its own colours, not black'); assert.equal(taxi.image.width, 4); assert.ok(taxi.version > was, 'uploaded again');
  const tight = new THREE.Scene(), street = thing(tight, new THREE.CanvasTexture(canvas(5))), file = thing(tight, new THREE.Texture(bitmap(9))), small = createDrawnPictures({ makeCanvas, keepBytes: 300 });
  small.look(tight, { all: true }); small.restore(); assert.equal(street.image.data[0], 5, 'the drawn one first'); assert.equal(file.image.colour, 9, 'no room: left as it was');
});

// The 0.20.3 sound check on the Android phone: one 1024² picture from a level's file, read in one go, took far past the
// look's 12 ms (2.2 s of the level's first 10 s, a 2.6 s stall at the show's start). Now STRIP rows at a time, a look as many
// as fit, the rest on the next frames; the picture kept is the whole one, row for row.
test('issue 1868 (drawn pictures): a tall picture is read a strip at a time over several looks, whole in the end', async () => {
  const { STRIP } = await import('../src/devices/gpu/drawn.js'), W = 4, H = STRIP * 4 + 10;
  let clock = 0, reads = 0; const rowColour = y => y % 251;
  const bitmap = { width: W, height: H, close() {} };
  // Each strip read costs 10 ms of the clock: a look of 12 ms reads two.
  const makeCanvas = (w, h) => { let from = 0; const g = { drawImage: (b, sx, sy) => { from = sy || 0; }, getImageData: (x, y, ww, hh) => { reads++; clock += 10; const d = new Uint8ClampedArray(ww * hh * 4); for (let r = 0; r < hh; r++) d.fill(rowColour(from + y + r), r * ww * 4, (r + 1) * ww * 4); return { width: ww, height: hh, data: d }; } }; return { width: w, height: h, getContext: () => g }; };
  const scene = new THREE.Scene(), tex = thing(scene, new THREE.Texture(bitmap)), drawn = createDrawnPictures({ makeCanvas, now: () => clock });
  let looks = 0, worst = 0;
  while (drawn.diagnostics.kept === 0 && looks < 20) { const t0 = clock; drawn.look(scene); worst = Math.max(worst, clock - t0); looks++; clock += 16; }
  assert.equal(drawn.diagnostics.kept, 1, 'kept in the end');
  assert.ok(looks >= 3, `read over several looks (${looks})`); assert.ok(worst <= 20, `no look past two strips (${worst} ms)`);
  assert.equal(reads, Math.ceil(H / STRIP), 'each strip read once');
  drawn.restore(); for (const y of [0, STRIP - 1, STRIP, H - 1]) assert.equal(tex.image.data[y * W * 4], rowColour(y), `row ${y} as it was`);
});

// Round 72: reading a drawn picture waits for all the graphics card has to do. On the frame after the town was put up that was seconds, and the page stood still.
test('issue 2150: a new place\'s pictures are read when the graphics card has caught up, not on the frame after it was put up; on a phone always a frame behind after two seconds, and on a stuck one in the end', () => {
  for (const [name, behind, from, to] of [['caught up after 3 s', t => (t < 3000 ? t + 1 : 0), 3000, 3100], ['always one frame behind', () => 30, 2000, 2200], ['stuck', t => t + 200, 20000, 20200]]) {
    let now = 0, reads = 0, at = null; const scene = new THREE.Scene(), drawn = createDrawnPictures({ now: () => now, behind: () => behind(now) });
    for (let i = 0; i < 6; i++) { const c = canvas(i + 1), g = c.getContext(), read = g.getImageData; g.getImageData = (...a) => { reads++; at ??= now; now += 10; return read(...a); }; thing(scene, new THREE.CanvasTexture(c)); }
    while (now < 25000 && drawn.diagnostics.kept < 6) { drawn.look(scene); now += 16; }
    assert.ok(at >= from && at <= to, `${name}: first read at ${at}`); assert.equal(drawn.diagnostics.kept, 6, name); assert.ok(now < at + 400, `${name}: the round goes on, done at ${now}`); assert.equal(reads, 6);
  }
  const scene = new THREE.Scene(), drawn = createDrawnPictures({ behind: () => 5000 }); thing(scene, new THREE.CanvasTexture(canvas(3))); drawn.look(scene, { all: true }); assert.equal(drawn.diagnostics.kept, 1, 'all: at once');
});
