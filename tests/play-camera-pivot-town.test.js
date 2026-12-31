// The town's camera among houses, slopes and taps (issues 1155, 1302, 1306, 1309, 1311, 1331). Part 2 of 2 (#1606).
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, EYE_Y, FLOOR, townFit, gateSpots, GATES_PER_MAP, town, tool, clearance, walk } from './helpers/play-town.js';


test('issue 1155 「統一成一套規則」: in the town a house stops the camera as a venue\'s wall does, the lens widens and she stays in the picture; the whole town is still there from above', () => {
  // Out of a door (issue 1285: the mat is in the middle of the town, between two houses' gable ends, the camera before her is open): at a door, her face to it, the house behind the camera.
  const door = gateSpots(GATES_PER_MAP)[0]; const t = town(); t.play.place(door.x, door.z, door.heading + Math.PI); t.play.aim('close', { now: true }); t.run(5); t.fingers({ zoom: 1.1 }, 80); t.run(5);
  assert.ok(t.away() < 40 && t.camera.zoom < 1, `a house behind her: ${t.away()} ${t.camera.zoom}`);
  const her = t.eyes().project(t.camera); assert.ok(Math.abs(her.x) < 1 && Math.abs(her.y) < 1, 'she is in the picture');
  t.play.aim('street', { now: true }); t.run(5); t.fingers({ zoom: 1.1 }, 80); t.run(5); assert.ok(Math.abs(t.away() - townFit(t.play.town, t.camera, t.controls.target)) < 1e-6 && t.camera.zoom === 1, 'over the roofs: the whole town, filling the screen (「Zoom out 看不到全景圖」「I expect my phone will full screen the map」)');
});
test('issue 1155: down to the ground under the camera, over the slope as on the street', async () => {
  const { groundOut } = await import('../src/coach/roam/mountains.js'), { groundAt } = await import('../src/coach/roam/hill.js');
  const t = town(); t.stage.walls = null; t.play.aim('street', { now: true }); t.run(5); t.fingers({ upDeg: -120 }); t.run(5);
  const under = p => Math.max(groundAt(p.x, p.z), groundOut(p.x, p.z));
  assert.ok(t.camera.position.y >= under(t.camera.position) + .1, `over the ground (${t.camera.position.y})`);
  t.fingers({ zoom: 1.1 }, 60); t.fingers({ upDeg: -120 }); t.run(5); const p = t.camera.position, least = clearance(t);
  assert.ok(p.y >= under(p) + .1 && least > -.05 && least < FLOOR + .3, `far out, as low as the ground between lets it: ${least.toFixed(2)} m over it at the least`);
});

test('issues 1302, 1306, 1311 (「出building 時，看所有building，16+16放進一個螢幕，還看得清楚」): out of a building, from either side of a street, the camera looks north from high over the town, the 32 houses in the middle of the screen under the buttons, as near as that lets it; the person\'s change none; a walk is the street view again', async () => {
  const { EXIT } = await import('../src/devices/stage-camera/map-view.js'), { gateSpots, GATES_PER_MAP, BLOCKS, footprint } = await import('../src/coach/roam/level-layout.js');
  const lots = BLOCKS.flatMap(b => gateSpots(GATES_PER_MAP, [], b)).map(footprint); assert.equal(lots.length, 32);
  for (const [x, z, facing] of [[27, 6.2, Math.PI / 2], [-9, -12.4, -Math.PI / 2], [9, 12.4, -Math.PI / 2]]) {
    const t = town(); t.stage.walls = null; t.camera.aspect = 428 / 926; t.camera.updateProjectionMatrix(); t.stage.scene('town|enter:level-2'); t.stage.scene('town|map:');
    t.play.place(x, z, facing); t.play.aim('town', { now: true, facing }); t.run(3); t.camera.updateMatrixWorld(true);
    const look = new THREE.Vector3(); t.camera.getWorldDirection(look); assert.ok(look.x < -.2 && Math.abs(look.z) < 1e-6, `looks north (-x): ${look.toArray().map(v => v.toFixed(2))}`); assert.ok(t.down() > 60, 'from above');
    const qs = lots.flatMap(f => [[f.x0, f.z0], [f.x1, f.z1], [f.x0, f.z1], [f.x1, f.z0]]).map(([a, b]) => new THREE.Vector3(a, 0, b).project(t.camera));
    for (const q of qs) assert.ok(Math.abs(q.x) <= EXIT.side + 1e-3 && q.y <= EXIT.top + 1e-3 && q.y >= EXIT.bottom - 1e-3, `a house on the screen: ${q.x.toFixed(2)} ${q.y.toFixed(2)}`);
    const tall = Math.max(...qs.map(q => q.y)) - Math.min(...qs.map(q => q.y)), wide = Math.max(...qs.map(q => q.x)) - Math.min(...qs.map(q => q.x));
    assert.ok(tall > 1.5 || wide > 1.7, `they fill the screen: ${tall.toFixed(2)} × ${wide.toFixed(2)}`);
    assert.ok(new THREE.Vector3(0, 0, -1).project(t.camera).x > new THREE.Vector3(0, 0, 1).project(t.camera).x, 'the sea (east, -z) on the right');
    assert.deepEqual(t.play.state.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 });
    t.play.run([walk('right')]); t.run(200); assert.equal(t.play.state.shot, 'street'); assert.ok(t.away() < 40, 'walking: near her again');
  }
});

