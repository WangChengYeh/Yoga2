// #1597 「一開始就載入 410 KB 的 html2canvas」: the screen picture library comes only when a report is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('app.js loads html2canvas only inside the report screenshot', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /^import\s+html2canvas/m, 'no static import at start');
  assert.match(app, /screenshot:\(\.\.\.args\)=>import\('html2canvas'\)\.then\(m=>m\.default\(\.\.\.args\)\)/);
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /"html2canvas":"\.\/vendor\/html2canvas\.esm\.js"/, 'from the site itself, not a CDN');
});
