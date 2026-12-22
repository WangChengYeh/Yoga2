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

test('her pet goes into a level with her and sits in its seat by her mat, not running after her (issues 1264, 1274)', async () => {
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
    const pet = scene.getObjectByName('Yoga2Pet'), at = play.pet, { SEATS } = await import('../src/coach/roam/pet-follow.js'), [first] = SEATS;
    assert.equal(pet.parent, scene, 'in the scene, not the hidden town'); assert.ok(pet.visible);
    assert.ok(at && Math.abs(at.x - first.x) < .01 && Math.abs(at.z - first.z) < .01, `in its seat by her mat: ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`); assert.equal(at.walking, false, 'sitting');
    // She moves about in the show (issue 1274 「寵物坐哪裡很重要，不用跟著跑」): it stays in its seat and turns to her.
    coachStage.position.set(-2, 0, 1); coachStage.updateMatrixWorld(true); for (let i = 0; i < 60; i++) { now += 33; play.follow(); }
    const still = play.pet; assert.ok(Math.abs(still.x - first.x) < .01 && Math.abs(still.z - first.z) < .01 && !still.walking, 'did not run after her');
    assert.ok(Math.abs(Math.atan2(Math.sin(still.heading - Math.atan2(-2 - first.x, 1 - first.z)), Math.cos(still.heading - Math.atan2(-2 - first.x, 1 - first.z)))) < .3, 'looks at her');
    // Back in the town: it walks with her again.
    play.setWorld(true); coachStage.position.set(0, 0, 0); coachStage.rotation.set(0, 0, 0); coachStage.updateMatrixWorld(true); for (let i = 0; i < 30; i++) { now += 33; play.follow(); }
    assert.ok(Math.hypot(play.pet.x - .55, play.pet.z + .7) < .3, 'behind her on her left in the town');
    // Another coach comes in place (the Cosplay 館, issue 1107): it goes with her, not with the bones of the one before.
    coachStage.remove(hips); const other = new THREE.Bone(); other.name = 'mixamorigHips'; coachStage.add(other); coachStage.position.set(6, 0, 4); coachStage.updateMatrixWorld(true); for (let i = 0; i < 300; i++) { now += 33; play.follow(); }
    assert.ok(Math.hypot(play.pet.x - 6, play.pet.z - 4) < 1.5, `with the coach there now: ${play.pet.x.toFixed(1)}, ${play.pet.z.toFixed(1)}`);
    play.setMode(false); play.follow(true); assert.equal(pet.visible, true, 'in a level\'s lesson (play mode off): still there');
    play.follow(false); assert.equal(pet.visible, false, 'the yoga hall, not in a level: no pet');
  } finally { globalThis.performance = real; }
});

test('the pet\'s seat in a level is clear floor: never inside a sofa or a wall by her mat (issue 1274)', async () => {
  const THREE = await import('three'), { findSeat, SEATS } = await import('../src/coach/roam/pet-follow.js');
  const room = new THREE.Group(), sofa = new THREE.Mesh(new THREE.BoxGeometry(1.2, .5, 1.2)); sofa.position.set(SEATS[0].x, .25, SEATS[0].z); room.add(sofa); room.updateMatrixWorld(true);
  const seat = findSeat([room]); assert.notDeepEqual(seat, SEATS[0], 'not on the sofa'); assert.deepEqual(seat, SEATS[1], 'the other side of her mat');
  const mat = new THREE.Mesh(new THREE.BoxGeometry(8, .02, 8)); mat.position.y = .01; mat.updateMatrixWorld(true); assert.deepEqual(findSeat([mat]), SEATS[0], 'a mat or a rug is floor');
  const walls = new THREE.Mesh(new THREE.BoxGeometry(9, 2, 9)); walls.updateMatrixWorld(true); assert.equal(findSeat([walls]), null, 'nowhere clear: no seat');
});

// Agent 2's phone shots (0.19.149): her black cat sat inside her chest and arms in 貓牛式 (海洋生物館) and before her in 健身房; the
// nearest seat was 0.78 m out, inside where she reaches on all fours or lying down.
test('issue 1764: every pet seat in a level is out of her reach on the mat', async () => {
  const { SEATS, HER_REACH } = await import('../src/coach/roam/pet-follow.js');
  for (const s of SEATS) assert.ok(Math.abs(s.x) >= HER_REACH.x || Math.abs(s.z) >= HER_REACH.z, `${s.x.toFixed(2)}, ${s.z.toFixed(2)}`);
  assert.ok(HER_REACH.x >= .9 + .15);
});

// issue 1787: the test above compares two numbers of the same file; this one measures her. Every lesson is posed second by second on
// the real Luna, and no pet seat may lie within the pet's own size (FOOT reaches 0.25 m out) plus 0.1 m of her hands, feet, head
// or hips. Measured on 0.19.156: the nearest is 0.50 m (樹式 at 32 s, her left hand).
test('issue 1787: in every lesson, second by second, her hands, feet and head stay clear of every pet seat', async () => {
  const [{ loadCharacter, position }, { prepareStandingCoach }, { ALL_LESSONS }, { SEATS }] = await Promise.all([
    import('./helpers/character.js'), import('../src/coach/lesson/rig.js'), import('../src/courses/index.js'), import('../src/coach/roam/pet-follow.js')]);
  const model = await loadCharacter(), pose = prepareStandingCoach(model), clear = .25 + .1;
  const parts = ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg', 'Head', 'Hips'];
  let nearest = { d: Infinity };
  for (const [id, lesson] of Object.entries(ALL_LESSONS)) for (let t = 0; t <= lesson.duration; t += 1) {
    pose(t, id, lesson.motion(t)); model.updateMatrixWorld(true);
    for (const part of parts) {
      const p = position(model, part);
      for (const s of SEATS) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < nearest.d) nearest = { d, id, t, part, seat: `${s.x.toFixed(2)}, ${s.z.toFixed(2)}` }; }
    }
  }
  assert.ok(nearest.d >= clear, `${nearest.id} at ${nearest.t} s: her ${nearest.part} is ${nearest.d.toFixed(2)} m from the seat ${nearest.seat}`);
});
