// issue 1597: the GitHub Pages entry loaded three, html2canvas and MediaPipe from jsDelivr.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ADDONS } from '../scripts/vendor-web.mjs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('issue 1597: the Pages root loads its libraries from its own vendor/, nothing from jsDelivr', () => {
  assert.doesNotMatch(read('index.html'), /jsdelivr/i);
  assert.doesNotMatch(read('scripts/sync-pages.mjs'), /jsdelivr/i);
  assert.match(read('index.html'), /data-vision-root="\.\/vendor\/mediapipe\/"/);
  for (const f of ['three/three.module.js', 'three/three.core.js', 'html2canvas.esm.js', 'mediapipe/vision_bundle.mjs', 'mediapipe/wasm/vision_wasm_internal.wasm', ...ADDONS.map(a => `addons/${a}`)])
    assert.ok(existsSync(new URL(`../vendor/${f}`, import.meta.url)), f);
  assert.match(read('.github/workflows/pages.yml'), /git diff --exit-code -- index\.html vendor/, 'the build check also keeps vendor/ in step');
});
