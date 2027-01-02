import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { copyWebVendor } from './vendor-web.mjs';
import { EDITOR_FILES } from './editor-files.mjs';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/vendor/three', { recursive: true });
await cp('src', 'dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await cp('version.json', 'dist/version.json');
// 造型編輯 (flow/look-editor.js): the editor's own files, and their address in the page; the web page's comes from scripts/sync-pages.mjs.
await mkdir('dist/tools/glb-editor', { recursive: true });
for (const file of EDITOR_FILES) await cp(`tools/glb-editor/${file}`, `dist/tools/glb-editor/${file}`);
{ const html = await readFile('dist/index.html', 'utf8'), mark = '<html lang="zh-Hant">'; if (!html.includes(mark)) throw new Error('No place for the editor’s address in src/index.html'); await writeFile('dist/index.html', html.replace(mark, '<html lang="zh-Hant" data-look-editor-url="./tools/glb-editor/">')); }
await copyWebVendor('dist/vendor'); // one list with the Pages root (scripts/vendor-web.mjs, issue 1597)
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
await writeFile('dist/vendor/litert-lm/LICENSE.txt', '@litert-lm/core 0.20.1 and @litertjs/utils (Google LLC): Apache License 2.0. Whole text: licenses/APACHE-2.0.txt in this folder\'s app, or https://www.apache.org/licenses/LICENSE-2.0\n');
await mkdir('dist/docs', { recursive: true });
await cp('docs/GLB_IMPORT.md', 'dist/docs/GLB_IMPORT.md');
await cp('THIRD_PARTY_ASSETS.md', 'dist/THIRD_PARTY_ASSETS.md');
for (const file of ['LICENSE', 'LICENSE-LUNA.md']) await cp(file, `dist/${file}`);
await writeFile('dist/.nojekyll', '');
await writeFile('dist/build-info.json', JSON.stringify({ milestone: 8, version: JSON.parse(await (await import('node:fs/promises')).readFile('package.json', 'utf8')).version, three: '0.180.0', mediapipe: '1.3.0' }));
console.log('Built self-contained static site in dist/');
