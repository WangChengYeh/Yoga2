import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { LEVELS, VENUES, SHOWS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { levelCourse, teaching } from '../src/flow/level-course.js';
import { ALL_LESSONS, COURSES } from '../src/coach/lesson/course.js';
import { levelOrder, isOpen, currentChapter, gateSpots, chapterMap, routeTo, GATES_PER_MAP, TOWN, onWay, footprint } from '../src/coach/roam/level-layout.js';
import { WALK } from '../src/coach/roam/road.js';
import { loadProgress, saveProgress, recordDone, PROGRESS_KEY } from '../src/flow/level-progress.js';
import { TREES, STONES } from '../src/coach/roam/play-world.js';

test('index.js matches the level, venue and show files (npm run levels after adding one)', async () => {
  execFileSync(process.execPath, ['scripts/build-levels-index.mjs', '--check']);
  const files = async dir => (await readdir(dir)).filter(f => f.endsWith('.js') && !['index.js', 'chapters.js'].includes(f)).map(f => f.slice(0, -3)).sort();
  assert.deepEqual(LEVELS.map(l => l.id).sort(), await files('src/levels'));
  assert.deepEqual(Object.keys(VENUES).sort(), await files('src/venues'));
  assert.deepEqual(Object.keys(SHOWS).sort(), await files('src/shows'));
});

test('every level: in one chapter once, its venue and show exist, the show is in its venue', async () => {
  const order = levelOrder(LEVELS, CHAPTERS);
  assert.equal(order.length, LEVELS.length);
  for (const level of order) {
    assert.match(level.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(level.name, level.id);
    // The yoga hall (第 1 關) is only a building on the map: going there goes back into the hall.
    if (level.kind === 'hall') { assert.equal(level.show, undefined); assert.equal(levelCourse(level.id).name, '基本課程一'); continue; }
    assert.ok(VENUES[level.venue], `${level.id}: no venue ${level.venue}`);
    const taught = levelCourse(level.id); if (!level.kind) assert.ok(taught && taught.lessons.every(id => ALL_LESSONS[id]), `${level.id}: no course`); // a wardrobe, a company, a shop teach none
    if (level.show) {
      assert.ok(SHOWS[level.show], `${level.id}: no show ${level.show}`);
      const show = (await SHOWS[level.show]()).default;
      assert.equal(show.venue, level.venue, `${level.id}: show ${level.show} is for ${show.venue}`);
    }
    const venue = (await VENUES[level.venue]()).default;
    assert.equal(typeof venue.build, 'function');
  }
  for (const chapter of CHAPTERS) assert.ok(chapter.levels.length <= GATES_PER_MAP - 1, `${chapter.id}: too many levels for one map`);
});

// 100 made-up levels in 10 chapters: numbers, gates, chapters and what opens all come from the order.
const fake = Array.from({ length: 100 }, (_, i) => ({ id: `level-${i + 1}`, name: `第${i + 1}`, venue: 'arena', show: null, }));
const fakeChapters = Array.from({ length: 10 }, (_, c) => ({ id: `c${c + 1}`, name: `第${c + 1}章`, levels: fake.slice(c * 10, c * 10 + 10).map(l => l.id) }));

test('100 levels: numbered in chapter order, each chapter on its own map with a door to the next', () => {
  const order = levelOrder([...fake].reverse(), fakeChapters);
  assert.deepEqual(order.map(l => l.number), Array.from({ length: 100 }, (_, i) => i + 1));
  assert.equal(order[57].id, 'level-58'); assert.equal(order[57].chapter, 'c6'); assert.equal(order[57].indexInChapter, 7);
  for (const chapter of fakeChapters) {
    const map = chapterMap(order, chapter.id, {});
    assert.equal(map.gates.length, 10);
    assert.equal(Boolean(map.door), chapter.id !== 'c10');
    const spots = [...map.gates.map(g => g.spot), ...(map.door ? [map.door.spot] : [])];
    for (const [i, a] of spots.entries()) {
      // The door's spot is inside the map's limits (she could not reach it otherwise).
      assert.ok(Math.abs(a.x) < TOWN.halfStreet && a.z > WALK.north, `door ${i} outside the map`);
      // Buildings keep the walkways and each other clear (issue 1285: doors east or west).
      const f = footprint(a), inside = (x, z, m = 0) => x > f.x0 - m && x < f.x1 + m && z > f.z0 - m && z < f.z1 + m;
      for (let x = f.x0; x <= f.x1; x += .4) for (let z = f.z0; z <= f.z1; z += .4) assert.ok(!onWay(x, z, TOWN.side + .2), `building ${i} on a walkway at ${x},${z}`);
      assert.ok(Math.abs(Math.sin(a.heading)) === 1, `building ${i}: its door faces east or west`);
      for (const b of spots.slice(i + 1)) { const g = footprint(b); assert.ok(g.x0 >= f.x1 + .5 || f.x0 >= g.x1 + .5 || g.z0 >= f.z1 + .5 || f.z0 >= g.z1 + .5, `buildings ${i} overlap`); }
      for (const [x, z] of [...TREES, ...STONES]) assert.ok(!inside(x, z, 1), `building ${i} on a tree or stone at ${x},${z}`);
    }
  }
  assert.throws(() => gateSpots(GATES_PER_MAP + 1), /split it/);
});

// Distance from p to the segment a–b.
const toSegment = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };
test('town: the way to each door runs on the roads and passes no other door', () => {
  const spots = gateSpots(GATES_PER_MAP), onRoad = ([x, z]) => onWay(x, z);
  // From the mat, from another door, and from somewhere off the roads.
  for (const from of [{ x: 0, z: 0 }, ...spots, { x: 9, z: 4 }]) for (const spot of spots) {
    const path = [[from.x, from.z], ...routeTo(from, spot)];
    assert.deepEqual(path.at(-1), [spot.x, spot.z], 'ends at the door');
    for (const p of path.slice(1, -1)) assert.ok(onRoad(p), `turns off the road at ${p}`);
    for (let k = 1; k < path.length; k++) for (const other of spots) {
      if (other === spot || (other.x === from.x && other.z === from.z)) continue;
      assert.ok(toSegment([other.x, other.z], path[k - 1], path[k]) > TOWN.reach + .2, `passes the door at ${other.x},${other.z}`);
    }
  }
  // The mat is not at a door.
  for (const spot of spots) assert.ok(Math.hypot(spot.x, spot.z) > 3);
});

test('100 levels: one after another opens; the map shows the chapter being played', () => {
  const order = levelOrder(fake, fakeChapters), done = {};
  assert.equal(isOpen(order, done, 0), true);
  assert.equal(isOpen(order, done, 1), false);
  assert.equal(isOpen(order, done, 1, { all: true }), true);
  for (let i = 0; i < 23; i++) done[order[i].id] = { at: 'x' };
  assert.equal(isOpen(order, done, 23), true);
  assert.equal(isOpen(order, done, 24), false);
  assert.equal(currentChapter(order, done), 'c3');
  const map = chapterMap(order, 'c3', done);
  assert.deepEqual(map.gates.map(g => [g.done, g.open]).slice(2, 5), [[true, true], [false, true], [false, false]]);
  assert.equal(map.door.open, false);
  for (const l of order) done[l.id] = { at: 'x' };
  assert.equal(currentChapter(order, done), 'c10');
});

test('levels with a mistake in the order are refused', () => {
  assert.throws(() => levelOrder(fake.slice(0, 2), [{ id: 'c', name: 'c', levels: ['level-1', 'nope'] }]), /unknown level/);
  assert.throws(() => levelOrder(fake.slice(0, 2), [{ id: 'c', name: 'c', levels: ['level-1', 'level-1'] }]), /more than one place/);
  assert.throws(() => levelOrder(fake.slice(0, 2), [{ id: 'c', name: 'c', levels: ['level-1'] }]), /in no chapter/);
  assert.throws(() => levelOrder([fake[0], fake[0]], [{ id: 'c', name: 'c', levels: ['level-1'] }]), /share an id/);
});

test('issue 1944: two tabs: what one has done is not lost when the other saves; the later of the two counts', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, empty = loadProgress(storage);
  const a = saveProgress(recordDone(empty, 'one', { match: 5 }, '2026-12-23T01:00:00Z'), storage), b = saveProgress(recordDone(empty, 'two', {}, '2026-12-23T02:00:00Z'), storage);
  assert.deepEqual(Object.keys(b.done).sort(), ['one', 'two'], 'and the map of this tab shows it'); assert.deepEqual(loadProgress(storage).done, b.done);
  saveProgress(recordDone(b, 'one', { match: 8 }, '2026-12-23T03:00:00Z'), storage); assert.equal(saveProgress(a, storage).done.one.match, 8);
});

