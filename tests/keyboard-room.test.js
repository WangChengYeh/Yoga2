import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keyboardCover, setupKeyboardRoom } from '../src/devices/display/keyboard-room.js';

// Issue 566 「螢幕跟menu 同時在動」: the keyboard squeezed the whole page (report 428 × 458 on a 428 × 926 phone).
test('issue 566: how much the keyboard covers', () => {
  assert.equal(keyboardCover(852, { height: 852, offsetTop: 0 }), 0);
  assert.equal(keyboardCover(852, { height: 472, offsetTop: 0 }), 380);
  assert.equal(keyboardCover(852, { height: 800, offsetTop: 0 }), 0, 'a toolbar is not a keyboard');
  assert.equal(keyboardCover(852, null), 0);
  assert.equal(keyboardCover(852, { height: 426, offsetTop: 100, scale: 2 }), 0, 'issue 2150: the page zoomed is no keyboard'); assert.equal(keyboardCover(852, { height: 236, offsetTop: 100, scale: 2 }), 380);
});

test('issue 566: the menu ends above the keyboard and the field being typed in is brought into view', () => {
  const listeners = {}, style = {}, events = []; let scrolled = 0, pageTop = null;
  const field = { tagName: 'INPUT', scrollIntoView: () => { scrolled++; } };
  const viewport = { height: 852, offsetTop: 0, addEventListener: (t, f) => { listeners[t] = f; }, removeEventListener() {} };
  const document = { activeElement: field, documentElement: { style: { setProperty: (k, v) => { style[k] = v; } }, toggleAttribute: (k, v) => { style[k] = v; }, scrollTop: 0 }, addEventListener() {}, removeEventListener() {} };
  const window = { innerHeight: 852, visualViewport: viewport, scrollY: 40, scrollTo: (x, y) => { pageTop = y; }, requestAnimationFrame: f => f(), setTimeout: f => f() };
  setupKeyboardRoom({ window, document, onChange: c => events.push(c) });
  assert.equal(style['--keyboard'], '0px'); assert.equal(scrolled, 0);
  viewport.height = 472; listeners.resize();
  assert.equal(style['--keyboard'], '380px'); assert.equal(scrolled, 1); assert.equal(pageTop, 0, 'the page is not pushed up'); assert.equal(style['data-keyboard'], true, 'issue 2150: known by the keyboard, for a press takes the focus away');
  viewport.height = 852; listeners.resize();
  assert.equal(style['--keyboard'], '0px'); assert.deepEqual(events, [0, 380, 0]); assert.equal(style['data-keyboard'], false);
});

test('issue 566: the menu\'s height leaves room for the keyboard; the iPhone app does not shrink the page', () => {
  assert.match(readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), /\.practice-settings-content\{[^}]*max-height:calc\(100dvh - 130px - var\(--keyboard,0px\)\)/);
  assert.match(readFileSync(new URL('../ios/Yoga2/Yoga2App.swift', import.meta.url), 'utf8'), /\.ignoresSafeArea\(\.keyboard\)/);
});
test('issue 2150: the box to type a wish in, in a room, stands on the keyboard', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /html\[data-keyboard\] \.show-choices:has\(\.choice-write\)\{margin-bottom:max\(0px,calc\(var\(--keyboard,0px\)/);
});
