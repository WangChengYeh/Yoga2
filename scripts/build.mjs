import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/vendor/three', { recursive: true });
await cp('src', 'dist', { recursive: true });
await cp('node_modules/html2canvas/dist/html2canvas.esm.js', 'dist/vendor/html2canvas.esm.js');
await cp('node_modules/html2canvas/LICENSE', 'dist/vendor/HTML2CANVAS-LICENSE.txt');
await cp('public', 'dist', { recursive: true });
await cp('version.json', 'dist/version.json');
for (const name of ['three.module.js', 'three.core.js']) {
  await cp(`node_modules/three/build/${name}`, `dist/vendor/three/${name}`);
}
await mkdir('dist/vendor/addons/loaders', { recursive: true });
await mkdir('dist/vendor/addons/controls', { recursive: true });
await mkdir('dist/vendor/addons/exporters', { recursive: true });
await cp('node_modules/three/examples/jsm/exporters/GLTFExporter.js', 'dist/vendor/addons/exporters/GLTFExporter.js');
await mkdir('dist/vendor/addons/environments', { recursive: true });
await cp('node_modules/three/examples/jsm/environments/RoomEnvironment.js', 'dist/vendor/addons/environments/RoomEnvironment.js');
await mkdir('dist/vendor/addons/utils', { recursive: true });
await cp('node_modules/three/examples/jsm/loaders/GLTFLoader.js', 'dist/vendor/addons/loaders/GLTFLoader.js');
await cp('node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'dist/vendor/addons/utils/BufferGeometryUtils.js');
await cp('node_modules/three/examples/jsm/utils/SkeletonUtils.js', 'dist/vendor/addons/utils/SkeletonUtils.js');
await mkdir('dist/vendor/addons/libs', { recursive: true });
await cp('node_modules/three/examples/jsm/libs/meshopt_decoder.module.js', 'dist/vendor/addons/libs/meshopt_decoder.module.js');
await mkdir('dist/vendor/addons/objects', { recursive: true });
await cp('node_modules/three/examples/jsm/objects/Reflector.js', 'dist/vendor/addons/objects/Reflector.js');
await mkdir('dist/vendor/addons/geometries', { recursive: true });
await cp('node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js', 'dist/vendor/addons/geometries/RoundedBoxGeometry.js');
await cp('node_modules/three/LICENSE', 'dist/vendor/THREE-LICENSE.txt');
await mkdir('dist/vendor/mediapipe', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs', 'dist/vendor/mediapipe/vision_bundle.mjs');
// Only the loader the app uses: FilesetResolver.forVisionTasks(root) takes vision_wasm_internal; the other one
// (vision_wasm_module_internal, 15 MB, for forVisionTasks(root, true)) was carried by the web and every app for nothing.
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'dist/vendor/mediapipe/wasm', { recursive: true, filter: (from) => !/_module_internal\./.test(from) });
// LiteRT-LM.js (Gemma 4 in the browser): library + WebAssembly inside the build, so an app
// downloads nothing but the model. Its one bare import (@litertjs/utils) points at the copy.
await mkdir('dist/vendor/litert-lm/wasm', { recursive: true });
for (const found of await readdir('node_modules/@litert-lm/core/dist', { recursive: true })) {
  const name = found.replaceAll('\\', '/'); // Windows lists sub\\file
  if (!name.endsWith('.js') || name.split('/').includes('testing')) continue;
  const depth = name.split('/').length - 1, utils = `${depth ? '../'.repeat(depth) : './'}litertjs-utils.js`;
  const code = await readFile(`node_modules/@litert-lm/core/dist/${name}`, 'utf8');
  await mkdir(`dist/vendor/litert-lm/${name}`.replace(/\/[^/]+$/, ''), { recursive: true });
  await writeFile(`dist/vendor/litert-lm/${name}`, code.replaceAll(/(['"])@litertjs\/utils\1/g, `'${utils}'`));
}
await cp('node_modules/@litertjs/utils/dist/index.js', 'dist/vendor/litert-lm/litertjs-utils.js');
await cp('node_modules/@litert-lm/core/wasm', 'dist/vendor/litert-lm/wasm', { recursive: true });
await writeFile('dist/vendor/litert-lm/LICENSE.txt', '@litert-lm/core 0.20.1 and @litertjs/utils (Google LLC): Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0\n');
await mkdir('dist/docs', { recursive: true });
await cp('docs/GLB_IMPORT.md', 'dist/docs/GLB_IMPORT.md');
await cp('THIRD_PARTY_ASSETS.md', 'dist/THIRD_PARTY_ASSETS.md');
for (const file of ['LICENSE', 'LICENSE-LUNA.md']) await cp(file, `dist/${file}`);
await writeFile('dist/.nojekyll', '');
await writeFile('dist/build-info.json', JSON.stringify({ milestone: 8, version: JSON.parse(await (await import('node:fs/promises')).readFile('package.json', 'utf8')).version, three: '0.180.0', mediapipe: '1.3.0' }));
console.log('Built self-contained static site in dist/');
