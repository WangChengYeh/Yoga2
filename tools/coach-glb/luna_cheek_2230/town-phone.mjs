// Static portrait using Yoga2 stage, rig, town camera lens, scenery and buildings. Run from repository root.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { closeWithTool } from '../../../scripts/close-with-tool.mjs';
import { findChrome, freePort } from '../../../scripts/chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const [glbArg, outArg] = process.argv.slice(2); assert.ok(glbArg && outArg, 'usage: town-phone.mjs <coach.glb> <folder> [dist] [--speech]');
const root = resolve(process.argv[4] || 'dist'), glb = resolve(glbArg), out = resolve(outArg);
const port = await freePort(), debugPort = await freePort();
const chrome = findChrome();
assert.ok(chrome, 'Set CHROMIUM_BIN to an installed Chromium/Chrome executable.');
const V = (await readFile(join(root, 'coach/lesson/rig.js'), 'utf8')).match(/course\.js(\?v=[^'"]*)/)?.[1] || '';

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<script type="module">
import * as THREE from 'three';
import { loadCoachModel, createPracticeScene } from './devices/display/scene.js${V}';
import { prepareStandingCoach } from './coach/lesson/rig.js${V}';
import { createPlayWorld } from './coach/roam/play-world.js${V}';
import { createPlayCoach } from './coach/roam/play-motion.js${V}';
import { createGates } from './flow/level-gates.js${V}';
import { levelOrder, currentChapter, chapterMap } from './coach/roam/level-layout.js${V}';
import { LEVELS, CHAPTERS } from './flow/town-registry.js${V}';
import { PLAY_FOV, REACH } from './devices/stage-camera/director.js${V}';
import { createMouthMotion, mouthAmount, SYLLABLES_A_SECOND } from './coach/watch/mouth.js${V}';
const W=710, H=1400;
const {renderer, scene, coachStage, lights}=createPracticeScene({lowPower:true});
renderer.setPixelRatio(1);renderer.setSize(W,H);
scene.background=new THREE.Color(0xcfe3ee);
const app=createPlayWorld({lowPower:false}); app.visible=true; scene.add(app);
const gates=createGates();app.add(gates.group);
const order=levelOrder(LEVELS,CHAPTERS);
gates.show(chapterMap(order,currentChapter(order,{}),{},{all:true}));
const actor=await loadCoachModel('./__coach.glb');
const pose=prepareStandingCoach(actor);pose(0,'reach',createPlayCoach().update(0));
const puppet=new THREE.Group();puppet.add(actor);scene.add(puppet);
const camera=new THREE.PerspectiveCamera(PLAY_FOV,W/H,0.1,REACH.open);
const a=-45.65*Math.PI/180;
const x=6.45, z=6.95, D=1.344, y=1.53, lookY=1.531;
puppet.position.set(x-D*Math.sin(a),0,z-D*Math.cos(a));
camera.position.set(x,y,z);camera.lookAt(puppet.position.x-.009*Math.cos(a),lookY,puppet.position.z+.009*Math.sin(a));
scene.add(lights.key.target);lights.key.target.position.copy(puppet.position);lights.key.position.add(puppet.position);
const shots={};const angles={deg45:45,front:0,side:90};
const shoot=(label='')=>{for(const [n,d] of Object.entries(angles)){
  puppet.rotation.y=a-d*Math.PI/180;
  renderer.render(scene,camera);
  shots[label+n]=renderer.domElement.toDataURL('image/png');
}
};
shoot();
if (${process.argv.includes('--speech')}) {
  // Compare the previous and current controllers on the very same Luna,
  // halfway through the second syllable. "好" is near the largest opening.
  const speech=createMouthMotion(actor), peak=1.5/SYLLABLES_A_SECOND;
  const words='好好，';
  speech.setAmount(0,false,0);
  speech.setAmount(mouthAmount(true,peak,words),true,peak);
  shoot('before-');
  actor.traverse(m => {const k=m.morphTargetDictionary?.mouthClosed; if(k!=null)m.morphTargetInfluences[k]=.60-.20*speech.amount/.8;});
  shoot('intermediate-');
  speech.setSpeech(false,0,'',1);
  for (let i=0; i<=20; i++) speech.setSpeech(true,peak*i/20,words,1+peak*i/20);
  if (!(speech.closed > .59 && speech.closed < .62)) throw Error('Unexpected Luna speech pose');
  shoot('speech-');
  speech.setSpeech(true,2.3/SYLLABLES_A_SECOND,words,1+2.3/SYLLABLES_A_SECOND);
  shoot('pause-');
  speech.setSpeech(false,0,'',2);
  shoot('after-');
}
window.result={shots};
</script>`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/__coach.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  try { const data = await readFile(path === '/__coach.glb' ? glb : join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { console.log('missing',path); r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1');
const profile = await mkdtemp(join(tmpdir(), 'yoga2-coach-views-'));
const browser = closeWithTool(spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=700,900', 'about:blank'], { stdio: 'ignore' }));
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
console.log(`${Object.keys(result.shots).length} pictures in ${out}`);
