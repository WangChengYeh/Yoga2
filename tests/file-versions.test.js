import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { looseFiles, askedBy, contentHash } from './helpers/file-versions.js';

const O = 'https://x.io', asks = (...urls) => urls.map(url => ({ url, initiator: { type: 'script', stack: { callFrames: [], parent: { description: 'await', callFrames: [{ url: `${O}/node_modules/three.js`, lineNumber: 3, functionName: 'load' }, { url: `${O}/src/a/car.js?v=1.2.3`, lineNumber: 71, functionName: 'loadCar' }] } } } }));
test('a file of the site without the release\'s version, or with another, is named with the code that asked for it', () => {
  assert.deepEqual(looseFiles(asks(`${O}/m/luna.glb?v=1.2.2`, `${O}/m/colormap.png`, `${O}/m/colormap.png`, `${O}/src/a.js?v=1.2.3`), O, '1.2.3'), [
    { file: '/m/luna.glb', version: '1.2.2', by: '/src/a/car.js:72 loadCar()' }, { file: '/m/colormap.png', version: 'none', by: '/src/a/car.js:72 loadCar()' }]);
});
test('not files of the release: the page, its icon, questions to the server, other sites, things in memory', () => {
  assert.deepEqual(looseFiles(asks(`${O}/`, `${O}/public/favicon.svg`, `${O}/version.json?probe=5`, `${O}/version.json?check=5`, 'https://cdn.io/a.js', `blob:${O}/1-2`, 'data:,x'), O, '1.2.3'), []);
});
test('issue 761: a file stamped with its own content is right only when the stamp is the file\'s', () => {
  const real = contentHash('/Yoga2/public/models/luna-v2.glb'); assert.match(real, /^h-[0-9a-f]{12}$/);
  assert.deepEqual(looseFiles(asks(`${O}/public/models/luna-v2.glb?v=${real}`), O, '1.2.3'), []);
  assert.deepEqual(looseFiles(asks(`${O}/packs/gym.s.bin?v=${contentHash('/packs/gym.s.bin')}`), O, '1.2.3'), []); assert.match(contentHash('/packs/gym.s.bin'), /^h-/);
  assert.equal(looseFiles(asks(`${O}/public/models/luna-v2.glb?v=h-000000000000`), O, '1.2.3').length, 1);
});
test('a file the page itself names, and a script typed in by a test', () => {
  assert.equal(askedBy({ type: 'parser', url: `${O}/index.html`, lineNumber: 9 }, O), '/index.html:10 (parser)');
  assert.match(askedBy({ type: 'script', stack: { callFrames: [{ url: '', lineNumber: 0, functionName: '' }] } }, O), /a test/);
});
test('the release runs the check before the version\'s pull request and before it publishes', () => {
  const s = readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8'), at = t => { const i = s.indexOf(t); assert.ok(i > 0, t); return i; };
  assert.ok(at('node scripts/check-file-versions.mjs ||') < at('gh pr create')); assert.ok(at('check-file-versions.mjs | tee') < at('gh release create'));
});
