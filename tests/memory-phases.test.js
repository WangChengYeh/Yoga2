// 每一段什麼要在顯示卡上 (docs/RULES.md). ChengYeh, 2026-12-29: 「所以什麼時候要記憶體，什麼時候不要記憶體，都要很清楚」.
// The seconds-long kind: is the letting go there and does it let go of the right things. Whether the memory comes back on a real card is the full test's
// (src/flow/memory-check.js, docs/BUILD-TEST.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { rest } from '../src/devices/gpu/rest.js';
import { trackWebGL } from '../src/devices/gpu/bytes.js';
import { createOwners, ownersLine, partOf } from '../src/devices/gpu/owners.js';
import { createDrawnPictures } from '../src/devices/gpu/drawn.js';
import { createPicture } from '../src/devices/display/picture.js';
import { createLevelRoom } from '../src/flow/level-room.js';
import { OVERLOOKS } from '../src/flow/overlook.js';
import { createDoor } from '../src/flow/level-door.js';
import { createMemoryPhases } from '../src/flow/memory-phases.js';
import { checkMemory } from '../src/flow/memory-check.js';
import { cameraNeeded } from '../src/flow/stage-rules.js';
import { mediaActions } from '../src/devices/platform/media-wish.js';
import { dressTwin, TWINS } from '../src/show-kit/twin.js';
import { LEVELS } from '../src/levels/index.js';

const places = () => [...new Set(LEVELS.filter(l => l.kind !== 'hall').map(l => l.venue))];
const read = f => readFileSync(f, 'utf8');
const told = (thing, name, into) => { thing.addEventListener('dispose', () => into.push(name)); return thing; };

test('issue 2940: what rests lets go of its shapes, pictures and copies, once each; what is still seen keeps what it shares; nothing of the materials goes', () => {
  const gone = [], root = new THREE.Group(), shared = told(new THREE.Texture(), 'shared', gone), own = told(new THREE.Texture(), 'own', gone);
  const seen = new THREE.Mesh(told(new THREE.BoxGeometry(), 'seen shape', gone), told(new THREE.MeshBasicMaterial({ map: shared }), 'material', gone));
  const away = new THREE.Mesh(told(new THREE.BoxGeometry(), 'away shape', gone), told(new THREE.MeshStandardMaterial({ map: shared, normalMap: own }), 'material', gone));
  const trees = told(new THREE.InstancedMesh(told(new THREE.BoxGeometry(), 'tree shape', gone), away.material, 3), 'copies', gone);
  root.add(seen, away, trees); rest(root, { keep: o => o === seen });
  assert.deepEqual(gone.sort(), ['away shape', 'copies', 'own', 'tree shape']);
  gone.length = 0; rest(root); assert.deepEqual(gone.sort(), ['away shape', 'copies', 'own', 'seen shape', 'shared', 'tree shape']); rest(null);
});

test('issue 2940: a drawn picture that only rests is still kept for the day the system takes the 3D away; one that is over is not', () => {
  const source = read('src/devices/gpu/drawn.js'); assert.match(source, /userData\?\.resting\) return/);
  assert.equal(typeof createDrawnPictures, 'function'); const seen = [], t = new THREE.Texture(); t.addEventListener('dispose', e => seen.push(Boolean(e.target.userData.resting)));
  rest(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: t }))); t.dispose(); assert.deepEqual(seen, [true, false]);
});

test('issue 2940: a show\'s double of her takes the pictures its bones are kept in with it', () => {
  const g = new THREE.BoxGeometry(), n = g.attributes.position.count; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(.25), 4));
  const bone = new THREE.Bone(), mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()), gone = []; mesh.add(bone); mesh.bind(new THREE.Skeleton([bone])); mesh.skeleton.computeBoneTexture(); told(mesh.skeleton.boneTexture, 'bones', gone);
  const undress = dressTwin(THREE, mesh, TWINS.beach); undress(); assert.deepEqual(gone, ['bones']);
});

function card() {
  const gl = { canvas: new EventTarget() }; for (const n of ['bindTexture', 'texImage2D', 'deleteTexture', 'bindBuffer', 'bufferData', 'deleteBuffer', 'bindRenderbuffer', 'renderbufferStorage', 'deleteRenderbuffer']) gl[n] = () => {};
  const list = trackWebGL(gl), props = new WeakMap(), of = o => { if (!props.has(o)) props.set(o, {}); return props.get(o); };
  const picture = (t, mb) => { const id = {}; of(t).__webglTexture = id; gl.bindTexture(1, id); gl.texImage2D(1, 0, 0x1908, 1000, mb * 250, 0, 0x1908, 0x1401, null); return () => gl.deleteTexture(id); };
  return { gl, list, picture, renderer: { properties: { get: of } } };
}

