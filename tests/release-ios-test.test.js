// #1649: release.sh built the iPhone .ipa but never tested the iPhone app, and the release notes said nothing about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1649: an app release tests the iPhone (simulator always, a connected unlocked iPhone too) and says so in the notes', () => {
  const sh = readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8');
  const at = sh.indexOf('step "6c. iPhone self-test"'); assert.ok(at > sh.indexOf('step "6b.') && at < sh.indexOf('step "7. Android"'), 'after the iPhone build, before Android');
  const part = sh.slice(at, sh.indexOf('step "7. Android"'));
  assert.match(part, /ios\/package\.sh [^\n]*&& ios\/test\.sh/);
  assert.match(part, /note "iPhone 自我測試（模擬器）：通過"/);
  assert.match(part, /devicectl list devices/); assert.match(part, /lockState/);
  assert.match(part, /ios\/device-test\.sh --rounds 1/);
  for (const said of ['沒有連著 iPhone，這次沒在 iPhone 上測', '手機鎖著，這次沒在 iPhone 上測']) assert.ok(part.includes(said), said);
  assert.match(part, /FAILED="\$FAILED ios-test"/); assert.match(part, /FAILED="\$FAILED ios-device-test"/);
});
