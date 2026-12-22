// Issue 1602: the web version is linted on every pull request (ESLint's recommended rules); the rules today's code does not
// pass yet are listed in eslint.config.js and may only come back on, never be added to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1602: pull requests run ESLint on the web version, from its recommended rules', () => {
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).scripts.lint, 'eslint .');
  assert.match(readFileSync('.github/workflows/pages.yml', 'utf8'), /- run: npm run lint/);
  const config = readFileSync('eslint.config.js', 'utf8');
  assert.match(config, /js\.configs\.recommended/);
  for (const app of ['ios', 'mac', 'windows']) assert.ok(config.includes(`'${app}/**'`), `${app} is the release's, not CI's`);
  // Of android/, only the page scripts the app puts in its WebView are web code CI checks (issue 1753); its Java and build are the release's.
  assert.ok(config.includes("'android/*'") && config.includes("'!android/app/src/main/assets/*.js'"), 'android: only its page scripts');
  const off = [...config.matchAll(/'([a-z-]+)': 'off'/g)].map(m => m[1]).sort();
  assert.ok(off.every(r => ['no-empty', 'no-irregular-whitespace', 'no-regex-spaces', 'no-unused-vars', 'no-useless-escape'].includes(r)), `only these may be off: ${off}`);
});
