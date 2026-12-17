import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frontOf } from '../src/devices/display/front.js';

function page() {
  const doc = Object.assign(new EventTarget(), { hidden: false }), win = new EventTarget(), said = [];
  return { doc, win, said, hide(on) { doc.hidden = on; doc.dispatchEvent(new Event('visibilitychange')); }, fire: name => win.dispatchEvent(new Event(name)),
    part: name => Object.fromEntries(['away', 'back', 'gone', 'focus', 'blur'].map(what => [what, () => said.push(`${name} ${what}`)])) };
}
test('issue 907: in front or in the background: each change is told once, to everybody, in order', () => {
  const p = page(), front = frontOf(p.doc, p.win); front.on(p.part('a')); front.on(p.part('b')); assert.equal(frontOf(p.doc), front, 'one for the page');
  p.fire('pageshow'); p.hide(false); assert.deepEqual(p.said, [], 'the page starts: nothing changed');
  p.hide(true); p.hide(true); assert.deepEqual(p.said.splice(0), ['a away', 'b away']); assert.equal(front.away, true);
  p.hide(false); p.fire('pageshow'); p.fire('focus'); assert.deepEqual(p.said.splice(0), ['a back', 'b back', 'a focus', 'b focus']);
});
test('issue 907: the page leaves: away, then gone; kept by the browser and shown again: back', () => {
  for (const order of [['pagehide', 'hide'], ['hide', 'pagehide']]) {
    const p = page(); frontOf(p.doc, p.win).on(p.part('a')); for (const what of order) if (what === 'hide') p.hide(true); else p.fire(what);
    assert.deepEqual(p.said.splice(0), ['a away', 'a gone']); p.doc.hidden = false; p.fire('pageshow'); p.hide(false); assert.deepEqual(p.said, ['a back']);
  }
});
test('issue 907: a part leaves by itself, also while it is told; nobody left: nothing is listened for', () => {
  const p = page(), front = frontOf(p.doc, p.win), off = front.on({ away() { p.said.push('once'); off(); } }), other = front.on(p.part('a'));
  p.hide(true); p.hide(false); assert.deepEqual(p.said.splice(0), ['once', 'a away', 'a back']); other(); p.hide(true); assert.deepEqual(p.said, []);
  front.on(p.part('c')); p.hide(false); assert.deepEqual(p.said, ['c back'], 'one that comes while it is in the background');
  assert.doesNotMatch(readFileSync(new URL('../src/devices/display/front.js', import.meta.url), 'utf8'), /^import /m, 'the net uses it before the app is here');
});
