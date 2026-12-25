// issue 1598: the page could not be zoomed (maximum-scale=1) and every font was in px, deaf to the reader's text size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1598: fonts in rem from a root that follows the reader; the page can be zoomed; the iPhone app follows Dynamic Type', () => {
  const css = read('src/style.css');
  assert.doesNotMatch(css, /font(-size)?:\s*[0-9.]+px/, 'no font size in px');
  assert.match(css, /:root\{[^}]*font-size:100%/, 'the root is the browser\'s own size');
  assert.doesNotMatch(read('src/index.html'), /maximum-scale/);
  const swift = read('ios/Yoga2/PracticeView.swift');
  assert.match(swift, /UIFontMetrics\(forTextStyle: \.body\)\.scaledValue\(for: 16\)/);
  assert.match(swift, /UIContentSizeCategory\.didChangeNotification[\s\S]{0,200}TextSize\.script/, 'a change in Settings applies at once');
  assert.match(css, /--bar-line:max\(72px,4\.5rem\)/, 'the hint row grows with the text (the message in two lines and the second line)');
  assert.match(read('src/devices/display/scene.js'), /touchAction = 'none'/, 'a pinch on the 3D stage stays the stage\'s');
});
// Round 69: on a phone on its side the course bar grew with the text over the end of the cue (at 24 px 30 px of it, at 32 px 145).
test('issue 1598: in large text on a phone on its side the course bar leaves the words their place: it ends where the box of the words does', () => {
  const css = read('src/style.css'), words = css.match(/practice-fullscreen \.stage-hint\{width:min\((\d+)px,calc\(100% - (\d+)px\)\)\}/).slice(1).map(Number);
  const bar = css.match(/@media\(orientation:landscape\)\{body\.practice-fullscreen \.studio:has\(\.stage-hint:not\(\[hidden\]\)\) \.stage-playback\{max-width:calc\(100% - min\((\d+)px,100% - (\d+)px\) - (\d+)px - (\d+)px - max\((\d+)px,/)?.slice(1).map(Number);
  assert.ok(bar, 'the bar has a widest'); assert.deepEqual(bar.slice(0, 2), words); const left = Number(css.match(/\n\.stage-hint\{position:absolute;z-index:5;left:(\d+)px/)[1]);
  for (const wide of [667, 740, 844, 932, 1280]) { const end = left + Math.min(words[0], wide - words[1]), widest = wide - Math.min(bar[0], wide - bar[1]) - bar[2] - bar[3] - bar[4]; assert.ok(wide - bar[4] - widest >= end, `${wide}`); assert.ok(widest >= 300, 'its usual size fits'); }
});
