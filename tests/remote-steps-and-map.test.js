// issue 2477 (ChengYeh, 2026-12-26): an AI works the app without a trip for each step, reaches what its own list does not have, and knows the whole town: the taxi's stops,
// every door, and which way is quicker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteCommands, REMOTE_TOOLS } from '../src/flow/remote-commands.js';
import { createRemoteHttp } from '../src/flow/remote-http.js';
import { byTaxi, nearestStopTo, placeOf, townMap } from '../src/coach/roam/town-map.js';
import { STOPS } from '../src/coach/roam/taxi-stops.js';
import { HILL_SPOT } from '../src/coach/roam/hill.js';
import { gateSpots, walkLength } from '../src/coach/roam/level-layout.js';
import { SPEED } from '../src/coach/roam/play-motion.js';

function app() { const log = []; return { log, ready: () => true, state: () => ({ place: 'hall' }), cameraOff: () => { log.push('camera off'); return { ok: true, text: '相機關了。' }; }, speaking: () => ({ speaking: false }), courses: () => [], levels: () => null, inLesson: () => false, picture: async () => { log.push('picture'); return { mime: 'image/jpeg', base64: 'AAAA' }; } }; }

test('issue 2477: several steps in one go, in their order, with waits between; each result is told, and the last picture comes with it', async () => {
  const a = app(), waited = [], commands = createRemoteCommands(a, { pause: async ms => { waited.push(ms); a.log.push('wait'); } });
  const r = await commands.call('do_steps', { steps: [{ name: 'camera_off', wait: 2 }, { name: 'screenshot' }, { name: 'get_state', args: {} }] });
  assert.equal(r.ok, true); assert.deepEqual(a.log, ['camera off', 'wait', 'picture']); assert.deepEqual(waited, [2000]); assert.deepEqual(r.data.steps.map(s => [s.name, s.ok]), [['camera_off', true], ['screenshot', true], ['get_state', true]]); assert.equal(r.data.steps[2].data.place, 'hall'); assert.equal(r.image.base64, 'AAAA');
  const http = createRemoteHttp({ commands }), said = JSON.parse((await http.handle({ method: 'POST', path: '/mcp', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'do_steps', arguments: { steps: [{ name: 'screenshot' }] } } }) })).body);
  assert.deepEqual(said.result.content.map(c => c.type), ['text', 'image']);
});

test('issue 2477: a step that cannot be is found before the first is done; one that does not work stops the rest', async () => {
  const a = app(), commands = createRemoteCommands(a, { pause: async () => {} }), go = steps => commands.call('do_steps', { steps });
  for (const last of [{ name: 'nothing_such' }, { name: 'set_microphone' }, { name: 'do_steps', args: { steps: [{ name: 'camera_off' }] } }, { name: 'camera_off', wiat: 1 }, { name: 'camera_off', wait: -1 }, { name: 'camera_off', wait: 16 }, null]) { const r = await go([{ name: 'camera_off' }, last]); assert.equal(r.why, 'arguments', JSON.stringify(last)); assert.match(r.error, /還沒做/); }
  assert.equal((await go([])).why, 'arguments'); assert.equal((await go(Array(11).fill({ name: 'camera_off' }))).why, 'arguments'); assert.deepEqual(a.log, []);
  const r = await go([{ name: 'camera_off' }, { name: 'list_levels' }, { name: 'camera_off' }]); assert.equal(r.data.done, 1); assert.equal(r.data.steps.length, 2); assert.match(r.text, /第 2 步停下來/); assert.deepEqual(a.log, ['camera off']);
});

test('issue 2477: an older list still leads to every command there is now', async () => {
  const commands = createRemoteCommands(app()), all = (await commands.call('list_commands')).data; assert.deepEqual(all.map(t => t.name), REMOTE_TOOLS.map(t => t.name));
  assert.deepEqual((await commands.call('list_commands', { name: 'walk' })).data.args, REMOTE_TOOLS.find(t => t.name === 'walk').inputSchema); assert.match((await commands.call('nothing_such')).error, /list_commands/);
});

