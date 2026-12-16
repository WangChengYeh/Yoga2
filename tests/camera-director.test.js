import test from 'node:test';
import assert from 'node:assert/strict';
import { STREET, BODY, CLOSE_FILL, closeShot, shotForSteps, onShot, showDistance, SHOW_MIN_SPAN, SHOW_MAX_SPAN, SHOW_MIN_DISTANCE } from '../src/devices/stage-camera/director.js';

const step = (name, args = {}) => ({ name, arguments: args });

test('each command picks a shot; camera commands are the person\'s (issue 206)', () => {
  assert.equal(shotForSteps([step('walk', { direction: 'north', distance_cm: 100 })]), 'street');
  assert.equal(shotForSteps([step('back_to_mat')]), 'street');
  for (const name of ['dance', 'jump', 'turn', 'face']) assert.equal(shotForSteps([step(name)]), 'close');
  assert.equal(shotForSteps([step('turn'), step('walk')]), 'street');
  assert.equal(shotForSteps([step('camera', { action: 'closer' })]), null);
  assert.equal(shotForSteps([step('camera', { action: 'overview' }), step('dance')]), null);
  assert.equal(shotForSteps([step('stop')]), 'keep');
});

test('the close shot: in front of her, her whole body about 3/4 of the screen', () => {
  const fov = 35, shot = closeShot(0, fov);
  assert.ok(shot.pos[2] > 0 && Math.abs(shot.pos[0]) < 1e-9, 'heading 0 faces +z, the camera in front');
  const shown = 2 * shot.distance * Math.tan((fov * Math.PI) / 360);
  assert.ok(Math.abs(BODY / shown - CLOSE_FILL) < 1e-9);
  assert.ok(shot.distance > 2.5 && shot.distance < 5, `${shot.distance} m`);
  const side = closeShot(Math.PI / 2, fov);
  assert.ok(side.pos[0] > 0 && Math.abs(side.pos[2]) < 1e-9, 'turned a quarter, the camera follows her front');
});

test('the street shot is the map view the person chose, and on-shot allows a little drift', () => {
  assert.deepEqual([...STREET.pos], [0, 28.5, 15]); assert.deepEqual([...STREET.target], [0, 1.5, 0], 'the street view looks at her (issue 305), at her eyes (issue 713)');
  assert.ok(onShot({ pos: [0.1, 28.5, 15], target: [0, 1.5, 0] }, STREET));
  assert.ok(!onShot({ pos: [5, 3.2, 1], target: [0, 1.3, 0] }, STREET), 'a door view left behind is off the shot');
});

test('a show: the camera comes no farther than where she stands half the screen high; close-ups stay', () => {
  const fov = 35, far = BODY / (SHOW_MIN_SPAN * Math.tan((fov * Math.PI) / 360));
  assert.ok(Math.abs(showDistance(12, fov) - far) < 1e-9);
  assert.ok(far > 5 && far < 6, `${far} m`);
  assert.equal(showDistance(far - .5, fov), null, 'close enough already');
  assert.equal(showDistance(1.5, fov), null, 'a close-up on her face is the show\'s own');
  assert.ok(showDistance(30, 90) >= SHOW_MIN_DISTANCE);
  assert.ok(SHOW_MAX_SPAN > SHOW_MIN_SPAN && SHOW_MAX_SPAN < 2);
  assert.equal(showDistance(0, fov), null); assert.equal(showDistance(5, 0), null);
});

test('相機遠近 (issue 222): the shots move with the person\'s zoom', async () => {
  const { zoomShot, EYE_Y } = await import('../src/devices/stage-camera/director.js');
  const fov = 35, one = closeShot(0, fov), far = closeShot(0, fov, 2), near = closeShot(0, fov, .25);
  assert.ok(Math.abs(far.distance - 2 * one.distance) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...far.pos.map((v, i) => v - far.target[i])) - 2 * Math.hypot(...one.pos.map((v, i) => v - one.target[i]))) < 1e-9, '2x: twice as far on the same line');
  assert.ok(Math.abs(near.target[1] - EYE_Y) < 1e-9, '0.25x looks at her eyes');
  assert.ok(near.distance < 1.2, '0.25x comes closer than the town camera\'s usual nearest');
  const same = zoomShot([1, 2, 3], [0, 1, 0], 1, 1.6);
  assert.deepEqual(same, { pos: [1, 2, 3], target: [0, 1, 0] });
  const street = zoomShot(STREET.pos, STREET.target, 4);
  assert.deepEqual(street.target, [...STREET.target], 'farther: the point it looks at stays');
  // A show's limit moves with the zoom, so 2x is not pulled back in every frame.
  const limit = showDistance(100, fov);
  assert.equal(showDistance(2 * limit, fov, 2), null);
  assert.ok(Math.abs(showDistance(100, fov, 2) - 2 * limit) < 1e-9);
  assert.ok(Math.abs(showDistance(100, fov, .5) - limit / 2) < 1e-9);
});
