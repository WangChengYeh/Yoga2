import test from 'node:test';
import assert from 'node:assert/strict';
import { tempDir } from './helpers/temp-dir.js';
import { readFileSync, readdirSync } from 'node:fs';
import { SHOWS } from '../src/levels/index.js';
import { reachesFor } from './helpers/building-reach.js';
import { checkStory } from './helpers/story-check.js';
import { checkPlay } from './helpers/play-check.js';
import { story, at, fillKeys } from '../src/show-kit/story.js';
import { POSES, mirror } from '../src/show-kit/poses.js';

// Buildings people add (src/buildings/README.md): every show written as a list is checked the same way.
test('every show written with show-kit/story.js can be seen and followed on an upright phone', async () => {
  for (const load of Object.values(SHOWS)) { const show = (await load()).default; if (show.story) assert.deepEqual(await checkStory(show), [], show.id); if (show.interactive && show.play) assert.deepEqual((await checkPlay(show)).wrong, [], show.id); } // a live show (show.live) is checked by its own tests
});
// A merged building is on the live site at once: it brings its own shapes and sound, and reaches for nothing outside.
test('a building, its place and its show fetch nothing, store nothing and run nothing of their own', () => {
  const ours = new Set(['arena', 'gym', 'house', 'ring', 'shore', 'street', 'athlete', 'beach', 'fighter', 'workout', 'wrestle', 'yoga', 'hall', 'index', 'kit', 'chapters', 'beach-1', 'gym-1', 'hall-1', 'house-1', 'ring-1', 'stadium-1', 'street-1', 'tower', 'ocean', 'pets']); // pets: the app's own 寵物店 (issue 1220) shows the kit's animals
  let seen = 0;
  for (const dir of ['buildings', 'venues', 'shows', 'levels']) for (const f of readdirSync(new URL(`../src/${dir}/`, import.meta.url), { recursive: true }).filter(f => f.endsWith('.js') && !ours.has(f.split(/[\\/]/)[0].replace(/\.js$/, '')))) {
    seen++; assert.deepEqual(reachesFor(readFileSync(new URL(`../src/${dir}/${f}`, import.meta.url), 'utf8')), [], `src/${dir}/${f}: not for a building`);
  }
  assert.ok(seen > 10);
});
test('issue 2440: each way round the list is seen: another name of the window, a picture\'s address, three\'s loaders, a door to the program', () => {
  for (const bad of ["self.fetch('/x')", 'top.x()', 'new Image()', "document.title='x'", "export * from 'https://a.b/c.js'", "import './other.js'", "import { FileLoader } from 'three'", "import * as THREE from 'three'; new THREE.TextureLoader()", "import * as THREE from 'three'; new THREE['Texture' + 'Loader']()", "import * as THREE from 'three'; const { ImageLoader } = THREE", "(() => 1).constructor('x')()", "[]['constructor']", "const a = '//a.b/c.png'", 'const a = `https://a.b/${1}`', "import('three')", 'import.meta.url', 'requestAnimationFrame(() => {})', 'new Worker("x")', "import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'"]) assert.notDeepEqual(reachesFor(bad), [], bad);
  for (const good of ["import * as THREE from 'three'; import { box } from './kit.js?v=0.20.1'; export const a = new THREE.Mesh(box(1), 2), b = Math.sin(1), c = 'window', d = { fetch: 1 }.fetch;", "export const talk = '左邊 // 右邊';"]) assert.deepEqual(reachesFor(good), [], good);
});
test('issue 2507: the example building of every interface passes the same list (the slow test puts each on the map, only after a merge)', () => {
  const from = new URL('./fixtures/building-api/', import.meta.url); let seen = 0;
  for (const f of readdirSync(from, { recursive: true }).filter(f => f.endsWith('.js'))) { seen++; assert.deepEqual(reachesFor(readFileSync(new URL(f.replaceAll('\\', '/'), from), 'utf8')), [], f); }
  assert.ok(seen >= 40);
});
test('a story: what a key does not say stays, turns go the short way, a mistake is told in words', async () => {
  const k = fillKeys([at(0, 'stand', { x: 1, face: 170 }), at(1, 'wave'), at(2, 'stand', { face: -170 })]);
  assert.deepEqual([k[1].x, k[1].face, k[2].face], [1, 170, 190]);
  const bad = story({ id: 'x', venue: 'x', name: 'X', keys: [at(0, 'stand'), at(1, 'fly'), at(1.2, 'stand', { x: 4 }), at(30, 'stand')], parts: [{ from: 0, caption: 'a', camera: { at: [0, 1, 4], look: 'her' } }] });
  const said = (await checkStory(bad)).join('\n'); assert.match(said, /no pose called 「fly」/); assert.match(said, /faster than she can walk/);
});
test('poses: the mirror of a mirror is the pose itself', () => { for (const [n, p] of Object.entries(POSES)) assert.deepEqual(mirror(mirror(p)), p, n); });
// The document people and their AI build by (the person, 2026-12-15: 「要一份給 LLM 的文件…」): what it names is there.
test('src/buildings/README.md: every sound, mood, shape, command and file it names exists, and none is missing', async () => {
  const { existsSync } = await import('node:fs'), { HITS, MOODS } = await import('../scripts/building-sound.mjs');
  const text = readFileSync(new URL('../src/buildings/README.md', import.meta.url), 'utf8'), scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;
  for (const name of [...Object.keys(HITS), ...Object.keys(MOODS)]) assert.ok(text.includes(`\`${name}\``), `not told: ${name}`);
  const place = readFileSync(new URL('../src/show-kit/place.js', import.meta.url), 'utf8'), kit = readFileSync(new URL('../src/buildings/kit.js', import.meta.url), 'utf8');
  for (const name of ['box', 'ball', 'post', 'cone', 'ring', 'floor', 'many', 'sign', 'air', 'sun', 'lamp']) assert.match(place, new RegExp(`\\b${name}(:|\\()`), name);
  for (const name of ['box', 'windowsOn', 'roof', 'hip', 'rod']) assert.match(kit, new RegExp(`export (const|function) ${name}\\b`), name);
  for (const [, run] of text.matchAll(/npm run ([\w-]+)/g)) assert.ok(scripts[run], `npm run ${run}`);
  for (const [, link] of text.matchAll(/\]\((\.\.?\/[^)#]+)\)/g)) assert.ok(existsSync(new URL(`../src/buildings/${link}`, import.meta.url)), link);
  for (const head of ['怎麼用這份文件', '模型怎麼來', '介面怎麼接', '說話怎麼設計', '帶多少 token', '看照片', '送出', '規定']) assert.ok(text.includes(head), head);
});
// The person, 2026-12-16: the code is open, Luna is not. The file beside her model once said CC0.
test('the licenses: the code MIT, Luna kept, and nothing beside her model gives her away', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('LICENSE'), /^MIT License/); assert.match(read('LICENSE'), /does not include Luna/);
  assert.match(read('LICENSE-LUNA.md'), /luna-v2\.glb/); assert.match(read('public/models/LUNA-LICENSE.txt'), /All rights reserved/);
  // What is in her from others is credited where she is (CC BY asks for it).
  for (const file of ['THIRD_PARTY_ASSETS.md', 'public/models/LUNA-LICENSE.txt']) for (const who of ['MakeHuman', 'punkduck', 'CC BY 3.0', 'Rehman Polanski', 'Avatar']) assert.ok(read(file).includes(who), `${file}: ${who}`);
  assert.doesNotMatch(read('public/models/LUNA-LICENSE.txt'), /waived/); assert.match(JSON.parse(read('public/models/luna-source.json')).license, /reserved/);
});
// The person, 2026-12-16: 「沒有就叫 AI 跟人問，問了就安裝」「我只想傳 repo link」.
test('scripts/ready.sh on a computer with nothing: says each thing missing and its command, installs nothing', { skip: process.platform === 'win32' }, async () => {
  const { spawnSync } = await import('node:child_process'), { symlinkSync } = await import('node:fs');
  const bin = tempDir('yoga2-bare-'), where = c => spawnSync('/bin/sh', ['-c', `command -v ${c}`], { encoding: 'utf8' }).stdout.trim(); symlinkSync(where('uname'), `${bin}/uname`);
  const r = spawnSync('/bin/sh', ['scripts/ready.sh'], { encoding: 'utf8', cwd: new URL('../', import.meta.url), env: { PATH: bin, HOME: bin } });
  assert.equal(r.status, 1, r.stderr); for (const what of ['Node.js 22', 'Git ', 'ffmpeg']) assert.match(r.stdout, new RegExp(`MISSING  ${what}`)); assert.match(r.stdout, /LATER +GitHub CLI/); assert.match(r.stdout, /Ask the person first/);
  // It only tells: every command that installs is inside what it prints.
  for (const line of readFileSync(new URL('../scripts/ready.sh', import.meta.url), 'utf8').split('\n')) assert.doesNotMatch(line.trim(), /^(sudo|brew|winget|apt|npm|curl)\b/, line);
});
test('scripts/chrome.mjs finds Chrome on Windows too', async () => {
  const { findChrome } = await import('../scripts/chrome.mjs'), at = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  assert.equal(findChrome({ PROGRAMFILES: 'C:\\Program Files' }, 'win32', p => p === at), at); assert.equal(findChrome({ CHROMIUM_BIN: '/x' }, 'linux'), '/x');
});
// The person, 2026-12-16 「換掉」: anyone may download this repository, so the tests' picture is Luna, not a person.
test('the only picture among the test fixtures is Luna', async () => {
  const { readdirSync } = await import('node:fs'); assert.deepEqual(readdirSync(new URL('./fixtures/', import.meta.url)).filter(f => /\.(jpe?g|png|webp|heic)$/i.test(f)), ['half-body-luna.jpg']);
});
test('README.md: its pictures are there', async () => {
  const { existsSync } = await import('node:fs'), text = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const [, path] of text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
});
// The person, 2026-12-16: 「有 issue 要問人是否上傳，可以的話，AI 就發 issue 進來」.
test('scripts/building-issue.mjs: nothing private in it, and an unfinished one is not sent', async () => {
  const { clean, notReady, MARK } = await import('../scripts/building-issue.mjs');
  const text = clean('/Users/mei.lin/Yoga2/src C:\\Users\\Mei\\Yoga2 file:///home/mei/x mei.lin@example.com.tw ghp_abcdefghijklmnop1234 src/shows/a.js');
  assert.doesNotMatch(text, /mei|ghp_|example/i); assert.match(text, /src\/shows\/a\.js/);
  assert.match(notReady(`# [蓋樓] x\n\n${MARK}想做到什麼）`), /沒填/); assert.match(notReady('# x\n\ny'), /蓋樓/); assert.equal(notReady('# [蓋樓] 跳下來\n\n穿過地板'), null); assert.match(notReady(`# [蓋樓] x\n${'字'.repeat(70000)}`), /太長/);
});
// Issue 845: 「機器人在拿雞蛋從左邊蛋架放到右邊蛋架，有時候會太大力，就會壓爆，有時候就剛好」.
test('機器人訓練館: the robot breaks some eggs and puts the others whole on the right rack', async () => {
  const { default: show, BREAKS, LANDS } = await import('../src/shows/robots.js'), THREE = await import('three'), group = new THREE.Group();
  assert.equal(BREAKS.length, 2); assert.equal(LANDS.length, 3); assert.ok(BREAKS[0] < LANDS[0] && LANDS[0] < BREAKS[1] && BREAKS[1] < LANDS[1], 'sometimes too hard, sometimes right');
  const { createShowRig, captureRest } = await import('../src/coach/show/show-rig.js'), { loadCharacter } = await import('./helpers/character.js'), model = await loadCharacter(), stage = new THREE.Group(); stage.add(model); group.add(stage);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin(); const player = await show.build({ THREE, rig });
  const whole = () => { const out = []; group.traverse(o => { if (o.isMesh && o.visible && o.geometry.type === 'SphereGeometry' && o.geometry.parameters.radius === .062) out.push(o.position.x); }); return out; };
  player.frame(3, .5); assert.equal(whole().length, 6); assert.ok(whole().every(x => x < .3), 'all on the left'); player.frame(29.9, .5);
  assert.equal(whole().length, 4); assert.equal(whole().filter(x => x > .5).length, 3, 'three on the right rack, one in her hands'); player.dispose(); rig.end();
});
test('issue 2438: only a new building leaves its picture in the folder: the beach\'s, drawn to compare with, made the check of one\'s own say no', () => {
  assert.match(readFileSync(new URL('../scripts/building.mjs', import.meta.url), 'utf8'), /&& isNew\(\)\) \{ await mkdir\(new URL\('docs\/buildings\/'/);
});