test('issue 1309 (「任何紅磚道都可以點，就是走過去停在那」): a tap on a street or the mat\'s square, and she walks there along the streets and stands; on a lawn, nothing', async () => {
  const { onWay, TOWN, BACK } = await import('../src/coach/roam/level-layout.js');
  const t = town(); t.run(5);
  const tapAt = (x, z) => { t.camera.position.set(0, 70, 8); t.camera.lookAt(0, 0, 0); t.camera.updateMatrixWorld(true); const q = new THREE.Vector3(x, 0, z).project(t.camera); return t.play.tapStreet(q.x, q.y); };
  for (const [x, z] of [[20, 0], [TOWN.left + TOWN.avenues[0], -10], [TOWN.avenues[0], 12]]) { // the streets as laid out (issue 1311 moved them)
    assert.ok(onWay(x, z)); assert.equal(tapAt(x, z), true, `${x},${z}`); t.run(900);
    assert.ok(Math.hypot(t.play.state.x - x, t.play.state.z - z) < .3, `she stands there: ${t.play.state.x.toFixed(2)},${t.play.state.z.toFixed(2)}`);
  }
  assert.ok(!onWay(BACK, 9)); assert.equal(tapAt(BACK, 9), false, 'a lawn between the houses');
});

test('issue 1331 (「鏡頭在山坡上，控制不好」): on the hill road, every way round her and tilted as the person had it, nothing of the slope stands between the camera and her eyes', async () => {
  // The bundle: riding the taxi at (49.66, 20.23), the shot from behind at 12.7 m, the person's −12° / −34° / 0.83 from the town view.
  // The ground was asked for only under the camera, and a shot already lower than the ground was let be: all grass, her behind the hill.
  const { roundEyes } = await import('../src/devices/stage-camera/round-eyes.js'), { groundAt } = await import('../src/coach/roam/hill.js'), { groundOut, inCity } = await import('../src/coach/roam/mountains.js');
  const ground = (x, z) => (inCity(x, z) ? groundAt(x, z) : Math.max(groundAt(x, z), groundOut(x, z))), RAD = Math.PI / 180;
  const at = [49.66, 20.23], eyes = [at[0], ground(...at) + EYE_Y, at[1]];
  for (let az = 0; az < 360; az += 10) for (const el of [5, 15]) for (const [turnDeg, upDeg, zoom] of [[0, 0, 1], [-12, -34, .83], [40, -15, 1.3]]) {
    const r = 12.7, pos = [eyes[0] + r * Math.cos(el * RAD) * Math.sin(az * RAD), eyes[1] + r * Math.sin(el * RAD), eyes[2] + r * Math.cos(el * RAD) * Math.cos(az * RAD)];
    const out = roundEyes({ pos, target: [...eyes] }, eyes, { turnDeg, upDeg, zoom }, { ground });
    for (let k = 1; k < 40; k++) { const p = out.pos.map((v, i) => v + (eyes[i] - v) * k / 40); assert.ok(p[1] >= ground(p[0], p[2]) - .05, `${az}° ${el}° ${turnDeg}/${upDeg}/${zoom}: ${(k * 2.5).toFixed(0)}% of the way the slope is ${(ground(p[0], p[2]) - p[1]).toFixed(2)} m over the line`); }
  }
});