test('issue 2477: the town\'s map: three stops and each door by the map\'s own directions; the tower is quicker by taxi from 北站 with a car there, on foot from the mat', () => {
  const me = { x: STOPS.west.x, z: STOPS.west.z }, near = gateSpots(4)[0], cars = [{ busy: false, wayTo: () => 0 }], map = townMap({ me, cars, places: [{ number: 1, name: '瑜伽館', done: true, spot: near }, { number: 10, name: '瞭望鐵塔', spot: HILL_SPOT }] });
  assert.deepEqual(map.taxi.stops.map(s => s.name), ['北站', '南站', '山頂站']); const [north, south] = map.taxi.stops; assert.ok(north.north > south.north, '北站 is the north one'); assert.deepEqual(placeOf({ x: -3, z: -5 }), { east: 5, north: 3 });
  const tower = map.levels[1]; assert.equal(tower.nearest_stop, '山頂站'); assert.equal(tower.fastest, 'taxi'); assert.equal(tower.taxi.to, 'hill'); assert.equal(tower.taxi.from, '北站'); assert.ok(tower.taxi.seconds < tower.walk.seconds);
  assert.equal(tower.walk.seconds, Math.round(walkLength(me, HILL_SPOT) / SPEED.town)); assert.equal(map.coach.nearest_stop, '北站'); assert.equal(nearestStopTo(HILL_SPOT).id, 'hill');
  assert.equal(townMap({ me: near, cars, places: [{ number: 1, name: 'x', spot: near }] }).levels[0].fastest, 'walk'); assert.equal(byTaxi(HILL_SPOT, HILL_SPOT, cars), null, 'the same stop: no ride');
  const far = byTaxi(me, HILL_SPOT, [{ busy: false, wayTo: () => 6000 }]); assert.ok(far.seconds > tower.taxi.seconds + 400, 'a car far off is waited for');
  assert.equal(townMap({ me: { x: 0, z: 0 }, cars, places: [{ number: 10, name: 'x', spot: HILL_SPOT }] }).levels[0].fastest, 'walk');
});

test('issue 2150: a step that loads the page again (another course) ends the row: what comes after it is said to be still undone', async () => {
  const a = app(); a.courses = () => [{ id: 'one', name: '一', current: true, lessons: [] }, { id: 'two', name: '二', lessons: [{ number: 1, name: 'x', seconds: 9 }] }]; a.menu = { close() {} }; a.inHall = () => true; a.lesson = { open: () => a.log.push('opens') };
  const r = await createRemoteCommands(a, { pause: async () => a.log.push('wait') }).call('do_steps', { steps: [{ name: 'start_lesson', args: { course: 'two' }, wait: 5 }, { name: 'camera_off' }] });
  assert.equal(r.ok, true); assert.equal(r.data.done, 1); assert.equal(r.data.of, 2); assert.match(r.text, /第 1 步，頁面重新載入中。後面的還沒做/); assert.deepEqual(a.log, ['opens']);
});
test('issue 2150: Full Class stopped in the middle of a lesson: that lesson goes on, and the AI is told so', async () => {
  let lesson = true; const c = createRemoteCommands({ ready: () => true, levels: () => ({ tourRunning: true }), town: () => null, inLesson: () => lesson, press: () => true, menu: { open() {}, close() {} }, picture: () => null });
  assert.match((await c.call('stop_full_class')).text, /這一堂課還在上/); lesson = false; assert.equal((await c.call('stop_full_class')).text, '停下來了。');
});
test('issue 2536: Full Class is what an AI is told; the names of before still do it, alone and in steps', async () => {
  const { createRemoteCommands } = await import('../src/flow/remote-commands.js'), done = []; let on = false; const flow = { get tourRunning() { return on; } }, c = createRemoteCommands({ ready: () => true, levels: () => flow, town: () => null, press: id => { done.push(id); on = !on; return true; }, menu: { open() {}, close() {} }, picture: () => null });
  const names = c.list().map(t => t.name); assert.ok(names.includes('start_full_class') && names.includes('stop_full_class') && !names.includes('start_yoga')); assert.match(c.list().find(t => t.name === 'start_full_class').description, /^Full Class/);
  for (const n of ['start_full_class', 'stop_yoga', 'start_yoga', 'stop_full_class']) assert.equal((await c.call(n)).ok, true, n); assert.deepEqual(done, Array(4).fill('yoga-start'));
  assert.equal((await c.call('do_steps', { steps: [{ name: 'start_yoga' }] })).ok, true); assert.equal((await c.call('list_commands', { name: 'stop_yoga' })).data.name, 'stop_full_class');
});
