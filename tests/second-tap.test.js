// The second tap of a double tap (devices/touch/second-tap.js): real listeners on a small page; a tap is a pointerdown, a pointerup
// and a click where the finger is, each heard by what lies there then.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dropSecondTaps } from '../src/devices/touch/second-tap.js';

function page() {
  const on = { pointerdown: [], pointerup: [], touchend: [], click: [] }, shown = [], pressed = [], heard = []; let now = 0;
  const document = { addEventListener: (type, f, capture) => { assert.equal(capture, true, 'before the button hears of it'); on[type].push(f); }, removeEventListener: (type, f) => { on[type] = on[type].filter(g => g !== f); },
    querySelectorAll: () => shown.filter(b => b.tagName === 'BUTTON'), elementFromPoint: (x, y) => at(x, y) || null };
  let floor = null; const at = (x, y) => shown.find(b => x >= b.x && x <= b.x + 60 && y >= b.y && y <= b.y + 44) || floor;
  const button = (text, x, y, does = () => {}) => ({ tagName: 'BUTTON', textContent: text, x, y, does, get isConnected() { return shown.includes(this); }, closest(s) { return s.includes('button') ? this : null; }, contains(e) { return e === this; }, checkVisibility: () => true, getBoundingClientRect() { return { left: this.x, right: this.x + 60, top: this.y, bottom: this.y + 44 }; } });
  const tap = (x, y) => { for (const type of ['pointerdown', 'pointerup', 'touchend', 'click']) { const target = at(x, y) || shown.find(b => x >= b.x - 8 && x <= b.x + 68 && y >= b.y - 8 && y <= b.y + 52) /* in a gap: the nearest one */; if (!target) continue; let stopped = false; const e = { type, target, clientX: x, clientY: y, timeStamp: now, cancelable: true, preventDefault() {}, stopPropagation() { stopped = true; } }; for (const f of on[type]) f(e); if (type === 'touchend' && !stopped) heard.push(target.textContent); if (type === 'click' && !stopped) { pressed.push(target.textContent); target.does(); } } };
  const off = dropSecondTaps(document);
  const key = () => { const b = shown[0]; let stopped = false; const e = { type: 'click', target: b, clientX: 0, clientY: 0, timeStamp: now, cancelable: true, preventDefault() {}, stopPropagation() { stopped = true; } }; for (const f of on.click) f(e); if (!stopped) pressed.push(`${b.textContent} (keyboard)`); };
  return { anywhere: (what, does = () => {}) => { floor = Object.assign(what, { does }); }, shown, pressed, heard /* the touchends the page heard */, button, tap, key, off, pass: ms => { now += ms; } };
}

test('issue 1876: 「跳過」 tapped twice: the lesson\'s 暫停 that came under the finger is not pressed; a press of its own a moment later is', () => {
  const p = page(), stop = p.button('暫停', 100, 700), skip = p.button('跳過', 100, 700, () => p.shown.splice(0, 9, stop)); p.shown.push(skip);
  p.tap(130, 720); p.pass(250); p.tap(136, 726); p.pass(250); p.tap(130, 720); assert.deepEqual(p.pressed, ['跳過'], 'nor by a third');
  p.key(); assert.deepEqual(p.pressed, ['跳過', '暫停 (keyboard)']); p.pass(500); p.tap(130, 720); assert.equal(p.pressed.at(-1), '暫停');
});

test('issue 2150: the second tap falls in the gap between two buttons that came, and the browser gives it to the nearer one: it is dropped too', () => {
  const p = page(), upper = p.button('換衣服', 100, 640), lower = p.button('換褲子', 100, 692), back = p.button('回上一頁', 100, 666, () => p.shown.splice(0, 9, upper, lower)); p.shown.push(back);
  p.tap(130, 688); p.pass(150); p.tap(130, 688); assert.deepEqual(p.pressed, ['回上一頁']); p.pass(900); p.tap(130, 700); assert.equal(p.pressed.at(-1), '換褲子');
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

// The 3D, or the empty part of a panel: all of the screen, under whatever is shown before it.
const behind = (p, tagName = 'CANVAS') => ({ ...p.button('', 0, 0), tagName, closest: () => null, isConnected: true, getBoundingClientRect: () => ({ left: 0, right: 390, top: 0, bottom: 844 }), get x() { return 0; }, get y() { return 0; } });

test('issue 1876: the first tap on the 3D, or on an empty part of a panel, brings a button under the finger: the second does not press it, nor does a show that hears the finger leave begin', () => {
  for (const tagName of ['CANVAS', 'DIV']) {
    const p = page(), stop = p.button('暫停', 100, 700), under = behind(p, tagName);
    p.anywhere(under, () => { if (!p.shown.includes(stop)) p.shown.push(stop); });
    p.tap(130, 720); p.pass(200); p.tap(132, 722); assert.deepEqual(p.pressed, [''], tagName); assert.deepEqual(p.heard, [''], `${tagName}: the second's touchend is not heard either`);
    p.pass(500); p.tap(130, 720); assert.deepEqual(p.pressed, ['', '暫停'], 'a press of its own');
  }
});

test('issue 1876: as often as tapped: the 3D itself, and a button that lay beside the first tap all along; one that lay under a panel then is let go', () => {
  const p = page(), next = p.button('下一關', 100, 700); p.shown.push(next); p.anywhere(behind(p));
  p.tap(200, 300); p.pass(150); p.tap(204, 302); p.pass(900); p.tap(96, 720); p.pass(150); p.tap(104, 720); assert.deepEqual(p.pressed, ['', '', '', '下一關']); assert.equal(p.heard.length, 4);
  p.pass(900); p.pressed.length = 0; const over = p.button('關閉', 100, 700, () => p.shown.splice(p.shown.indexOf(over), 1)); p.shown.unshift(over);
  p.tap(120, 720); p.pass(150); p.tap(120, 720); assert.deepEqual(p.pressed, ['關閉'], 'what lay under it was not to be pressed then');
});
