// issue 1597: the GitHub Pages entry loaded three, html2canvas and MediaPipe from jsDelivr.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ADDONS, pagesVendorDir } from '../scripts/vendor-web.mjs';
import { looseFiles } from './helpers/file-versions.js';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1597: the Pages root loads its libraries from its own vendor/, nothing from jsDelivr', async () => {
  assert.doesNotMatch(read('index.html'), /jsdelivr/i);
  assert.doesNotMatch(read('scripts/sync-pages.mjs'), /jsdelivr/i);
  const lib = await pagesVendorDir();
  assert.match(lib, /^vendor\/libs-\d+\.\d+\.\d+-\d+\.\d+\.\d+-\d+\.\d+\.\d+$/, 'the libraries\' versions in the folder\'s name');
  assert.ok(read('index.html').includes(`data-vision-root="./${lib}/mediapipe/"`));
  assert.ok(read('index.html').includes(`"three":"./${lib}/three/three.module.js"`));
  for (const f of ['three/three.module.js', 'three/three.core.js', 'html2canvas.esm.js', 'mediapipe/vision_bundle.mjs', 'mediapipe/wasm/vision_wasm_internal.wasm', ...ADDONS.map(a => `addons/${a}`)])
    assert.ok(existsSync(new URL(`../${lib}/${f}`, import.meta.url)), f);
  assert.match(read('.github/workflows/pages.yml'), /git diff --exit-code -- index\.html vendor/, 'the build check also keeps vendor/ in step');
});

test('issue 1597: the file-version check lets through only the libraries\' versioned folder', () => {
  const o = 'http://x', q = p => ({ url: o + p, initiator: {} });
  assert.deepEqual(looseFiles([q('/vendor/libs-0.180.0-1.3.0-1.4.1/three/three.module.js')], o, '1.0.0'), []);
  assert.equal(looseFiles([q('/vendor/three/three.module.js'), q('/src/app.js')], o, '1.0.0').length, 2, 'anything else still needs ?v=');
});