test('progress: by level id, versioned; broken or old data starts empty and nothing throws', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.deepEqual(loadProgress(storage), { version: 1, done: {}, last: null });
  const p = recordDone(loadProgress(storage), 'stadium-1', { inFrame: 7.26, match: null }, '2026-12-11T00:00:00Z');
  saveProgress(p, storage);
  assert.deepEqual(loadProgress(storage), { version: 1, done: { 'stadium-1': { at: '2026-12-11T00:00:00Z', inFrame: 7.3, match: null } }, last: 'stadium-1' });
  store.set(PROGRESS_KEY, '{not json'); assert.deepEqual(loadProgress(storage).done, {});
  store.set(PROGRESS_KEY, JSON.stringify({ version: 0, done: { a: 1 } })); assert.deepEqual(loadProgress(storage).done, {});
  saveProgress(p, { setItem() { throw new Error('full'); } });
  // A level removed from the game: its progress stays and does not break the map.
  const order = levelOrder(LEVELS, CHAPTERS);
  assert.doesNotThrow(() => chapterMap(order, order[0].chapter, { gone: { at: 'x' } }));
});

test('starting the app reads only the index: venues and shows are loaders, not loaded', () => {
  for (const load of [...Object.values(VENUES), ...Object.values(SHOWS)]) assert.equal(typeof load, 'function');
});

