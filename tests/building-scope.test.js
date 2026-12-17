// Only one's own building (src/buildings/README.md 「規定」; the person, 2026-12-16): scripts/building-scope.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GATES_PER_MAP } from '../src/coach/roam/level-layout.js';
import { judge, changedHere, LISTS } from '../scripts/building-scope.mjs';

const added = path => ({ path, status: 'added' }), changed = path => ({ path, status: 'modified' });
const own = [...['levels', 'buildings', 'venues', 'shows'].map(d => added(`src/${d}/tea-house.js`)), added('public/shows/tea-house/audio.mp3'), added('public/shows/tea-house/manifest.json'), added('packs/tea-house.bin'), added('packs/tea-house.s.bin'), added('docs/buildings/tea-house.jpg'), added('tests/buildings/tea-house.test.js')];

test('a building with all it makes is in order', () => assert.deepEqual(judge(own), { ids: ['tea-house'], outside: [] }));
test('anything else is told, with what to do instead', () => {
  const why = file => judge([...own, file]).outside.map(([path, text]) => `${path} ${text}`).join();
  for (const f of ['src/app.js', 'src/flow/level-panel.js', 'src/style.css', 'tests/levels.test.js', 'scripts/building.mjs', 'package.json', '.github/workflows/pages.yml', 'CLAUDE.md', 'public/models/luna-v2.glb']) { assert.match(why(changed(f)), /App 的檔案/, f); assert.match(why(added(`${f}.new`)), /App 的檔案/, f); }
  for (const f of ['src/show-kit/story.js', 'src/buildings/kit.js', 'templates/building/api.json']) assert.match(why(changed(f)), /積木和介面/, f);
  for (const f of ['src/shows/beach.js', 'src/venues/gym.js', 'src/levels/hall-1.js', 'packs/beach.bin']) { assert.match(why(changed(f)), /不是這棟新樓/, f); assert.match(why({ path: f, status: 'removed' }), /不是這棟新樓/, f); }
  assert.match(why(added('src/shows/tea-house.js.png')), /不是這棟新樓/); assert.match(why(added('public/shows/tea-house/photo.jpg')), /不是這棟新樓/);
  // Issue 856 (「改善code 讓Building 擴充的PR要可以file 獨立」): the lists everyone would change are in nobody's pull request.
  for (const f of LISTS) assert.match(why(changed(f)), /名單由 App 自己產生.*building-commit -- tea-house/, f);
  assert.match(why(added('tests/buildings/gates.test.js')), /App 的檔案/);
});
test('what is changed in this folder: committed, not committed and new files, since the app\'s main', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-scope-')), git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  const put = (f, text) => { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); };
  try {
    git('init', '-q', '-b', 'main'); assert.equal(changedHere(dir), null);
    put('src/app.js', 'a\n'); put('src/style.css', 'a\n'); put('src/levels/chapters.js', 'a\n'); git('add', '.'); git('commit', '-qm', 'app');
    git('remote', 'add', 'origin', 'https://github.com/WangChengYeh/Yoga2.git'); git('update-ref', 'refs/remotes/origin/main', 'HEAD'); git('switch', '-qc', 'building-x');
    put('src/levels/x.js', 'x'); git('add', '.'); git('commit', '-qm', 'x'); put('src/levels/chapters.js', 'made here\n'); put('src/app.js', 'b\n'); put('src/新.js', 'b\n');
    const { ids, outside } = judge(changedHere(dir)); assert.deepEqual(ids, ['x']); assert.deepEqual(outside.map(o => o[0]).sort(), ['src/app.js', 'src/新.js']);
    git('add', 'src/levels/chapters.js'); git('commit', '-qm', 'list'); assert.ok(judge(changedHere(dir)).outside.some(o => o[0] === 'src/levels/chapters.js')); // committed: told
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
// On pull_request (GitHub starts no pull_request_target in public repositories), and the pull request's files are never fetched or run.
test('the workflow reads the list of files only', () => {
  const text = readFileSync(new URL('../.github/workflows/building-scope.yml', import.meta.url), 'utf8');
  assert.match(text, /on:\n  pull_request:\n/); assert.match(text, /ref: main\n/); assert.doesNotMatch(text, /head\.(sha|ref)|npm |: write/); assert.equal(text.match(/- run:/g).length, 1); assert.match(text, /- run: node scripts\/building-scope\.mjs --pull "\$NUMBER"\n/);
});

test('a new level goes to the end of the order, by id, and a full map is followed by a new chapter; no number changes', async () => {
  const { withLevels } = await import('../scripts/build-levels-index.mjs'), now = readFileSync(new URL('../src/levels/chapters.js', import.meta.url), 'utf8');
  const read = t => [...t.matchAll(/levels: Object\.freeze\(\[([^\]]*)\]\)/g)].map(m => [...m[1].matchAll(/'([\w-]+)'/g)].map(x => x[1])), was = read(now).flat();
  assert.equal(withLevels(now, was), now);
  const both = read(withLevels(now, ['tea-house', ...was, 'aquarium'])); assert.deepEqual(both.flat(), [...was, 'aquarium', 'tea-house']);
  const many = Array.from({ length: 40 }, (_, i) => `x${String(i).padStart(2, '0')}`), maps = read(withLevels(now, [...was, ...many]));
  assert.deepEqual(maps.flat(), [...was, ...many]); assert.ok(maps.length > 2 && maps.every(m => m.length <= GATES_PER_MAP - 1));
});
// Two people build at the same time: both commit only their own files, and git puts them together by itself.
test('npm run building-commit: the building and nothing else, the lists as the app has them', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-commit-')), run = (p, ...a) => spawnSync(p, a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' } });
  const git = (...a) => { const r = run('git', ...a); assert.equal(r.status, 0, r.stderr); return r.stdout; }, put = (f, text) => { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); };
  try {
    git('init', '-q', '-b', 'main'); for (const f of ['building-commit.mjs', 'building-scope.mjs']) put(`scripts/${f}`, readFileSync(new URL(`../scripts/${f}`, import.meta.url), 'utf8')); put('src/app.js', 'a'); for (const f of LISTS) put(f, 'app\n'); put('package.json', '{"type":"module"}');
    git('add', '.'); git('commit', '-qm', 'app'); git('remote', 'add', 'origin', 'https://github.com/WangChengYeh/Yoga2.git'); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    for (const id of ['aquarium', 'tea-house']) {
      git('switch', '-qc', `building-${id}`, 'main'); for (const d of ['levels', 'buildings', 'venues', 'shows']) put(`src/${d}/${id}.js`, `name: '${id}'`); for (const f of LISTS) put(f, `app\n${id}\n`); put('src/app.js', 'b');
      const r = run('node', 'scripts/building-commit.mjs', id); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /Committed 4 files.*[\s\S]*src\/app\.js/);
      assert.deepEqual(git('diff', '--name-only', 'main', 'HEAD').trim().split('\n').sort(), ['buildings', 'levels', 'shows', 'venues'].map(d => `src/${d}/${id}.js`)); git('checkout', '-q', '--', '.');
    }
    git('merge', '-q', '--no-edit', 'building-aquarium'); assert.equal(git('status', '--porcelain'), '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
