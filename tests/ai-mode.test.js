// AI 模式 (docs/REMOTE.md, issue 2338): the phone's own AI, an outside AI that works the app, or the LLM on the person's own Mac; one at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupAIMode } from '../src/flow/ai-mode.js';
import { AGREED } from '../src/devices/platform/ai-consent.js';

function make({ wifi = true, cloud = true, agrees = true, on = {}, onMac } = {}) {
  const els = {}, did = [], document = { getElementById: id => (els[id] ??= { checked: false, hidden: true, on: {}, classes: new Set(), classList: { toggle(c, v) { els[id].classes[v ? 'add' : 'delete'](c); } }, addEventListener(t, f) { this.on[t] = f; } }) }; let asked = 0;
  const way = name => ({ on: Boolean(on[name]), offered: true, async turn(v, agreed) { if (v !== this.on) did.push(agreed ? `${name} ${v} ${agreed}` : `${name} ${v}`); this.on = v; } }), W = wifi ? way('wifi') : null, C = cloud ? way('cloud') : null, M = cloud ? { ...way('mac'), show() {}, turn(v) { if (v !== this.on) did.push(`mac ${v}`); this.on = v; } } : null;
  const mode = setupAIMode({ document, wifi: W, cloud: C, mac: M, onMac, consent: async () => { asked++; return agrees; } });
  return { mode, els, did, seen: id => !els[id].classes.has('of-another-mode'), W, C, M, choose: async m => { for (const x of ['local', 'mcp', 'mac']) els[`ai-mode-${x}`].checked = x === m; await els[`ai-mode-${m}`].on.change(); await new Promise(r => setTimeout(r)); }, get asked() { return asked; }, get shown() { return ['local', 'mcp', 'mac'].filter(x => els[`ai-mode-${x}`].checked).join(); } };
}
test('issue 2338: the phone\'s own AI at first; my LLM only after the consent, and then the outside AIs\' Wi-Fi is shut and the host\'s line open', async () => {
  let h = make({ agrees: false, on: { wifi: true } }); assert.equal(h.mode.mode, 'mcp', 'what is on already'); await h.choose('mac'); assert.equal(h.asked, 1); assert.deepEqual(h.did, []); assert.equal(h.shown, 'mcp', 'not agreed: as it was');
  h = make({ on: { wifi: true } }); await h.choose('mac'); assert.deepEqual(h.did, ['wifi false', `cloud true ${AGREED}`, 'mac true']); assert.deepEqual(['remote-control', 'cloud-control', 'cloud-paired', 'mac-ai-note'].map(h.seen), [false, true, false, true], 'the pairing can be typed there too'); h.C.paired = true; h.mode.show(); assert.equal(h.seen('cloud-control'), false, 'paired: nothing of who is logged in for MCP'); assert.equal(h.shown, 'mac');
  h = make(); assert.equal(h.mode.mode, 'local'); assert.equal(h.shown, 'local'); assert.deepEqual(['remote-control', 'cloud-control', 'mac-ai-note'].map(h.seen), [false, false, false]);
});
test('issue 2338: going over to MCP cuts my LLM at once and opens nothing by itself: its own switch does, with the consent; back to the phone shuts everything', async () => {
  const h = make({ on: { cloud: true, mac: true } }); assert.equal(h.mode.mode, 'mac'); await h.choose('mcp'); assert.deepEqual(h.did, ['mac false', 'cloud false']); assert.equal(h.asked, 0); assert.equal(h.mode.mode, 'mcp');
  h.C.on = h.W.on = true; h.did.length = 0; await h.choose('local'); assert.deepEqual(h.did, ['cloud false', 'wifi false']); assert.equal(h.mode.mode, 'local');
});
test('issue 2338: my LLM is offered only where there is a line to the host; without any way in, no choice at all', () => {
  assert.equal(make({ cloud: false }).els['ai-mode-mac-row'].hidden, true); assert.equal(make().els['ai-mode-mac-row'].hidden, false); assert.equal(make({ wifi: false, cloud: false }).mode, null);
  const html = readFileSync('src/index.html', 'utf8'); assert.match(html, /id="ai-mode"[^>]*hidden/); assert.match(html, /id="ai-mode-local"[^>]*checked/); for (const id of ['cloud-switch-row', 'cloud-paired', 'cloud-note', 'mac-ai-status', 'mac-ai-note']) assert.ok(html.includes(`id="${id}"`), id);
});
test('issue 2338: while my LLM is at work an outside AI that is logged in is refused in MCP\'s own words', () => {
  const remote = readFileSync('src/flow/remote.js', 'utf8'); assert.match(remote, /const answer = mac\?\.on \? refused\(request\) : await http\.handle\(request\);/); assert.match(remote, /status: 403, type: 'application\/json', body: JSON\.stringify\(\{ jsonrpc: '2\.0', id, error:/);
});
test('issue 2150: from MCP over to my LLM on the same line: the microphone and the phone\'s AI an outside AI had turned off come back as they were', async () => {
  let back = 0; const h = make({ on: { cloud: true }, onMac: () => { back++; } }); await h.choose('mac'); assert.deepEqual(h.did, ['mac true'], 'the line stays: nobody is seen to go'); assert.equal(back, 1);
  const no = make({ on: { cloud: true }, agrees: false, onMac: () => { back++; } }); await no.choose('mac'); assert.equal(back, 1, 'not agreed: the outside AI is still there');
  assert.match(readFileSync('src/flow/remote.js', 'utf8'), /setupAIMode\(\{[^}]*onMac: \(\) => giveBack\(\)/);
});
