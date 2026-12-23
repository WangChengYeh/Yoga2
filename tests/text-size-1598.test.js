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
