import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The pose engine's files are found from the page, never from the module that imports them (#1724: a relative
// ./vendor/… from index.html was imported from src/coach/watch/pose-core.js → src/coach/watch/vendor/… 404).
test('issue 1724: the MediaPipe root is resolved against the page before import()', () => {
  const src = readFileSync(new URL('../src/coach/watch/pose-panel.js', import.meta.url), 'utf8');
  const line = src.split('\n').find(l => /sdkRoot = /.test(l)) || '';
  assert.match(line, /sdkRoot = page \? new URL\(given, page\)\.href : given/);
  assert.match(line, /page = globalThis\.location\?\.href/);
  const page = 'https://example.org/Yoga2/', given = './vendor/libs-0.180.0-1.3.0-1.4.1/mediapipe/';
  assert.equal(new URL(given, page).href + 'vision_bundle.mjs', 'https://example.org/Yoga2/vendor/libs-0.180.0-1.3.0-1.4.1/mediapipe/vision_bundle.mjs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const root = /data-vision-root="([^"]+)"/.exec(html)?.[1];
  if (root) { const dir = new URL(root, 'file:///r/').pathname.replace(/^\/r\//, ''); assert.ok(readFileSync(new URL('../' + dir + 'vision_bundle.mjs', import.meta.url)).length > 1000, dir); }
});
