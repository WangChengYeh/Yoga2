// What the whole look at the program of 2026-12-26 found, one test each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tempDir } from './helpers/temp-dir.js';
import { saidBy, untilAnswer, createHost, NO_ANSWER } from '../src/devices/net/host.js';
import { createClothes, CLOTHES_KEY } from '../src/coach/model/clothes.js';
import { GROUPS } from '../src/devices/display/fullscreen-tools.js';
const read = p => readFileSync(p, 'utf8');
test('issue 2419: each line that says why the voice or the camera does nothing can be reached in the ⋯ menu', () => {
  const inMenu = GROUPS.flatMap(([, keys]) => keys), page = read('src/index.html');
  for (const id of ['voice-input-error', 'voice-audio-status', 'voice-status', 'guidance-status', 'camera-status', 'camera-feedback']) { assert.ok(inMenu.includes(id), id); assert.match(page, new RegExp(`id="${id}"`)); }
});
test('issue 2420: 看房 has its day and its evening light in the scene, and no second shadow', () => {
  const code = read('src/venues/house/build.js').replace(/\/\/.*$/gm, ''); assert.match(code, /scene\.add\(hemi, sun\);/); assert.doesNotMatch(code, /sun\.castShadow/);
  const [, evening, day] = /h\.sun\.intensity = k \? ([\d.]+) : ([\d.]+);/.exec(read('src/venues/house.js')); assert.ok(+evening > 1 && +day < .5);
});
test('issue 2397: anything not committed stops a release, also a model or an iPhone file nobody added', () => {
  const dir = tempDir('clean-'), git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' }); git('init', '-q'); git('config', 'user.email', 'a@b.c'); git('config', 'user.name', 'a'); writeFileSync(join(dir, '.gitignore'), 'out/\n'); git('add', '.'); git('commit', '-qm', 'a');
  const lines = read('scripts/release.sh').match(/\[ -z "\$\(git status --porcelain[^\n]*/g), [line] = lines; assert.equal(new Set(lines).size, 1, 'one rule'); assert.equal(lines.length, 2); const stops = () => spawnSync('sh', ['-c', line], { cwd: dir }).status;
  mkdirSync(join(dir, 'out')); writeFileSync(join(dir, 'out/a'), ''); assert.equal(stops(), 0, 'what the scripts make'); mkdirSync(join(dir, 'public/models'), { recursive: true }); writeFileSync(join(dir, 'public/models/luna.glb'), 'x'); assert.equal(stops(), 1); assert.match(read('scripts/merge-release.sh'), /UNKNOWN=\$\(git status --porcelain \| grep '\^\?\?'\)/);
});
test('issue 2391: a host that stops in the middle of its answer is given up; a large file as soon as nothing more comes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let signal; const never = new Promise(() => {}), stuck = async (url, o) => { signal = o.signal; return { ok: true, status: 200, headers: new Headers({ 'content-length': '9' }), json: () => never, body: { getReader: () => ({ n: 0, read() { return this.n++ < 2 ? Promise.resolve({ done: false, value: new Uint8Array(3) }) : never; } }) } }; };
  const answer = await untilAnswer(stuck, 'https://h.example/x', {}, 1000), said = saidBy(answer, 5000); said.catch(() => {}); t.mock.timers.tick(4999); assert.equal(signal.aborted, false); t.mock.timers.tick(1); await assert.rejects(said, { message: NO_ANSWER }); assert.equal(signal.aborted, true, 'and the connection is let go');
  assert.deepEqual(await saidBy({ json: async () => { throw new SyntaxError('html'); } }), {});
  const host = createHost({ fixed: 'https://h.example', fetch: stuck, player: () => '' }); let got = 0; const file = host.take('/big', { onProgress: p => { got = p.got; } }); file.catch(() => {}); for (let i = 0; i < 40; i++) await Promise.resolve(); assert.equal(got, 6); t.mock.timers.tick(60000); await assert.rejects(file, { message: NO_ANSWER });
  assert.doesNotMatch(read('src/flow/report-panel.js'), /await response\.json\(\)/);
});
test('issue 2394: another coach comes and her clothes do not: the button does not say 「穿著」, and puts them on when the network is back', async () => {
  const data = { [CLOTHES_KEY]: JSON.stringify({ top: null, bottom: 'jeans' }) }, worn = [], net = { offline: false, get: async u => { if (net.offline) throw new Error('offline'); return u; } };
  const clothes = createClothes({ storage: { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } }, net, decode: async () => ({ dispose() {} }), dress: () => ({ wear: (kind, g) => worn.push(g?.id) }) });
  await clothes.arrive({}); assert.equal(clothes.worn('bottom')?.id, 'jeans'); net.offline = true; await clothes.arrive({}); assert.equal(clothes.worn('bottom'), null); net.offline = false; assert.equal(await clothes.wear('bottom', 'jeans'), true); assert.deepEqual(worn, ['jeans', 'jeans']);
  assert.match(read('src/flow/wardrobe.js'), /if \(here\(\)\) turn\('theirs'\)/);
});
test('issue 2394: the words beside a choice stand out from it, at least 4.5 to 1', () => {
  const css = read('src/style.css'), lum = c => c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const seen = [/\.choice-ask small\{[^}]*opacity:([.\d]+)/, /\.show-choices \.choice small\{[^}]*opacity:([.\d]+)/].map(r => +r.exec(css)[1]);
  for (const o of seen) for (const [ink, paper] of [['#1f4d3a', '#eef4ec'], ['#1d2b24', '#eef4ec'], ['#1f4d3a', '#ffffff']]) { const b = rgb(paper), f = rgb(ink).map((v, i) => v * o + b[i] * (1 - o)), [hi, lo] = [lum(b), lum(f)]; assert.ok((hi + .05) / (lo + .05) >= 4.5, `${o} ${ink}`); }
});
test('issue 2387: the app sent in for review has the owner\'s line neither in it nor in its page; the menu does without', async () => {
  const { OWN, storePage } = await import('../scripts/store-page.mjs'), page = read('src/index.html'), store = storePage(page); for (const [, id] of OWN) { assert.ok(page.includes(`id="${id}"`)); assert.ok(!store.includes(`id="${id}"`)); }
  assert.doesNotMatch(store, /我的 LLM|讓雲端的 AI 操作|配對碼|cloud-|mac-ai/); for (const id of ['ai-mode-local', 'ai-mode-mcp', 'remote-control', 'local-ai-options', 'practice-settings']) assert.ok(store.includes(`id="${id}"`), id);
  assert.equal(store.match(/<section/g).length, store.match(/<\/section>/g).length); assert.throws(() => storePage(store), /no cloud-control/, 'said, when the page has changed');
  const link = read('ios/Yoga2/CloudLink.swift'), [none, own] = link.split('\n#else\n'); assert.match(none, /^#if NO_LINE\n/); assert.doesNotMatch(none, /ngrok|URLSession|Keychain|kSec/); assert.match(own, /clad-unreached/); assert.match(link, /\n#endif\n$/);
  const pack = read('ios/package.sh'); assert.match(pack, /STORE\$\(\[ -n "\$OWN" \] \|\| echo ' NO_LINE'\)/); assert.match(pack, /\[ -n "\$OWN" \] \|\| node scripts\/store-page\.mjs/); const android = read('android/package.sh'); assert.ok(android.indexOf('store-page.mjs') > android.indexOf('assembleDebug') && android.indexOf('store-page.mjs') < android.indexOf('bundleRelease'));
  const { setupAIMode } = await import('../src/flow/ai-mode.js'), els = Object.fromEntries(['ai-mode', 'ai-mode-local', 'ai-mode-mcp', 'remote-control'].map(id => [id, { hidden: true, checked: false, classList: { toggle() {} }, addEventListener() {} }])); const mode = setupAIMode({ document: { getElementById: id => els[id] ?? null }, wifi: { on: false, turn: async () => {} } }); assert.equal(els['ai-mode'].hidden, false); await mode.pick('mcp'); assert.equal(els['ai-mode-mcp'].checked, true);
});
