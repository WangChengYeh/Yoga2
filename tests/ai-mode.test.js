// AI 模式 (docs/REMOTE.md, issues 2338, 2477): the phone's own AI, or an outside AI that works the app; the third, the LLM on the person's own Mac, is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { setupAIMode } from '../src/flow/ai-mode.js';

function make({ wifi = true, cloud = true, on = {} } = {}) {
  const els = {}, did = [], el = () => ({ hidden: true, checked: false, on: {}, classes: new Set(), classList: { toggle(c, v) { this.of.classes[v ? 'add' : 'delete'](c); } }, addEventListener(t, f) { this.on[t] = f; } });
  const document = { getElementById: id => { if (!els[id]) { els[id] = el(); els[id].classList.of = els[id]; } return els[id]; } };
  const way = name => ({ on: Boolean(on[name]), async turn(v) { if (v !== this.on) did.push(`${name} ${v}`); this.on = v; } }), W = wifi ? way('wifi') : null, C = cloud ? way('cloud') : null;
  const mode = setupAIMode({ document, wifi: W, cloud: C });
  return { mode, els, did, W, C, seen: id => !els[id].classes.has('of-another-mode'), choose: async m => { await els[`ai-mode-${m}`].on.change(); await new Promise(r => setTimeout(r, 0)); } };
}

test('issue 2338: the phone\'s AI at first; MCP shows the two switches and opens neither; back to the phone\'s, both are shut', async () => {
  let h = make(); assert.equal(h.mode.mode, 'local'); assert.deepEqual(['remote-control', 'cloud-control'].map(h.seen), [false, false]); assert.equal(h.els['ai-mode-local'].checked, true);
  await h.choose('mcp'); assert.equal(h.mode.mode, 'mcp'); assert.deepEqual(h.did, [], 'each is opened by its own switch'); assert.deepEqual(['remote-control', 'cloud-control'].map(h.seen), [true, true]);
  h.W.on = h.C.on = true; await h.choose('local'); assert.deepEqual(h.did, ['cloud false', 'wifi false']); assert.equal(h.mode.mode, 'local');
  h = make({ on: { cloud: true } }); assert.equal(h.mode.mode, 'mcp', 'what is on already'); assert.equal(make({ wifi: false, cloud: false }).mode, null); assert.equal(make({ cloud: false }).mode.mode, 'local');
});

test('issue 2477: 「我的 LLM」 is gone from the app, the phones, the host and the documents; a phone that had it chosen does not find an outside AI let in instead', () => {
  const files = execFileSync('git', ['ls-files', 'src', 'ios', 'android', 'mac', 'windows', 'report-server', 'scripts', 'docs', 'README.md', 'privacy.html', 'support.html', 'package.json'], { encoding: 'utf8' }).split('\n').filter(f => /\.(js|mjs|html|css|swift|java|py|md|json|kt|cs)$/.test(f) && !/^docs\/logs/.test(f) && existsSync(f));
  assert.ok(files.length > 200);
  for (const f of files) { const text = readFileSync(f, 'utf8').replace(/The mode 「我的 LLM」 is gone/, ''); assert.doesNotMatch(text, /我的 LLM|My LLM|我的 Mac 當 AI|mac_llm|MacLLM|cloud-ask|mac-ai/, f); }
  const remote = readFileSync('src/flow/remote.js', 'utf8'); assert.match(remote, /getItem\(OLD_MODE\) === 'on'\) void cloud\.look\(\)\.then\(\(\) => cloud\.turn\(false\)\)/);
  assert.match(readFileSync('src/index.html', 'utf8'), /id="ai-mode-local"[^>]*checked/);
});
