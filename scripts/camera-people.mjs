// People for the camera, drawn, not photographed: Luna and 阿中 as a phone's camera sees someone near it, for the iPhone app's
// own test (ios/Yoga2/SelfTest.swift, --camera-people; issue 1797: one person close to the phone was told 「畫面中請只留一位練習者」).
//   npm run build && node scripts/camera-people.mjs        writes tests/fixtures/camera/<name>.jpg (look at each one)
// The name says how many are in it: one-… or two-….
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { findChrome, freePort } from './chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const root = resolve('dist'), out = resolve('tests/fixtures/camera'), port = await freePort(), debugPort = await freePort();
const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');

// The built files import each other with ?v=<version>: use the same, or the
// lessons would load twice.
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#eef2ec">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { createPracticeScene, loadCoachModel } from './devices/display/scene.js${V}';
import { prepareStandingCoach } from './coach/lesson/rig.js${V}';
import { ALL_LESSONS } from './coach/lesson/course.js${V}';
const { renderer, scene, coachStage, camera } = createPracticeScene({});
renderer.setPixelRatio(1);
const { COACHES } = await import('./coach/model/coaches.js${V}');

const W2 = 720, H2 = 960; renderer.setSize(W2, H2);
window.sheets = []; const model = {}, stand = {};
for (const id of ['luna', 'man']) { const c = COACHES.find(x => x.id === id); model[id] = await loadCoachModel(c.file ? './coaches/' + c.file : './models/luna-v2.glb'); stand[id] = prepareStandingCoach(model[id]); }
const dog = Object.entries(ALL_LESSONS).find(([, l]) => l.name === '下犬式'), tree = Object.entries(ALL_LESSONS).find(([, l]) => /山式/.test(l.name));
camera.near = .02; scene.background = new THREE.Color(0xc9c4ba);
const shoot = (name, who, [id, l], see) => {
  coachStage.clear(); coachStage.rotation.y = 0;
  who.forEach(([w, x]) => { const g = new THREE.Group(); g.add(model[w]); g.position.x = x; coachStage.add(g); stand[w](l.checkAt[l.checkAt.length >> 1], id); });
  scene.updateMatrixWorld(true);
  let bone; model[who[0][0]].traverse(o => { if (o.isBone && /Head$/.test(o.name)) bone ??= o; }); const head = bone.getWorldPosition(new THREE.Vector3()), box = new THREE.Box3().setFromObject(coachStage, true), mid = box.getCenter(new THREE.Vector3());
  const { from, at, fov } = see(head, mid); camera.fov = fov; camera.aspect = W2 / H2; camera.updateProjectionMatrix(); camera.position.copy(from); camera.lookAt(at); renderer.render(scene, camera);
  sheets.push({ file: name + '.jpg', png: renderer.domElement.toDataURL('image/jpeg', .88) });
};
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), up = V3(0, .06, 0);
const face = d => h => ({ from: h.clone().add(V3(.02, .02, d)), at: h.clone().add(up), fov: 60 });
for (const w of ['luna', 'man']) {
  shoot('one-face-near-' + w, [[w, 0]], tree, face(.38));
  shoot('one-half-body-' + w, [[w, 0]], tree, h => ({ from: h.clone().add(V3(0, -.1, .95)), at: h.clone().add(V3(0, -.2, 0)), fov: 60 }));
  // On the hands in 下犬式, the phone on the floor: before the hands (her head hangs near it), and at the side.
  shoot('one-dog-front-' + w, [[w, 0]], dog, (h, m) => { const d = h.clone().sub(m).setY(0).normalize(); return { from: h.clone().addScaledVector(d, .75).setY(.16), at: V3(m.x, .5, m.z), fov: 72 }; });
  shoot('one-dog-near-' + w, [[w, 0]], dog, (h, m) => { const d = h.clone().sub(m).setY(0).normalize(), s = V3(-d.z, 0, d.x); return { from: h.clone().addScaledVector(s, 1.05).addScaledVector(d, -.3).setY(.35), at: h.clone().addScaledVector(d, -.3).setY(.42), fov: 72 }; });
}
shoot('one-standing', [['luna', 0]], tree, (h, m) => ({ from: V3(m.x, 1, m.z + 3), at: m, fov: 45 }));
shoot('two-standing', [['luna', -.75], ['man', .75]], tree, (h, m) => ({ from: V3(m.x, 1, m.z + 4.6), at: m, fov: 45 }));
window.result = sheets.length;
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream' };
const server = createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__poses.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');

const profile = await mkdtemp(join(tmpdir(), 'yoga2-camera-people-'));
const browser = spawn(chrome, ['--headless=new', '--mute-audio', '--js-flags=--stack-size=500', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=900,900', 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let result, errors = [];
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  assert.ok(target, 'Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, fail) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', fail, { once: true }); });
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/__poses.html` });
  // Taken one by one, as they are drawn: three coaches' sheets are too much for one answer.
  await mkdir(out, { recursive: true }); let got = 0;
  for (let still = 0; still < 120 && !(result && got === result) && !errors.length;) {
    const sheet = await evaluate(`(()=>{const s=window.sheets?.[${got}];if(!s)return null;const r={file:s.file,png:s.png};s.png='';return r;})()`);
    if (!sheet) { result = await evaluate('window.result'); if (result && got === result) break; await sleep(1000); still++; continue; }
    await writeFile(join(out, sheet.file), Buffer.from(sheet.png.split(',')[1], 'base64')); got++; still = 0;
  }
  if (result && got !== result) result = undefined;
  ws.close();
} finally { browser.kill(); server.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
assert.deepEqual(errors, [], 'the page threw');
assert.ok(result, 'the people were not drawn to the end');
console.log(`${result} files in ${out}`);
