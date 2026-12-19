// 寵物店 (issue 1220, the person: 「第四個是寵物店，顧客可以把他家的寵物照片上傳，就可以有隻動物跟著你」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMyPets, MY_PETS_KEY, TOWN_PETS, petOf } from '../src/flow/my-pets.js';
import { createPetShop } from '../src/flow/pet-shop.js';
import { createPetFollow, PET } from '../src/coach/roam/pet-follow.js';
import { kitten } from '../src/show-kit/kitten.js';

const memory = (data = {}) => ({ data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });

test('a photo goes to the host under an ID made here; once read, that animal walks with her at once; it is kept on the device', async () => {
  const storage = memory(), timers = [], along = [], sent = []; let state = { state: 'queued' };
  const host = { send: async (path, body, headers) => { sent.push([path, headers['X-Pet-Id']]); return { status: 202, data: {} }; }, ask: async () => ({ status: 200, data: state }) };
  const pets = createMyPets({ host, storage, id: () => 'ab'.repeat(8), later: fn => timers.push(fn), along: p => along.push(p) });
  assert.equal((await pets.ask(null)).ok, false, 'a photo first');
  assert.deepEqual(await pets.ask(new Blob(['x'], { type: 'image/jpeg' }), '豆豆'), { ok: true }); assert.deepEqual(sent, [['/api/pet', 'ab'.repeat(8)]]);
  await timers.shift()(); assert.equal(pets.list[0].state, 'sent'); assert.equal(timers.length, 1, 'looked at again later'); assert.deepEqual(along, []);
  state = { state: 'done', pet: { kind: 'dog', fur: 0xd98c4a, dark: 0xa8612e, light: 0xfaf0e0 } }; await timers.shift()();
  assert.equal(pets.list[0].state, 'kept'); assert.equal(pets.with, 'ab'.repeat(8)); assert.deepEqual(along, [{ kind: 'dog', look: { fur: 0xd98c4a, dark: 0xa8612e, light: 0xfaf0e0 } }]);
  assert.equal(timers.length, 0, 'nothing more to look for');
  const again = createMyPets({ host, storage }); assert.deepEqual(again.pet, along[0], 'kept on the device'); assert.equal(again.list[0].name, '豆豆');
});

test('a photo that shows no cat or dog says why; the town\'s pets come along without a photo; none, and letting one go', async () => {
  const storage = memory(), timers = [], along = [];
  const pets = createMyPets({ host: { send: async () => ({ status: 202, data: {} }), ask: async () => ({ status: 200, data: { state: 'failed', why: '這張照片看不出是貓還是狗' } }) }, storage, later: fn => timers.push(fn), along: p => along.push(p) });
  await pets.ask(new Blob(['x'])); await timers.shift()(); assert.equal(pets.list[0].state, 'failed'); assert.match(pets.list[0].why, /貓還是狗/);
  assert.equal(pets.bring('town:shiba'), true); assert.equal(pets.pet.kind, 'dog'); assert.equal(pets.bring('nobody'), false); assert.equal(pets.bring(pets.list[0].id), false, 'a failed one cannot come');
  assert.equal(pets.bring(null), true); assert.equal(pets.pet, null); assert.deepEqual(along, [TOWN_PETS[3].pet, null]);
  pets.remove(pets.list[0].id); assert.equal(pets.list.length, 0);
  assert.deepEqual(JSON.parse(storage.data[MY_PETS_KEY]), { list: [], with: null });
  assert.equal(petOf({ kind: 'horse' }), null); assert.deepEqual(petOf({ kind: 'cat', fur: -1 }), { kind: 'cat', look: 'orange' }, 'no colour of its own: the town\'s');
});

test('寵物店: upload, my pets, the town\'s, none; a choice says who walks with her', async () => {
  const brought = [], asked = []; const pets = { list: [{ id: 'a'.repeat(16), state: 'kept', name: '豆豆', pet: { kind: 'dog', look: {} } }, { id: 'b'.repeat(16), state: 'sent', name: '咪咪' }], town: TOWN_PETS, with: null, room: 2,
    bring(id) { brought.push(id); this.with = id; return true; }, ask: async photo => { asked.push(photo); return { ok: true }; }, watch() {}, remove() {} };
  const shop = createPetShop({ pets, pick: async () => 'photo' }); shop.enter();
  assert.deepEqual(shop.view.options.map(o => o.text), ['① 上傳你家寵物的照片', '我的寵物', '小鎮的貓狗', '不帶寵物']); assert.equal(shop.view.options[3].lacks, '現在沒帶');
  assert.equal(await shop.choose(0), true); assert.deepEqual(asked, ['photo']); assert.match(shop.view.warning, /收到了/);
  await shop.choose(1); const mine = shop.view.options; assert.match(mine[0].side, /一隻狗/); assert.equal(mine[1].lacks, '看照片中');
  await shop.choose(0); assert.deepEqual(brought, ['a'.repeat(16)]); assert.match(shop.view.warning, /豆豆跟著你走/);
  await shop.choose(shop.view.options.findIndex(o => o.text === '回上一頁')); await shop.choose(2); await shop.choose(3); assert.equal(brought.at(-1), 'town:shiba');
  await shop.choose(shop.view.options.length - 1); assert.match(shop.view.options[3].side, /柴犬/); await shop.choose(3); assert.equal(brought.at(-1), null);
});

