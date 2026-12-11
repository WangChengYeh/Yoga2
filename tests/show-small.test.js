import test from 'node:test';
import assert from 'node:assert/strict';
import { small, smallUrl, isPhone } from '../src/show-kit/small.js';

test('on a phone the pool pictures come from their phone-size copies; nothing else changes', () => {
  small.on = false;
  assert.equal(smallUrl('./shows/pool/tex/a_diff.jpg'), './shows/pool/tex/a_diff.jpg');
  small.on = true;
  assert.equal(smallUrl('./shows/pool/tex/a_diff.jpg'), './shows/pool/tex/a_diff.s.jpg');
  assert.equal(smallUrl('https://x/public/shows/pool/model/m/textures/m_nor_1k.jpg'), 'https://x/public/shows/pool/model/m/textures/m_nor_1k.s.jpg');
  assert.equal(smallUrl('./shows/pool/tex/a_diff.s.jpg'), './shows/pool/tex/a_diff.s.jpg');
  assert.equal(smallUrl('./shows/pool/model/m/m.bin'), './shows/pool/model/m/m.bin');
  assert.equal(smallUrl('./shows/house/audio.m4a'), './shows/house/audio.m4a');
  assert.equal(smallUrl('./img/logo.jpg'), './img/logo.jpg');
  small.on = false;
});

test('a phone is a touch screen with a short side under 600 px', () => {
  const win = (coarse, w, h) => ({ matchMedia: () => ({ matches: coarse }), screen: { width: w, height: h } });
  assert.equal(isPhone(win(true, 428, 926)), true);
  assert.equal(isPhone(win(true, 820, 1180)), false);
  assert.equal(isPhone(win(false, 390, 844)), false);
  assert.equal(isPhone({}), false);
});
