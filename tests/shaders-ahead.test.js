// issue 2331: on the way into a level a phone stood still up to 4.3 s in one shader. What a place needs is begun in the background, under its own lights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createPicture } from '../src/devices/display/picture.js';

function fake() {
  const asked = [], drawn = [], programs = []; let target = null, properties = new Map();
  const renderer = { domElement: {}, shadowMap: { enabled: true }, properties: { get: m => properties.get(m) }, getRenderTarget: () => target, setRenderTarget: t => { target = t; },
    compile(scene, camera, into = null) { const materials = new Set(); scene.traverse(o => { if (o.material) for (const m of [o.material].flat()) { const p = { done: false, isReady() { return this.done; } }; programs.push(p); properties.set(m, { currentProgram: p }); materials.add(m); } }); asked.push({ aside: target !== null, fog: (into || scene).fog, into, materials: [...materials] }); return materials; },
    render: () => drawn.push(programs.every(p => p.done)) };
  return { renderer, asked, drawn, programs, picture: createPicture(renderer) };
}
function place({ glass = false } = {}) {
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, .1); const sun = new THREE.DirectionalLight(); sun.castShadow = true; scene.add(sun); const lamp = new THREE.PointLight(); lamp.castShadow = true; scene.add(lamp);
  const add = (material, casts = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), material); m.castShadow = casts; scene.add(m); return m; };
  add(new THREE.MeshStandardMaterial()); add(new THREE.MeshStandardMaterial()); add(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })); add(new THREE.MeshStandardMaterial(), false); if (glass) add(new THREE.MeshPhysicalMaterial({ transmission: 1 }), false); return scene;
}
test('issue 2331: the shadows\' shaders too, one of each kind and light, asked for as the shadow pass does: aside from the screen, without fog', () => {
  const f = fake(), scene = place(), fog = scene.fog, begun = f.picture.begin(scene, {}); assert.equal(f.asked.length, 2, 'the place, and its shadows'); const s = f.asked[1]; assert.equal(s.aside, true); assert.equal(s.into, scene, 'under this place\'s lights'); assert.equal(s.fog, null); assert.equal(scene.fog, fog, 'put back'); assert.equal(f.renderer.getRenderTarget(), null);
  assert.deepEqual(s.materials.map(m => `${m.type} ${m.side}`).sort(), ['MeshDepthMaterial 1', 'MeshDepthMaterial 2', 'MeshDistanceMaterial 1', 'MeshDistanceMaterial 2'], 'two sorts of sides, a sun and a lamp'); let freed = 0; for (const m of s.materials) m.addEventListener('dispose', () => freed++); begun.free(); assert.equal(freed, 4);
  const g = fake(); g.picture.begin(place({ glass: true }), {}); assert.equal(g.asked.length, 3, 'with glass: what stands behind it, once more'); assert.equal(g.asked[2].aside, true);
});
test('issue 2331: nothing is drawn till they are ready; then the first picture is, with none to wait for', async () => {
  const f = fake(), scene = place(), settled = f.picture.settle(scene, {}); f.picture.draw(scene, {}); assert.deepEqual(f.drawn, [], 'a frame meanwhile is not drawn'); assert.equal(f.picture.owes, true, 'but owed'); setTimeout(() => f.programs.forEach(p => { p.done = true; }), 30); await settled; assert.deepEqual(f.drawn, [true]); f.picture.draw(scene, {}); assert.equal(f.drawn.length, 2);
});
test('issue 2331: a level is drawn first through settle(), and a place put in for a moment leaves no lights behind', () => {
  const levels = readFileSync('src/flow/play-levels.js', 'utf8'), venue = readFileSync('src/flow/level-venue.js', 'utf8'); assert.match(levels, /try \{ await picture\.settle\(scene, camera\); \} catch \{\} if \(my !== token\) \{ leaveVenue\(\); return; \}/); assert.match(venue, /const unstage = [^\n]*picture\.recount\(scene, camera\)/); assert.match(venue, /await begun\?\.ready;/);
});
