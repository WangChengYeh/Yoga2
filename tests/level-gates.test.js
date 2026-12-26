import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildingFor } from '../src/flow/level-buildings.js';
import { signSpot } from '../src/flow/level-gates.js';

// Issue 208: the door sign stands over the lintel and in front of eaves and roofs at its height.
test('door signs stand over the door and in front of the house', () => {
  const paint = color => new THREE.MeshStandardMaterial({ color });
  for (const venue of ['hall', 'house', 'shore', 'arena', 'gym', 'street', 'ring']) {
    const look = buildingFor(venue, paint), at = signSpot(look), half = 1.2 * .7 / 2;
    assert.ok(at.y - half >= (look.doorH || 2.1) + .2, `${venue}: over the lintel`);
    const box = new THREE.Box3();
    look.group.traverse(o => {
      if (!o.isMesh) return; box.setFromObject(o);
      if (box.max.y > at.y - half && box.min.y < at.y + half && box.max.x > at.x - .84 && box.min.x < at.x + .84) assert.ok(at.z > box.max.z, `${venue}: in front of ${o.name || 'a part'}`);
    });
  }
});

// Issue 703 (the person, 2026-12-16: 「門跟人的位置不對，人不動門無法越過人，門改左右內開」): two leaves that open
// inward; she stands on the door's middle line, clear of every leaf, and nothing swings towards the street.
test('issue 703: doors open inward in two leaves, never towards where she stands', async () => {
  const { createGates, standLocal, LEAF, PORCH, OPEN, CLEAR } = await import('../src/flow/level-gates.js');
  const { TOWN } = await import('../src/coach/roam/level-layout.js');
  const paint = color => new THREE.MeshStandardMaterial({ color });
  const herZ = TOWN.street / 2 + TOWN.gap + TOWN.building.d / 2 - TOWN.stand;
  for (const venue of ['hall', 'house', 'shore', 'arena', 'gym', 'street', 'ring']) {
    const look = buildingFor(venue, paint), me = standLocal(look, herZ), hingeZ = look.doorZ + PORCH;
    assert.equal(me.x, look.doorX || 0, `${venue}: on the door's middle line`);
    for (const side of [-1, 1]) {
      // A leaf's free edge, open by OPEN, and every point between: behind the hinge line, and away from her.
      const hx = me.x + side * LEAF, turn = -side;
      for (let a = 0; a <= OPEN + 1e-9; a += OPEN / 10) {
        const edgeX = hx - side * LEAF * Math.cos(turn * a), edgeZ = hingeZ - LEAF * Math.sin(Math.abs(a));
        assert.ok(edgeZ <= hingeZ + 1e-9, `${venue}: opens inward`);
        assert.ok(Math.hypot(edgeX - me.x, edgeZ - me.z) >= CLEAR - 1e-9, `${venue}: clear of her`);
      }
    }
    assert.ok(me.z - hingeZ >= CLEAR - 1e-9, `${venue}: she stands in front of the porch`);
    assert.ok(look.doorZ + PORCH - LEAF * Math.sin(OPEN) >= look.doorZ, `${venue}: open leaves stay in the porch`);
  }
  // The real meshes: a map with one gate, its door opened, both leaves' free edges behind the hinge line.
  const gates = createGates();
  const spot = { x: 0, z: -7 - 2.15, cx: 0, cz: -7 - (1.8 + .8 + 1.8), heading: 0, street: -7 };   // north of the street, facing it (+z)
  gates.show({ gates: [{ id: 'g', number: 4, name: '運動場', venue: 'arena', open: true, spot }] });
  const door = gates.door('g'); door.set(1); gates.group.updateMatrixWorld(true);
  const stand = gates.stand({ id: 'g' });
  for (const hinge of door.leaves) {
    const box = new THREE.Box3().setFromObject(hinge), at = new THREE.Vector3(); hinge.getWorldPosition(at);
    assert.ok(box.min.z >= at.z - LEAF - .1 && box.max.z <= at.z + .06, 'the open leaf lies behind its hinge, away from the street (+z)');
    assert.ok(stand.z - at.z >= CLEAR - 1e-6, 'she stands on the street side, clear of the hinge line');
  }
});

