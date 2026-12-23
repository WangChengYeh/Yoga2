// 「去南站」, 「我要下車」: what is said to her about the taxi, in the town too. The ride itself is in tests/taxi-ride.test.js (issue 1606: each file under the 5 s limit).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { STOPS } from '../src/coach/roam/taxi-stops.js';
import { parseMovement, parseToolLines } from '../src/coach/talk/coach-tools.js';

test('issue 1882: a stop said by its name, and 「我要下車」, without the AI: the same steps as the AI writes', async () => {
  const { parseLevelPhrase, levelCalled, TAXI_STOPS, checkTool, describeTool, COACH_TOOLS } = await import('../src/coach/talk/coach-tools.js'), { LEVELS } = await import('../src/levels/index.js'), levels = LEVELS.map((l, i) => ({ number: i + 1, name: l.name }));
  assert.deepEqual(TAXI_STOPS, Object.fromEntries(Object.values(STOPS).map(s => [s.id, s.name])), 'as the signs say'); assert.deepEqual(COACH_TOOLS.find(t => t.name === 'take_taxi').inputSchema.properties.to.enum.toSorted(), Object.keys(STOPS).toSorted());
  const one = said => { assert.equal(parseLevelPhrase(said, levels), null, `${said} is no level`); const s = parseMovement(said); assert.equal(s?.length, 1, said); return s[0]; };
  for (const [said, to] of [['去山頂站', 'hill'], ['坐到南站', 'east'], ['我要去北站', 'west'], ['坐計程車去南站。', 'east'], ['在北站下車', 'west'], ['教練，帶我去山顶站吧', 'hill'], ['南站', 'east']]) assert.deepEqual(one(said), { name: 'take_taxi', arguments: { to } }, said);
  for (const said of ['我要下車', '下車', '下一站下車', '到了，下車吧', '在這裡下車']) assert.equal(one(said).name, 'leave_taxi', said);
  for (const said of ['不要去南站', '不要下車', '南站在哪裡']) assert.equal(parseMovement(said), null, said); assert.ok(levelCalled('山頂', levels), '「去山頂」 is still the tower');
  assert.deepEqual(parseToolLines('take_taxi hill; leave_taxi'), [{ name: 'take_taxi', arguments: { to: 'hill' } }, { name: 'leave_taxi', arguments: {} }]); assert.deepEqual(parseToolLines('take_taxi 三站')[0].arguments, {}); assert.equal(checkTool('take_taxi', { to: 'moon' }), null); assert.equal(describeTool(one('去山頂站')), '坐計程車去山頂站');
});

test('issue 1882: said in the town: a taxi to that stop; in it, out there; 「我要下車」 at the next stop, at once where it stands; not in one, she says so', async () => {
  const { setupPlayMode } = await import('../src/coach/roam/play-mode.js'); let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } }, controls = { target: new THREE.Vector3(), update() {}, addEventListener() {}, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI }, camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4);
    const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls, say() {} }), run = until => { for (let i = 0; i < 9000 && !until(); i++) { now += 33; play.update(.033); } assert.ok(until()); }, say = text => play.run(parseMovement(text), { said: text }), at = () => play.api.ride, near = id => Math.hypot(play.state.x - STOPS[id].x, play.state.z - STOPS[id].z) < 1.5;
    play.setMode(true); play.place(STOPS.east.x - 4, STOPS.east.z);
    assert.match(say('我要下車'), /沒有在坐計程車/); assert.match(say('去山頂站'), /到南站坐計程車，去山頂站/); assert.match(say('我要下車'), /不坐了/); assert.equal(at(), null); run(() => !play.state.busy);
    say('去山頂站'); run(() => at()?.phase === 'ride'); assert.match(say('坐到北站'), /北站下車/); assert.equal(at().off, 'west', 'in it: another stop'); run(() => !at()); run(() => near('west'));
    assert.match(say('去北站'), /走去北站/); assert.equal(at(), null, 'the stop beside her: on foot'); run(() => !play.state.busy);
    say('坐計程車'); run(() => at()?.phase === 'ride'); const next = at().to; assert.match(say('我要下車'), new RegExp(`${STOPS[next].name}下車`)); assert.equal(at().off, next); run(() => !at()); run(() => near(next));
    say('坐計程車'); run(() => at()?.phase === 'halt'); say('我要下車'); assert.equal(at().phase, 'out', 'it stands there: out at once');
  } finally { globalThis.performance = real; }
});

// While she gets in, the ride's next stop is already the one after: 「我要下車」 took her there.
test('issue 1882: 「我要下車」 while she gets in: out where the taxi stands; still at its door: back to the kerb, not a ride', async () => {
  const { setupPlayMode } = await import('../src/coach/roam/play-mode.js'), { checkTool } = await import('../src/coach/talk/coach-tools.js');
  let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } }, camera = new THREE.PerspectiveCamera(), controls = { target: new THREE.Vector3(), update() {}, addEventListener() {} }; camera.position.set(0, 1.4, 4);
    const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls }), at = () => play.api.ride, run = until => { for (let i = 0; i < 9000 && !until(); i++) { now += 33; play.update(.033); } assert.ok(until()); };
    play.setMode(true);
    for (const id of ['east', 'west', 'hill']) for (const phase of ['door', 'in']) {
      const stop = STOPS[id]; play.place(stop.x, stop.z); play.run([checkTool('take_taxi')]); run(() => at()?.phase === phase); assert.equal(at().from, id); assert.notEqual(at().to, id);
      const text = play.run([checkTool('leave_taxi')]); assert.match(text, phase === 'door' ? /不坐了/ : new RegExp(`${stop.name}下車`)); const t0 = now; run(() => !at() && !play.state.busy);
      assert.ok(now - t0 < 8000, `${id}, ${phase}: ${(now - t0) / 1000} s`); assert.ok(Math.hypot(play.state.x - stop.x, play.state.z - stop.z) < .1, `${id}, ${phase}`);
    }
  } finally { globalThis.performance = real; }
});