test('issue 2940: whose is what on the card: by the group it hangs in; out of the scene and not let go, it stays its last owner\'s', () => {
  const { list, picture, renderer } = card(), scene = new THREE.Scene();
  const put = (name, mb) => { const g = new THREE.Group(), map = new THREE.Texture(); g.name = name; g.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map }))); scene.add(g); return { g, free: picture(map, mb) }; };
  const town = put('Yoga2PlayWorld', 20), venue = put('Yoga2VenueShore', 60); put('Yoga2CoachStage', 5); put('', 2); picture(new THREE.Texture(), 3);
  const owners = createOwners({ card: () => list, renderer: () => renderer, scene: () => scene });
  assert.deepEqual(owners.read(), { town: 20e6, venue: 60e6, luna: 5e6, show: 2e6, other: 3e6, total: 90e6 });
  scene.remove(venue.g); assert.equal(owners.read().venue, 60e6, 'a leak has a name'); venue.free(); town.free(); assert.deepEqual(owners.read(), { luna: 5e6, show: 2e6, other: 3e6, total: 10e6 });
  assert.equal(ownersLine({ town: 29.2e6, venue: 70e6, light: 2e5, total: 99e6 }), 'venue:70.town:29'); assert.equal(createOwners({ card: () => ({ available: false }), renderer: () => renderer, scene: () => scene }).read(), null);
});

