// Does 像教練 say how far she really is from the coach? The coach's own model plays a learner who does each held pose
// right, three quarters, half, a quarter, not at all (standing), and on the wrong side. The real MediaPipe reads the
// picture and the real poseScores gives the number; beside it stands the true difference, measured on the model's bones.
//   npm run build && YOGA2_GPU=1 node scripts/score-check.mjs [--only side,y1-squat] [--yaw 15 (the phone to one side)] [--camh .3 (its height, metres)] [--coach ./models/x.glb (another body)] [--back 1.4 (the phone that much further away)] [--flip (the picture turned round left to right: in a floor lesson the head to the other side)] [--wrong (her arms put wrong: it must fail)] [--out test-results/score-check]
import { JUDGE, failedHolds } from './loop-judge.mjs';
import { closeWithTool } from './close-with-tool.mjs';
import { freePort } from './chrome.mjs';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';

export const page = `import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareStandingCoach} from './coach/lesson/rig.js';
import {ALL_LESSONS,motionAt} from './coach/lesson/course.js';
import {poseScores} from './coach/watch/pose-score.js';
import {evaluatePose} from './coach/watch/pose-evaluation.js';
import {createAvatarCameraPointSource} from './coach/watch/skeleton.js';
${JUDGE}const q=new URLSearchParams(location.search),wrong=q.has('wrong'),W=480,H=640,only=q.get('only')?.split(','),yaw=Number(q.get('yaw')||0)*Math.PI/180,eye=q.get('camh'),flip=q.has('flip'),back=Number(q.get('back')||1);
const status=t=>document.getElementById('status').textContent=t;
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(W,H);document.body.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xd8dcd4);
scene.add(new THREE.HemisphereLight(0xffffff,0x8a9a8f,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(1.5,3,4);scene.add(sun);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshLambertMaterial({color:0xb9c2b4}));floor.rotation.x=-Math.PI/2;scene.add(floor);
const coach=(await new GLTFLoader().loadAsync(q.get('coach')||'./models/luna-v2.glb')).scene,pose=prepareStandingCoach(coach),put=stageIn(scene,coach);
const reach=1.72*1.32,camera=new THREE.PerspectiveCamera(45,W/H,.05,50);const far=((reach*.5+.1)/Math.tan(Math.PI/8)+.9)*back;camera.position.set(Math.sin(yaw)*far,eye===null?reach*.5:Number(eye),Math.cos(yaw)*far);camera.lookAt(0,reach*.5,0);
const at=createAvatarCameraPointSource(coach,scene);
// --flip: the same picture turned round left to right, a person whose head lies to the other side (issue 2798).
const mirror=document.createElement('canvas');mirror.width=W;mirror.height=H;const ink=mirror.getContext('2d');ink.translate(W,0);ink.scale(-1,1);
const seen=()=>{if(!flip)return renderer.domElement;ink.drawImage(renderer.domElement,0,0,W,H);return mirror;};
const {FilesetResolver,PoseLandmarker}=await import('./vendor/mediapipe/vision_bundle.mjs');
const detector=await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm'),{baseOptions:{modelAssetPath:'./models/pose_landmarker_lite.task',delegate:'CPU'},
  runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6});
// A pose part of the way from standing to the coach's.
const still=motionAt('reach',0),mix=(a,b,k)=>typeof b==='number'?(a??0)+(b-(a??0))*k:b&&typeof b==='object'?Object.fromEntries(Object.entries(b).map(([n,v])=>[n,mix(a?.[n],v,k)])):b;
const turned={left:'right',right:'left'},other=m=>({...m,left:m.right,right:m.left,lean:-(m.lean||0),twist:-(m.twist||0),...(m.lunge?{lunge:{...m.lunge,front:turned[m.lunge.front]||m.lunge.front}}:{})});
// On the floor there is no other side: both elbows bent 60 degrees more instead.
const bentArms=m=>({...m,floor:{...m.floor,arm:m.floor.arm-30,forearm:m.floor.forearm+30}});
const limbs=()=>{const p=at().points,v=i=>new THREE.Vector3(...p[i]),m=(a,b)=>v(a).add(v(b)).multiplyScalar(.5),d=(a,b)=>b.clone().sub(a).normalize();
  return {torso:d(m(23,24),m(11,12)),shoulders:d(v(12),v(11)),...Object.fromEntries([['leftArm',11,13],['rightArm',12,14],['leftForearm',13,15],['rightForearm',14,16],['leftThigh',23,25],['rightThigh',24,26],['leftShin',25,27],['rightShin',26,28]].map(([n,a,b])=>[n,d(v(a),v(b))]))};};
const apart=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,Math.round(a[k].angleTo(b[k])*180/Math.PI)]));
let clock=1000;const rows=[],shots={};
// A lesson begins standing: the app has seen this person stand before any hold.
const person=new Standing(),first={lesson:ALL_LESSONS.reach,localTime:0,complete:false};pose(0,'reach',still);coach.updateMatrixWorld(true);renderer.render(scene,camera);
for(let i=0;i<9;i++){clock+=300;const r=detector.detectForVideo(seen(),clock);learnStanding(person,r.landmarks[0],first,W/H);}
for(const lesson of Object.values(ALL_LESSONS)){if(only&&!only.includes(lesson.id))continue;
  for(const [from,to,phase] of lesson.holds){const t=(from+to)/2,target=motionAt(lesson.id,t),frame={lesson,localTime:t,complete:false};
    put(lesson,()=>pose(t,lesson.id,target));const want=limbs();
    const tries=[['copy',wrong?wrongArms(target):target],['3/4',mix(still,target,.75)],['half',mix(still,target,.5)],['1/4',mix(still,target,.25)],['standing',still],['other side',lesson.side?bentArms(target):other(target)]];
    for(const [name,motion] of tries){put(lesson,()=>pose(t,lesson.id,motion));const off=apart(want,limbs());renderer.render(scene,camera);
      let r,compared;const judge=createJudge(person);for(let i=0;i<5;i++){clock+=300;r=detector.detectForVideo(seen(),clock);compared=judge.read({landmarks:r.landmarks,worldLandmarks:r.worldLandmarks,capturedAt:clock},frame,W/H);}
      const s=judge.scores(poseScores(r.landmarks[0],frame,W/H,r.worldLandmarks?.[0],person),compared),ev=evaluatePose({landmarks:r.landmarks,worldLandmarks:r.worldLandmarks,capturedAt:clock},frame,{now:clock,playing:true,aspect:W/H,standing:person,compared});
      const values=Object.values(off),most=Object.entries(off).sort((a,b)=>b[1]-a[1])[0];
      rows.push({lesson:lesson.id,phase,name,match:s.match,inFrame:s.inFrame,parts:s.parts,advice:s.worst?.advice||null,points:{image:r.landmarks[0]?.map(p=>[p.x,p.y,p.z,p.visibility].map(v=>+v.toFixed(4))),world:r.worldLandmarks?.[0]?.map(p=>[p.x,p.y,p.z,p.visibility].map(v=>+v.toFixed(4)))},hints:ev.hints.map(h=>h.code),told:ev.hints.map(h=>[h.measured,h.target,h.error]),status:ev.status,code:ev.code,off,mean:Math.round(values.reduce((a,b)=>a+b)/values.length),worst:most});
      shots[lesson.id+'_'+phase+'_'+name.replace(/\\W/g,'')]=seen().toDataURL('image/jpeg',.7);status(lesson.id+' '+name);}}}
window.__score={rows,shots};status('done');`;

