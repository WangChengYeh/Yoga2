// 讓雲端的 AI 操作 (docs/REMOTE.md): the menu's switch, the app's line to the host (ios/Yoga2/CloudLink.swift) and the host, how often they talk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupCloudSwitch } from '../src/devices/platform/cloud-switch.js';

test('issue 2150: a word of the host\'s is shown and not asked for again: nothing goes on while nobody touches the menu', async () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), quiet = [...link.matchAll(/case "(cloud-[\w-]+)": done\(state\)/g)].map(m => m[1]); // the ones that ask nobody
  const els = {}, document = { getElementById: id => (els[id] ??= { hidden: true, textContent: '', addEventListener() {} }), body: { classList: { toggle() {} } } }, events = {}, win = { addEventListener: (t, f) => { events[t] = f; } };
  let ais = [], up = false, toHost = 0; const heard = now => { up = true; ais = now; events['app-cloud'](); }, turn = () => new Promise(r => setTimeout(r));
  const cloud = setupCloudSwitch({ document, win, ask: async what => { const state = { offered: true, on: true, paired: true, up, ais, url: 'https://h.example/mcp' }; if (up && !quiet.includes(what)) { toHost++; setTimeout(() => heard(['Claude'])); } return state; } });
  await turn(); heard([]); for (let i = 0; i < 20; i++) await turn(); assert.equal(toHost, 0, 'the host spoke first: shown'); assert.match(els['cloud-status'].textContent, /還沒有 AI 登入/);
  await cloud.look(); for (let i = 0; i < 20; i++) await turn(); assert.equal(toHost, 1, 'the menu opened: asked once'); assert.match(els['cloud-status'].textContent, /Claude/);
});

test('issue 2808: the iPhone\'s line: another phone took over, off and not called again; a key that is no good is forgotten; the page is told that it came through a relay', () => {
  const link = readFileSync(new URL('../ios/Yoga2/CloudLink.swift', import.meta.url), 'utf8'), heard = link.slice(link.indexOf('private func heard('), link.indexOf("/// A question of an AI's"));
  assert.match(heard, /said\["refused"\][\s\S]*hangUp\(\)[\s\S]*"moved" \{ on = false;[\s\S]*CloudKey\.forget\(\)[\s\S]*return changed\(\)/); assert.ok(heard.indexOf('refused') < heard.indexOf('up = true'), 'before it counts as on the line');
  assert.match(link, /"do": "has-key"/); assert.match(link, /"relay": true/); assert.match(link, /guard !had\.contains\(id\)/);
});