test('town: every venue in the levels has its own building shape', async () => {
  const { BUILDING_STYLES } = await import('../src/flow/level-buildings.js');
  const { LEVELS } = await import('../src/levels/index.js');
  for (const level of LEVELS) assert.ok(BUILDING_STYLES.includes(level.venue), `${level.id}: no building for venue ${level.venue}`);
});

test('town: no two levels in a row stand side by side; each next door is a real walk away', async () => {
  const { gateSpots, walkLength, MIN_WALK, GATES_PER_MAP } = await import('../src/coach/roam/level-layout.js');
  let from = { x: 0, z: 0 };
  for (const [i, spot] of gateSpots(GATES_PER_MAP).entries()) {
    // The middle lots stand together for the core levels (issue 1220); on one main street (issue 1285) the last of them, if blank levels fill them, are near.
    if (i >= GATES_PER_MAP - 4) break;
    assert.ok(walkLength(from, spot) >= MIN_WALK, `level ${i + 1}: ${walkLength(from, spot).toFixed(1)} m from the one before`);
    from = spot;
  }
});

test('cheer music: each baseball cheer dance has music on its own beat, and none past its end', async () => {
  const { cheerScore, CHEERS } = await import('../src/devices/sound-out/cheer.js');
  for (const style of Object.keys(CHEERS)) {
    const score = cheerScore(style, 8);
    assert.ok(score.length > 10, `${style}: ${score.length} notes`);
    assert.ok(score.every(n => n.at >= 0 && n.at < 8), `${style} stays inside the dance`);
    assert.ok(score.some(n => n.kind !== 'brass' && n.kind !== 'tuba'), `${style} has a beat`);
  }
  assert.equal(cheerScore('no such dance', 8).length, 0);
  assert.equal(cheerScore('homerun', 0).length, 0);
  // 全壘打: a crash when she sets off round the bases.
  assert.ok(cheerScore('homerun', 10).some(n => n.kind === 'crash' && Math.abs(n.at - CHEERS.homerun.turnAt(10)) < 1e-9));
});

test('town on the sea: a seafront level stands in the row by the sea, in an inner column while there is room, the sand behind it', async () => {
  const { SHORE_Z, SEAFRONT } = await import('../src/coach/roam/level-layout.js');
  const { LEVELS } = await import('../src/levels/index.js');
  const order = levelOrder(LEVELS, CHAPTERS);
  for (const chapter of CHAPTERS) for (const gate of chapterMap(order, chapter.id, {}).gates) {
    if (!gate.seafront) continue;
    const besides = chapterMap(order, chapter.id, {}).gates.filter(g => g.number <= gate.number && g.spot.sea && g.spot.inner).length; // both inner lots by the sea may be taken by then
    assert.ok(gate.spot.sea && gate.spot.cz === TOWN.rows.at(-1), `${gate.id}: not on the sea`);
    assert.ok(gate.spot.inner || besides === 2, `${gate.id}: off the inner columns`);
    const back = footprint(gate.spot).z0; assert.ok(back > SHORE_Z && back - SHORE_Z < 1, `${gate.id}: the sand is not right behind it`); // issue 1285: 「海邊還可以照舊」
  }
  assert.ok(order.some(level => level.seafront), 'the beach level wants the sea');
  for (const [x, z] of [...TREES, ...STONES]) assert.ok(z > SHORE_Z, `tree or stone in the sand or sea at ${x},${z}`);
  assert.throws(() => gateSpots(6, Array(SEAFRONT + 1).fill('sea')), /on the sea/);
  // Without seafront levels the town is as before.
  assert.deepEqual(gateSpots(GATES_PER_MAP).map(s => [s.x, s.z]), gateSpots(GATES_PER_MAP, []).map(s => [s.x, s.z]));
});