test('issue 2940: every level\'s place has a name that says so', () => {
  assert.equal(partOf({ name: 'Yoga2Venue-ocean' }), 'venue');
  for (const v of places()) { const s = read(`src/venues/${v}.js`); assert.ok(/\.name = ['`]Yoga2Venue/.test(s) || /= place\(\{/.test(s), v); }
  assert.match(read('src/show-kit/place.js'), /name = `Yoga2Venue/);
});

test('issue 2940: the system took the 3D\'s memory: the count begins at nothing, not on top of what was', () => {
  const { gl, list, picture } = card(); picture(new THREE.Texture(), 10); assert.equal(list.snapshot().totalBytes, 10e6); assert.equal(list.takePeak(), 10e6);
  gl.canvas.dispatchEvent(new Event('webglcontextlost')); assert.equal(list.snapshot().totalBytes, 0); assert.equal(list.snapshot().peakBytes, 10e6);
});

test('issue 2940: the picture three.js makes for glass goes as the place with the glass is left; no other target does', () => {
  const gone = [], set = []; const renderer = { domElement: {}, setRenderTarget: (...a) => set.push(a), getRenderTarget: () => null, shadowMap: {} };
  const picture = createPicture(renderer), target = (name, texture, samples) => ({ texture, samples, dispose: () => gone.push(name) });
  renderer.setRenderTarget(target('glass', { generateMipmaps: true, type: THREE.HalfFloatType }, 4)); renderer.setRenderTarget(target('shadow', { generateMipmaps: false, type: THREE.HalfFloatType }, 0)); renderer.setRenderTarget(null);
  assert.equal(set.length, 3); picture.glassGone(); picture.glassGone(); assert.deepEqual(gone, ['glass']);
});

test('issue 2940: at the door the unseen town goes once the camera stands, and only then is there room; not for a place that looks down on the town, not for who has left', async () => {
  const did = []; const room = createLevelRoom({ playMode: { restUnseen: () => did.push('unseen'), setWorld: (on, { over }) => did.push(`world ${on} ${over}`) }, picture: { glassGone: () => did.push('glass') }, sound: { forget: () => did.push('music') } });
  let stands; const door = { stands: new Promise(r => { stands = r; }) }, ready = room.atDoor(door, { venue: 'shore' }).then(() => did.push('room')); await Promise.resolve(); assert.deepEqual(did, []);
  stands(); await ready; await room.atDoor(door, { venue: 'tower' }); await room.atDoor(door, { venue: 'shore' }, () => false); assert.equal(room.atDoor(null, { venue: 'shore' }), null);
  room.inside({}); room.inside({ overTown: {} }); room.left(); assert.deepEqual(did, ['unseen', 'room', 'world false false', 'world false true', 'glass', 'music']);
});

test('issue 2940: the door says when the camera stands before it, also when she leaves first', async () => {
  const door = createDoor({ camera: null, controls: null, stageCamera: {} }), leaf = { rotation: {}, userData: {} };
  const opened = door.open(leaf, null); door.cancel(); await opened.stands; await opened.done;
});

test('issue 2940: the places that look down on the town are the ones named', () => {
  const over = places().filter(v => /overTown/.test(read(`src/venues/${v}.js`)));
  assert.deepEqual(over.sort(), [...OVERLOOKS].sort());
});

test('issue 2940: the town and the yoga hall let go too: the town as it is not shown, the hall\'s kittens as she leaves', () => {
  const town = read('src/coach/roam/play-mode.js'), app = read('src/app.js'), flow = read('src/flow/play-levels.js');
  assert.match(town, /if \(world\.visible\) prepare\(world\); else if \(!overlooked\) rest\(world\);/); assert.match(app, /if \(hallCats\.group\.visible && !here\) rest\(hallCats\.group\)/);
  assert.match(flow, /venue\.dispose\?\.\(\); ledger\?\.release\('venue'\); room\.left\(\)/); assert.match(flow, /room\.inside\(venue\); mode\(false\); mode\(true\)/, 'the town goes first');
  assert.match(read('src/flow/level-venue.js'), /await job\.room;\s+const venue = await venueModule\.default\.build/);
});

test('issue 2940: the camera is shut at a level\'s door, and in a show while nobody is to be heard; an iPhone\'s Safari, where only a tap opens it again, leaves it', () => {
  const at = o => cameraNeeded(o); assert.equal(at({ phase: 'enter', hears: true }), false); assert.equal(at({ phase: 'show', hears: false }), false); assert.equal(at({ phase: 'show', hears: true }), true, '「暫停」 can be said');
  for (const phase of ['map', 'to-mat', 'lesson', 'result', 'choose']) assert.equal(at({ phase }), true, phase); assert.equal(at({ phase: 'enter', opensAlone: false }), true);
  const wish = { wish: true, micWish: false }; assert.deepEqual(mediaActions({ ...wish, need: { camera: false }, camera: { open: true } }), ['camera-stop']); assert.deepEqual(mediaActions({ ...wish, need: { camera: true }, camera: {} }), ['camera-start']);
});

test('issue 2940: each step writes one line of whose the memory is, read when it stands, and the ledger knows what the town holds', () => {
  const log = [], held = {}, due = []; let by = { town: 29e6, luna: 55e6, total: 84e6 };
  const phases = createMemoryPhases({ read: () => by, line: ownersLine, record: (type, d) => log.push([type, d.phase, d.code]), later: f => due.push(f), clear: id => { if (id) due[id - 1] = null; }, ledger: { reserve: (w, b) => { held[w] = b; }, release: w => { delete held[w]; }, holders: held } });
  phases.at('enter:beach-1'); phases.at('show:beach-1'); due.forEach(f => f?.()); assert.deepEqual(log, [['gpu-phase', 'show:beach-1', '84.luna:55.town:29']]); assert.deepEqual(held, { town: 29e6 });
  by = { venue: 70e6, total: 70e6 }; phases.look('x'); assert.deepEqual(held, {}); by = null; assert.equal(phases.look('y'), null); assert.equal(phases.last.phase, 'x');
});

// A town and levels of numbers: what stays on the card is what the test says.
function city({ hallKeepsTown = false, leaks = {}, small = {} } = {}) {
  let place = 'hall', level = null, left = 0, bits = 0; const luna = { hall: 50e6 }, been = [];
  const read = () => { const by = { luna: luna.hall, ...(left ? { venue: left } : {}) }; if (level) by.venue = (by.venue || 0) + 60e6; else if (place === 'town') by.town = 29e6; if (hallKeepsTown && place === 'hall' && been.includes('town')) by.town = 29e6; by.total = Object.values(by).reduce((a, b) => a + b, 0); return by; };
  const levels = { inLevel: () => level != null, get state() { return { phase: level ? 'show' : 'map' }; }, dispatch: ({ type, id }) => { if (type === 'go') { level = id; been.push(id); } else { left += leaks[level] || 0; bits += small[level] || 0; level = null; } } };
  return { been, run: ids => checkMemory({ read, count: () => ({ luna: 9, light: 2, show: bits }), levels, ids, playMode: { active: () => place === 'town', setMode: on => { place = on ? 'town' : 'hall'; been.push(place); } }, wait: async () => {} }) };
}

test('issue 2940: the full test\'s check: clean passes; a town left in the hall stops it before any level; a leaking level is named', async () => {
  const clean = await city().run(null); assert.equal(clean.ok, true, JSON.stringify(clean.steps.filter(s => !s.ok))); assert.equal(clean.table.filter(t => t.at.startsWith('in ')).length, 2 * LEVELS.filter(l => l.kind !== 'hall').length);
  const dirty = city({ hallKeepsTown: true }), said = await dirty.run(null); assert.equal(said.ok, false); assert.ok(!dirty.been.includes('beach-1'));
  const leaky = await city({ leaks: { 'gym-1': 5e6 } }).run(['beach-1', 'gym-1']); assert.deepEqual(leaky.steps.filter(s => !s.ok).map(s => s.name.split(':')[0]), ['gym-1', 'gym-1']);
  const bones = await city({ small: { 'beach-1': 21 } }).run(['beach-1', 'gym-1']); assert.deepEqual(bones.steps.filter(s => !s.ok).map(s => s.name), ['beach-1: the same as the visit before'], '21 pictures of 16 × 16 a visit: too small for MB');
  assert.ok(said.steps.some(s => !s.ok && s.name === 'hall: nothing of the town is on the card'));
});
