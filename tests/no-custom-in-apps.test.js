// #1650: nothing checked, in the apps themselves, that they have no 我的造型, no pet from a photo and no player's building
// (0.19.112–0.19.114, #1566). Each app's self-test now reads window.__yoga2Custom (flow/custom.js customReport).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customReport } from '../src/flow/custom.js';

test('issue 1650: customReport: an app with none of it passes; any of it, or the host asked for it, fails; the web page has all and passes', () => {
  assert.deepEqual(customReport({ app: 'ios', outfit: false, pets: false, buildings: false, asked: ['/api/report', '/api/status'] }), { app: 'ios', ok: true, found: [] });
  assert.deepEqual(customReport({ app: 'android', outfit: true, pets: false, buildings: false }).found, ['我的造型']);
  assert.deepEqual(customReport({ app: 'mac', outfit: false, pets: false, buildings: false, asked: ['/api/building/abc', '/api/building/abc', '/api/pet', '/api/nightclub'] }).found, ['主機 /api/building/abc', '主機 /api/pet', '主機 /api/nightclub']);
  assert.equal(customReport({ app: 'windows', outfit: false, pets: true, buildings: false }).ok, false);
  assert.equal(customReport({ app: undefined, outfit: true, pets: true, buildings: true }).ok, true, 'the web page');
});

test('issue 1650: the page reports it from what it runs with, and every app\'s self-test checks it', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /const wired = wireCustom\(\{ app: appOf\(\), host \}\)/); assert.match(app, /window\.__yoga2Custom = wired\.report;/);
  assert.match(app, /const custom = wired\.custom;/);
  assert.match(app, /createMyPets\(\{ custom,/); assert.match(app, /mine: custom \? myOutfit : null/);
  for (const f of ['ios/Yoga2/SelfTest.swift', 'mac/Yoga2/SelfTest.swift', 'scripts/android-self-test.mjs', 'windows/Yoga2/SelfTest.cs']) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(s.includes('no player-made outfits, pets or buildings in the app (#1650)') && s.includes('window.__yoga2Custom()'), f);
  }
});

// issue 1751: the wiring app.js runs, run for real for each app (it was only matched as text): the apps take nothing made for
// one player and catch a host asked for one; the web page takes all and passes.
test('issue 1751: wireCustom, run for ios, android, mac, windows and the web page', async () => {
  const { wireCustom } = await import('../src/flow/custom.js');
  for (const app of ['ios', 'android', 'mac', 'windows', null]) {
    const calls = [], host = { ask(p) { calls.push(p); return 'asked'; }, send(p) { calls.push(p); return 'sent'; } };
    const w = wireCustom({ app, host });
    assert.equal(w.custom, !app, String(app)); assert.equal(w.host, host);
    assert.equal(host.ask('/api/levels?x=1'), 'asked'); assert.deepEqual(w.report(), { app, ok: true, found: app ? [] : ['我的造型', '寵物照片', '玩家建築'] });
    assert.equal(host.send('/api/outfit/abc#q'), 'sent'); assert.deepEqual(calls, ['/api/levels?x=1', '/api/outfit/abc#q']);
    const r = w.report(); assert.equal(r.ok, !app, String(app)); assert.ok(r.found.includes('主機 /api/outfit/abc'));
  }
});
