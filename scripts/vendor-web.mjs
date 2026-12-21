// The libraries the page loads, copied from node_modules: one list for the build (dist/vendor, which the apps carry)
// and for the GitHub Pages root (vendor/, committed: the web loads nothing from jsDelivr, issue 1597).
import { cp, mkdir, rm } from 'node:fs/promises';
const THREE = 'node_modules/three/examples/jsm/';
export const ADDONS = ['exporters/GLTFExporter.js', 'environments/RoomEnvironment.js', 'loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js', 'libs/meshopt_decoder.module.js', 'objects/Reflector.js', 'geometries/RoundedBoxGeometry.js'];
export async function copyWebVendor(dest) {
  await rm(dest, { recursive: true, force: true });
  await mkdir(`${dest}/three`, { recursive: true });
  await cp('node_modules/html2canvas/dist/html2canvas.esm.js', `${dest}/html2canvas.esm.js`);
  await cp('node_modules/html2canvas/LICENSE', `${dest}/HTML2CANVAS-LICENSE.txt`);
  for (const name of ['three.module.js', 'three.core.js']) await cp(`node_modules/three/build/${name}`, `${dest}/three/${name}`);
  for (const file of ADDONS) { await mkdir(`${dest}/addons/${file.split('/')[0]}`, { recursive: true }); await cp(THREE + file, `${dest}/addons/${file}`); }
  await cp('node_modules/three/LICENSE', `${dest}/THREE-LICENSE.txt`);
  await mkdir(`${dest}/mediapipe`, { recursive: true });
  await cp('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs', `${dest}/mediapipe/vision_bundle.mjs`);
  // Only the loader the app uses: FilesetResolver.forVisionTasks(root) takes vision_wasm_internal; the other one
  // (vision_wasm_module_internal, 15 MB, for forVisionTasks(root, true)) was carried by the web and every app for nothing.
  await cp('node_modules/@mediapipe/tasks-vision/wasm', `${dest}/mediapipe/wasm`, { recursive: true, filter: (from) => !/_module_internal\./.test(from) });
}