test('第 1 關 is the yoga hall: always open, never blocks 第 2 關, has its own building', async () => {
  const order = levelOrder(LEVELS, CHAPTERS);
  assert.deepEqual([order[0].id, order[0].name, order[0].number], ['hall-1', '瑜伽館', 1]);
  assert.equal(order[1].number, 2);
  assert.ok(isOpen(order, {}, 0) && isOpen(order, {}, 1), 'hall and the level after it open with nothing done');
  assert.equal(isOpen(order, {}, 2), false);
  assert.equal(currentChapter(order, {}), order[1].chapter);
  const { BUILDING_STYLES } = await import('../src/flow/level-buildings.js');
  assert.ok(BUILDING_STYLES.includes('hall'));
});

test('town: each building has a real roof yet stays a handful of draw calls', async () => {
  const THREE = await import('three');
  const { buildingFor, BUILDING_STYLES } = await import('../src/flow/level-buildings.js');
  for (const venue of BUILDING_STYLES) {
    let meshes = 0, tris = 0;
    buildingFor(venue, (color, o = {}) => new THREE.MeshStandardMaterial({ color, ...o })).group.traverse(o => { if (!o.isMesh) return; meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; });
    assert.ok(meshes <= 25, `${venue}: ${meshes} meshes`);
    assert.ok(tris > 400 && tris < 6000, `${venue}: ${Math.round(tris)} triangles`);
  }
});

// The person, 2026-12-20: 「課程跟關卡1-on-1 mapping?」「Level 1 一個完整的，for example 基礎一」「new Tour list」.
test('one whole course a level that teaches, in the courses\' order: 瑜伽館 基本課程一, 看房 基本課程二…, then again from the first', () => {
  const order = levelOrder(LEVELS, CHAPTERS), ones = teaching(order);
  assert.deepEqual(ones.slice(0, 8).map(l => [l.name, levelCourse(l.id).name]), [['瑜伽館', '基本課程一'], ['看房', '基本課程二'], ['沙灘排球', '訓練重點課程'], ['運動場', '山式課程'], ['健身房', '前彎課程'], ['夜市格鬥', '扭轉課程'], ['擂台摔角', '深蹲課程'], ['機器人訓練館', '戰士課程']]);
  ones.forEach((level, i) => assert.equal(levelCourse(level.id).id, COURSES[i % COURSES.length].id, level.id));
  for (const level of order.filter(l => !ones.includes(l))) assert.equal(levelCourse(level.id), null, `${level.id} teaches none`);
  assert.ok(order.some(l => l.kind && l.kind !== 'hall'), 'some levels teach none (Cosplay, the building company, the pet shop)');
  // Courses added (an uploaded pack) join the list.
  const courses = [{ id: 'a', name: 'A', lessons: ['reach'] }, { id: 'b', name: 'B', lessons: ['side'] }];
  assert.equal(levelCourse(ones[1].id, { courses }).name, 'B'); assert.equal(levelCourse(ones[2].id, { courses }).name, 'A');
});

test('the full test, 2026-12-20 (第 14 關 哲學課堂: a 404 for its music, the show silent): every show of a level has its sound file', async () => {
  const { LEVELS, SHOWS } = await import('../src/levels/index.js'), { existsSync } = await import('node:fs');
  for (const l of LEVELS) if (l.show && SHOWS[l.show]) {
    const show = (await SHOWS[l.show]()).default; if (show.live || show.silent) continue;
    assert.ok(existsSync(`public/shows/${l.show}/audio.mp3`), `${l.name}: public/shows/${l.show}/audio.mp3 (npm run building -- ${l.show})`);
  }
});