if (process.argv[1]?.endsWith('score-check.mjs')) {
  const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
  const out = resolve(arg('--out', 'test-results/score-check'));
  const html = '<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script><div id="status">loading</div><script type="module" src="./score-check.js"></script>';
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try { const data = path === '/score-check.html' ? html : path === '/score-check.js' ? page : await readFile(join('dist', path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); res.end(data); }
    catch { res.writeHead(404); res.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r)); await mkdir(out, { recursive: true });
  const debug = await freePort(), gpu = process.env.YOGA2_GPU ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--mute-audio', `--user-data-dir=${out}/.chrome`, ...gpu, `--remote-debugging-port=${debug}`, 'about:blank'], { stdio: 'ignore' });
  closeWithTool(chrome);
  try {
    let tab; for (let i = 0; i < 80 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } await new Promise(r => setTimeout(r, 250)); }
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
    let id = 0, broken = null; const waiting = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); if (m.method === 'Runtime.exceptionThrown') broken = m.params.exceptionDetails?.exception?.description || 'page error'; };
    const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const value = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
    await send('Runtime.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/score-check.html?${new URLSearchParams(['only', 'yaw', 'camh', 'coach', 'back'].flatMap(k => arg(`--${k}`) ? [[k, arg(`--${k}`)]] : []).concat(['wrong', 'flip'].flatMap(k => process.argv.includes(`--${k}`) ? [[k, 1]] : [])))}` });
    for (let i = 0; i < 1800 && !broken && await value("document.getElementById('status')?.textContent") !== 'done'; i++) await new Promise(r => setTimeout(r, 500));
    if (broken) throw new Error(broken);
    const { rows, shots } = await value('window.__score'); ws.close();
    for (const [name, url] of Object.entries(shots)) await writeFile(join(out, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    await writeFile(join(out, 'rows.json'), JSON.stringify(rows));
    const names = ['copy', '3/4', 'half', '1/4', 'standing', 'other side'], held = [...new Set(rows.map(r => `${r.lesson} ${r.phase}`))];
    const table = [`| held pose | ${names.join(' | ')} |`, `|---|${names.map(() => '---|').join('')}`, ...held.map(h => `| ${h} | ${names.map(n => { const r = rows.find(x => `${x.lesson} ${x.phase}` === h && x.name === n); return `**${r.match}** (${r.worst[1]}°)`; }).join(' | ')} |`)].join('\n');
    await writeFile(join(out, 'SUMMARY.md'), `像教練 0–9, and in brackets the limb that is really furthest from the coach's (degrees, from the model's bones).\n\n${table}\n`); console.log(table);
    // She does her own pose: told anything, or nothing to compare, and the check has failed.
    const failed = failedHolds(rows.filter(r => r.name === 'copy')); for (const f of failed) console.error(`FAIL ${f}`);
    if (failed.length) process.exitCode = 1; else console.log(`All ${held.length} holds are right when she does them herself.`);
  } finally { chrome.kill(); server.close(); }
}
