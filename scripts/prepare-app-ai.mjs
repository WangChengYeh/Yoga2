// Gets what the Mac app carries so its AI works offline: the WebLLM library,
// one model's weights and its WebGPU program, into .cache/app-ai/<model>/.
//   node scripts/prepare-app-ai.mjs [--model 1.5B] [--half f16|f32]
// Files are checked against the sizes the model lists; downloads resume per file.
import { mkdir, writeFile, readFile, stat, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
const argv = process.argv.slice(2), arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const size = arg('--model', '1.5B'), half = arg('--half', 'f16'), SDK = '0.2.89';
const modelId = `Qwen2.5-${size}-Instruct-q4${half}_1-MLC`, out = resolve('.cache/app-ai', modelId);
const exists = path => stat(path).then(s => s.size, () => -1);

async function download(url, path, expected) {
  if (expected != null && await exists(path) === expected) return 'kept';
  if (expected == null && await exists(path) > 0) return 'kept';
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (expected != null && data.length !== expected) throw new Error(`${url}: ${data.length} bytes, expected ${expected}`);
  await writeFile(`${path}.part`, data); await rename(`${path}.part`, path); return 'new';
}

// 1. The library, from npm (the same version the web uses from the CDN).
const sdkDir = join(out, 'web-llm'); await mkdir(sdkDir, { recursive: true });
if (await exists(join(sdkDir, 'index.js')) <= 0) {
  const tmp = resolve('.cache/app-ai/npm'); await mkdir(tmp, { recursive: true });
  const tgz = execFileSync('npm', ['pack', `@mlc-ai/web-llm@${SDK}`, '--silent', '--pack-destination', tmp], { encoding: 'utf8', shell: process.platform === 'win32' }).trim().split('\n').pop();
  execFileSync('tar', ['xzf', join(tmp, tgz), '-C', tmp]);
  await writeFile(join(sdkDir, 'index.js'), await readFile(join(tmp, 'package/lib/index.js')));
  await writeFile(join(sdkDir, 'LICENSE'), await readFile(join(tmp, 'package/LICENSE')));
}
// 2. The model record the library already knows: where the weights and program live.
const sdkSource = await readFile(join(sdkDir, 'index.js'), 'utf8');
const record = sdkSource.match(new RegExp(`model_id: "${modelId}",\\s*model_lib: modelLibURLPrefix \\+\\s*modelVersion \\+\\s*"([^"]+)"`));
const version = sdkSource.match(/const modelVersion = "([^"]+)"/)[1], prefix = sdkSource.match(/const modelLibURLPrefix = "([^"]+)"/)[1];
if (!record) throw new Error(`${modelId} is not in web-llm ${SDK}`);
const lib = record[1].replace(/^\//, ''); await mkdir(join(out, 'lib'), { recursive: true });
console.log('program', lib, await download(`${prefix}${version}/${lib}`, join(out, 'lib', lib)));
// 3. The weights: every file the model repository lists, with its size.
const files = (await (await fetch(`https://huggingface.co/api/models/mlc-ai/${modelId}/tree/main`)).json()).filter(f => f.type === 'file' && !['.gitattributes', 'README.md'].includes(f.path));
const weights = join(out, 'models', modelId, 'resolve', 'main'); await mkdir(weights, { recursive: true });
let total = 0;
for (const f of files) { total += f.size; process.stdout.write(`${f.path} ${await download(`https://huggingface.co/mlc-ai/${modelId}/resolve/main/${f.path}`, join(weights, f.path), f.size)}\n`); }
await writeFile(join(out, 'manifest.json'), JSON.stringify({ modelId, size, sdk: SDK, lib, files: files.map(f => ({ path: f.path, size: f.size })), bytes: total }, null, 1));
console.log(`${modelId}: ${files.length} files, ${(total / 1e9).toFixed(2)} GB in ${out}`);
