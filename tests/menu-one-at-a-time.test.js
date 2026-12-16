import { test } from 'node:test'; import assert from 'node:assert/strict';
import { setupMenu } from '../src/flow/menu.js';

// Found by the random person (2026-12-17): the menu open and 回地圖 pressed, an empty room that answered nothing.
function page() {
  const on = {}, menu = { open: false, addEventListener(t, f) { this.toggled = f; } }, document = { getElementById: id => (id === 'practice-settings' ? menu : null), addEventListener: (t, f) => (on[t] = f), removeEventListener() {} };
  const held = new Set(), it = setupMenu({ document, pause: { hold: r => held.add(r), release: r => held.delete(r) } });
  const open = () => { menu.open = true; menu.toggled(); }, press = (inside, tagName = 'BUTTON') => { on.pointerdown({ target: { tagName, closest: s => (inside ? s : null) } }); menu.toggled(); };
  return { menu, held, it, open, press, on };
}
test('a press on a button outside the menu closes it, and everything goes on', () => { const p = page(); p.open(); assert.ok(p.held.has('menu')); p.press(false); assert.equal(p.menu.open, false); assert.equal(p.held.size, 0); });
test('a press inside the menu leaves it open', () => { const p = page(); p.open(); p.press(true); assert.equal(p.menu.open, true); });
test('a tap on the 3D closes it and is used up by that: nobody walks into a level by closing the menu', () => {
  const p = page(); p.open(); p.press(false, 'CANVAS'); assert.equal(p.menu.open, true, 'left to the tap, so a drag keeps it open');
  assert.equal(p.it.close(), true); assert.equal(p.menu.open, false); assert.equal(p.it.close(), false, 'the next tap is for the town');
});
test('Escape closes it', () => { const p = page(); p.open(); p.on.keydown({ key: 'Escape' }); assert.equal(p.menu.open, false); });
