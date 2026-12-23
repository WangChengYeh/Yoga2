// The second tap of a double tap (devices/touch/second-tap.js): real listeners on a small page; a tap is a pointerdown, a pointerup
// and a click where the finger is, each heard by what lies there then.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dropSecondTaps } from '../src/devices/touch/second-tap.js';

function page() {
  const on = { pointerdown: [], touchstart: [], pointerup: [], touchend: [], click: [] }, shown = [], pressed = [], touched = []; let now = 0;
  const document = { addEventListener: (type, f, capture) => { assert.equal(capture, true, 'before the button hears of it'); on[type].push(f); }, removeEventListener: (type, f) => { on[type] = on[type].filter(g => g !== f); } };
  const at = (x, y) => shown.find(b => x >= b.x && x <= b.x + 60 && y >= b.y && y <= b.y + 44);
  const button = (text, x, y, does = () => {}) => ({ tagName: 'BUTTON', textContent: text, x, y, does, get isConnected() { return shown.includes(this); }, closest(s) { return s.includes('button') ? this : null; }, matches(s) { return this.tagName === 'BUTTON' && s.includes('button'); }, checkVisibility: () => true, getBoundingClientRect() { return { left: this.x, right: this.x + 60, top: this.y, bottom: this.y + 44 }; } });
  const tap = (x, y) => { for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click']) { const target = at(x, y); if (!target) continue; let stopped = false; const e = { type, target, clientX: x, clientY: y, timeStamp: now, cancelable: true, preventDefault() {}, stopPropagation() { stopped = true; } }; for (const f of on[type]) f(e); if (type === 'touchend' && !stopped) touched.push(target.textContent); if (type === 'click' && !stopped) { pressed.push(target.textContent); target.does(); } } };
  const off = dropSecondTaps(document);
  const key = () => { const b = shown[0]; let stopped = false; const e = { type: 'click', target: b, clientX: 0, clientY: 0, timeStamp: now, cancelable: true, preventDefault() {}, stopPropagation() { stopped = true; } }; for (const f of on.click) f(e); if (!stopped) pressed.push(`${b.textContent} (keyboard)`); };
  return { shown, pressed, touched, button, tap, key, off, pass: ms => { now += ms; } };
}

test('issue 1876: 「跳過」 tapped twice: the lesson\'s 暫停 that came under the finger is not pressed; a press of its own a moment later is', () => {
  const p = page(), stop = p.button('暫停', 100, 700), skip = p.button('跳過', 100, 700, () => p.shown.splice(0, 9, stop)); p.shown.push(skip);
  p.tap(130, 720); p.pass(250); p.tap(136, 726); p.pass(250); p.tap(130, 720); assert.deepEqual(p.pressed, ['跳過'], 'nor by a third');
  p.key(); assert.deepEqual(p.pressed, ['跳過', '暫停 (keyboard)']); p.pass(500); p.tap(130, 720); assert.equal(p.pressed.at(-1), '暫停');
});

test('issue 1876: one button with other words after the first tap (離開瑜伽館 → 進入瑜伽館, 暫停 → 繼續) is pressed once; the same words, or another place, as often as tapped', () => {
  const p = page(), way = p.button('離開瑜伽館', 300, 20, () => { way.textContent = way.textContent === '離開瑜伽館' ? '進入瑜伽館' : '離開瑜伽館'; }), quick = p.button('快一點', 20, 700, () => { p.shown[1] = p.button('快一點', 20, 700); }), next = p.button('去上課', 100, 700);
  p.shown.push(way, quick, next);
  p.tap(320, 30); p.pass(150); p.tap(320, 30); assert.deepEqual(p.pressed, ['離開瑜伽館']); p.pass(450); p.tap(320, 30); assert.deepEqual(p.pressed, ['離開瑜伽館', '進入瑜伽館']);
  p.pressed.length = 0; p.pass(900); p.tap(75, 720); p.pass(150); p.tap(75, 720); p.pass(150); p.tap(102, 720); assert.deepEqual(p.pressed, ['快一點', '快一點', '去上課'], 'drawn anew it is still that button; the one beside it was there all along');
});

test('issue 1876: a button that left makes the 3D behind it no target either; the page has it on', () => {
  const p = page(), begin = p.button('' /* a photo, an icon */, 100, 700, () => p.shown.splice(0, 1)), picture = { ...p.button('', 0, 0), tagName: 'CANVAS', closest: () => null, getBoundingClientRect: () => ({ left: 0, right: 390, top: 0, bottom: 844 }), get x() { return 100; }, get y() { return 700; } };
  p.shown.push(begin, picture); p.tap(120, 710); p.pass(200); p.tap(120, 710); assert.equal(p.pressed.length, 1);
  p.off(); p.pass(50); p.tap(120, 710); assert.equal(p.pressed.length, 2);
  assert.match(readFileSync('src/app.js', 'utf8'), /^dropSecondTaps\(document\);$/m);
});

test('issue 1912: the first tap on the 3D picture brought a button under the finger: the second does not press it, nor its touchend', () => {
  const p = page(), start = p.button('點一下開始', 100, 700), picture = { ...p.button('', 100, 700, () => p.shown.unshift(start)), tagName: 'CANVAS', closest: () => null, matches: () => false, getBoundingClientRect: () => ({ left: 0, right: 390, top: 0, bottom: 844 }) };
  p.shown.push(picture); p.tap(120, 710); p.pass(200); p.tap(124, 712);
  assert.deepEqual(p.pressed, [''], 'only the picture was pressed'); assert.deepEqual(p.touched, [''], 'the touchend the show waits for is the picture\'s only');
  p.pass(600); p.tap(120, 710); assert.equal(p.pressed.at(-1), '點一下開始', 'a tap of its own later presses it');
});
