// AI 模式 (docs/REMOTE.md, issues 2338, 2477): one of three (ChengYeh, 2026-12-27: 「三選一」): the device's own AI, an AI in the same Wi-Fi, an AI in the cloud. The LLM on the person's own Mac is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setupAIMode } from '../src/flow/ai-mode.js';

function make({ wifi = true, cloud = true, on = {}, agrees = true, opens = true, web = false } = {}) {
  const els = {}, did = [], el = () => ({ hidden: true, checked: false, on: {}, classes: new Set(), classList: { toggle(c, v) { this.of.classes[v ? 'add' : 'delete'](c); } }, addEventListener(t, f) { this.on[t] = f; } });
  const document = { getElementById: id => { if (!els[id]) { els[id] = el(); els[id].classList.of = els[id]; } return els[id]; } }, says = { agrees, opens };
  // As remote.js has it: the consent, then the other one off, then on.
  const all = {}, way = (name, other) => (all[name] = { on: Boolean(on[name]), offered: true, async look() { did.push(`${name} look`); }, async open() { if (!says.agrees) return false; if (all[other]?.on) await all[other].turn(false); if (says.opens) { this.on = true; did.push(`${name} on`); } return true; }, async turn(v) { if (!v && this.on) did.push(`${name} off`); this.on = v; } }), W = wifi ? way('wifi', 'cloud') : null, C = cloud ? way('cloud', 'wifi') : null;
  const mode = setupAIMode({ document, wifi: W, cloud: C, web });
  return { mode, els, did, W, C, says, seen: id => !els[id].classes.has('of-another-mode'), checked: () => ['ai-mode-local', web ? 'webmcp-toggle' : 'remote-toggle', 'cloud-toggle'].map(id => els[id].checked), choose: async id => { await els[id].on.change(); await new Promise(r => setTimeout(r, 0)); } };
}

test('issue 2338: one of three: chosen is on, after the consent; the one before is off; the device\'s own again, both are', async () => {
  const h = make(); assert.deepEqual(h.checked(), [true, false, false]); assert.deepEqual(['remote-control', 'cloud-control'].map(h.seen), [false, false], 'each one\'s settings only while it is chosen'); assert.deepEqual(['ai-row-wifi', 'ai-row-cloud'].map(id => h.els[id].hidden), [false, false]);
  await h.choose('remote-toggle'); assert.deepEqual(h.did.splice(0), ['wifi on']); assert.deepEqual(h.checked(), [false, true, false]); assert.deepEqual(['remote-control', 'cloud-control'].map(h.seen), [true, false]);
  await h.choose('cloud-toggle'); assert.deepEqual(h.did.splice(0), ['wifi off', 'cloud on']); assert.equal(h.mode.mode, 'cloud'); assert.deepEqual(['remote-control', 'cloud-control'].map(h.seen), [false, true]);
  h.says.agrees = false; await h.choose('remote-toggle'); assert.deepEqual(h.did, [], 'not agreed: what was chosen before stays, and stays on'); assert.deepEqual(h.checked(), [false, false, true]);
  await h.choose('ai-mode-local'); assert.deepEqual(h.did, ['cloud off']); assert.deepEqual(h.checked(), [true, false, false]);
});
test('issue 2338: what could not be turned on says why, and nothing else is on; both on from before there were three: the cloud stays; what an app does not have is not listed', async () => {
  let h = make({ on: { wifi: true }, opens: false }); await h.choose('cloud-toggle'); assert.deepEqual([h.W.on, h.C.on], [false, false]); assert.deepEqual(h.checked(), [false, false, true]); assert.equal(h.seen('cloud-control'), true); await h.choose('ai-mode-local'); assert.deepEqual(h.checked(), [true, false, false]);
  h = make({ on: { wifi: true, cloud: true } }); await new Promise(r => setTimeout(r)); assert.deepEqual([h.W.on, h.C.on, h.mode.mode], [false, true, 'cloud']); assert.equal(make({ on: { wifi: true } }).mode.mode, 'wifi');
  assert.equal(make({ wifi: false, cloud: false }).mode, null); h = make({ cloud: false }); assert.deepEqual([h.els['ai-row-wifi'].hidden, h.els['ai-row-cloud'].hidden], [false, true]); h = make(); h.C.offered = false; h.mode.show(); assert.equal(h.els['ai-row-cloud'].hidden, true, 'an app from a store, today');
  h = make({ web: true }); await h.choose('webmcp-toggle'); assert.deepEqual(h.did, ['wifi look', 'wifi on']); assert.equal(h.els['ai-row-webmcp'].hidden, false);
});

test('issue 2477: 「我的 LLM」 is gone from the app, the phones, the host and the documents; a phone that had it chosen does not find an outside AI let in instead', () => {
  const files = execFileSync('git', ['ls-files', 'src', 'ios', 'android', 'mac', 'windows', 'report-server', 'scripts', 'docs', 'README.md', 'privacy.html', 'support.html', 'package.json'], { encoding: 'utf8' }).split('\n').filter(f => /\.(js|mjs|html|css|swift|java|py|md|json|kt|cs)$/.test(f) && !/^docs\/logs/.test(f) && existsSync(f));
  assert.ok(files.length > 200);
  for (const f of files) { const text = readFileSync(f, 'utf8').replace(/The mode 「我的 LLM」 is gone/, ''); assert.doesNotMatch(text, /我的 LLM|My LLM|我的 Mac 當 AI|mac_llm|MacLLM|cloud-ask|mac-ai/, f); }
  const remote = readFileSync('src/flow/remote.js', 'utf8'); assert.match(remote, /getItem\(OLD_MODE\) === 'on'\) void cloud\.look\(\)\.then\(\(\) => cloud\.turn\(false\)\)/);
  assert.match(readFileSync('src/index.html', 'utf8'), /id="ai-mode-local"[^>]*checked/);
});
