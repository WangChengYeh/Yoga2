// #1577 「正式版看得到開發者工具和開發用語」: the developer's parts of the menu show only with 開發者選項 on; the apps start with it off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { developerOn, setupDeveloper, DEVELOPER_ONLY, DEVELOPER_KEY } from '../src/devices/platform/developer.js';

const store = (v) => { const kept = { [DEVELOPER_KEY]: v }; return { getItem: (k) => kept[k] ?? null, setItem: (k, x) => { kept[k] = x; }, kept }; };
test('the apps start with it off, the web page on; the person\'s choice is kept', () => {
  for (const app of ['ios', 'android', 'mac', 'windows']) assert.equal(developerOn({ storage: store(undefined), win: { __yoga2App: app } }), false, app);
  assert.equal(developerOn({ storage: store(undefined), win: {} }), true);
  assert.equal(developerOn({ storage: store('on'), win: { __yoga2App: 'ios' } }), true);
  assert.equal(developerOn({ storage: store('off'), win: {} }), false);
});
test('the switch hides and shows them, and is remembered', () => {
  const classes = new Set(), listeners = {}, box = { checked: false, addEventListener: (n, f) => { listeners[n] = f; } };
  const document = { body: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) } }, getElementById: (id) => (id === 'developer-toggle' ? box : null) };
  const storage = store(undefined), dev = setupDeveloper({ document, storage, win: { __yoga2App: 'ios' } });
  assert.equal(dev.on, false); assert.equal(box.checked, false); assert.ok(classes.has('developer-off'));
  box.checked = true; listeners.change(); assert.equal(dev.on, true); assert.equal(storage.kept[DEVELOPER_KEY], 'on');
});
test('every developer part is hidden by the page\'s look and is in the page; the switch is in the menu', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'), html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  for (const d of DEVELOPER_ONLY) { assert.ok(css.includes('body.developer-off ' + (d.startsWith('.') ? d : '#' + d)), d); assert.ok(html.includes(d.startsWith('.') ? d.slice(1) : `id="${d}"`), d); }
  assert.match(html, /id="developer-toggle"/);
  assert.match(readFileSync(new URL('../src/devices/display/fullscreen-tools.js', import.meta.url), 'utf8'), /'developer-control'/);
  const swift = readFileSync(new URL('../ios/Yoga2/PracticeView.swift', import.meta.url), 'utf8'); assert.match(swift, /#if !STORE\n\s*if #available\(iOS 16\.4, \*\) \{ webView\.isInspectable = true \}/);
  assert.match(readFileSync(new URL('../ios/package.sh', import.meta.url), 'utf8'), /SWIFT_ACTIVE_COMPILATION_CONDITIONS=\\?\$\(inherited\) STORE/);
});
test('issue 2660: with 開發者選項 off the menu has no 協商 FPS, 1K／2K, or file of the repository; Tour and the course pack say what they are', async () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8'), pack = (await import('../src/courses/packs/yoga1-standing.js')).default;
  let left = html; for (const d of DEVELOPER_ONLY) left = left.replace(new RegExp(d.startsWith('.') ? `<(\\w+)[^>]*class="${d.slice(1)}"[\\s\\S]*?</\\1>` : `<(\\w+)[^>]*id="${d}"[\\s\\S]*?</\\1>`), '');
  const text = left.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' '); assert.doesNotMatch(text, /協商|\b(?:1|2|4|16)K\b|docs\/|\.md\b/); assert.match(text, /Tour：從第 1 關開始，有課的關各走一次/);
  if (pack.courses.some(c => /地板/.test(c.name))) assert.match(pack.name, /地板/);
});
