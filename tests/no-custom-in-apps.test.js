// #1650: nothing checked, in the apps themselves, that they have no 我的造型, no pet from a photo and no player's building
// (0.19.112–0.19.114, #1566). Each app's self-test now reads window.__yoga2Custom (flow/custom.js customReport).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customReport } from '../src/flow/custom.js';

test('issue 1650: customReport: an app with none of it passes; any of it, or the host asked for it, fails; the web page has all and passes', () => {
  assert.deepEqual(customReport({ app: 'ios', outfit: false, pets: false, buildings: false, asked: ['/api/report', '/api/status'] }), { app: 'ios', ok: true, found: [] });
  assert.deepEqual(customReport({ app: 'android', outfit: true, pets: false, buildings: false }).found, ['我的造型']);
  assert.deepEqual(customReport({ app: 'mac', outfit: false, pets: false, buildings: false, asked: ['/api/building/abc', '/api/building/abc', '/api/pet'] }).found, ['主機 /api/building/abc', '主機 /api/pet']);
  assert.equal(customReport({ app: 'windows', outfit: false, pets: true, buildings: false }).ok, false);
  assert.equal(customReport({ app: undefined, outfit: true, pets: true, buildings: true }).ok, true, 'the web page');
});

test('issue 1650: the page reports it from what it runs with, and every app\'s self-test checks it', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /window\.__yoga2Custom = \(\) => customReport\(\{ app: appOf\(\), outfit: custom, pets: custom, buildings: !closedOn\(appOf\(\)\), asked: \[\.\.\.hostAsked\] \}\)/);
  assert.match(app, /for \(const k of \['ask', 'send'\]\) \{ const f = host\[k\];[^\n]*hostAsked\.add/);
  assert.match(app, /createMyPets\(\{ custom,/); assert.match(app, /mine: custom \? myOutfit : null/);
  for (const f of ['ios/Yoga2/SelfTest.swift', 'mac/Yoga2/SelfTest.swift', 'scripts/android-self-test.mjs', 'windows/Yoga2/SelfTest.cs']) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(s.includes('no player-made outfits, pets or buildings in the app (#1650)') && s.includes('window.__yoga2Custom()'), f);
  }
});
