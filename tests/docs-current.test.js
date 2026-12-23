// #1609 「文件和註解裡的過時說法」: the facts the docs repeat are checked against the code they describe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('README names the web model file the app really uses', () => {
  const models = JSON.parse(read('src/devices/ai/llm-models.json'));
  const web = models.web.map(m => m.file).filter(Boolean);
  assert.ok(web.length); for (const f of web) assert.ok(read('README.md').includes(f), f);
  assert.doesNotMatch(read('README.md'), /gemma-4-E2B-it-web\.litertlm/);
});

test('the Android order in llm-models.json says NPU, GPU, CPU', () => {
  assert.match(JSON.parse(read('src/devices/ai/llm-models.json')).about, /NPU file[^;]*then the GPU, then the CPU/);
});

test('the Xcode project carries the app version, and release.sh --bump keeps it', () => {
  const version = JSON.parse(read('package.json')).version, pbx = read('ios/Yoga2.xcodeproj/project.pbxproj');
  const found = [...pbx.matchAll(/MARKETING_VERSION = ([0-9.]+);/g)].map(m => m[1]);
  assert.ok(found.length >= 2); for (const v of found) assert.ok(v === version || v.split('.').slice(0, 2).join('.') === version.split('.').slice(0, 2).join('.'), `${v} vs ${version}`);
  assert.match(read('scripts/release.sh'), /s\/MARKETING_VERSION = \[0-9\.\]\*;\/MARKETING_VERSION = \$VERSION;\//);
});

test('no doc points the report back end at debug-server or calls the report picture-free', () => {
  assert.doesNotMatch(read('docs/README.md'), /\.\.\/debug-server\/README\.md/);
  assert.doesNotMatch(read('report-server/server.py'), /no camera or screen picture/);
});

// #1601 「中英混用、同一地方叫法不一」: the page's headings are Chinese, and Luna (inside the apps) is 載入, not 下載.
test('no English headings or 「factor」 on the page; Luna is loaded, not downloaded', async () => {
  const html = read('src/index.html');
  for (const word of ['A LITTLE SPACE FOR YOURSELF', 'PRACTICE TOGETHER', 'TALK TO YOUR COACH', 'MEET YOUR PRACTICE', '降載 factor']) assert.ok(!html.includes(word), word);
  const { downloadText } = await import('../src/devices/display/loading-screen.js');
  assert.match(downloadText({ got: 0, total: 0 }), /^正在載入 Luna/);
});

test('issue 1607: the disabled debug-server is gone; reports go to report-server and no doc points at it', () => {
  assert.equal(existsSync(new URL('../debug-server', import.meta.url)), false);
  assert.doesNotMatch(read('docs/DEBUGGING.md'), /debug-server/);
});

// Issue 1912: a tag on GitHub but not in this clone was made again here, and its push was refused with no word why.
test('issue 1912: release.sh fetches the tag from GitHub before it decides whether to make one; FEATURES.md counts COACH_TOOLS', async () => {
  const s = read('scripts/release.sh'), fetch = s.indexOf('git fetch -q origin "refs/tags/$TAG:refs/tags/$TAG"'), at = s.indexOf('AT=$(git rev-parse -q --verify "refs/tags/$TAG^{commit}"');
  assert.ok(fetch > 0 && fetch < at, 'fetched first');
  const { COACH_TOOLS } = await import('../src/coach/talk/coach-tools.js');
  assert.match(read('docs/FEATURES.md'), new RegExp(`COACH_TOOLS\`（${COACH_TOOLS.length} 個）`));
});
