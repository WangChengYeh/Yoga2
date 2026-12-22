// After Luna's new colours (0.19.122: lavender top, charcoal shorts, dark brown hair) the second person in a show still read
// her clothes by the old ones (coral, yellow): the top counted as white, the shorts as top. Found by the pose sheet (#1648).
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintTexel } from '../src/show-kit/twin.js';

const rgb = (hex, k = 1) => [((hex >> 16) & 255) / 255 * k, ((hex >> 8) & 255) / 255 * k, (hex & 255) / 255 * k];
const TOP = [1, 0, 0], LEGS = [0, 1, 0], HEAD = [0, 0, 1];
test('the second person: Luna\'s lavender top, charcoal shorts and brown hair are each recoloured; skin is not', () => {
  for (const k of [.8, 1]) assert.ok(paintTexel(...rgb(0xc7b6e8, k), TOP).top > .9, `lavender top ×${k}`);
  // the slimmer body's top (2026-12-23): #ac95df, shaded down to 0.65 of it; its white piping stays white
  for (const k of [.65, .8, 1]) assert.ok(paintTexel(...rgb(0xac95df, k), TOP).top > .9, `purple top #ac95df ×${k}`);
  assert.ok(paintTexel(.97, .96, .98, TOP).top < .1, 'the white piping stays white');
  for (const k of [.8, 1, 1.2]) {
    assert.ok(paintTexel(...rgb(0x3a3a48, k), LEGS).legs > .9, `charcoal shorts ×${k}`);
    const band = paintTexel(...rgb(0x3a3a48, k), TOP); assert.ok(band.legs > .9 && band.top < .1, `the waistband on the spine is the shorts ×${k}`);
  }
  for (const k of [.4, .8, 1]) assert.ok(paintTexel(...rgb(0x3b2a22, k), HEAD).hair > .5, `brown hair ×${k}`);
  for (const skin of [0xe8b896, 0xd9a27e, 0xf1c9ad]) { const s = paintTexel(...rgb(skin), TOP); assert.ok(s.top < .05 && s.legs < .05, `skin ${skin.toString(16)} stays`); assert.ok(paintTexel(...rgb(skin), HEAD).hair < .1, `face ${skin.toString(16)} is not hair`); }
});
