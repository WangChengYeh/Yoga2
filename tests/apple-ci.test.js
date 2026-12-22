// issue 1602: CI compiles the iPhone and Mac apps when they change, with the LiteRT-LM the release uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1602: the iPhone and Mac apps compile in CI on every change to them, before they merge', () => {
  const ci = readFileSync('.github/workflows/apple.yml', 'utf8');
  for (const path of ['ios/**', 'mac/**', 'scripts/litertlm-apple.sh']) assert.ok(ci.split('pull_request:')[1].split('push:')[0].includes(`'${path}'`), `pull requests that touch ${path}`);
  assert.match(ci, /runs-on: macos-/);
  assert.match(ci, /sh scripts\/litertlm-apple\.sh/, 'the library the release uses, checked by its hash');
  assert.match(ci, /xcodebuild -quiet -project ios\/Yoga2\.xcodeproj -scheme Yoga2 -configuration Release -destination 'generic\/platform=iOS Simulator' [^\n]* build CODE_SIGNING_ALLOWED=NO/);
  assert.match(ci, /sh mac\/build\.sh/);
  assert.match(ci, /permissions:\s*\n\s*contents: read/, 'reads only');
  assert.doesNotMatch(ci, /secrets\.|TEAM|-allowProvisioningUpdates|altool|notarytool/, 'nothing signed with a key, nothing uploaded');
  // The same commands the release runs (ios/package.sh, mac/build.sh), so CI compiles what ships.
  assert.match(readFileSync('ios/package.sh', 'utf8'), /xcodebuild -quiet -project ios\/Yoga2\.xcodeproj -scheme Yoga2 -configuration Release -destination "\$DEST"/);
  assert.match(readFileSync('ios/package.sh', 'utf8'), /scripts\/litertlm-apple\.sh/);
  assert.match(readFileSync('scripts/litertlm-apple.sh', 'utf8'), /shasum -a 256 -c/);
});
