// Report 2999: 看房 on a hot iPhone: 134 shaders at once, the 3D taken away, the show begun without it, and all of them again in one frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { createShaders, beside } from '../src/devices/display/shaders.js';
import { createPicture } from '../src/devices/display/picture.js';

const box = material => new THREE.Mesh(new THREE.BoxGeometry(), material), paint = (n, o = {}) => Array.from({ length: n }, () => box(new THREE.MeshStandardMaterial(o)));
/** A renderer that notes what each compile() is given; slow: how many looks a shader takes. */
function card({ slow = 2 } = {}) {
  const lots = [], programs = new Map(), r = { gone: false, target: null, lots,
    getContext: () => ({ isContextLost: () => r.gone }), getRenderTarget: () => r.target, setRenderTarget(t) { r.target = t; }, initTexture() {}, render() { r.drawn = (r.drawn || 0) + 1; },
    properties: { get: m => ({ currentProgram: programs.get(m) }) },
    compile(what, camera, scene) { const all = new Set(); let lights = 0; what.traverse(o => { if (o.material) all.add(o.material); }); for (const s of [scene, what]) s.traverseVisible(o => { if (o.isLight) lights++; }); for (const m of all) { let n = 0; programs.set(m, { isReady: () => ++n > slow }); } lots.push({ all, lights, glass: Boolean(r.target), waiting: [...programs.values()].length }); return all; } };
  return r;
}

test('issue 2999: the shaders are made a few at a time, each kind once, with every light counted once', async () => {
  const r = card(), scene = new THREE.Scene(), venue = new THREE.Group(); venue.add(new THREE.PointLight(), ...paint(14)); const twice = venue.children[1]; venue.add(box(twice.material)); scene.add(new THREE.DirectionalLight(), venue);
  assert.equal(await createShaders(r).make([venue], new THREE.PerspectiveCamera(), scene), 14, 'the same look twice is one');
  assert.ok(r.lots.length >= 3 && r.lots.every(l => l.all.size <= 6), 'small lots'); assert.ok(r.lots.every(l => l.lights === 2 && !l.glass), 'the lamp of a venue that stands in the scene is not there twice');
  r.compile(beside(venue, scene), null, scene); assert.equal(r.lots.at(-1).lights, 2); assert.equal(beside(venue, new THREE.Scene()), venue, 'one that does not stand in it brings its own');
});
test('issue 2999: with glass in it, what is behind it gets its other shaders here too, not in the first frame', async () => {
  const r = card(), scene = new THREE.Scene(), pane = box(new THREE.MeshPhysicalMaterial({ transmission: 1 })); scene.add(pane, ...paint(3));
  await createShaders(r).make([scene], new THREE.PerspectiveCamera(), scene);
  const glass = r.lots.filter(l => l.glass); assert.equal(glass.length, 1); assert.equal(glass[0].all.size, 3); assert.ok(!glass[0].all.has(pane.material)); assert.equal(r.target, null, 'the screen again');
});
test('issue 2999: the 3D taken away while they are made: the wait ends, nothing more is asked for', async () => {
  const r = card({ slow: Infinity }), scene = new THREE.Scene(); scene.add(...paint(20)); const doing = createShaders(r).make([scene], new THREE.PerspectiveCamera(), scene); setTimeout(() => { r.gone = true; }, 30);
  await Promise.race([doing, new Promise((_, no) => setTimeout(() => no(new Error('the wait never ended')), 1000))]); assert.equal(r.lots.length, 1);
});
test('issue 2999: nothing is drawn while the 3D is away nor till its shaders are made again; taken once more meanwhile, the first return says nothing', async () => {
  const r = card(), picture = createPicture(r), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(...paint(8));
  picture.gone(); picture.draw(scene, camera); assert.equal(r.drawn, undefined); const first = picture.again(scene, camera); picture.draw(scene, camera); assert.equal(r.drawn, undefined);
  picture.gone(); const second = picture.again(scene, camera); assert.equal(await first, false); assert.equal(picture.away, true); assert.equal(await second, true); assert.equal(picture.away, false); assert.equal(picture.owes, true); picture.draw(scene, camera); assert.equal(r.drawn, 1);
});
test('issue 2999: whatever she does stands still while the 3D is away, and goes on when it is seen again; the town is left out of a level’s shaders', async () => {
  const app = await readFile('src/app.js', 'utf8'), levels = await readFile('src/flow/play-levels.js', 'utf8');
  assert.match(app, /lost: \(\) => \{[\s\S]{0,900}picture\.gone\(\);pause\.hold\('3d'\)/); assert.match(app, /picture\.again\(scene,camera\)\.then\(here=>\{if\(!here\)return;[^\n]*pause\.release\('3d'\)/);
  assert.match(levels, /unseen: venue => \(venue\.overTown == null \? playMode\.world : null\)/);
});
