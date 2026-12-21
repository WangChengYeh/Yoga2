// issue 1657: eight files each read window.__yoga2App, and Android sets it only as the page loads: read before that, the app
// counted as the web page and offered the host's buildings, outfits and pets. devices/platform is the one reading now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { appOf, inApp } from '../src/devices/platform/index.js';
import { noCustom } from '../src/flow/custom.js';

test('issue 1657: the shell\'s word first; before it comes, the address of the Android and Windows apps', () => {
  assert.equal(appOf({ __yoga2App: 'ios', location: { origin: 'http://localhost:8080' } }), 'ios');
  assert.equal(appOf({ location: { origin: 'https://appassets.androidplatform.net' } }), 'android', 'Android, the shell\'s word not there yet');
  assert.equal(appOf({ location: { origin: 'https://app.yoga2.local' } }), 'windows');
  assert.equal(appOf({ location: { origin: 'https://wangchengyeh.github.io' } }), '', 'the web page');
  assert.equal(appOf(undefined), '', 'a worker: no window');
  assert.equal(inApp({ location: { origin: 'https://appassets.androidplatform.net' } }), true);
  assert.equal(noCustom(appOf({ location: { origin: 'https://appassets.androidplatform.net' } })), true, 'nothing made for one player in the Android app, however late the word');
});

test('issue 1657: window.__yoga2App is read only in devices/platform', () => {
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map(String).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/'));
  const code = f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n');
  assert.deepEqual(files.filter(f => !f.startsWith('devices/platform/') && /__yoga2App\b/.test(code(f))), []);
});
