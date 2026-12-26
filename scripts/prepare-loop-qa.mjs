// Closed-loop check with no person and no camera: an avatar plays the course,
// the frame it renders goes through the real MediaPipe Pose Landmarker, and the
// production evaluatePose reads the result. Run after build;
// open dist/loop-qa.html (?coach=<glb>) or use run-loop-qa.mjs.
import { writeFile } from 'node:fs/promises';
import { JUDGE } from './loop-judge.mjs';
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Yoga2 loop QA</title>
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<style>body{margin:0;font:14px sans-serif;background:#eef1ec}canvas{display:block}</style></head>
<body><div id="status">loading</div><script type="module" src="./loop-qa.js"></script></body></html>`;
export const script = `import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareStandingCoach} from './coach/lesson/rig.js';
import {LESSONS,motionAt} from './coach/lesson/course.js';
import {evaluatePose,PoseEvaluationEngine} from './coach/watch/pose-evaluation.js';
import {feedbackWindow} from './coach/watch/pose-rules.js';
import {createAvatarCameraPointSource,AI_EDGES} from './coach/watch/skeleton.js';
${JUDGE}const q=new URLSearchParams(location.search),W=Number(q.get('w')||480),H=Number(q.get('h')||640),step=Number(q.get('step')||.5);
const speed=q.get('speed')===null?null:Number(q.get('speed')),fps=Number(q.get('fps')||15),yaw=Number(q.get('yaw')||0),dist=Number(q.get('dist')||1),camHeight=q.get('camh'),poseModel=q.get('model')||'./models/pose_landmarker_lite.task';
const wrong=q.has('wrong'),judge=createJudge();
const coachURL=q.get('coach')||'./models/luna-v2.glb';
const status=t=>document.getElementById('status').textContent=t;
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(W,H);
renderer.outputColorSpace=THREE.SRGBColorSpace;document.body.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xd8dcd4);
scene.add(new THREE.HemisphereLight(0xffffff,0x8a9a8f,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(1.5,3,4);scene.add(sun);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshLambertMaterial({color:0xb9c2b4}));floor.rotation.x=-Math.PI/2;scene.add(floor);
const loader=new GLTFLoader(),coach=(await loader.loadAsync(coachURL)).scene;
const pose=prepareStandingCoach(coach),put=stageIn(scene,coach);
const box=new THREE.Box3().setFromObject(coach,true),height=box.max.y-box.min.y;
const camera=new THREE.PerspectiveCamera(45,W/H,.05,50),reach=height*1.32;
const fit=Math.max(reach*.5+.1,(reach*.5+.1)*H/W*.75),far=(fit/Math.tan(THREE.MathUtils.degToRad(22.5))+.9)*dist,eye=camHeight===null?reach*.5:Number(camHeight)*height;
camera.position.set(Math.sin(THREE.MathUtils.degToRad(yaw))*far,eye,Math.cos(THREE.MathUtils.degToRad(yaw))*far);camera.lookAt(0,reach*.5,0);
const coachPoints=createAvatarCameraPointSource(coach,scene);
const sdk='./vendor/mediapipe/',{FilesetResolver,PoseLandmarker}=await import(sdk+'vision_bundle.mjs');
const detector=await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(sdk+'wasm'),{baseOptions:{modelAssetPath:poseModel,delegate:'CPU'},
  runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6,outputSegmentationMasks:false});
const project=p=>{const v=new THREE.Vector3(...p).project(camera);return [(v.x+1)/2,(1-v.y)/2];};
const round=v=>Math.round(v*10)/10,samples=[],shots=[];let clock=1000;
// Pictures at the start of each lesson and in the middle of each hold.
const shotTimes=lesson=>[0,...lesson.holds.map(([a,b])=>Math.round((a+b)/2))];
// Without speed: independent samples every \`step\` course seconds. With speed
// (1, .5, .25): a phone camera at \`fps\` while the course plays at that speed,
// judged in real time by PoseEvaluationEngine, as in the app.
const frames=[];
if(speed===null){for(const lesson of LESSONS)for(let t=0;t<=lesson.duration+1e-6;t+=step)frames.push([lesson,t]);}
else{let start=0;for(const lesson of LESSONS){const n=Math.floor(lesson.duration/speed*fps);for(let k=0;k<=n;k++)frames.push([lesson,Math.min(lesson.duration,k/fps*speed)]);start+=lesson.duration;}}
const engine=new PoseEvaluationEngine(),frameMs=speed===null?500:1000/fps,shotDone=new Set();
for(const [lesson,t] of frames){
  {
    const motion=motionAt(lesson.id,t);put(lesson,()=>pose(t,lesson.id,wrong?wrongArms(motion):motion));renderer.render(scene,camera);clock+=frameMs;status(lesson.id+' '+t.toFixed(2));
    const result=detector.detectForVideo(renderer.domElement,clock),now=clock;
    const data={landmarks:result.landmarks,worldLandmarks:result.worldLandmarks,capturedAt:now,mirrored:false};
    const frame={lesson,localTime:t,complete:false};
    const see={now,playing:true,aspect:W/H,standing:judge.standing,compared:judge.read(data,frame,W/H)},ev=speed===null?evaluatePose(data,frame,see):engine.update(data,frame,see);
    const sample={lesson:lesson.id,t:round(t),phase:feedbackWindow(frame),people:result.landmarks.length,status:ev.status,code:ev.code,score:see.compared&&Math.round(see.compared.score),hints:ev.hints.map(h=>h.code),told:ev.hints.map(h=>[h.measured,h.target,h.error]),
      metrics:ev.metrics,target:ev.target&&{armElevation:ev.target.armElevation,torsoLean:ev.target.torsoLean}};
    const lm=result.landmarks[0],cp=coachPoints().points;
    if(lm){const err={};for(const i of new Set(AI_EDGES.flat().filter(i=>i<33))){if(!cp[i])continue;const [x,y]=project(cp[i]);err[i]=round(Math.hypot((x-lm[i].x)*W/H,y-lm[i].y)*100);}sample.pointErrPct=err;}
    samples.push(sample);
    const shotKey=shotTimes(lesson).find(x=>Math.abs(t-x)<=(speed===null?.25+1e-6:speed/fps/2+1e-9));
    if(shotKey!==undefined&&!shotDone.has(lesson.id+shotKey)){shotDone.add(lesson.id+shotKey);
      const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(renderer.domElement,0,0);
      if(lm){g.lineWidth=3;g.strokeStyle='#18c29c';for(const [a,b] of AI_EDGES){if(a>32||b>32)continue;g.beginPath();g.moveTo(lm[a].x*W,lm[a].y*H);g.lineTo(lm[b].x*W,lm[b].y*H);g.stroke();}}
      g.fillStyle='#d9480f';for(const i of new Set(AI_EDGES.flat())){if(!cp[i])continue;const [x,y]=project(cp[i]);g.fillRect(x*W-3,y*H-3,6,6);}
      shots.push({name:lesson.id+'_'+shotKey,url:c.toDataURL('image/png')});
    }
  }
}
window.__loop={coachURL,size:[W,H],step,speed,fps,yaw,dist,camHeight,poseModel,samples,shots};status('done');
`;
if (process.argv[1]?.endsWith('prepare-loop-qa.mjs')) {
  await writeFile('dist/loop-qa.html', html);
  await writeFile('dist/loop-qa.js', script);
  console.log('Prepared closed-loop QA: dist/loop-qa.html');
}
