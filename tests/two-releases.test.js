// A page left open across a release (GitHub Pages serves the newest files whatever ?v= asks for): the next building's code is
// the new release's, and with it second copies of the modules it shares with the app (src/show-kit/shared.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tempDir } from './helpers/temp-dir.js';

const FILES = ['release.js', 'versioned.js', 'show-kit/shared.js', 'show-kit/small.js', 'show-kit/packed.js', 'show-kit/loading.js', 'show-kit/name.js', 'coach/model/coaches.js', 'devices/language/index.js'];
/** These modules as the release `version` serves them: a folder of its own, every ?v= stamped with that version. */
const release = version => {
  const dir = tempDir('yoga2-release-'), now = JSON.parse(readFileSync('version.json')).version; writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  for (const f of FILES) { mkdirSync(dirname(join(dir, f)), { recursive: true }); cpSync(join('src', f), join(dir, f)); writeFileSync(join(dir, f), readFileSync(join(dir, f), 'utf8').replaceAll(now, version)); }
  return f => import(`${pathToFileURL(join(dir, f))}?v=${version}`);
};

test('issue 585: a building that comes from a newer release than the page reads the app\'s own state: the phone\'s small pictures, the level\'s pack, how far the files are, who the coach is', async () => {
  const app = release('7.0.1'), building = release('7.0.2'), url = './shows/pool/tex/a_diff.jpg', small = './shows/pool/tex/a_diff.s.jpg';
  const [a, b] = await Promise.all([app, building].map(async get => ({ ...await get('show-kit/small.js'), ...await get('show-kit/packed.js'), ...await get('show-kit/loading.js'), ...await get('show-kit/name.js'), ...await get('coach/model/coaches.js'), ...await get('devices/language/index.js'), ...await get('release.js') })));
  assert.deepEqual([a.APP_VERSION, b.APP_VERSION, a.register === b.register], ['7.0.1', '7.0.2', false], 'two copies, of two releases');
  a.small.on = true; assert.equal(b.smallUrl(url), small, 'the phone\'s size');
  a.register(small, 'blob:one'); assert.equal(b.fromPack(small), 'blob:one', 'from the pack, not the network');
  // Held by both: the last one to let go frees it, whichever copy it asks.
  b.register(small, 'blob:one'); a.forget([small]); assert.equal(a.fromPack(small), 'blob:one'); b.forget([small]); assert.equal(a.fromPack(small), small);
  b.loading.total = 12; assert.equal(a.loading.total, 12, 'what the door says');
  a.callCoach('阿橘'); assert.equal(b.named('Luna 說'), '阿橘說'); a.callCoach(null); assert.equal(b.named('Luna 說'), 'Luna 說');
  a.learn({ '北站': 'North stop', 'Luna 贏了': 'Luna wins', '阿橘': 'Aju' }); assert.equal(b.tr('北站'), 'North stop', 'the language, issue 2833'); a.callCoach('阿橘'); assert.equal(b.named('Luna 贏了'), 'Aju wins'); a.callCoach(null); a.learn(null);
});