test('her pet walks behind her on her left; it walks while she walks, sits and looks at her when she stands; far away it is there at once; in the car it is not seen', () => {
  const f = createPetFollow(); f.set({ kind: 'dog', look: { fur: 0xd98c4a } });
  let t = 0; const step = (her, s = 1, hidden = false) => { for (const end = t + s; t < end; t += 1 / 30) f.update(t, her, hidden); };
  step({ x: 0, z: 0, heading: 0 }, .1); const at = f.spot; assert.ok(Math.abs(at.x - PET.side) < .01 && Math.abs(at.z + PET.behind) < .01, `behind, on her left: ${at.x}, ${at.z}`);
  step({ x: 0, z: 2, heading: 0 }, .3); assert.equal(f.spot.walking, true, 'she went on: it walks'); assert.ok(Math.abs(f.spot.heading) < .3, 'the way it goes');
  step({ x: 0, z: 2, heading: 0 }, 3); assert.equal(f.spot.walking, false); assert.ok(Math.hypot(f.spot.x - PET.side, f.spot.z - (2 - PET.behind)) < PET.near + .01, 'caught up');
  step({ x: 30, z: 30, heading: Math.PI }, .1); assert.ok(Math.hypot(f.spot.x - (30 - PET.side), f.spot.z - (30 + PET.behind)) < .01, 'put far away with her: there at once');
  step({ x: 30, z: 30, heading: Math.PI }, .1, true); assert.equal(f.group.visible, false);
  f.set(null); step({ x: 0, z: 0, heading: 0 }, .1); assert.equal(f.spot, null); assert.equal(f.group.children.length, 0, 'freed');
});

test('the kit draws a dog and a cat with colours of its own, every way it can be, light for a phone', () => {
  for (const kind of ['cat', 'dog']) for (const doing of ['sit', 'walk', 'sleep']) {
    const k = kitten({ kind, doing, look: { fur: 0x123456 } }); k.update(1); k.update(1.1, { noticed: true, toward: [.2, .1] }); assert.equal(k.kind, kind);
    let meshes = 0; k.group.traverse(o => { if (o.isMesh) meshes++; }); assert.ok(meshes <= 10, `${kind} ${doing}: ${meshes} meshes, light for a phone`);
  }
});

test('her pet goes into a level with her: it follows her body wherever the show puts her, the town hidden (issue 1264)', async () => {
  const THREE = await import('three'), { setupPlayMode } = await import('../src/coach/roam/play-mode.js');
  let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
    const controls = { target: new THREE.Vector3(), update() {}, addEventListener() {}, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI };
    const camera = new THREE.PerspectiveCamera(), coachStage = new THREE.Group(), scene = new THREE.Scene(), hips = new THREE.Bone(); hips.name = 'Hips'; hips.position.y = 1; coachStage.add(hips); scene.add(coachStage);
    const play = setupPlayMode({ document, scene, coachStage, camera, controls });
    play.setMode(true); play.setPet({ kind: 'cat', look: 'orange' }); play.setWorld(false); // into a level: the town is hidden
    coachStage.position.set(3, 0, -2); coachStage.rotation.set(0, Math.PI / 2, 0); coachStage.updateMatrixWorld(true); // the show puts her there, facing +x
    for (let i = 0; i < 90; i++) { now += 33; play.follow(); }
    const pet = scene.getObjectByName('Yoga2Pet'), at = play.pet;
    assert.equal(pet.parent, scene, 'in the scene, not the hidden town'); assert.ok(pet.visible);
    assert.ok(at && Math.hypot(at.x - 3, at.z + 2) < 1.5, `beside her: ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`); assert.ok(at.x < 3, 'behind her, as she faces +x');
    play.setMode(false); play.follow(); assert.equal(pet.visible, false, 'out of play mode: no pet');
  } finally { globalThis.performance = real; }
});
