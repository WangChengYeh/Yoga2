// The person, 2026-12-16: 「有建立building sop, 也要有建立GLB sop」. coaches/README.md and the scripts it names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { checkRecipe, BODY } from '../scripts/coach/recipe.mjs';
import { findBlender } from '../scripts/coach/tools.mjs';

const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8'), guide = read('coaches/README.md');
test('the two recipes a new coach begins from are right', () => {
  for (const f of readdirSync(new URL('templates/coach/', root))) assert.deepEqual(checkRecipe(JSON.parse(read(`templates/coach/${f}`)), '/none'), [], f);
});
test('a coach is an adult, dressed, and what is wrong is said', () => {
  const good = JSON.parse(read('templates/coach/woman.json')), wrong = change => checkRecipe({ ...good, ...change }, '/none').join('\n');
  for (const age of [12, 19, '30', undefined]) assert.match(wrong({ age }), /成年人/); assert.match(wrong({ clothes: [] }), /一套衣服/); assert.match(wrong({ clothes: [{ name: 'shoes05' }] }), /一套衣服/);
  assert.match(wrong({ body: { wings: 1 } }), /body\.wings/); assert.match(wrong({ clothes: [{ name: 'female_sportsuit01', color: 'red' }] }), /顏色/); assert.match(wrong({ targets: { '../x': 1 } }), /targets/);
});
// The person, 2026-12-16, with a photo of a cat: 「SOP 輸入動物」.
test('an animal from its photo: what its recipe may say, and the guide names all of it', async () => {
  const { ANIMALS, SHAPE, COLORS } = await import('../scripts/coach/recipe.mjs'), cat = JSON.parse(read('templates/coach/cat.json')), wrong = change => checkRecipe({ ...cat, ...change }, '/none').join('\n');
  assert.match(wrong({ animal: 'dragon' }), /cat/); assert.match(wrong({ colors: { fur: 'orange' } }), /colors\.fur/); assert.match(wrong({ shape: { flat: 2 } }), /shape\.flat/); assert.match(wrong({ pattern: 'stars' }), /pattern/);
  for (const a of ANIMALS) assert.ok(existsSync(new URL(`templates/coach/${a}.json`, root)), a); for (const k of [...Object.keys(SHAPE), ...Object.keys(COLORS)]) assert.ok(guide.includes(k), k);
  const shown = JSON.parse(guide.match(/```json\n([\s\S]*?)```/)[1]); assert.deepEqual(checkRecipe(shown, '/none'), []); // the orange cat's, in the guide
  assert.match(read('.gitignore'), /^coaches\/\*\.jpg$/m); assert.match(guide, /照片只在人的電腦上看/); // a pet's photo stays at home
});
test('coaches/README.md: its links, commands and fields are there', () => {
  for (const [, path] of guide.matchAll(/\]\((?!http)([^)#]+)/g)) assert.ok(existsSync(new URL(path, new URL('coaches/', root))), path);
  const scripts = JSON.parse(read('package.json')).scripts; for (const [, name] of guide.matchAll(/npm run ([\w-]+)/g)) assert.ok(scripts[name], name);
  for (const k of Object.keys(BODY)) assert.ok(guide.includes(`\`${k}\``), k); for (const label of ['換教練的 3D 模型（GLB）', '選擇教練 GLB', '還原預設教練 Luna']) { assert.ok(guide.includes(label)); assert.ok(read('src/index.html').includes(label), label); }
});
test("a person's own coach does not go into git", () => { assert.match(read('.gitignore'), /^coaches\/\*\.json$/m); assert.match(read('.gitignore'), /^coaches\/\*\.glb$/m); });
// The README no longer tells people to build with Claude Code (the person, 2026-12-20: 「不要再有Claude code 建置」).
test('every door leads to it', () => { for (const f of ['AGENTS.md', 'CLAUDE.md', 'docs/README.md', 'docs/GLB_IMPORT.md']) assert.match(read(f), /coaches\/README\.md/, f); });
test('Blender can be named by hand', () => assert.equal(findBlender({ COACH_BLENDER: '/x/blender' }, 'linux'), '/x/blender'));
test('scripts/ready.sh coach: what is missing for a coach, and nothing about sending it', { skip: process.platform === 'win32' }, async () => {
  const { spawnSync } = await import('node:child_process'), { mkdtempSync, symlinkSync } = await import('node:fs'), { tmpdir } = await import('node:os');
  if (process.platform === 'darwin' && existsSync('/Applications/Blender.app')) return; // it looks in /Applications itself
  const bin = mkdtempSync(`${tmpdir()}/yoga2-bare-`); symlinkSync(spawnSync('/bin/sh', ['-c', 'command -v uname'], { encoding: 'utf8' }).stdout.trim(), `${bin}/uname`);
  const r = spawnSync('/bin/sh', ['scripts/ready.sh', 'coach'], { encoding: 'utf8', cwd: root, env: { PATH: bin, HOME: bin } });
  for (const what of ['Blender', 'MPFB', "MakeHuman's hair"]) assert.match(r.stdout, new RegExp(`MISSING  ${what}`)); assert.doesNotMatch(r.stdout, /GitHub CLI|ffmpeg/);
});
test('checking a GLB never deletes it, also from the folder of results', async () => {
  const { spawnSync } = await import('node:child_process'), { mkdirSync, writeFileSync, rmSync } = await import('node:fs'), dir = new URL('test-results/coach/kit-test/', root), file = new URL('kit-test.glb', dir);
  mkdirSync(dir, { recursive: true }); writeFileSync(file, 'not a glb');
  const r = spawnSync(process.execPath, ['scripts/coach.mjs', 'test-results/coach/kit-test/kit-test.glb'], { encoding: 'utf8', cwd: root, env: { ...process.env, INIT_CWD: '' } });
  assert.equal(r.status, 1); assert.match(r.stdout, /FAIL the app does not take this file/); assert.equal(readFileSync(file, 'utf8'), 'not a glb'); rmSync(dir, { recursive: true });
});
// The person, 2026-12-16: 「每個GLB都是給出這些給使用者確認：正面全身，背面全身，特寫正面、特寫側面、特寫45度」.
test('issue 2116: six confirmation pictures for every GLB, including a close-up from behind', async () => {
  const { CONFIRM, CONFIRM_SIZE } = await import('../scripts/coach/confirm.mjs');
  assert.deepEqual(CONFIRM.map(v => v.name), ['正面全身', '背面全身', '特寫正面', '特寫側面', '特寫45度', '特寫背面']);
  assert.deepEqual(CONFIRM.map(v => [v.of, v.deg]), [['body', 0], ['body', 180], ['head', 0], ['head', 90], ['head', 45], ['head', 180]]);
  // The photo tools check this size and crop the front at exactly (0, 1040).
  assert.deepEqual(CONFIRM_SIZE, [1200, 3700]);
  assert.deepEqual(CONFIRM.map(v => v.box), [
    [0, 0, 600, 1040], [600, 0, 600, 1040], [0, 1040, 1200, 960],
    [0, 2000, 600, 740], [600, 2000, 600, 740], [0, 2740, 1200, 960],
  ]);
  assert.equal(CONFIRM.reduce((sum, { box: [, , w, h] }) => sum + w * h, 0), CONFIRM_SIZE[0] * CONFIRM_SIZE[1]); for (const f of ['coaches/README.md', 'docs/COACH_GLB_OK.md']) assert.match(read(f), /confirm\.jpg/);
});
