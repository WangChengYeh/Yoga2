import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('issue 2666: a Windows self-test that failed is a failed run, with its report kept', () => {
  const ps = read('windows/package.ps1'); assert.match(ps, /if \(\$wrong\) \{ throw \$wrong \}\s*$/); assert.doesNotMatch(ps, /Write-Warning "(?:Self-test|No self-test)/); assert.match(read('.github/workflows/windows.yml'), /if: always\(\)[^\n]*\n\s+with:\n\s+name: yoga2-windows/);
});
test('issue 2666: a release leaves the checkout as it was, and takes only Android files of its own commit', () => {
  const r = read('scripts/release.sh'); assert.doesNotMatch(r, /cp [^\n]*docs\/voice-ai-results\.md/); assert.match(r, /-android\.commit"[\s\S]{0,60}\[ "\$OF" = "\$\(git rev-parse HEAD\)" \] \|\|/); assert.match(read('android/package.sh'), /git rev-parse HEAD[\s\S]+-android\.commit"/);
  for (const d of ['docs/BUILD-TEST.md', 'docs/APPS.md', 'docs/TESTING.md']) { assert.match(read(d), /YOGA2_APPLE_TESTS=1/); assert.match(read(d), /YOGA2_ANDROID_PHONE_TEST=1/); }
});
test('issue 2666: a test with sound ends at midnight', () => {
  const hour = h => execFileSync('sh', [new URL('../scripts/quiet.sh', import.meta.url).pathname, '1'], { env: { ...process.env, YOGA2_HOUR: h }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); assert.equal(hour('23'), ''); assert.equal(hour('00'), '--mute');
  for (const f of ['ios/test.sh', 'mac/test.sh']) assert.match(read(f), /-z "\$MUTE" \][^\n]*sh scripts\/quiet\.sh 1[^\n]*(?:terminate|pkill)[^\n]*return 1; fi/);
});
