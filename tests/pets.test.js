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

test('issue 1220: a photo sent while another pet walks with her: the new one comes along when it is ready, unless the person has chosen again since', async () => {
  for (const [again, ends] of [[undefined, 'photo'], ['town:black', 'town:black'], [null, null]]) {
    const timers = []; let state = { state: 'queued' };
    const pets = createMyPets({ host: { send: async () => ({ status: 202, data: {} }), ask: async () => ({ status: 200, data: state }) }, storage: memory(), later: fn => timers.push(fn) });
    pets.bring('town:orange'); await pets.ask(new Blob(['x'])); await timers.shift()(); if (again !== undefined) pets.bring(again);
    state = { state: 'done', pet: { kind: 'dog' } }; await timers.shift()(); assert.equal(pets.with, ends === 'photo' ? pets.list[0].id : ends);
  }
});

test('issue 1220: a photo that could not be read is a button that says why', async () => {
  const pets = { list: [{ id: 'c'.repeat(16), state: 'failed', name: '寵物 1', why: '照片太暗了。' }], town: TOWN_PETS, with: null, room: 3, watch() {} };
  const shop = createPetShop({ pets }); shop.enter(); await shop.choose(1); assert.equal(shop.view.options[0].lacks, undefined, 'can be tapped (devices/bars)');
  assert.equal(await shop.choose(0), true); assert.equal(shop.view.warning, '照片太暗了。');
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
  const seat = findSeat([room]); assert.notDeepEqual(seat, SEATS[0], 'not on the sofa'); assert.ok(SEATS.includes(seat) && (Math.abs(seat.x - SEATS[0].x) > .6 || Math.abs(seat.z - SEATS[0].z) > .6), 'clear of the sofa');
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
  const [{ loadCharacter, position }, { prepareStandingCoach }, { ALL_LESSONS }, { coachMotionAt }, { SEATS }] = await Promise.all([
    import('./helpers/character.js'), import('../src/coach/lesson/rig.js'), import('../src/courses/index.js'), import('../src/coach/lesson/course.js'), import('../src/coach/roam/pet-follow.js')]);
  const model = await loadCharacter(), pose = prepareStandingCoach(model), clear = .25 + .1;
  const parts = ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftLeg', 'RightLeg', 'Head', 'Hips'];
  let nearest = { d: Infinity };
  for (const [id, lesson] of Object.entries(ALL_LESSONS)) for (let t = 0; t <= lesson.duration; t += 1) {
    pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true);
    for (const part of parts) {
      const p = position(model, part);
      for (const s of SEATS) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < nearest.d) nearest = { d, id, t, part, seat: `${s.x.toFixed(2)}, ${s.z.toFixed(2)}` }; }
    }
  }
  assert.ok(nearest.d >= clear, `${nearest.id} at ${nearest.t} s: her ${nearest.part} is ${nearest.d.toFixed(2)} m from the seat ${nearest.seat}`);
});

