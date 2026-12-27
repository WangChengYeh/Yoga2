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
  assert.doesNotMatch(store, /讓雲端的 AI 操作|id="cloud-(way-host|pairing)"|ngrok|經過主機/); for (const id of ['ai-mode-local', 'remote-toggle', 'remote-control', 'local-ai-options', 'practice-settings']) assert.ok(store.includes(`id="${id}"`), id);
  assert.equal(store.match(/<section/g).length, store.match(/<\/section>/g).length); assert.throws(() => storePage(store), /no cloud-way-host-row/, 'said, when the page has changed');
  const link = read('ios/Yoga2/CloudLink.swift'), at = link.indexOf('clad-unreached'); assert.equal(link.split('clad-unreached').length, 2, 'the host has one place'); assert.match(link.slice(0, at), /#if NO_LINE\s+return way == \.relay \? relayAt : ""\s+#else(?:(?!#endif)[\s\S])*return way == \.relay [^\n]*$/, 'and it is not in the app sent in'); assert.match(link, /#if !NO_LINE\s+if takesTestArguments \{ out\.append\(\.host\) \}/);
  const open = storePage(page, true); assert.match(open, /id="cloud-toggle"/, 'with the relay open its part stays'); assert.doesNotMatch(open, /Mac 產生|ngrok|經過主機/); // issue 2808
  const pack = read('ios/package.sh'); assert.match(pack, /STORE\$\(\[ -n "\$OWN" \] \|\| echo ' NO_LINE'\)/); assert.match(pack, /\[ -n "\$OWN" \] \|\| node scripts\/store-page\.mjs/); const android = read('android/package.sh'); assert.ok(android.indexOf('store-page.mjs') > android.indexOf('assembleDebug') && android.indexOf('store-page.mjs') < android.indexOf('bundleRelease'));
  const { setupAIMode } = await import('../src/flow/ai-mode.js'), els = Object.fromEntries(['ai-mode', 'ai-mode-local', 'remote-toggle', 'remote-control'].map(id => [id, { hidden: true, checked: false, classList: { toggle() {} }, addEventListener() {} }])); const mode = setupAIMode({ document: { getElementById: id => els[id] ?? null }, wifi: { on: false, async open() { this.on = true; }, turn: async () => {} } }); assert.equal(els['ai-mode'].hidden, false); await mode.pick('wifi'); assert.equal(els['remote-toggle'].checked, true);
});
test('issue 2423: the random person never sends a report: neither its button nor the way to the host', async () => {
  const { NEVER } = await import('../scripts/random-person/choose.mjs'); assert.match('voice-reply-report', NEVER); const urls = /setBlockedURLs', \{ urls: (\[[^\]]+\])/.exec(read('scripts/random-person.mjs'))[1]; for (const way of ['*report-url*', '*ngrok*', '*trycloudflare*', '*api.github.com*']) assert.ok(urls.includes(`'${way}'`), way);
});
test('issue 2431: let go of the mouse over a button: the next press is a tap again, and the picture does not turn by itself', async () => {
  const { createStageGestures } = await import('../src/devices/touch/index.js'), bus = () => { const on = {}; return { on, addEventListener: (t, f) => (on[t] ||= new Set()).add(f), removeEventListener: (t, f) => on[t]?.delete(f) }; };
  const page = bus(), host = { ...bus(), contains: x => x === element || x === host }, behind = [], element = { ownerDocument: { defaultView: page }, parentElement: host, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }), dispatchEvent: e => behind.push(e.type) }, button = {}, taps = []; let t = 0;
  class Pointer { constructor(type, o) { Object.assign(this, { type }, o); } } const g = createStageGestures({ element, onTap: () => taps.push(1), now: () => t, Pointer });
  const fire = (at, type, x, target, buttons = 1) => { const e = { type, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons, clientX: x, clientY: 5, target, stopImmediatePropagation() {}, stopPropagation() {} }; for (const f of [...(page.on[type] || [])]) f(e); if (at === host) for (const f of [...(host.on[type] || [])]) f(e); };
  const press = x => fire(host, 'pointerdown', x, element), tap = () => { t += 1000; press(50); t += 50; fire(host, 'pointerup', 50, element, 0); };
  tap(); assert.equal(taps.length, 1); press(10); fire(page, 'pointerup', 12, button, 0); const n = behind.length; fire(host, 'pointermove', 90, element, 0); assert.equal(behind.length, n, 'nothing turns'); tap(); assert.equal(taps.length, 2, 'let go over a button');
  press(10); fire(host, 'pointermove', 60, element); fire(page, 'pointerup', 80, button, 0); assert.equal(behind.at(-1), 'pointerup', 'who turns the picture is told'); tap(); assert.equal(taps.length, 3); press(10); fire(host, 'pointermove', 70, element, 0); tap(); assert.equal(taps.length, 4, 'let go outside the window'); g.dispose(); assert.equal(page.on.pointerup.size, 0);
});
test('issue 2442: skipped after the lesson, the level is done, not 「去上課」; seen again, the show does not stand still, and the last question is gone', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), said = taught => { let is = taught; return createShowSaid({ phase: () => 'show', taught: () => is, player: {}, photo: { view: {} }, game: () => ({ view: {} }), pause: null, dispatch() { is = false; }, render() {} })('show_skip', {}); };
  assert.equal(said(false), '好，我們去上課。'); assert.equal(said(true), '好，這一關完成了。'); const code = read('src/flow/play-levels.js');
  assert.match(code, /if \(state\.phase !== 'show' \|\| event\.type === 'replay'\) pause\?\.release\(SHOW_PAUSE\)/); assert.match(code, /opening = true; render\(\); await fadeTo\(true\)/); assert.match(code, /lift = \(\) => \{ opening = false; curtain\.lift\(\); \}/); assert.match(code, /\(opening \? \{ game: null \} : \{\}\)/);
});
test('issue 2442: a soundtrack that did not come is asked for again while the show goes on, and joins in at its time', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { setupSoundUnlock } = await import('../src/devices/sound-out/music.js'), starts = [], log = []; let asked = 0;
  class Ctx { constructor() { this.state = 'running'; this.currentTime = 0; } addEventListener() {} createGain() { return { gain: {}, connect() {}, disconnect() {} }; } createBufferSource() { return { connect() {}, start: (w, o) => starts.push(o), stop() {} }; } createBuffer() { return {}; } decodeAudioData(b, ok) { ok({ duration: 60 }); } }
  const w = { AudioContext: Ctx, fetch() {}, performance, addEventListener() {}, document: { addEventListener() {}, removeEventListener() {} } }, sound = setupSoundUnlock({ window: w, onRuntime: (k, d) => log.push(d.code), load: async () => { if (++asked < 3) throw new Error('offline'); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; } });
  sound.audioContext(); let at = 0; const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); }; const track = sound.play('a.mp3', { at: () => at }); await settle(); assert.equal(asked, 1); assert.deepEqual(starts, []);
  t.mock.timers.tick(2000); await settle(); assert.equal(asked, 2); at = 6; t.mock.timers.tick(4000); await settle(); assert.equal(asked, 3); assert.deepEqual(starts, [6]); track.removeAttribute('src'); assert.match(String(log), /offline/);
});
