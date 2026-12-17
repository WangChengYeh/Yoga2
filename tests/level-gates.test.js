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

// Issue 847 (a random walk): at the beach's door the camera stood inside the gym across the street and saw its wall.
test('issue 847: the house the camera is in is not drawn; from outside all are', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { createDoor } = await import('../src/flow/level-door.js'), { levelOrder, chapterMap } = await import('../src/coach/roam/level-layout.js');
  const { LEVELS } = await import('../src/levels/index.js'), { CHAPTERS } = await import('../src/levels/chapters.js'), gates = createGates(), order = levelOrder(LEVELS, CHAPTERS), map = chapterMap(order, CHAPTERS[0].id, {}, { all: true }); gates.show(map);
  const drawn = () => gates.group.children.filter(h => h.visible).length, all = gates.group.children.length; let inside = 0;
  for (const gate of map.gates) {
    const camera = { position: new THREE.Vector3(0, 28, 0) }, controls = { target: new THREE.Vector3() }, clock = performance.now; let t = 0; performance.now = () => t;
    try { const door = createDoor({ camera, controls, stageCamera: { lerpPosition: (a, b, e) => camera.position.lerpVectors(a, b, e), lerpTarget: (a, b, e) => controls.target.lerpVectors(a, b, e), update() {} } }); door.open(gates.door(gate.id), gates.stand(gate)); t = 1000; door.step(); } finally { performance.now = clock; }
    gates.lookFrom(camera.position); const eye = camera.position, to = controls.target, ray = new THREE.Raycaster(eye, to.clone().sub(eye).normalize()); if (drawn() < all) inside++;
    const first = ray.intersectObjects(gates.group.children.filter(h => h.visible), true)[0]; assert.equal(first?.object.userData.level, gate.id, `${gate.id}: something stands before its door`);
  }
  assert.ok(inside > 0); gates.lookFrom(new THREE.Vector3(0, 28, 8)); assert.equal(drawn(), all);
});
