// AI 圖示 (devices/platform/ai-button.js, issue 2781): what it shows is what the switches are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupAIButton } from '../src/devices/platform/ai-button.js';
import { page, settle } from './helpers/remote-page.js';
import { PERSONS } from '../src/flow/remote-menu.js';

const memory = () => { const kept = new Map(); return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
const way = (offered = true) => ({ on: false, offered, opens: 0, agrees: true, async open() { this.opens++; if (this.agrees) this.on = true; }, async turn(on) { if (!on) this.on = false; } });
function make(ways, more = {}) {
  const button = { dataset: {}, attrs: {}, hidden: true, on: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.on[t] = f; } }, icon = setupAIButton({ document: { getElementById: id => (id === 'ai-toggle' ? button : null) }, storage: memory(), ...ways, ...more });
  return { button, icon, press: async (event = { isTrusted: true }) => { await button.on.click(event); } };
}

test('issue 2781: crossed out while off; pressed, the consent and on; pressed again, every way in is shut', async () => {
  const wifi = way(), cloud = way(), { button, press } = make({ wifi, cloud }); assert.deepEqual([button.hidden, button.dataset.look, button.attrs['aria-pressed']], [false, 'off', 'false']); assert.match(button.attrs['aria-label'], /關著/);
  await press({ isTrusted: false }); assert.equal(wifi.opens, 0, 'a program is nobody'); await press(); assert.deepEqual([wifi.on, cloud.on, button.dataset.look], [true, false, 'on']); cloud.on = true; await press(); assert.deepEqual([wifi.on, cloud.on, button.dataset.look], [false, false, 'off']);
  wifi.agrees = false; await press(); assert.equal(button.dataset.look, 'off', '取消');
});
test('issue 2781: the way that was on last is the one opened; an AI here is seen, gone it is not; turned in the menu, the icon says so', async () => {
  let here = false; const wifi = way(), cloud = way(), { button, icon, press } = make({ wifi, cloud }, { here: () => here }); cloud.on = true; icon.show(); assert.equal(button.dataset.look, 'on'); here = true; icon.show(); assert.equal(button.dataset.look, 'live'); assert.match(button.attrs['aria-label'], /正連著/); here = false;
  await press(); assert.equal(cloud.on, false); await press(); assert.deepEqual([wifi.opens, cloud.opens], [0, 1]); await press(); cloud.offered = false; await press(); assert.equal(wifi.opens, 1, 'the cloud is not there any more');
});
test('issue 2781: where there is no such switch there is no icon; an AI may not press it; it is drawn as the other three', () => {
  assert.equal(make({}).icon, null); assert.equal(make({}).button.hidden, true); assert.ok(PERSONS['ai-toggle']); const html = readFileSync('src/index.html', 'utf8'), css = readFileSync('src/style.css', 'utf8');
  assert.match(html, /<button id="ai-toggle"[^>]*hidden>/); assert.match(css, /#ai-toggle\{[^}]*width:44px;height:44px/); assert.match(css, /#ai-toggle\[data-look=off\]::after\{[^}]*rotate\(-45deg\)/); assert.match(css, /orientation:portrait[^{]*\{[^@]*body\.practice-fullscreen #ai-toggle\{position:absolute;right:0;top:calc\(100% \+ 6px\)\}/);
});
test('issue 2781: with the real switches: the icon asks, shuts the camera and the microphone first, and lights up as an AI comes', async t => {
  const native = { wifi: false, cloud: false }, p = page({ kept: new Map([['yoga2.media.wish.v1', 'on']]), native, visit: undefined }); await settle(); assert.equal(p.cam.open, true); native.asked = what => { if (what === 'on') { assert.equal(p.cam.open, false, 'shut before'); native.wifi = true; } if (what === 'off') native.wifi = false; };
  const icon = p.node('ai-toggle'), turning = icon.on.click({ isTrusted: true }); p.node('ai-consent-yes').onclick(); await turning; assert.equal(icon.dataset.look, 'on');
  await p.window.__yoga2Remote.handle({ method: 'GET', path: '/state', headers: {}, body: '' }); p.looks.forEach(f => f()); assert.equal(icon.dataset.look, 'live'); const later = Date.now() + 61000; t.mock.method(Date, 'now', () => later); p.looks.forEach(f => f()); assert.equal(icon.dataset.look, 'on');
  await icon.on.click({ isTrusted: true }); assert.equal(icon.dataset.look, 'off'); assert.equal(native.wifi, false);
});
