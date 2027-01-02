import { readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { copyWebVendor, pagesVendorDir } from './vendor-web.mjs';
const lib = await pagesVendorDir();

// GitHub Pages is configured to publish main/root. Keep its entry identical to
// the built version, with pinned vendor modules and the bundled mobile character.
// The coach carries the hash of her own content, not the release's number (issue 761): 7.9 MB, downloaded
// again only when she changes. After changing the GLB run this again; tests/coach-download.test.js compares.
const coach = `./public/models/luna-v2.glb?v=h-${createHash('sha256').update(await readFile('public/models/luna-v2.glb')).digest('hex').slice(0, 12)}`;
// data-look-editor-url: only this root has tools/; the build (dist/, which the apps carry) has no editor and no address of one.
let html = await readFile('src/index.html', 'utf8');
html = html.replace('<html lang="zh-Hant">', `<html lang="zh-Hant" data-report-url="" data-model-url="${coach}" data-shows-url="./public/shows/" data-packs-url="./packs/" data-look-editor-url="./tools/glb-editor/" data-vision-root="./vendor/mediapipe/" data-pose-model-url="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task" data-face-model-url="https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task">`);
html = html.replace('href="./favicon.svg"', 'href="./public/favicon.svg"');
html = html.replace('href="./style.css?', 'href="./src/style.css?');
html = html.replace('src="./app.js?', 'src="./src/app.js?').replace('src="./update-entry.js?', 'src="./src/update-entry.js?').replace('src="./flow/early.js?', 'src="./src/flow/early.js?').replace('src="./devices/language/', 'src="./src/devices/language/');
// The libraries come from the site itself, next to this entry (issue 1597: no outside CDN).
await rm('vendor', { recursive: true, force: true });
await copyWebVendor(lib);
html = html.replaceAll('"./vendor/', `"./${lib}/`);
await writeFile('index.html', html);
console.log('GitHub Pages root entry synchronized.');
