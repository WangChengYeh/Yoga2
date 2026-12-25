// What the whole look at the program of 2026-12-26 found, one test each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tempDir } from './helpers/temp-dir.js';
import { GROUPS } from '../src/devices/display/fullscreen-tools.js';
const read = p => readFileSync(p, 'utf8');
test('issue 2419: each line that says why the voice or the camera does nothing can be reached in the ⋯ menu', () => {
  const inMenu = GROUPS.flatMap(([, keys]) => keys), page = read('src/index.html');
  for (const id of ['voice-input-error', 'voice-audio-status', 'voice-status', 'guidance-status', 'camera-status', 'camera-feedback']) { assert.ok(inMenu.includes(id), id); assert.match(page, new RegExp(`id="${id}"`)); }
});
test('issue 2420: 看房 has its day and its evening light in the scene, and no second shadow', () => {
  const code = read('src/venues/house/build.js').replace(/\/\/.*$/gm, ''); assert.match(code, /scene\.add\(hemi, sun\);/); assert.doesNotMatch(code, /sun\.castShadow/);
  const [, evening, day] = /h\.sun\.intensity = k \? ([\d.]+) : ([\d.]+);/.exec(read('src/venues/house.js')); assert.ok(+evening > 1 && +day < .5);
});
test('issue 2397: anything not committed stops a release, also a model or an iPhone file nobody added', () => {
  const dir = tempDir('clean-'), git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' }); git('init', '-q'); git('config', 'user.email', 'a@b.c'); git('config', 'user.name', 'a'); writeFileSync(join(dir, '.gitignore'), 'out/\n'); git('add', '.'); git('commit', '-qm', 'a');
  const lines = read('scripts/release.sh').match(/\[ -z "\$\(git status --porcelain[^\n]*/g), [line] = lines; assert.equal(new Set(lines).size, 1, 'one rule'); assert.equal(lines.length, 2); const stops = () => spawnSync('sh', ['-c', line], { cwd: dir }).status;
  mkdirSync(join(dir, 'out')); writeFileSync(join(dir, 'out/a'), ''); assert.equal(stops(), 0, 'what the scripts make'); mkdirSync(join(dir, 'public/models'), { recursive: true }); writeFileSync(join(dir, 'public/models/luna.glb'), 'x'); assert.equal(stops(), 1); assert.match(read('scripts/merge-release.sh'), /UNKNOWN=\$\(git status --porcelain \| grep '\^\?\?'\)/);
});
