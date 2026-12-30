import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'; import { basename, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
import { closeWithTool } from '../../../scripts/close-with-tool.mjs'; import { drawWith, findChrome } from '../../../scripts/chrome.mjs';
const root = fileURLToPath(new URL('../../../',import.meta.url));
const args = process.argv.slice(2).map(v=>resolve(v)),out=args.pop();
if (args.length!==2 || !args.every(v=>v.endsWith('.glb')) || out.endsWith('.glb'))
  throw Error('usage: node tools/coach-glb/body-lab/texture-views.mjs before.glb after.glb folder');
await mkdir(out,{recursive:true});
const chrome = findChrome(); if (!chrome) throw Error('No Chrome found: set CHROMIUM_BIN');
const glbs = await Promise.all(args.map(f => readFile(f))), names = args.map((f, i) => `${basename(f, '.glb')}  ${createHash('sha256').update(glbs[i]).digest('hex').slice(0, 8)}`);
const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/rig\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V);
try {
  const { loadCoachModel } = await load('/src/devices/display/scene.js'), { STAGE_LIGHTS } = await load('/src/devices/display/lighting.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js'), { coachMotionAt } = await load('/src/coach/lesson/course.js');
  const W = 900, H = 720, names = ${JSON.stringify(names)}, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H);
  renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping]; renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
  const camera = new THREE.OrthographicCamera(-.45, .45, .93, -.93, .1, 20), sheet = document.createElement('canvas'), g = sheet.getContext('2d'), arm = document.createElement('canvas'), h = arm.getContext('2d');
  arm.width=920;arm.height=736;
  const list=[
 ['肘部',-395,1268,-47,0,0,172],['手臂後側',400,1268,-45,175,20,218],
 ['腳踝',-105,111,-25,180,0,138],['腳趾',-103,26,112,26,36,135],
 ['腰頭',0,964,80,0,0,321],['褲腳',-94,675,28,15,0,212],
 ['膝部',-102,462,0,0,0,191],['頸肩',0,1362,22,10,8,209],
 ['臉頰',-24,1478,64,40,0,147],['後頸',0,1380,-44,180,0,174],
 ['腰背',0,965,-75,180,0,334],['手背',-684,1264,-48,0,67,211]];
  sheet.width=1240;sheet.height=3*288*names.length;
  g.fillStyle="#f1f5f4";g.fillRect(0,0,sheet.width,sheet.height);
  for(let i=0;i<names.length;i++){
    const scene=new THREE.Scene(), model=await loadCoachModel('/__'+i+'.glb');
    scene.background=new THREE.Color(0xe3e4e2);scene.add(model);scene.updateMatrixWorld(true);
    for(const [k,[title,x,y,z,deg,tilt,w]] of list.entries()){
      const c=new THREE.Vector3(x,y,z).multiplyScalar(.001), a=deg*Math.PI/180,b=tilt*Math.PI/180;
      camera.left=-w/2000;camera.right=w/2000;camera.top=w/2500;camera.bottom=-w/2500;camera.updateProjectionMatrix();
      camera.position.set(c.x-5*Math.sin(a)*Math.cos(b),c.y+5*Math.sin(b),c.z+5*Math.cos(a)*Math.cos(b));camera.lookAt(c);renderer.render(scene,camera);
      const l=k%4*310,top=(Math.floor(k/4)*names.length+i)*288;
      g.fillStyle=i?'#08776c':'#26465a';g.fillRect(l,top,306,36);g.fillStyle='white';g.font='600 18px sans-serif';g.fillText((i?'修正後':'原版')+'　'+title,l+12,top+25);
      g.drawImage(renderer.domElement,l,top+36,306,245);
    }
    prepareStandingCoach(model)(0,'y1-mountain',coachMotionAt('y1-mountain',0));
    scene.updateMatrixWorld(true);
    const c=model.getObjectByName('RightForeArm').getWorldPosition(new THREE.Vector3());
    const a=64*Math.PI/180,b=-22*Math.PI/180;
    c.y+=.021;
    camera.left=-.076;camera.right=.076;camera.top=.115;camera.bottom=-.115;
    camera.updateProjectionMatrix(); renderer.setSize(460,694);
    camera.position.set(c.x-5*Math.sin(a)*Math.cos(b),c.y+5*Math.sin(b),c.z+5*Math.cos(a)*Math.cos(b));
    camera.lookAt(c); renderer.render(scene,camera);
    h.fillStyle=i?'#08776c':'#26465a';h.fillRect(i*460,0,460,42);
    h.fillStyle='white';h.font='600 20px sans-serif';
    h.fillText((i?'修正後':'原版')+'　右臂　'+names[i],460*i+14,28);
    h.drawImage(renderer.domElement,i*460,42);
    renderer.setSize(W,H);
  }
  window.result = { arm:arm.toDataURL(), sheet: sheet.toDataURL('image/png') };
} catch (error) { window.result = { error: String(error?.stack || error) }; }</script>`;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname), own = path.match(/^\/__(\d+)\.glb$/);
  if (path!=='/' && !own && (!/^\/(src|node_modules\/three)\//.test(path) || path.includes('..'))) {
    r.writeHead(404); r.end(); return;
  }
  try { const data = path === '/' ? PAGE : own ? glbs[own[1]] : await readFile(join(root, path.replace(/\.\./g, ''))); r.writeHead(200, { 'content-type': path === '/' ? 'text/html' : types[extname(path)] || 'application/octet-stream' }); r.end(data); } catch { r.writeHead(404); r.end(); }
}); await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const profile = await mkdtemp(join(tmpdir(), 'luna-texture-')), sleep = ms => new Promise(ok => setTimeout(ok, ms));
const browser = closeWithTool(spawn(chrome, ['--headless=new', '--mute-audio', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--disable-dev-shm-usage', ...drawWith(), `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }));
let got = null;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); ws.onmessage = e => { got = JSON.parse(e.data).result?.result?.value ?? got; };
  for (let i = 0; i < 600 && !got; i++) { ws.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: 'window.result', returnByValue: true } })); await sleep(500); }
  ws.close(); if (!got || got.error) throw new Error(got?.error || 'no picture');
  const save = async (file, url) => writeFile(file, Buffer.from(url.split(',')[1], 'base64'));
  await save(join(out,'arm.png'),got.arm);
  await save(join(out, 'sheet.png'), got.sheet); console.log(join(out, 'sheet.png'));
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
process.exit(process.exitCode);
