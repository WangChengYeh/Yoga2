// #2232. Run at repository root after npm run build. Orthographic leg plates.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { closeWithTool } from '../../../scripts/close-with-tool.mjs';
import { pathToFileURL } from 'node:url';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const { findChrome, freePort, drawWith } = await import(pathToFileURL(resolve('scripts/chrome.mjs')));
const [glbArg, outArg, mode='standing'] = process.argv.slice(2); assert.ok(glbArg && outArg, 'usage: node legs.mjs <coach.glb> <folder> [standing|holds]');
const root = resolve('dist'), glb = resolve(glbArg), out = resolve(outArg);
assert.ok(['standing', 'holds'].includes(mode));
await mkdir(out, {recursive:true});
const port = await freePort(), debugPort = await freePort();
const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { loadCoachModel } from './devices/display/scene.js${V}';
import { STAGE_LIGHTS } from './devices/display/lighting.js${V}';
import { makeStretchPose, prepareStandingCoach } from './coach/lesson/rig.js${V}';
import { ALL_LESSONS } from './coach/lesson/course.js${V}';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping];
renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
const scene = new THREE.Scene(), records = {};
scene.background = new THREE.Color(0xe3e4e2);
const model = await loadCoachModel('./__coach.glb');
scene.add(model);
const at = n => model.getObjectByName(n).getWorldPosition(new THREE.Vector3());
const legs = ['Left','Right'].flatMap(s => ['UpLeg','Leg','Foot','ToeBase'].map(n => s+n));
const post = async (name, body) => {
  const response = await fetch('/save/' + name, { method: 'POST', body });
  if (!response.ok) throw Error('Cannot write ' + name);
};
async function shoot(name, yaw, center, w, h, ppm, pose = {}) {
  const a = yaw * Math.PI / 180;
  const camera = new THREE.OrthographicCamera(-w/(2*ppm), w/(2*ppm), h/(2*ppm), -h/(2*ppm), .1, 20);
  camera.position.set(-5*Math.sin(a), 0, 5*Math.cos(a)).add(center);
  camera.lookAt(center);
  renderer.setSize(w,h);
  renderer.render(scene,camera);
  const joints = {};
  for (const name of legs) {
    const v = at(name), p = v.clone().project(camera);
    joints[name] = { mm:v.multiplyScalar(1000).toArray(), px:[(p.x+1)*w/2-.5, (1-p.y)*h/2-.5] };
  }
  records[name] = { ...pose, w, h, yaw, pixelsPerMetre:ppm, center:center.toArray(), joints };
  await post(name + '.png', await new Promise(ok => renderer.domElement.toBlob(ok)));
}

async function standing() {
  // No game rescaling or recentering. Use the original neutral legs. Only
  // the arms are lowered, with a little clearance to inspect the hips.
  const initial = legs.map(at);
  makeStretchPose(model)(0, 'reach', { armAngle:.205, depth:.04 });
  model.updateMatrixWorld(true);
  legs.forEach((name, i) => {
    if (initial[i].distanceTo(at(name)) > .00001) throw Error('Neutral joint moved ' + name);
  });
  for (const [name, yaw] of Object.entries({front:0,side:90,back:180})) {
    await shoot(name, yaw, new THREE.Vector3(0,.825,0), 900,1740,1000);
  }
}
// Hold midpoints and the relevant knee as in the course. Side
// always means Luna's anatomical side, regardless of camera or screen.
async function holds() {
  const pose = prepareStandingCoach(model);
  const list = [
    // label, course, hold index for left then right, full view yaw,
    // knee yaw, full width in metres, crop width, crop offset from knee.
    ['squat','y1-squat',[0,0],35,68,1.49,.66,-.016,.094],
    ['warrior','y1-warrior-2',[1,0],0,18,1.93,.71,-.162,.034],
    ['lunge','lunge',[1,0],74,60,1.69,.75,.154,.010],
    ['tree','y1-tree',[0,1],0,19,2.29,.70,-.139,.068],
    ['fold','y1-fold',[0,1],108,132,1.14,.64,.059,.072],
  ];
  for (const [key, id, indices, full, detail, span, close, dx, dy] of list) {
    for (const [i, side] of ['Left','Right'].entries()) {
      const [from,to] = ALL_LESSONS[id].holds[indices[i]];
      const time = (from+to)/2, tag = key + '-' + side.toLowerCase(), record = { id,time,side };
      pose(time,id);
      model.updateMatrixWorld(true);
      const sign = i ? 1 : -1;
      const center = new THREE.Box3().setFromObject(model,true).getCenter(new THREE.Vector3());
      const yaw = sign*detail, a = yaw*Math.PI/180;
      const knee = at(side+'Leg').add(new THREE.Vector3(Math.cos(a)*dx*-sign,dy,Math.sin(a)*dx*-sign));
      await shoot(tag, sign*full, center, 720,720,720/span, record);
      await shoot(tag + '-knee', yaw, knee, 720,720,720/close, record);
    }
  }
}
await ${mode}();
await post(${JSON.stringify(mode)}+'.json', JSON.stringify(records,null,2)+'\\n');
window.result = Object.keys(records);
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (q.method === 'POST' && path.startsWith('/save/')) {
    const name = path.slice(6);
    if (!/^[a-z0-9-]+\.(png|json)$/.test(name)) { r.writeHead(400); return r.end(); }
    const chunks = [];
    for await (const chunk of q) chunks.push(chunk);
    await writeFile(join(out,name), Buffer.concat(chunks));
    r.writeHead(204); return r.end();
  }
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
console.log(`${result.length} pictures in ${out}`);
