// #1670 (5): android/package.sh reads the AAB's signer also when keytool is not on PATH or is macOS's failing stub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1670 (5): find-keytool skips a keytool that fails and finds the one in JAVA_HOME', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'keytool-'));
  const tool = (path, code) => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, `#!/bin/sh\nexit ${code}\n`); chmodSync(path, 0o755); };
  tool(join(dir, 'stub/keytool'), 1); tool(join(dir, 'jdk/bin/keytool'), 0);
  const found = execFileSync('sh', ['android/find-keytool.sh'], { env: { PATH: `${join(dir, 'stub')}:/bin`, JAVA_HOME: join(dir, 'jdk') } }).toString().trim();
  assert.equal(found, join(dir, 'jdk/bin/keytool'));
});

test('issue 1670 (5): package.sh uses it, reads the certificate with openssl without it, and still never keeps a debug AAB', () => {
  const sh = readFileSync('android/package.sh', 'utf8');
  assert.match(sh, /KEYTOOL=\$\(sh android\/find-keytool\.sh\)/);
  assert.doesNotMatch(sh, /\$\(keytool /, 'not the bare keytool on PATH');
  assert.match(sh, /openssl pkcs7 -inform DER -print_certs/);
  assert.match(sh, /elif \[ -n "\$YOGA2_KEYSTORE" \]; then\s*echo "FAIL: neither keytool nor openssl/, 'a --keystore build whose signer cannot be read fails clearly');
  assert.match(sh, /\*"Android Debug"\*\|""\)[\s\S]*rm -f "\$AAB"/, '#1580 kept');
});