// Issue 847 (a random walk): at the beach's door the camera stood inside the gym across the street and saw its wall. The
// person: 「房子跟房子距離太近」.
test('issue 847: the houses stand so far apart that the camera at a door is in the street, and sees the door', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { createDoor } = await import('../src/flow/level-door.js'), { levelOrder, chapterMap, TOWN, onWay, footprint } = await import('../src/coach/roam/level-layout.js');
  const { LEVELS } = await import('../src/levels/index.js'), { CHAPTERS } = await import('../src/levels/chapters.js'), gates = createGates(), map = chapterMap(levelOrder(LEVELS, CHAPTERS), CHAPTERS[0].id, {}, { all: true }); gates.show(map); gates.group.updateMatrixWorld(true);
  for (const gate of map.gates) {
    const camera = { position: new THREE.Vector3(gate.spot.cx, 1.5, gate.spot.cz) }, controls = { target: new THREE.Vector3() }, clock = performance.now; let t = 0; performance.now = () => t;
    try { const door = createDoor({ camera, controls, stageCamera: { lerpPosition: (a, b, e) => camera.position.lerpVectors(a, b, e), lerpTarget: (a, b, e) => controls.target.lerpVectors(a, b, e), update() {} } }); door.open(gates.door(gate.id), gates.stand(gate)); for (t = 0; t <= 1000; t += 100) { door.step(); // all the way, not only at its end
      const eye = camera.position; assert.ok(gate.spot.hill || onWay(eye.x, eye.z, TOWN.side), `${gate.id}: the camera is off the street`); } } finally { performance.now = clock; }
    const eye = camera.position; assert.ok(gate.spot.hill || onWay(eye.x, eye.z, TOWN.side), `${gate.id}: the camera is off the street`);
    for (const other of map.gates) { const f = footprint(other.spot); assert.ok(eye.x < f.x0 - .25 || eye.x > f.x1 + .25 || eye.z < f.z0 - .25 || eye.z > f.z1 + .25, `${gate.id}: the camera is in ${other.id}`); }
    assert.equal(new THREE.Raycaster(eye, controls.target.clone().sub(eye).normalize()).intersectObjects(gates.group.children, true)[0]?.object.userData.level, gate.id, `${gate.id}: something stands before its door`);
  }
  const { w, d } = TOWN.building, apart = TOWN.rows.slice(1).map((z, i) => TOWN.rows[i] - z - w); assert.ok(Math.min(...apart) > 1.7, 'side by side');
  assert.ok(Math.abs(TOWN.avenues[1] - TOWN.avenues[0]) - TOWN.street - 2 * (TOWN.gap + d) > 1.9, 'back to back'); // issue 1285: four streets to the sea, two in a block
});
test('issue 874: no house throws a shadow: the light\'s shadow is smaller than a house, and cut it off', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { levelOrder, chapterMap } = await import('../src/coach/roam/level-layout.js'), { LEVELS } = await import('../src/levels/index.js'), { CHAPTERS } = await import('../src/levels/chapters.js');
  const gates = createGates(); gates.show(chapterMap(levelOrder(LEVELS, CHAPTERS), CHAPTERS[0].id, {}, { all: true })); let n = 0; gates.group.traverse(o => { if (o.isMesh) { n++; assert.equal(o.castShadow, false); } }); assert.ok(n > 50); gates.dispose();
});

test('「Easy for me to click」: the whole town on the phone, a tap beside a house (within a finger) is that house; far from any, none', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { gateSpots, GATES_PER_MAP } = await import('../src/coach/roam/level-layout.js');
  const [a, b] = gateSpots(GATES_PER_MAP), gates = createGates();
  gates.show({ gates: [{ id: 'a', number: 1, name: 'A', venue: 'house', open: true, spot: a }, { id: 'b', number: 2, name: 'B', venue: 'house', open: true, spot: b }] });
  gates.group.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(35, 9 / 19.5, 1, 400); camera.position.set(0, 160, 1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  const high = 844, on = s => new THREE.Vector3(s.cx, 1.5, s.cz).project(camera), px = 2 / high; // one pixel, up the screen
  const p = on(a); assert.equal(gates.hit(p.x, p.y, camera, high)?.level, 'a', 'on it');
  const box = new THREE.Box3().setFromObject(gates.group.children[0]), edge = new THREE.Vector3(box.max.x, 1.5, a.cz).project(camera);
  assert.equal(gates.hit(edge.x + 6 * px / camera.aspect, edge.y, camera, high)?.level, 'a', 'a finger off its edge');
  assert.equal(gates.hit(p.x, p.y + 200 * px, camera, high), null, 'far from every house');
});

