// The iPhone and Android packages copy the web files with links resolved (2026-12-13: the v0.17.1
// iPhone install failed, "Invalid symlink: …/web/models/pose_landmarker_lite.task", a model kept
// in a cache and linked into public/models).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const file of ['ios/package.sh', 'android/package.sh']) {
  test(`${file} copies the web files with links resolved`, () => {
    const s = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(s, /cp -RL dist\/\. "\$WEB\/"/);
    assert.doesNotMatch(s, /cp -R dist\/\. "\$WEB\/"/);
  });
}
