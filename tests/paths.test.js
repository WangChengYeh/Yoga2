// Every src/ file the build scripts and workflows name exists (issue 651: windows.yml still read
// ./src/llm-models.json after it moved to src/devices/ai/, and the Windows build failed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const files = dir => existsSync(dir) ? readdirSync(dir).filter(f => /\.(ya?ml|sh|mjs|ps1)$/.test(f)).map(f => join(dir, f)) : [];
test('the scripts and workflows name only src/ files that exist', () => {
  const missing = [];
  for (const file of ['.github/workflows', 'scripts', 'android', 'ios', 'mac', 'windows'].flatMap(files)) {
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:^|[\s'"`(=])\.?\/?(src\/[\w./-]+\.(?:json|mjs|js|wasm|css|html)\b)/gm)) {
      if (!existsSync(path)) missing.push(`${file}: ${path}`);
    }
  }
  assert.deepEqual(missing, []);
});