test('issue 1295 (第幾關的牌子要南北方向可以看見): every roof board faces south, its back north, whichever way its house faces', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { gateSpots, GATES_PER_MAP } = await import('../src/coach/roam/level-layout.js');
  const spots = gateSpots(GATES_PER_MAP), gates = createGates();
  assert.ok(new Set(spots.map(s => Math.round(s.heading * 100))).size > 1, 'houses facing both ways are in it');
  gates.show({ gates: spots.map((spot, i) => ({ id: `g${i}`, number: i + 1, name: `G${i}`, venue: 'house', open: true, spot })) });
  gates.group.updateMatrixWorld(true);
  let boards = 0;
  for (const house of gates.group.children) {
    const faces = [];
    house.traverse(m => { if (m.isMesh && m.parent?.name === 'Yoga2RoofBoard') faces.push(new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion())).x); });
    assert.deepEqual(faces.map(x => Math.round(x)).sort(), [-1, 1], `${house.userData.level}: one face south, one north`);
    boards++;
  }
  assert.equal(boards, spots.length);
});

test('issue 1313 (「都看不到房子上的名字」): a roof board leans towards the camera and, far off, grows as large as reads, never past the next row; on the street it is as it was', async () => {
  const { createGates, BOARD } = await import('../src/flow/level-gates.js'), { gateSpots, GATES_PER_MAP } = await import('../src/coach/roam/level-layout.js');
  const spots = gateSpots(GATES_PER_MAP), gates = createGates(); gates.show({ gates: spots.map((spot, i) => ({ id: `g${i}`, number: i + 1, name: `G${i}`, venue: 'house', open: true, spot })) });
  const drawFrom = (pos, fov = 40) => { const camera = new THREE.PerspectiveCamera(fov, .46, .1, 1000); camera.position.set(...pos); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true); gates.group.updateMatrixWorld(true); const out = []; gates.group.traverse(o => { if (o.name === 'Yoga2RoofBoard') { o.children[0].onBeforeRender(null, null, camera); out.push(o); } }); return out; };
  assert.equal(drawFrom([0, 130, 40]).length, spots.length);
  for (const words of drawFrom([40, 130, 0])) {
    assert.ok(words.scale.x > 1.5 && words.scale.x <= BOARD.MOST, `far off it grows, not past the next row: ${words.scale.x.toFixed(2)}`); assert.ok(2.4 * words.scale.x < 6.2);
    const up = new THREE.Vector3(0, 0, 1).applyQuaternion(words.children[0].getWorldQuaternion(new THREE.Quaternion())), back = new THREE.Vector3(0, 0, 1).applyQuaternion(words.children[1].getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(Math.max(up.y, back.y) > .7, `the side the camera is on looks up at it: ${up.y.toFixed(2)} ${back.y.toFixed(2)}`);
  }
  const [near] = drawFrom([spots[0].x - 8, 1.6, spots[0].z]); assert.equal(near.scale.x, 1, 'from the street: as it was'); assert.ok(Math.abs(near.rotation.x) < .4, 'hardly leaning');
});

