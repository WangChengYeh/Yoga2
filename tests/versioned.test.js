import test from 'node:test';
import assert from 'node:assert/strict';
import { versioned } from '../src/versioned.js';

test('the person, 2026-12-14: the page\'s own files get the release version; other sites, blobs and stamped ones do not', () => {
  const here = 'https://wangchengyeh.github.io/Yoga2/';
  assert.equal(versioned('./public/models/luna-v2.glb', '1.2.3', here), './public/models/luna-v2.glb?v=1.2.3');
  assert.equal(versioned('./packs/a.bin?x=1', '1.2.3', here), './packs/a.bin?x=1&v=1.2.3');
  assert.equal(versioned('https://wangchengyeh.github.io/Yoga2/x.json', '1.2.3', here), 'https://wangchengyeh.github.io/Yoga2/x.json?v=1.2.3');
  assert.equal(versioned('https://storage.googleapis.com/m.task', '1.2.3', here), 'https://storage.googleapis.com/m.task');
  assert.equal(versioned('blob:https://x/1', '1.2.3', here), 'blob:https://x/1');
  assert.equal(versioned('./app.js?v=1.2.2', '1.2.3', here), './app.js?v=1.2.2');
});

test('a report lists the files whose version is not the page\'s (the person, 2026-12-14: new and old mixed)', async () => {
  const { staleFiles } = await import('../src/versioned.js');
  const here = 'https://wangchengyeh.github.io/Yoga2/', e = (name, transferSize = 100) => ({ name, transferSize, decodedBodySize: 100 });
  const out = staleFiles({ here, version: '1.2.3', entries: [e(here + 'app.js?v=1.2.3'), e(here + 'old.js?v=1.2.2', 0), e(here + 'public/models/luna-v2.glb', 0), e(here + 'public/favicon.svg'), e('https://cdn.jsdelivr.net/x.js')] });
  assert.deepEqual(out, [{ path: '/Yoga2/old.js', v: '1.2.2', cached: true }, { path: '/Yoga2/public/models/luna-v2.glb', v: null, cached: true }]);
});
