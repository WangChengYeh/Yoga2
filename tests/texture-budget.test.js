import test from 'node:test';
import assert from 'node:assert/strict';
import { textureLimit, texturesMax, fittedSize, textureBytes, fitModelTextures } from '../src/devices/gpu/textures.js';

// Issue 585 「崩潰」: 175 MB of coach pictures on an iPhone that draws the 3D 529 × 1045.
test('issue 585: a phone gets 2048 pictures, a large screen keeps 4096, never under 1024', () => {
  assert.equal(textureLimit(1045), 2048, 'iPhone 13 Pro Max in the app');
  assert.equal(textureLimit(845 * 1.25), 2048); assert.equal(textureLimit(792 * 1.75), 2048, 'the Android test phone');
  assert.equal(textureLimit(2160), 4096); assert.equal(textureLimit(9000), 4096);
  assert.equal(textureLimit(300), 1024); assert.equal(textureLimit(0), 4096, 'size not known yet: as it is');
});

test('issue 2428: every phone gets 2048 whatever its screen and display size; a tablet and a computer keep 4096, unless they have little memory', () => {
  const on = (userAgent, deviceMemory) => ({ userAgent, deviceMemory }), android = m => `Mozilla/5.0 (Linux; Android 15; ${m}) AppleWebKit/537.36 Chrome/143.0.0.0`;
  const limit = (cssLongest, nav) => textureLimit(cssLongest * 1.75, { max: texturesMax(nav) });
  const phone = on(`${android('PJZ110; wv')} Mobile Safari/537.36`, 8), tablet = on(`${android('Pixel Tablet')} Safari/537.36`, 8), mac = on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143.0.0.0', 8);
  for (const css of [792 /* OnePlus */, 914 /* Pixel 7 */, 1067 /* Pixel 7, smallest display size */, 1280]) assert.equal(limit(css, phone), 2048, `${css}`);
  assert.equal(limit(1366, on('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)')), 2048);
  assert.equal(limit(1280, tablet), 4096); assert.equal(limit(1440, mac), 4096); assert.equal(limit(1440, on(mac.userAgent)), 4096, 'memory not said');
  assert.equal(limit(1280, { ...tablet, deviceMemory: 4 }), 2048); assert.equal(limit(300, phone), 1024);
});

test('issue 585: a picture keeps its shape; one within the limit is left alone', () => {
  assert.deepEqual(fittedSize(4096, 4096, 2048), { width: 2048, height: 2048 });
  assert.deepEqual(fittedSize(4031, 4031, 2048), { width: 2048, height: 2048 });
  assert.deepEqual(fittedSize(4096, 2048, 2048), { width: 2048, height: 1024 });
  assert.equal(fittedSize(512, 512, 2048), null); assert.equal(fittedSize(2048, 2048, 2048), null);
});

test('issue 585: her two 4K pictures go from 175 MB to 44 MB; the lashes are untouched; a shared picture is cut once', () => {
  const closed = [], picture = (w, h, name) => ({ width: w, height: h, close: () => closed.push(name) });
  const skin = { image: picture(4031, 4031, 'skin') }, cloth = { image: picture(4096, 4096, 'cloth') }, lashes = { image: picture(512, 512, 'lashes') };
  const meshes = [{ material: { map: skin } }, { material: [{ map: cloth }, { map: skin, alphaMap: lashes }] }, {}];
  const drawn = [], makeCanvas = (w, h) => ({ width: w, height: h, getContext: () => ({ drawImage: (img, x, y, dw, dh) => drawn.push([dw, dh]) }) });
  const report = fitModelTextures({ traverse: f => meshes.forEach(f) }, 2048, { makeCanvas });
  assert.equal(report.cut, 2); assert.deepEqual(drawn, [[2048, 2048], [2048, 2048]]); assert.deepEqual(closed, ['skin', 'cloth']);
  assert.equal(skin.image.width, 2048); assert.equal(skin.needsUpdate, true); assert.equal(lashes.image.width, 512); assert.equal(lashes.needsUpdate, undefined);
  assert.ok(Math.abs(report.bytesBefore / 1e6 - 177.5) < 2, `${report.bytesBefore}`); assert.ok(Math.abs(report.bytesAfter / 1e6 - 46.1) < 2, `${report.bytesAfter}`);
  assert.equal(textureBytes(4096, 4096), 89478485);
});

test('graphics card ledger: who holds how much, and whether a new piece fits (docs/MODULES.md, devices/gpu)', async () => {
  const { createLedger } = await import('../src/devices/gpu/index.js');
  const seen = [], ledger = createLedger({ limit: 300e6, onChange: e => seen.push(`${e.who} ${e.fits}`) });
  assert.equal(ledger.reserve('coach', 48e6), true); assert.equal(ledger.reserve('ai', 200e6), true); assert.equal(ledger.used, 248e6);
  assert.equal(ledger.reserve('venue', 100e6), false, 'over what the device can give: recorded, and said'); assert.equal(ledger.used, 348e6);
  ledger.release('venue'); assert.equal(ledger.free, 52e6);
  assert.equal(ledger.reserve('coach', 100e6), true, 'the same name replaces its own share'); assert.deepEqual(ledger.holders, { coach: 100e6, ai: 200e6 });
  assert.deepEqual(seen, ['coach true', 'ai true', 'venue false', 'venue true', 'coach true']);
  assert.equal(createLedger().reserve('anything', 9e12), true, 'no limit known: everything fits');
});
