import test from 'node:test';
import assert from 'node:assert/strict';
import { gateSpots, GATES_PER_MAP, BLOCKS, doorFront, TOWN } from '../src/coach/roam/level-layout.js';
import { streetShot } from '../src/devices/stage-camera/director.js';

// Issues 1282 (「門出來應該轉90度延著主街，這樣Zoom out 才會整個城市放入手機」) and 1285 (「重新規劃紅磚道，把building 轉90%門開在東西方向」):
// every door opens east or west onto a walkway running north–south; out of it she faces the way the door does, along the town's
// long side, with the town camera behind her.
test('every door opens east or west; out of it she faces that way, the camera behind her (issues 1282, 1285)', () => {
  for (const b of BLOCKS) for (const spot of gateSpots(GATES_PER_MAP, [], b)) {
    assert.ok(Math.abs(Math.abs(spot.heading) - Math.PI / 2) < 1e-9, `${spot.cx},${spot.cz}: the door faces east or west`);
    const at = doorFront(spot), out = [Math.sin(spot.heading), Math.cos(spot.heading)];
    assert.ok((at.x - spot.cx) * out[0] + (at.z - spot.cz) * out[1] > TOWN.building.d / 2, 'she stands out in front of the door, on the walkway');
    const shot = streetShot(spot.heading);
    assert.ok(shot.pos[0] * out[0] + shot.pos[2] * out[1] < 0 && Math.abs(shot.pos[2]) < 1e-9, 'the camera behind her');
  }
});

test('issue 1285 (「不是，四個橫+一個中豎」「瑜伽墊在城市的正中央」): four streets to the sea, two each side of the mat, one street across through it', async () => {
  const { WAYS, onWay, SHORE_Z, footprint } = await import('../src/coach/roam/level-layout.js');
  const toSea = WAYS.filter(w => w.ns), across = WAYS.filter(w => !w.ns);
  assert.equal(toSea.length, 4); assert.equal(toSea.filter(w => w.x < 0).length, 2, 'two on each side of the mat');
  assert.equal(across.length, 1); assert.ok(Math.abs(across[0].z) < 1e-9 && across[0].w > Math.max(...toSea.map(w => Math.abs(w.x))) * 2, 'across the town through the mat');
  assert.ok(onWay(0, 0), 'the mat on it');
  const all = BLOCKS.flatMap(b => gateSpots(GATES_PER_MAP, [], b)).map(footprint);
  assert.ok(Math.abs(Math.max(...all.map(f => f.x1)) + Math.min(...all.map(f => f.x0))) < 1e-6 && Math.abs(Math.max(...all.map(f => f.z1)) + Math.min(...all.map(f => f.z0))) < 1e-6, 'the mat in the middle of the houses');
  assert.ok(Math.min(...all.map(f => f.z0)) - SHORE_Z < 1, 'the last row on the sand, as before');
});

test('issue 1292 (隨機走：從關卡出來 「before is not a function」): where she comes out is no name a function of play-levels.js has for anything else', async () => {
  const src = (await import('node:fs')).readFileSync('src/flow/play-levels.js', 'utf8');
  assert.ok(src.includes('doorFront(door.spot)') && src.includes('doorFront(hall.spot)'));
  assert.doesNotMatch(src, /(?:const|let|var|function)\s+doorFront\b|[(,]\s*doorFront\s*[,)=]/, 'nothing in it is called doorFront but the import');
});

test('issue 1317 (「為什麼從瑜伽館出來就沒有整個鳥瞰城市」): every way out of a building onto the map (a level, the yoga hall) is the same: the whole town', async () => {
  const src = (await import('node:fs')).readFileSync('src/flow/play-levels.js', 'utf8');
  const outs = [...src.matchAll(/playMode\.place\(at\.x, at\.z, facing\);[^\n]*\n\s*mapView\(([^)]*)\)/g)].map(m => m[1]);
  assert.equal(outs.length, 2, 'out of a level, out of the yoga hall'); for (const call of outs) assert.equal(call, 'facing, { wide: true }');
});

test('issue 1300 (「塔也要南北向的入口」): every door faces north or south, the tower\'s too (towards the town), and its door stands on the hill\'s level top', async () => {
  const { HILL_SPOT, HILL, groundAt } = await import('../src/coach/roam/hill.js'), { gateSpots, GATES_PER_MAP } = await import('../src/coach/roam/level-layout.js');
  for (const spot of [...gateSpots(GATES_PER_MAP), HILL_SPOT]) assert.ok(Math.abs(Math.abs(Math.sin(spot.heading)) - 1) < 1e-9, `faces north or south: ${spot.heading}`);
  assert.ok(Math.abs(HILL_SPOT.heading + Math.PI / 2) < 1e-9, 'the tower faces the north (−x), where the town is');
  assert.ok(HILL_SPOT.x < HILL_SPOT.cx && HILL_SPOT.z === HILL_SPOT.cz, 'its door on its north side');
  assert.ok(Math.abs(groundAt(HILL_SPOT.x, HILL_SPOT.z) - HILL.top) < 1e-6, 'on the level top');
});
