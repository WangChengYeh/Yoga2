// issue 2433, 2429: the phone's checks can fail. Their deciding parts run here (the AI's own answer: tests/ai-check.test.js) with a broken AI, a reloaded page and an old build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { GUARD, aiLoaded, keepGuard } from '../scripts/android-phone-parts.mjs';
import { SILENT_PAGE } from '../scripts/silent-page.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));

test('issue 2433: an AI that broke while loading fails; only a device that cannot have it is skipped', () => {
  assert.equal(aiLoaded('AI 對話已開啟 · 本機 Gemma 4'), true);
  assert.equal(aiLoaded('AI 載入失敗'), false); assert.equal(aiLoaded(null), false, 'nothing said until the end');
  const said = readFileSync(join(root, 'src/devices/ai/diagnostics.js'), 'utf8');
  for (const code of ['MODEL_NEEDS_OK', 'NATIVE_LLM_NO_MODEL']) assert.equal(aiLoaded(new RegExp(` ${code}:'([^']+)'`).exec(said)[1]), null, code);
});

for (const [name, what] of [['the guard', GUARD], ['silence alone', SILENT_PAGE]]) test(`issue 2429: after a reload the page still has ${name} (a made-up inspector)`, async () => {
  const kept = []; let page;
  const load = () => { const window = { fetch: async () => 'out', open: () => 'a window' };
    page = vm.createContext({ window, location: { href: 'https://app.test/', origin: 'https://app.test' }, XMLHttpRequest: class { open() {} }, HTMLMediaElement: class { play() { return this.volume; } }, AudioNode: class { connect() {} }, URL, TypeError, Promise, Object });
    for (const s of kept) vm.runInContext(s, page); };
  load();
  const send = async (method, p) => { if (method === 'Page.addScriptToEvaluateOnNewDocument') { kept.push(p.source); return { result: { identifier: '1' } }; } if (method === 'Runtime.evaluate') return { result: { result: { value: vm.runInContext(p.expression, page) } } }; return { result: {} }; };
  assert.equal(await keepGuard(send, what), true);
  for (const when of ['now', 'after a reload']) {
    assert.equal(vm.runInContext('const a = new HTMLMediaElement(); a.volume = 1; a.play()', page), 0, `silent ${when}`);
    if (what === GUARD) await assert.rejects(page.window.fetch('https://api.github.com/'), /nothing leaves the app/, when);
    load();
  }
  assert.equal(await keepGuard(async (m, p) => m.startsWith('Page.add') ? { error: {} } : send(m, p)), false, 'a page that would forget it is not guarded');
});

test('issue 2429: the web test builds first, and stops when it cannot; the app test takes this version only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-fake-')), bin = join(dir, 'platform-tools');
  try {
    mkdirSync(bin);
    writeFileSync(join(bin, 'adb'), '#!/bin/sh\n[ "$1" = devices ] && printf "List\\nfake\\tdevice\\n"\nexit 0\n', { mode: 0o755 });
    writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho "npm $*" >> "${dir}/npm.log"\nexit 7\n`, { mode: 0o755 });
    const run = (f) => spawnSync('sh', [join(root, f)], { encoding: 'utf8', timeout: 20000, env: { ...process.env, ANDROID_HOME: dir, ANDROID_SERIAL: 'fake', PORT: '18777', PATH: `${bin}:${process.env.PATH}` } });
    const web = run('scripts/android-web-test.sh');
    assert.equal(web.status, 7, web.stderr); assert.match(readFileSync(join(dir, 'npm.log'), 'utf8'), /run -s build/, 'also when a dist/ is already there');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const app = readFileSync(join(root, 'android/test.sh'), 'utf8');
  assert.doesNotMatch(app, /ls -t/); assert.match(app, /Yoga2-\$VERSION-android-dev\.apk/);
  assert.match(readFileSync(join(root, 'scripts/android-web-test.sh'), 'utf8'), /trap 'put_volume_back; close_browser; /, 'no browser left behind');
});