// issue 1868: with a pet, every level's show stuttered once a second on the phone (OnePlus, 0.20.1: 沙灘排球 7.4 frames a second, 15.1
// without the pet): play-mode looked for its seat each second through every mesh of the level, triangle by triangle, up to 120 rays.
test('issue 1868: the pet\'s seat is looked for through what stands round her mat only, and not again while nothing there moves', async () => {
  const THREE = await import('three'), { setupPlayMode } = await import('../src/coach/roam/play-mode.js'), { SEATS } = await import('../src/coach/roam/pet-follow.js');
  let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  const raycast = THREE.Mesh.prototype.raycast; let looked = 0; THREE.Mesh.prototype.raycast = function (...a) { looked++; return raycast.apply(this, a); };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
    const controls = { target: new THREE.Vector3(), update() {}, addEventListener() {}, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI };
    const camera = new THREE.PerspectiveCamera(), coachStage = new THREE.Group(), scene = new THREE.Scene(), hips = new THREE.Bone(); hips.name = 'Hips'; hips.position.y = 1; coachStage.add(hips); scene.add(coachStage);
    // A level: a beach of 400 things away from her mat, a floor under all, and a sofa near the mat but on no seat.
    const level = new THREE.Group(), floor = new THREE.Mesh(new THREE.BoxGeometry(40, .02, 40)); floor.position.y = .01; level.add(floor);
    for (let i = 0; i < 400; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.4, 16, 12)); m.position.set(6 + (i % 20), .4, -10 + Math.floor(i / 20)); level.add(m); }
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(.6, .5, .4)); sofa.position.set(0, .25, -2.6); level.add(sofa); scene.add(level); scene.updateMatrixWorld(true);
    const play = setupPlayMode({ document, scene, coachStage, camera, controls });
    play.setMode(true); play.setPet({ kind: 'cat', look: 'orange' }); play.setWorld(false); // into the level
    looked = 0; for (let i = 0; i < 30; i++) { now += 33; play.follow(); }
    const first = looked, [seat0] = SEATS;
    assert.ok(Math.hypot(play.pet.x - seat0.x, play.pet.z - seat0.z) < .01, `in its first seat: ${play.pet.x.toFixed(2)}, ${play.pet.z.toFixed(2)}`);
    assert.ok(first <= 10, `the first look went through ${first} meshes: only what stands round her mat, above the floor (was all 402 of the level for every ray, up to 120 rays)`);
    looked = 0; for (let i = 0; i < 150; i++) { now += 33; play.follow(); } // 5 s of the show, nothing round her mat moves
    assert.equal(looked, 0, `${looked} meshes looked through again while nothing round her mat moved`);
    // A ball moving by her mat each frame (沙灘排球) while the ground round her is one big mesh: the ground is not looked through again.
    const shore = new THREE.Mesh(new THREE.RingGeometry(2.3, 3, 64).rotateX(-Math.PI / 2)); shore.position.y = 1; level.add(shore);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.12)); level.add(ball); scene.updateMatrixWorld(true);
    let shoreRays = 0; const own = shore.raycast; shore.raycast = (...a) => { shoreRays++; return own.apply(shore, a); };
    for (let i = 0; i < 150; i++) { now += 33; ball.position.set(Math.sin(i / 10) * .3, .3 + Math.abs(Math.sin(i / 7)), 0); ball.updateMatrixWorld(true); play.follow(); }
    assert.ok(shoreRays > 0 && shoreRays <= 5, `the ground was looked through ${shoreRays} times in 5 s (once for each point, not each second)`);
    assert.ok(Math.hypot(play.pet.x - seat0.x, play.pet.z - seat0.z) < .01, 'still in its first seat');
    // Furniture moved onto her seat (a level that moves its rooms, as 看房 does): within the second it trots off and sits elsewhere.
    sofa.position.set(seat0.x, .25, seat0.z); sofa.scale.set(2, 1, 3); sofa.updateMatrixWorld(true);
    let step = 0; for (let i = 0; i < 110; i++) { now += 33; const x = play.pet.x, z = play.pet.z; play.follow(); step = Math.max(step, Math.hypot(play.pet.x - x, play.pet.z - z)); }
    assert.ok(step < .15, `it walks there, no jump: ${step.toFixed(2)} m in a frame (#2150)`);
    assert.ok(SEATS.slice(1).some(s => Math.hypot(play.pet.x - s.x, play.pet.z - s.z) < .01) && (Math.abs(play.pet.x - seat0.x) > .6 || Math.abs(play.pet.z - seat0.z) > .6), `moved off the sofa to ${play.pet.x.toFixed(2)}, ${play.pet.z.toFixed(2)}`);
    sofa.material.visible = false; for (let i = 0; i < 110; i++) { now += 33; play.follow(); }
    assert.ok(Math.hypot(play.pet.x - seat0.x, play.pet.z - seat0.z) < .01, 'the sofa hidden: back in its first seat');
  } finally { globalThis.performance = real; THREE.Mesh.prototype.raycast = raycast; }
});

test('issue 1868: a figure standing on the seat (bones posed, not the mesh\'s own box) still counts', async () => {
  const THREE = await import('three'), { findSeat, SEATS } = await import('../src/coach/roam/pet-follow.js'), [seat0] = SEATS;
  // A figure whose mesh was made at the origin; its bones walk it onto the first seat.
  const geometry = new THREE.BoxGeometry(.4, 1.6, .4).translate(0, .8, 0), n = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const root = new THREE.Bone(), figure = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial()); figure.add(root); figure.bind(new THREE.Skeleton([root]));
  const g = new THREE.Group(); g.add(figure); g.updateMatrixWorld(true);
  figure.computeBoundingSphere(); // as the renderer does once when it first draws it: three.js keeps that sphere where the figure stood then
  assert.deepEqual(findSeat([g]), seat0, 'standing at the origin, on her mat: the seat is clear');
  root.position.set(seat0.x, 0, seat0.z); g.updateMatrixWorld(true);
  assert.notDeepEqual(findSeat([g]), seat0, 'walked onto the seat by its bones');
});

