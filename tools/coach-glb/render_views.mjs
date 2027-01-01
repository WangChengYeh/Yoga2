// Draws a coach GLB from the angles her face is judged by, so every picture of her is made the same way:
//   front, deg45, side      as the app draws her (its own loader and lights), her head 900 x 1200, orthographic,
//                           3000 pixels a metre, the middle 1.55 m up. fit_outlines.py reads deg45 and side.
//   lit-front ... lit-turn  the same under one hard light from the side, then her head down, up and turned: hollows,
//                           creases and ridges show only here.
//   half                    head to chest from the front, 900 x 1200: the picture the pose test reads.
//   near--9 ... near-96     a few degrees either side of front, deg45 and side, 1500 x 1650, with her bun and neck: an AI
//                           picture is seldom at exactly 0, 45 or 90 degrees, and compare_views.py takes the nearest.
//   depth--9 ... depth-9    how near her skin is, for the edge of her chin from the front.
//   deg315, body            the other 45 degrees; her whole body from the front in the file's own pose (T).
//   glb.json                the SHA-256 of the GLB they were drawn from.
//   npm run build && node tools/coach-glb/render_views.mjs <coach.glb> <folder> [--spin 120] [--smile]   (CHROMIUM_BIN to pick Chrome)
// --smile: the near- pictures with her lips open, as she is in an AI picture where she smiles.
// --spin N: N more pictures once round her head (spin-000.png ...), for a video.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { closeWithTool } from '../../scripts/close-with-tool.mjs';
import { findChrome, drawWith } from '../../scripts/chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [glbArg, outArg] = process.argv.slice(2), spin = process.argv.includes('--spin') ? Number(process.argv[process.argv.indexOf('--spin') + 1]) || 120 : 0; assert.ok(glbArg && outArg, 'usage: render_views.mjs <coach.glb> <folder>');
// --speech normal|emphasis uses the live mouth rig at the syllable peak instead of the raw GLB smile.
const lipPoses = process.argv.includes('--lip-poses') ? JSON.parse(await readFile(process.argv[process.argv.indexOf('--lip-poses') + 1], 'utf8')).rows : null;
if (lipPoses) {
  assert.deepEqual(Object.keys(lipPoses), ['rest', 'aa', 'oh', 'ou', 'ee', 'accent']);
  for (const w of Object.values(lipPoses)) assert.ok(Array.isArray(w) && w.length === 7 && w.every(Number.isFinite));
}
const speech = process.argv.includes('--speech') ? process.argv[process.argv.indexOf('--speech') + 1] : null;
assert.ok(speech === null || (['normal', 'emphasis'].includes(speech) && !process.argv.includes('--smile')), 'use --speech normal|emphasis or --smile');
const root = resolve('dist'), glb = resolve(glbArg), out = resolve(outArg);
const port = 48050 + Math.floor(Math.random() * 40), debugPort = 9580 + Math.floor(Math.random() * 40);
const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';

