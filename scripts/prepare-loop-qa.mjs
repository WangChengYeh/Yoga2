// Closed-loop check with no person and no camera: an avatar plays the course,
// the frame it renders goes through the real MediaPipe Pose Landmarker, and the
// production evaluatePose / student retarget read the result. Run after build;
// open dist/loop-qa.html (?coach=<glb>&student=<glb>) or use run-loop-qa.mjs.
import { writeFile } from 'node:fs/promises';
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Yoga2 loop QA</title>
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/addons/"}}</script>
<style>body{margin:0;font:14px sans-serif;background:#eef1ec}canvas{display:block}</style></head>
<body><div id="status">loading</div><script type="module" src="./loop-qa.js"></script></body></html>`;
const script = `import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareStandingCoach} from './rig.js';
import {LESSONS} from './course.js';
import {evaluatePose} from './pose-evaluation.js';
import {feedbackWindow} from './pose-rules.js';
import {createStudentRetarget} from './student-retarget.js';
import {createAvatarCameraPointSource,AI_EDGES} from './skeleton.js';
const q=new URLSearchParams(location.search),W=Number(q.get('w')||480),H=Number(q.get('h')||640),step=Number(q.get('step')||.5);
const yaw=Number(q.get('yaw')||0),dist=Number(q.get('dist')||1),camHeight=q.get('camh'),poseModel=q.get('model')||'./models/pose_landmarker_lite.task';
const coachURL=q.get('coach')||'./models/luna-v1.glb',studentURL=q.get('student')||coachURL;
const status=t=>document.getElementById('status').textContent=t;
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(W,H);
renderer.outputColorSpace=THREE.SRGBColorSpace;document.body.appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0xd8dcd4);
scene.add(new THREE.HemisphereLight(0xffffff,0x8a9a8f,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(1.5,3,4);scene.add(sun);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshLambertMaterial({color:0xb9c2b4}));floor.rotation.x=-Math.PI/2;scene.add(floor);
const loader=new GLTFLoader(),coach=(await loader.loadAsync(coachURL)).scene,student=(await loader.loadAsync(studentURL)).scene;
const pose=prepareStandingCoach(coach);scene.add(coach);
const studentScene=new THREE.Scene();prepareStandingCoach(student);studentScene.add(student);
const retarget=createStudentRetarget(student,{mirror:false});
const box=new THREE.Box3().setFromObject(coach,true),height=box.max.y-box.min.y;
const camera=new THREE.PerspectiveCamera(45,W/H,.05,50),reach=height*1.32;
const fit=Math.max(reach*.5+.1,(reach*.5+.1)*H/W*.75),far=(fit/Math.tan(THREE.MathUtils.degToRad(22.5))+.3)*dist,eye=camHeight===null?reach*.5:Number(camHeight)*height;
camera.position.set(Math.sin(THREE.MathUtils.degToRad(yaw))*far,eye,Math.cos(THREE.MathUtils.degToRad(yaw))*far);camera.lookAt(0,reach*.5,0);
const coachPoints=createAvatarCameraPointSource(coach,scene);
const sdk='./vendor/mediapipe/',{FilesetResolver,PoseLandmarker}=await import(sdk+'vision_bundle.mjs');
const detector=await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(sdk+'wasm'),{baseOptions:{modelAssetPath:poseModel,delegate:'CPU'},
  runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6,outputSegmentationMasks:false});
const BONES=[['LeftArm','LeftForeArm'],['LeftForeArm','LeftHand'],['RightArm','RightForeArm'],['RightForeArm','RightHand'],['LeftUpLeg','LeftLeg'],['LeftLeg','LeftFoot'],['RightUpLeg','RightLeg'],['RightLeg','RightFoot'],['Spine','Neck']];
const bone=(model,name)=>{let b=null;model.traverse(o=>{if(!b&&o.isBone&&(o.name===name||o.name.endsWith(name)))b=o;});return b;};
const dir=(model,[a,b])=>{const p=bone(model,a),c=bone(model,b);if(!p||!c)return null;model.updateWorldMatrix(true,true);
  const inv=model.matrixWorld.clone().invert(),x=p.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv),y=c.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);return y.sub(x).normalize();};
const project=p=>{const v=new THREE.Vector3(...p).project(camera);return [(v.x+1)/2,(1-v.y)/2];};
const round=v=>Math.round(v*10)/10,samples=[],shots=[];let clock=1000;
const holdTimes={reach:8,side:10,open:10};
for(const lesson of LESSONS){
  for(let t=0;t<=lesson.duration+1e-6;t+=step){
    pose(t,lesson.id);coach.updateMatrixWorld(true);renderer.render(scene,camera);clock+=500;status(lesson.id+' '+t);
    const result=detector.detectForVideo(renderer.domElement,clock),now=clock;
    const data={landmarks:result.landmarks,worldLandmarks:result.worldLandmarks,capturedAt:now,mirrored:false};
    const frame={lesson,localTime:t,complete:false};
    const ev=evaluatePose(data,frame,{now,playing:true,aspect:W/H});
    const sample={lesson:lesson.id,t:round(t),phase:feedbackWindow(frame),people:result.landmarks.length,status:ev.status,code:ev.code,hints:ev.hints.map(h=>h.code),
      metrics:ev.metrics,target:ev.target&&{armElevation:ev.target.armElevation,torsoLean:ev.target.torsoLean}};
    const lm=result.landmarks[0],cp=coachPoints().points;
    if(lm){const err={};for(const i of new Set(AI_EDGES.flat().filter(i=>i<33))){if(!cp[i])continue;const [x,y]=project(cp[i]);err[i]=round(Math.hypot((x-lm[i].x)*W/H,y-lm[i].y)*100);}sample.pointErrPct=err;}
    if(retarget.accept({...data,context:null},now)){for(let k=1;k<=40;k++)retarget.update(now+k*25);
      const e={};for(const pair of BONES){const a=dir(coach,pair),b=dir(student,pair);if(a&&b)e[pair[0]]=round(THREE.MathUtils.radToDeg(a.angleTo(b)));}sample.boneErrDeg=e;}
    samples.push(sample);
    if(Math.abs(t-holdTimes[lesson.id])<1e-6||(lesson.id==='side'&&Math.abs(t-22)<1e-6)||t===0){
      const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(renderer.domElement,0,0);
      if(lm){g.lineWidth=3;g.strokeStyle='#18c29c';for(const [a,b] of AI_EDGES){if(a>32||b>32)continue;g.beginPath();g.moveTo(lm[a].x*W,lm[a].y*H);g.lineTo(lm[b].x*W,lm[b].y*H);g.stroke();}}
      g.fillStyle='#d9480f';for(const i of new Set(AI_EDGES.flat())){if(!cp[i])continue;const [x,y]=project(cp[i]);g.fillRect(x*W-3,y*H-3,6,6);}
      shots.push({name:lesson.id+'_'+t,url:c.toDataURL('image/png')});
    }
  }
}
window.__loop={coachURL,studentURL,size:[W,H],step,yaw,dist,camHeight,poseModel,samples,shots};status('done');
`;
await writeFile('dist/loop-qa.html', html);
await writeFile('dist/loop-qa.js', script);
console.log('Prepared closed-loop QA: dist/loop-qa.html');