test('issue 227: a dance at a door, a house across the street: the camera stands where all of her is seen, and she dances to it', () => {
  for (const door of gateSpots(GATES_PER_MAP).slice(0, 4)) for (const facing of [door.heading, door.heading + Math.PI]) {
    const t = town(); t.camera.aspect = 390 / 844; t.camera.updateProjectionMatrix(); t.play.place(door.x, door.z, facing); t.play.aim('street', { now: true }); t.run(5);
    t.play.run([{ name: 'dance', arguments: { style: 'hit', seconds: 10 } }]); t.run(160); assert.equal(t.play.state.doing, 'dance');
    const e = t.eyes(), c = t.camera.position, turn = Math.atan2(c.x - e.x, c.z - e.z) - t.play.state.front; assert.ok(t.camera.zoom > .97, `no wall before it: ${t.camera.zoom}`); assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < .1, `she faces it: ${turn}`);
  }
});
test('issue 2150: out of a building 「近一點」 again and again comes level with her, she in the middle of the picture: it stood on the ground looking up at her', () => {
  const t = town(); t.stage.walls = null; t.play.place(27, 6.2, Math.PI / 2); t.play.aim('town', { now: true, facing: Math.PI / 2 }); t.run(3);
  for (let i = 0; i < 4; i++) { t.play.run([tool('camera', { action: 'closer' })]); t.run(20); t.camera.updateMatrixWorld(true); const her = t.eyes().project(t.camera); assert.ok(t.camera.position.y > 1.4 && Math.abs(her.x) < .2 && Math.abs(her.y) < .5, `${i}: ${t.camera.position.y.toFixed(2)} m high, her eyes at ${her.x.toFixed(2)} ${her.y.toFixed(2)}`); }
});
test('issue 2150: the slope at the foot of the hill is no wall on the way of the camera behind the taxi: here one and there none, it jerked', async () => {
  const { groundAt } = await import('../src/coach/roam/hill.js'), t = town(); t.play.aim('street', { now: true }); t.run(2); const far = [];
  for (const x of [41.5, 42.5]) for (let z = 14; z > 6; z -= .2) far.push(t.stage.walls([x, groundAt(x, z) + 1.5, z], [x + 3, groundAt(x, z) + 6, z + 9.5]));
  assert.ok(Math.min(...far) > 10.8, far.map(v => v.toFixed(1)).join(' '));
});
test('issue 2150: 「遠一點」 from high over the town is farther still: it came down to her, 2 m before her; as far as the town is drawn for an AI too', () => {
  const t = town(); t.stage.walls = null; t.camera.aspect = 428 / 926; t.camera.updateProjectionMatrix(); t.play.place(27, 6.2, Math.PI / 2); t.play.aim('town', { now: true, facing: Math.PI / 2 }); t.run(3);
  const far = t.away(); assert.ok(far > 60, `${far}`); t.play.run([tool('camera', { action: 'farther' })]); t.run(20); assert.ok(t.away() > far + 1, `${far} then ${t.away()}`);
  t.stage.subject = () => ({ eyes: t.eyes(), heading: 0 }); assert.equal(t.stage.hold({ distance: 90 }, { still: true }), true); t.run(20); assert.ok(Math.abs(t.away() - 90) < 1, `asked for 90 m: ${t.away()}`);
});
test('issue 3005 「相機focus 完全偏掉」: out of a building, pinched in from high over the town, however far and turned as that person had it, she comes to the middle of the picture and is there once the camera is as near as the street\'s view', () => {
  // The bundle: out of 看房 at (24.6, 6.2), pinched from 118 m to 4.8 m: the picture kept its look past her, in proportion, and she stood off its right edge.
  for (const [x, z, facing] of [[24.6, 6.2, Math.PI / 2], [-9, -12.4, -Math.PI / 2]]) for (const [turnDeg, upDeg] of [[0, 0], [-108, -102], [49, -40]]) {
    const t = town(); t.stage.walls = null; t.camera.aspect = 428 / 879; t.camera.updateProjectionMatrix(); t.play.place(x, z, facing); t.play.aim('town', { now: true, facing }); t.run(3); t.fingers({ turnDeg, upDeg });
    let was = Infinity; for (let i = 0; i < 40; i++) {
      t.fingers({ zoom: .92 }); t.run(1); t.camera.updateMatrixWorld(true); const her = t.eyes().project(t.camera), now = Math.hypot(her.x, her.y), at = `${turnDeg}/${upDeg}, ${t.away().toFixed(1)} m: her eyes at ${her.x.toFixed(2)} ${her.y.toFixed(2)}`;
      assert.ok(now <= was + 1e-3, `never farther off: ${at}`); if (t.away() < 75) assert.ok(Math.abs(her.x) < 1 && Math.abs(her.y) < 1, `in the picture: ${at}`); if (t.away() < 30) assert.ok(now < .02, `in its middle: ${at}`); was = now;
    }
    assert.ok(t.away() < 6, `${t.away()}`);
  }
});