// Issue 1311 (「把紅磚道變窄，出building 時，看所有building，16+16放進一個螢幕，還看得清楚」): the walkways are 3 m and the two
// blocks stand close round the mat, so the 32 houses take less width than the 69 m they took; nothing else moved with it
// (the car's road), and every lot still stands clear of every walkway.
test('issue 1311: narrower walkways, the 32 houses closer together', async () => {
  const { TOWN, WAYS, footprint, gateSpots, GATES_PER_MAP, onWay } = await import('../src/coach/roam/level-layout.js'), { ROAD } = await import('../src/coach/roam/road.js');
  assert.ok(TOWN.street <= 3, `walkways ${TOWN.street} m`);
  const lots = [...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)].map(footprint);
  assert.equal(lots.length, 32);
  const width = Math.max(...lots.map(f => f.x1)) - Math.min(...lots.map(f => f.x0));
  assert.ok(width <= 62.5, `the houses take ${width.toFixed(1)} m across`);
  for (const f of lots) {
    assert.ok(f.x0 > -ROAD.west + ROAD.width / 2 && f.x1 < ROAD.x - ROAD.width / 2, 'inside the car\'s road');
    for (const [x, z] of [[f.x0 + .05, f.z0 + .05], [f.x1 - .05, f.z1 - .05], [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2]]) assert.ok(!onWay(x, z), `a house on a walkway at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  assert.ok(WAYS.every(w => (w.ns ? w.w : w.d) === TOWN.street));
});
test('issue 2150: nothing of a house\'s front hangs in its open door: the lit room is before all of it', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { levelOrder, chapterMap } = await import('../src/coach/roam/level-layout.js'), { LEVELS } = await import('../src/levels/index.js'), { CHAPTERS } = await import('../src/levels/chapters.js');
  const gates = createGates(); gates.show(chapterMap(levelOrder(LEVELS, CHAPTERS), CHAPTERS[0].id, {}, { all: true })); gates.group.updateMatrixWorld(true); const holes = []; gates.group.traverse(o => { if (o.name === 'Yoga2Doorway') holes.push(o); }); assert.ok(holes.length > 10);
  const leaf = o => { for (; o; o = o.parent) if (o.name === 'Yoga2DoorLeaf') return true; return false; };
  for (const hole of holes) { const house = hole.parent, back = new THREE.Vector3(0, 0, -1).transformDirection(house.matrixWorld), high = hole.scale.y;
    for (const x of [-.45, -.2, 0, .2, .45]) for (const y of [.3, .5, .8, .95] /* a flower pot on the step is no wall */) { const from = house.localToWorld(new THREE.Vector3(hole.position.x + x, y * high, hole.position.z + .3)), first = new THREE.Raycaster(from, back, 0, 1).intersectObject(house, true).find(h => !leaf(h.object)); assert.equal(first?.object, hole, `${house.name || house.userData.level}: ${first?.object.name || first?.object.geometry?.type} at ${x} ${y}, ${(.3 - (first?.distance ?? 0)).toFixed(3)} m before it`); } }
  gates.dispose();
});
test('issue 2150: a tap on the bare paving beside a house, where only its painted shade lies, is a tap on the paving: she went into the house', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { gateSpots, GATES_PER_MAP } = await import('../src/coach/roam/level-layout.js'), [a] = gateSpots(GATES_PER_MAP), gates = createGates();
  gates.show({ gates: [{ id: 'a', number: 1, name: 'A', venue: 'house', open: true, spot: a }] }); gates.group.updateMatrixWorld(true);
  const placed = gates.group.children[0], house = new THREE.Box3().setFromObject(placed), z = (house.min.z + house.max.z) / 2, edge = house.min.x; // its back, away from the door
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(6, 9).rotateX(-Math.PI / 2)); shade.name = 'Yoga2Shade'; shade.raycast = () => {}; shade.position.set(edge, .001, z); placed.add(shade); placed.updateMatrixWorld(true); // as town-look.js lays it (no canvas here to paint it)
  assert.match(readFileSync(new URL('../src/coach/roam/town-look.js', import.meta.url), 'utf8'), /m\.name = 'Yoga2Shade'/);
  const camera = new THREE.PerspectiveCamera(35, 9 / 19.5, .1, 400); camera.position.set(edge - 1, 30, z); camera.lookAt(edge, 0, z); camera.updateMatrixWorld(true);
  const paving = new THREE.Vector3(edge - 2, 0, z).project(camera), wall = new THREE.Vector3(edge + .5, .5, z).project(camera);
  assert.equal(gates.hit(paving.x, paving.y, camera, 4000), null, 'the paving'); assert.equal(gates.hit(wall.x, wall.y, camera, 4000)?.level, 'a', 'the house'); gates.dispose();
});
