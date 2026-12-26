import test from 'node:test'; import assert from 'node:assert/strict';
import { deviceLook, mediaActions, mediaWishStore } from '../src/devices/platform/media-wish.js';
test('issue 219: the wish on opens what is closed; off closes what is open', () => {
  assert.deepEqual(mediaActions({ wish: true, camera: {}, mic: {} }), ['camera-start', 'mic-start']);
  assert.deepEqual(mediaActions({ wish: true, camera: { open: true }, mic: { busy: true } }), []);
  assert.deepEqual(mediaActions({ wish: false, camera: { open: true }, mic: { open: true } }), ['camera-stop', 'mic-stop']);
  assert.deepEqual(mediaActions({ wish: false, camera: {}, mic: {} }), []);
});
test('issue 219: back from the background the wish reopens them; hidden it waits', () => {
  assert.deepEqual(mediaActions({ wish: true, visible: false, camera: {}, mic: {} }), []);
  assert.deepEqual(mediaActions({ wish: true, visible: true, camera: {}, mic: {} }), ['camera-start', 'mic-start']);
});
test('wish, system, need are three things: a refusal does not turn the wish off, and is asked again only on retry (2026-12-15)', () => {
  assert.deepEqual(mediaActions({ wish: true, camera: { denied: true }, mic: { open: true } }), [], 'refused: nothing is closed, nothing asked again by itself');
  assert.deepEqual(mediaActions({ wish: true, retry: true, camera: { denied: true }, mic: { denied: true } }), ['camera-start', 'mic-start'], 'back in the app or a tap: ask again');
  assert.deepEqual(mediaActions({ wish: true, need: { camera: false }, camera: { open: true }, mic: { open: true } }), ['camera-stop'], 'the program has no use for the camera now: closed, the wish untouched');
  assert.deepEqual(mediaActions({ wish: true, need: { mic: false }, camera: { open: true }, mic: { open: true } }), ['mic-stop']);
  assert.deepEqual(mediaActions({ wish: true, need: { camera: false, mic: false }, camera: {}, mic: {} }), [], 'not needed: not opened');
  assert.deepEqual(mediaActions({ wish: true, holdMic: true, camera: { open: true }, mic: {} }), []);
  assert.deepEqual(mediaActions({ wish: true, camera: { unsupported: true }, mic: { unsupported: true } }), []);
});
test('issue 219: the wish is saved', () => {
  const data = new Map(), storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  const a = mediaWishStore(() => storage); assert.equal(a.value, true); a.set(false);
  assert.equal(mediaWishStore(() => storage).value, false);
  assert.equal(mediaWishStore(() => { throw Error('no'); }).value, true);
});
test('what a device button shows: the person\'s wish, and a mark when the system has not given it (2026-12-15)', async () => {
  const { deviceLook } = await import('../src/devices/platform/media-wish.js');
  assert.equal(deviceLook({ wish: false, open: true }), 'off');
  assert.equal(deviceLook({ wish: true, open: true }), 'on');
  assert.equal(deviceLook({ wish: true, open: false, refused: true }), 'off', 'refused: crossed out, it is shut');
  assert.equal(deviceLook({ wish: true, open: false, denied: true }), 'blocked', 'the sound that needs a tap');
  assert.equal(deviceLook({ wish: true, open: false }), 'on', 'opening, or closed by the program for a while: the person sees their wish');
  assert.equal(deviceLook({ wish: true, unsupported: true }), 'blocked');
});