test('issue 1981: 寵物店 and 建築公司 say what became of what was sent: not made, and why; made, and along', async () => {
  const { createCompany } = await import('../src/flow/company.js'), list = [], pets = { town: [], list, room: 4, with: null, watch() {}, ask: async () => { list.push({ id: `p${list.length}`, state: 'sent', name: `寵物 ${list.length + 1}` }); return { ok: true }; } };
  const shop = createPetShop({ pets, pick: async () => 'photo' }), mine = () => shop.view.options[1].side; shop.enter(); await shop.choose(0); assert.match(shop.view.warning, /收到了/); assert.match(mine(), /有一隻在做/);
  Object.assign(list[0], { state: 'failed', why: '看不出是貓還是狗。' }); assert.equal(shop.view.warning, '看不出是貓還是狗。'); assert.match(mine(), /有一隻沒做成/); shop.enter(); assert.equal(shop.view.warning, ''); assert.match(mine(), /有一隻沒做成/);
  await shop.choose(0); Object.assign(list[1], { state: 'kept', pet: { kind: 'cat' } }); assert.equal(shop.view.warning, '做好了，寵物 2 跟著你走。');
  const room = createCompany({ mine: { closed: '', list: [{ id: 'a'.repeat(16), state: 'failed', why: 'x' }], room: 5, watch() {} } }); room.enter(); assert.match(room.view.options[3].side, /0 棟，有一棟沒蓋成/);
});

test('issue 2147: a pet\'s seat is by her feet or well out from her head (+x in every floor lesson), by her face only when nothing else is clear', async () => {
  const { SEATS } = await import('../src/coach/roam/pet-follow.js'), byFace = SEATS.map(s => s.x > 0 && s.x < 1.4), first = byFace.indexOf(true);
  assert.ok(SEATS[0].x < 0, 'her feet\'s side first'); assert.ok(first > 0 && byFace.slice(first).every(Boolean), 'those by her face all come last'); assert.equal(SEATS.length, 24, 'none is lost');
});

test('issue 2182: in a show the pet sits on her left first, where its camera does not look past it; in the lesson by her feet', async () => {
  const THREE = await import('three'), { SEATS, SHOW_SEATS, findSeat } = await import('../src/coach/roam/pet-follow.js'), floor = new THREE.Mesh(new THREE.BoxGeometry(8, .02, 8)); floor.position.y = .01; floor.updateMatrixWorld(true);
  const show = findSeat([floor], SHOW_SEATS), lesson = findSeat([floor], SEATS); assert.ok(show.x > 0 && show.z < 0, 'her left, behind her'); assert.ok(lesson.x < 0, 'nothing moved, but the lesson asks for its own');
  const key = s => `${s.x.toFixed(6)},${s.z.toFixed(6)}`; assert.deepEqual(SHOW_SEATS.map(key).sort(), SEATS.map(key).sort(), 'the same seats, in another order');
});

test('issue 2150: in the pet shop the shop\'s own animals keep off the seats a pet takes first: it sits there and stays', async () => {
  const { readFileSync } = await import('node:fs'), { SEATS } = await import('../src/coach/roam/pet-follow.js'), source = readFileSync(new URL('../src/venues/pets.js', import.meta.url), 'utf8');
  const all = [...source.matchAll(/at: \[([-.\d]+), ([-.\d]+), ([-.\d]+)\], size: ([\d.]+)/g)].map(m => m.slice(1).map(Number)); assert.ok(all.length >= 5);
  for (const s of SEATS.slice(0, 2)) for (const [x, , z, size] of all) assert.ok(Math.hypot(x - s.x, z - s.z) > .3 * size + .1, `${x}, ${z} by the seat ${s.x.toFixed(2)}, ${s.z.toFixed(2)}`);
});

