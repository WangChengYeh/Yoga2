import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The update button must keep working when the 3D scene, camera or speech fail
// to start, so its entry loads nothing but update.js and runs on its own script tag.
test('update entry depends only on update.js and is its own script tag', () => {
  const entry = readFileSync(new URL('../src/update-entry.js', import.meta.url), 'utf8');
  assert.deepEqual([...entry.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1].split('?')[0]), ['./update.js', './devices/platform/index.js']);
  assert.match(entry, /setupUpdater\(\{ document, location: window\.location, fetch: window\.fetch\.bind\(window\), app: inApp\(\) \}\)/);
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /<script type="module" src="\.\/update-entry\.js\?v=[\d.]+"><\/script>/);
  const imports = (name) => [...readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8').matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1].split('?')[0]);
  assert.deepEqual(imports('update.js'), ['./release.js'], 'update.js needs only the version');
  assert.deepEqual(imports('release.js'), [], 'release.js imports nothing');
  assert.deepEqual(imports('devices/platform/index.js'), [], 'which app it is needs nothing either');
});
