import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'; import { basename, extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
import { closeWithTool } from '../../../../scripts/close-with-tool.mjs'; import { drawWith, findChrome } from '../../../../scripts/chrome.mjs';
const root = fileURLToPath(new URL('../../../../',import.meta.url));
const args = process.argv.slice(2).map(v=>resolve(v)),out=args.pop();
if (args.length!==1 || !args.every(v=>v.endsWith('.glb')) || out.endsWith('.glb'))
  throw Error('usage: node tools/coach-glb/body-lab/c9/render.mjs model.glb folder');
await mkdir(out,{recursive:true});
const chrome = findChrome(); if (!chrome) throw Error('No Chrome found: set CHROMIUM_BIN');
const glbs = await Promise.all(args.map(f => readFile(f))), names = args.map((f, i) => `${basename(f, '.glb')}  ${createHash('sha256').update(glbs[i]).digest('hex').slice(0, 8)}`);
const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
const V = (await (await fetch('/src/app.js')).text()).match(/rig\\.js(\\?v=[^'"]*)/)?.[1] || '', load = p => import(p + V);
try {
  const { loadCoachModel } = await load('/src/devices/display/scene.js'), { STAGE_LIGHTS } = await load('/src/devices/display/lighting.js'), { prepareStandingCoach } = await load('/src/coach/lesson/rig.js'), { coachMotionAt } = await load('/src/coach/lesson/course.js');
  const W = 900, H = 720, names = ${JSON.stringify(names)}, renderer = new THREE.WebGLRenderer({ alpha:true, antialias: true, preserveDrawingBuffer: true }); renderer.setSize(W, H);
  renderer.toneMapping = THREE[STAGE_LIGHTS.toneMapping]; renderer.toneMappingExposure = STAGE_LIGHTS.exposure;
  const {danceAt}=await load('/src/coach/roam/dance/choreo.js');
  const {TEMPOS}=await load('/src/devices/sound-out/dance-time.js');
  const beat=60/TEMPOS.latin.bpm;
  const scene=new THREE.Scene(),model=await loadCoachModel('/__0.glb');
  scene.add(model); scene.updateMatrixWorld(true);
  const pose=prepareStandingCoach(model);
  const standing=[];
  model.traverse(o=>{if(o.isMesh && ['Head','Body'].includes(o.material?.name)){
    const box=new THREE.Box3().setFromObject(o,true);
    standing.push([o.material.name,o.geometry.attributes.position.count,box.min.y,box.max.y]);
  }});
  const stature=standing[1][3]-standing[0][2];
  const head=model.getObjectByName('Head'),cap=head.worldToLocal(new THREE.Vector3(0,standing[1][3],0));
  const ratio=1.58/stature;
  const bones=['Right','Left'].flatMap(side=>['UpLeg','Leg','Foot','ToeBase'].map(part=>model.getObjectByName(side+part)));
  const target=[[249,222],[251,300],[249,387],[247,409],[279,226],[309,299],[316,381],[325,408]];
  // Camera scale, translation, pitch; hip shift, level, roll and yaw;
  // half stance, depth offset, right/left foot rotation and heel rise.
  const initial=[322/1.58,281,412,-.045,-.085,.04,-.06,.66,.20,.025,-.09,.54,.49,.49];
  const range=[14,14,16,.12,.1,.085,.15,.55,.09,.105,.32,.48,.22,.22];
  function evaluate(v) {
    const [s,tx,ty,a,x,y,side,turn,w,z,r,l,rp,lp]=v;
    const d=danceAt('latin',52*beat,3*beat,'luna');
    d.x=x;d.z=0;d.y=y;d.pelvis={side,turn,tuck:0};
    d.chest={side:-.27,turn:-.3,x:.04,z:0,fwd:.02};
    d.head={turn:-.48,side:.03,nod:0};
    d.feet.right={x:-w,z:-z,y:0,face:0,yaw:r,pitch:rp};
    d.feet.left={x:w,z:z,y:0,face:0,yaw:l,pitch:lp};
    d.arms.right=[[{u:[.76,-.5,.27],f:[.87,-.48,.2],p:[0,-1,0],hand:'flat'},1]];
    d.arms.left=[[{u:[.28,-.65,.7],f:[-.5,.83,.01],p:[0,1,0],hand:'loose'},1]];
    pose(0,'reach',{armAngle:.14,lean:0,depth:0,dance:d});
    scene.updateMatrixWorld(true);
    const marks=bones.map(b=>{
      const p=b.getWorldPosition(new THREE.Vector3()).multiplyScalar(ratio);
      return [tx+p.x*s,ty-s*(Math.cos(a)*p.y-Math.sin(a)*p.z)];
    });
    const tip=head.localToWorld(cap.clone()).multiplyScalar(ratio);
    const crown=ty-s*(Math.cos(a)*tip.y-Math.sin(a)*tip.z);
    const gaps=marks.map(([x,y],i)=>Math.hypot(x-target[i][0],y-target[i][1]));
    const loss=4*(crown-83)**2+gaps.reduce((q,e,i)=>q+e*e*[.16,1,1,1.6][i%4],0)+v.reduce((q,k,i)=>q+1.5*((k-initial[i])/range[i])**2,0);
    return {crown,marks,gaps,loss};
  }
  let body;
  model.traverse(o=>{ if(o.material?.name==='Body') body=o; });
  const rest=body.geometry.attributes.position.array.slice();
  const v=[204.91746835443035, 286.04, 413.44, 0.07499999999999998, -0.12405500000000007, 0.062394999999999964, -0.14658999999999994, 0.8284500000000002, 0.252925, -0.07999999999999999, -0.16658, 0.8788949999999996, 0.6876000000000003, 0.71];
  const final=evaluate(v), [s,tx,ty,a]=v;
  const camera=new THREE.OrthographicCamera((190-tx)/s,(365-tx)/s,(ty-64)/s,(ty-430)/s,.01,20);
  camera.position.set(0,5*Math.sin(a),5*Math.cos(a));camera.lookAt(0,0,0);
  const pivot=new THREE.Group();scene.add(pivot);pivot.add(model);pivot.scale.setScalar(ratio);scene.updateMatrixWorld(true);
  renderer.setSize(700,1464);renderer.render(scene,camera);
  const angles=[0,4].map(i=>{
    const [h,k,a]=bones.slice(i,i+3).map(b=>b.getWorldPosition(new THREE.Vector3()));
    return k.clone().sub(h).angleTo(a.sub(k))*180/Math.PI;
  });
  const sheet=renderer.domElement.toDataURL();
  const vertices=[];
  for(const [i,side] of body.geometry.userData.lunaC8){
    const q = new THREE.Vector3().fromBufferAttribute(body.geometry.attributes.position,i);
    const proj=t=>{const u=body.applyBoneTransform(i,q.clone().add(t)).applyMatrix4(body.matrixWorld).project(camera);return [277.5+87.5*u.x,247-183*u.y]};
    vertices.push([i,side,rest[3*i+1]*1000,...proj(new THREE.Vector3()),...proj(new THREE.Vector3(.001,0,0)),...proj(new THREE.Vector3(0,0,.001))]);
  }
  pivot.scale.setScalar(1);
  scene.updateMatrixWorld(true);
  pose(0);scene.updateMatrixWorld(true);
  const returned=body.geometry.attributes.position.array;
  const drift=rest.reduce((m,x,i)=>Math.max(m,Math.abs(x-returned[i])),0);
  const restHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rest.buffer))).join('-');
  window.result={sheet,data:{vertices,angles,drift,restHash,standing,stature,ratio,target,v,final}};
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
  await writeFile(join(out,'points.json'),JSON.stringify(got.data));console.log(got.data.final.gaps);
  await save(join(out, 'sheet.png'), got.sheet); console.log(join(out, 'sheet.png'));
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { browser.kill(); server.close(); await sleep(300); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
process.exit(process.exitCode);
