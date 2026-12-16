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
