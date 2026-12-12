import test from 'node:test'; import assert from 'node:assert/strict';
import { mediaActions, mediaWishStore } from '../src/media-wish.js';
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
test('issue 219: refused permission turns the wish off; a show holding the microphone keeps it closed', () => {
  assert.deepEqual(mediaActions({ wish: true, camera: { denied: true }, mic: { open: true } }), ['wish-off', 'mic-stop']);
  assert.deepEqual(mediaActions({ wish: true, holdMic: true, camera: { open: true }, mic: {} }), []);
  assert.deepEqual(mediaActions({ wish: true, camera: { unsupported: true }, mic: { unsupported: true } }), []);
});
test('issue 219: the wish is saved', () => {
  const data = new Map(), storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  const a = mediaWishStore(() => storage); assert.equal(a.value, true); a.set(false);
  assert.equal(mediaWishStore(() => storage).value, false);
  assert.equal(mediaWishStore(() => { throw Error('no'); }).value, true);
});
