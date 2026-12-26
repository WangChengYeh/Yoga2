// issue 2435: what others made is on the list, and its license text goes along in every app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { pagesVendorDir } from '../scripts/vendor-web.mjs';
const at = f => new URL(`../${f}`, import.meta.url), read = f => readFileSync(at(f), 'utf8');
const list = read('THIRD_PARTY_ASSETS.md'), texts = read('public/licenses/OTHERS.txt');

test('issue 2435: every library a program of ours is built with is on the list, by its own version', () => {
  const npm = Object.entries(JSON.parse(read('package.json')).dependencies);
  const gradle = [...read('android/app/build.gradle').matchAll(/^\s*implementation '([^:]+:[^:]+|[^:]+):([\d.]+)'/gm)].map(m => [m[1].split(':').at(-1), m[2]]);
  const nuget = [...read('windows/Yoga2/Yoga2.csproj').matchAll(/PackageReference Include="([^"]+)" Version="([^"]+)"/g)].map(m => [m[1], m[2]]);
  const models = [...read('scripts/prepare-pose.mjs').matchAll(/mediapipe-models\/(\w+)\//g)].map(m => [m[1], '']);
  assert.ok(npm.length >= 4 && gradle.length >= 3 && nuget.length >= 1 && models.length >= 2, 'nothing read: the way they are written changed');
  for (const [name, version] of [...npm, ...gradle, ...nuget, ...models]) assert.ok(list.toLowerCase().includes(name.toLowerCase()) && list.includes(version), `${name} ${version} is not in THIRD_PARTY_ASSETS.md`);
  for (const [name, version] of [['sherpa-onnx', /sherpa-onnx-([\d.]+)\.aar/]]) assert.ok(list.includes(`${name} ${version.exec(read('android/fetch-speech.sh'))[1]}`));
});

test('issue 2435: the license texts are whole and go into the build, the Pages site and the Windows app', async () => {
  const apache = read('public/licenses/APACHE-2.0.txt'); assert.match(apache, /TERMS AND CONDITIONS FOR USE/); assert.match(apache, /END OF TERMS AND CONDITIONS/);
  for (const who of ['MediaPipe', 'LiteRT-LM', 'sherpa-onnx', 'ONNX Runtime', 'KISS FFT', 'utf8proc', 'JSON for Modern C++', 'hclust-cpp', 'Eigen', 'ML Kit', 'WebView2', '.NET']) assert.ok(texts.includes(who), who);
  const lib = await pagesVendorDir(); for (const f of ['mediapipe/LICENSE.txt', 'mediapipe/NOTICE.txt', 'THREE-LICENSE.txt', 'HTML2CANVAS-LICENSE.txt']) assert.ok(existsSync(at(`${lib}/${f}`)), f);
  assert.match(read('scripts/build.mjs'), /cp\('public', 'dist'/); // public/licenses goes with it
  for (const f of ['windows/package.sh', 'windows/package.ps1']) assert.match(read(f), /windows\/licenses/, f);
  for (const f of ['DOTNET-THIRD-PARTY-NOTICES.txt', 'WEBVIEW2-NOTICE.txt']) assert.ok(read(`windows/licenses/${f}`).length > 1000, f);
});

test('issue 2435: both names of the app are kept, and the app names the programs it uses', () => {
  const luna = read('LICENSE-LUNA.md'), [zh, en] = luna.split('\n---\n'); for (const half of [zh, en]) for (const name of [/[「"]Yoga Avatar 3D City/, /[「"]Yoga 3D City/]) assert.match(half, name);
  const page = read('src/index.html'), credits = page.slice(page.indexOf('id="credits"'), page.indexOf('</details>', page.indexOf('id="credits"')));
  for (const who of ['Three.js', 'html2canvas', 'MediaPipe', 'LiteRT-LM', 'sherpa-onnx', 'ML Kit', 'WebView2']) assert.ok(credits.includes(who), who);
});