test('issue 2150: 寵物店 and 建築公司 say how many were not made, or are being made: two read 「有一隻沒做成」', async () => {
  const { createCompany } = await import('../src/flow/company.js'), of = (...states) => states.map((state, i) => ({ id: `${i}`.repeat(16), state, name: `寵物 ${i + 1}`, pet: { kind: 'cat' } }));
  const pets = (...states) => { const s = createPetShop({ pets: { town: [], list: of(...states), room: 4, with: null, watch() {} } }); s.enter(); return s.view.options[1].side; };
  const houses = (...states) => { const c = createCompany({ mine: { closed: '', list: of(...states), room: 5, watch() {} } }); c.enter(); return c.view.options[3].side; };
  assert.equal(pets('failed', 'failed'), '0 隻，有 2 隻沒做成'); assert.equal(pets('failed', 'kept'), '1 隻，有一隻沒做成'); assert.equal(pets('sent', 'sent', 'failed'), '0 隻，有 2 隻在做'); assert.equal(pets('kept'), '1 隻');
  assert.equal(houses('failed', 'failed', 'kept'), '1 棟，有 2 棟沒蓋成'); assert.equal(houses('failed'), '0 棟，有一棟沒蓋成'); assert.equal(houses(), '0 棟');
});

test('issue 2477: the pet stands on the ground under itself: down the road from the tower and up it, neither in the road nor over it (the person, 2026-12-26: 「在下坡的路段的时候，猫咪会不见」)', async () => {
  const { groundAt, HILL_SPOT } = await import('../src/coach/roam/hill.js'), { routeTo } = await import('../src/coach/roam/level-layout.js'), { STOPS } = await import('../src/coach/roam/taxi-stops.js'), { createPetFollow } = await import('../src/coach/roam/pet-follow.js'), THREE = await import('three'), { readFileSync } = await import('node:fs');
  const make = () => ({ group: new THREE.Group(), update() {} });
  for (const [from, to] of [[HILL_SPOT, STOPS.east], [STOPS.east, HILL_SPOT]]) {
    const pet = createPetFollow({ make }); pet.set({ kind: 'cat' }); let at = [from.x, from.z], t = 0, high = 0, off = 0;
    for (const p of routeTo(from, to)) { const long = Math.hypot(p[0] - at[0], p[1] - at[1]), heading = Math.atan2(p[0] - at[0], p[1] - at[1]); for (let s = 0; s < long; s += .28) { t += .1; const x = at[0] + (p[0] - at[0]) * s / long, z = at[1] + (p[1] - at[1]) * s / long; pet.update(t, { x, z, heading, y: groundAt(x, z), ground: groundAt }); const shown = pet.group.children[0].position; high = Math.max(high, shown.y); off = Math.max(off, Math.abs(shown.y - groundAt(shown.x, shown.z))); } at = p; }
    assert.ok(high > 9, 'it was up there'); assert.ok(off < .01, `${off.toFixed(2)} m`);
  }
  const play = readFileSync(new URL('../src/coach/roam/play-mode.js', import.meta.url), 'utf8'); assert.match(play, /ground: away \? null : groundAt \}/);
});
test('issue 2477: a town\'s cat does not walk before the camera while she dances: it waits, or, there already, goes on quicker', async () => {
  const { kittens } = await import('../src/show-kit/kitten.js'), path = [[0, -6], [0, 0], [0, 6]], one = () => kittens([{ look: 'black', size: 2, speed: .6, path }]), picture = { from: { x: 4, z: 0 }, to: { x: -4, z: 0 } }, near = k => Math.abs(k.spots()[0].z);
  const held = one(); held.clear(picture); let least = Infinity; for (let t = 0; t < 40; t += .05) { held.update(t); least = Math.min(least, near(held)); } assert.ok(least > 1, `${least}`); held.clear(null); for (let t = 40; t < 50; t += .05) { held.update(t); least = Math.min(least, near(held)); } assert.ok(least < .2, 'the dance over, it goes on');
  const away = quick => { const k = one(); let t = 0; for (; t < 10; t += .05) k.update(t); assert.ok(near(k) < 1); if (quick) k.clear(picture); const began = t; while (near(k) < 1.05 && t < 60) { t += .05; k.update(t); } return t - began; }; assert.ok(away(true) < .6 * away(false));
});