const inset = process.argv.includes('--inset') ? (await readFile(new URL('./face-lab/jaw/inset.mjs', import.meta.url), 'utf8')).replace('export function', 'function') : '';
const trim = process.argv.includes('--trim') ? (await readFile(new URL('./luna_edges_3009/trim.mjs', import.meta.url),'utf8')).replace('export async function','async function') : '';
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadCoachModel } from './devices/display/scene.js${V}';
import { STAGE_LIGHTS } from './devices/display/lighting.js${V}';
import { createMouthMotion, SYLLABLES_A_SECOND } from './coach/watch/mouth.js${V}';
const W = 900, H = 1200, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace;
const cam = new THREE.OrthographicCamera(-.15, .15, .2, -.2, .1, 20), shots = {};
const shoot = (name, scene, deg) => { const a = deg * Math.PI / 180; cam.position.set(-5 * Math.sin(a), 1.55, 5 * Math.cos(a)); cam.lookAt(0, 1.55, 0); renderer.render(scene, cam); shots[name] = renderer.domElement.toDataURL('image/png'); };
const angles = { front: 0, deg45: 45, side: 89.8 };
const app = new THREE.Scene(); app.background = new THREE.Color(0xe3e4e2); const coach = await loadCoachModel('./__coach.glb'); app.add(coach);
renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping]; renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
const poses = ${JSON.stringify(lipPoses)};
if (poses) {
  renderer.setSize(1000, 500);
  Object.assign(cam, { left: -.05, right: .05, top: .025, bottom: -.025 });
  cam.updateProjectionMatrix();
  cam.position.set(0, 1.434, 5); cam.lookAt(0, 1.434, 0);
  for (const [label, weights] of Object.entries(poses)) {
    coach.traverse(o => { if (o.morphTargetDictionary?.mouthOpen !== undefined) o.morphTargetInfluences.splice(0, weights.length, ...weights); });
    renderer.render(app, cam);
    shots[label] = renderer.domElement.toDataURL('image/png');
  }
} else if (${Boolean(trim)}) {
  ${trim}
  const {prepareStandingCoach} = await import('./coach/lesson/rig.js${V}');
  const {coachMotionAt} = await import('./coach/lesson/course.js${V}');
  const {createClothes} = await import('./coach/model/clothes.js${V}');
  await detail({coach,app,cam,renderer,shots,prepareStandingCoach,coachMotionAt,createClothes});
} else {
for (const [n, d] of Object.entries({ ...angles, deg315: -45 })) shoot(n, app, d);
app.traverse(o => { const i = o.morphTargetDictionary?.mouthClosed; if (i !== undefined && ${process.argv.includes('--smile')}) o.morphTargetInfluences[i] = 0; });
const speech = ${JSON.stringify(speech)};
if (speech) {
  if (coach.userData.yoga2CoachLook !== 'luna-soft-v1' || coach.userData.asset === 'uploaded-glb') throw Error('expected the Luna speech rig');
  const mouth = createMouthMotion(coach), line = speech === 'normal' ? '好' : '好！';
  // Settle the closure channel before sampling the peak, as in a continuous sentence.
  mouth.setSpeech(false, 0, '', 0);
  mouth.setSpeech(true, .5 / SYLLABLES_A_SECOND, line, .25);
}
${inset}
${inset ? 'drawInCorners(coach);' : ''}
// The whole head with her bun and neck, 3 pixels a millimetre as the others: the 900 x 1200 of the others lies at (300, 300) in it.
renderer.setSize(1500, 1650); Object.assign(cam, { left: -.25, right: .25, top: .3, bottom: -.25 }); cam.updateProjectionMatrix();
for (const d of [-9, -6, -3, 0, 3, 6, 9, 33, 36, 39, 42, 45, 48, 51, 54, 57, 83, 86, 90, 93, 96]) shoot('near-' + d, app, d);
// How far each spot of her skin is, 1.2 mm a step: in front her chin lies before her neck, and its edge is where that jumps.
const hidden = []; app.traverse(o => { if (o.isMesh && !['Head', 'Body'].includes(o.material.name) && o.visible) { o.visible = false; hidden.push(o); } });
const back = app.background; app.background = new THREE.Color(0); app.overrideMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); Object.assign(cam, { near: 4.8, far: 5.1 }); cam.updateProjectionMatrix();
for (const d of [-9, -6, -3, 0, 3, 6, 9]) shoot('depth-' + d, app, d);
hidden.forEach(o => { o.visible = true; }); app.background = back; app.overrideMaterial = null; Object.assign(cam, { near: .1, far: 20 });
renderer.setSize(W, H); Object.assign(cam, { left: -.15, right: .15, top: .2, bottom: -.2 }); cam.updateProjectionMatrix();
// As a phone's camera sees someone near it, arms down, hips out of the picture: tests/fixtures/half-body-luna.jpg.
const near = new THREE.PerspectiveCamera(50, .75, .05, 20), arms = ['LeftArm', 'RightArm', 'LeftUpperArm', 'RightUpperArm'].map(b => app.getObjectByName(b)).filter(Boolean), was = arms.map(b => b.quaternion.clone());
for (const b of arms) { const p = b.parent.getWorldQuaternion(new THREE.Quaternion()), turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), b.name.startsWith('Left') ? -1.2 : 1.2); b.quaternion.premultiply(p.clone().invert().multiply(turn).multiply(p)); }
near.position.set(0, 1.42, .31 / Math.tan(25 * Math.PI / 180)); renderer.render(app, near); shots.half = renderer.domElement.toDataURL('image/png'); arms.forEach((b, i) => b.quaternion.copy(was[i]));
for (let i = 0; i < ${spin}; i++) shoot('spin-' + String(i).padStart(3, '0'), app, i * 360 / ${spin});
Object.assign(cam, { left: -.72, right: .72, top: .96, bottom: -.96 }); cam.updateProjectionMatrix(); cam.position.set(0, .87, 5); cam.lookAt(0, .87, 0); renderer.render(app, cam); shots.body = renderer.domElement.toDataURL('image/png');
Object.assign(cam, { left: -.15, right: .15, top: .2, bottom: -.2 }); cam.updateProjectionMatrix();
renderer.toneMapping = THREE.NoToneMapping;
const lit = new THREE.Scene(), m = (await new GLTFLoader().loadAsync('./__coach.glb')).scene; lit.background = new THREE.Color(0xdde4e0); lit.add(m);
lit.add(new THREE.HemisphereLight(0xffffff, 0x999999, 1.2)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-2, 2.5, 1.5); lit.add(key);
m.traverse(o => { if (o.material?.emissive) { o.material.emissiveIntensity = 0; o.material.color.setScalar(1); } });
for (const [n, d] of Object.entries(angles)) shoot('lit-' + n, lit, d);
const head = m.getObjectByName('Head'), q = head.quaternion.clone();
for (const [n, axis, by] of [['down', [1, 0, 0], .35], ['up', [1, 0, 0], -.35], ['turn', [0, 1, 0], .6]]) { head.quaternion.copy(q); head.rotateOnAxis(new THREE.Vector3(...axis), by); m.updateMatrixWorld(true); shoot('lit-' + n, lit, 30); }
}
window.result = { shots };
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__coach.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(path === '/__coach.glb' ? glb : join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-coach-views-'));
const browser = closeWithTool(spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  ...drawWith(), '--window-size=700,900', 'about:blank'], { stdio: 'ignore' }));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result; const errors = [];
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__coach.html` });
  for (let i = 0; i < 400 && !result && !errors.length; i++) { await sleep(1000); result = await evaluate('window.result'); }
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'nothing was drawn');
await mkdir(out, { recursive: true });
for (const [name, png] of Object.entries(result.shots)) await writeFile(join(out, name + '.png'), Buffer.from(png.split(',')[1], 'base64'));
await writeFile(join(out, 'glb.json'), JSON.stringify({ expression: lipPoses ? 'lip-poses' : trim ? 'trim' : speech || (process.argv.includes('--smile') ? 'smile' : 'rest'), sha256: createHash('sha256').update(await readFile(glb)).digest('hex') }) + '\n'); // compare_views.py asks which GLB these are
console.log(`${Object.keys(result.shots).length} pictures in ${out}`);
