// Issue 1657: the Android app puts window.__yoga2App and its shims in as the first script of each page it serves
// (AppHead.java, plain Java, run here), on every WebView: an old one no longer gets them late and acts as the web version.
import test from 'node:test';
import assert from 'node:assert/strict';
import { javaTest } from './helpers/java.js';

test('issue 1657: the app script is the first script of the page, on every WebView', t => {
  const said = javaTest(t, 'AppHead', { args: ['index.html'] }); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
});
