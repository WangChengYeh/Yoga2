// Only one's own building (src/buildings/README.md 「規定」; the person, 2026-12-16): scripts/building-scope.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { judge, changedHere } from '../scripts/building-scope.mjs';

const added = path => ({ path, status: 'added' }), changed = (path, patch) => ({ path, status: 'modified', patch });
const line = ids => `  Object.freeze({ id: 'c1', name: '第一章', levels: Object.freeze([${ids.map(i => `'${i}'`).join(', ')}]) }),`;
const chapters = (was, is) => changed('src/levels/chapters.js', `@@ -3 +3 @@\n-${line(was)}\n+${line(is)}`);
const own = [...['levels', 'buildings', 'venues', 'shows'].map(d => added(`src/${d}/tea-house.js`)), added('public/shows/tea-house/audio.mp3'), added('public/shows/tea-house/manifest.json'), added('packs/tea-house.bin'), added('packs/tea-house.s.bin'), added('docs/buildings/tea-house.jpg'),
  changed('src/levels/index.js'), changed('src/buildings/index.js'), chapters(['hall-1', 'ring-1'], ['hall-1', 'ring-1', 'tea-house'])];

test('a building with all it makes is in order', () => assert.deepEqual(judge(own), { ids: ['tea-house'], outside: [] }));
test('anything else is told, with what to do instead', () => {
  const why = file => judge([...own, file]).outside.map(([path, text]) => `${path} ${text}`).join();
  for (const f of ['src/app.js', 'src/flow/level-panel.js', 'src/style.css', 'tests/levels.test.js', 'scripts/building.mjs', 'package.json', '.github/workflows/pages.yml', 'CLAUDE.md', 'public/models/luna-v2.glb']) { assert.match(why(changed(f)), /App 的檔案/, f); assert.match(why(added(`${f}.new`)), /App 的檔案/, f); }
  for (const f of ['src/show-kit/story.js', 'src/buildings/kit.js', 'templates/building/api.json']) assert.match(why(changed(f)), /積木和介面/, f);
  for (const f of ['src/shows/beach.js', 'src/venues/gym.js', 'src/levels/hall-1.js', 'packs/beach.bin']) { assert.match(why(changed(f)), /不是這棟新樓/, f); assert.match(why({ path: f, status: 'removed' }), /不是這棟新樓/, f); }
  assert.match(why(added('src/shows/tea-house.js.png')), /不是這棟新樓/); assert.match(why(added('public/shows/tea-house/photo.jpg')), /不是這棟新樓/);
  const order = (...a) => judge([...own.slice(0, -1), chapters(...a)]).outside.length;
  assert.equal(order(['hall-1', 'ring-1'], ['ring-1', 'hall-1', 'tea-house']), 1); assert.equal(order(['hall-1', 'ring-1'], ['hall-1', 'tea-house']), 1);
});
test('what is changed in this folder: committed, not committed and new files, since the app\'s main', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-scope-')), git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  const put = (f, text) => { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); };
  try {
    git('init', '-q', '-b', 'main'); assert.equal(changedHere(dir), null);
    put('src/app.js', 'a\n'); put('src/style.css', 'a\n'); put('src/levels/chapters.js', line(['hall-1']) + '\n'); git('add', '.'); git('commit', '-qm', 'app');
    git('remote', 'add', 'origin', 'https://github.com/WangChengYeh/Yoga2.git'); git('update-ref', 'refs/remotes/origin/main', 'HEAD'); git('switch', '-qc', 'building-x');
    put('src/levels/x.js', 'x'); put('src/levels/chapters.js', line(['hall-1', 'x']) + '\n'); git('add', '.'); git('commit', '-qm', 'x'); put('src/app.js', 'b\n'); put('src/新.js', 'b\n');
    const { ids, outside } = judge(changedHere(dir)); assert.deepEqual(ids, ['x']); assert.deepEqual(outside.map(o => o[0]).sort(), ['src/app.js', 'src/新.js']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
// On pull_request (GitHub starts no pull_request_target in public repositories), and the pull request's files are never fetched or run.
test('the workflow reads the list of files only', () => {
  const text = readFileSync(new URL('../.github/workflows/building-scope.yml', import.meta.url), 'utf8');
  assert.match(text, /on:\n  pull_request:\n/); assert.match(text, /ref: main\n/); assert.doesNotMatch(text, /head\.(sha|ref)|npm |: write/); assert.equal(text.match(/- run:/g).length, 1); assert.match(text, /- run: node scripts\/building-scope\.mjs --pull "\$NUMBER"\n/);
});
