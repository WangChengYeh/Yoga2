import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {createStageCamera,createAim} from '../src/devices/stage-camera/index.js';
import {createAvatarEnvelope,createAutoFraming,safeStageInsets} from '../src/devices/stage-camera/framing.js';
import {prepareStandingCoach} from '../src/coach/lesson/rig.js';
import {loadCharacter} from './helpers/character.js';
function exactInside(model,box){let n=0;const p=new THREE.Vector3();model.traverse(m=>{if(!m.isMesh)return;for(let i=0;i<m.geometry.attributes.position.count;i++){m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld);assert.ok(p.x>=box.min.x-1e-5&&p.x<=box.max.x+1e-5&&p.y>=box.min.y-1e-5&&p.y<=box.max.y+1e-5&&p.z>=box.min.z-1e-5&&p.z<=box.max.z+1e-5,`vertex ${i} outside envelope`);n++;}});assert.ok(n>100);}
test('cached skin envelopes contain every actual Luna vertex across course motion, scale and yaw',async()=>{
 for(const model of [await loadCharacter()]){
  const pose=prepareStandingCoach(model),env=createAvatarEnvelope(model);model.scale.multiplyScalar(1.3);model.position.x=1.1;model.rotation.y=.5;
  for(const [t,motion] of [[0,'reach'],[8,'reach'],[10,'side'],[22,'side'],[10,'open']]){pose(t,motion);const {box,points}=env.update();exactInside(model,box);assert.ok(points.length<=22*8*8);}
  assert.equal(env.diagnostics.method,'skin-influence-envelope');assert.ok(env.diagnostics.vertices>100);
 }
});
test('issue 2173: a coach whose weights rig.js moved is measured by her outermost points: every point inside, no more than 2 cm of room, no whole skin per frame',async()=>{
 for(const file of ['public/models/luna-v2.glb','public/coaches/man.glb','public/coaches/orange.glb']){
  const model=await loadCharacter(file),pose=prepareStandingCoach(model),env=createAvatarEnvelope(model),d=env.diagnostics;assert.equal(d.fallbackMeshes,0,file);assert.ok(d.outermost>100&&d.outermost<6000,`${file}: ${d.outermost}`);
  let body;model.traverse(m=>{const w=m.geometry?.attributes.skinWeight;for(let i=0;w&&i<w.count&&body!==m;i++)if(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)>1e-5)body=m;});assert.ok(body,file);
  model.traverse(m=>{if(m.isMesh)m.visible=m===body;});
  for(const [t,motion] of [[3.6,'reach'],[3.5,'open'],[5.2,'side'],[12,'side']]){pose(t,motion);const {box}=env.update(),whole=new THREE.Box3().setFromObject(body,true);
   for(const c of 'xyz')for(const room of [box.max[c]-whole.max[c],whole.min[c]-box.min[c]])assert.ok(room>-1e-5&&room<.02,`${file} ${motion} ${t} ${c}: ${room}`);}
 }
});
function harness(options={}){let points=[],size={width:1200,height:620},insets={left:0,right:36,top:0,bottom:0};const camera=new THREE.PerspectiveCamera(35,size.width/size.height,.1,40),controls=createAim(camera),stageCamera=createStageCamera({camera,controls});const fit=createAutoFraming({stageCamera,getPoints:()=>points,getSize:()=>size,getInsets:()=>insets,...options});
 return {camera,controls,person:stageCamera.person,fit,setPoints(p){points=p;},setSize(s){size=s;},setInsets(i){insets=i;},check(most=.93){for(const p of points){const n=p.clone().project(camera);assert.ok(Math.abs(n.x)<most&&Math.abs(n.y)<most,`boundary ${n.toArray()}`);assert.ok(n.z>-1&&n.z<1);}}};}
const body=(width,height)=>{const p=[];for(const x of [-width/2,width/2])for(const y of [.02,height])for(const z of [-.15,.15])p.push(new THREE.Vector3(x,y,z));return p;};
test('automatic distance pulls back immediately on expansion, approaches gently on contraction, always contains both bodies',()=>{
 const h=harness();h.setPoints(body(2.6,1.74));h.fit.update(0);h.check();const standing=h.fit.diagnostics.distance;
 h.setPoints(body(4.1,2.25));h.fit.update(33);h.check(1.02);const expanded=h.fit.diagnostics.distance;assert.ok(expanded>standing);
 h.setPoints(body(2.6,1.74));for(let t=66;t<300;t+=33)h.fit.update(t);h.check();assert.ok(h.fit.diagnostics.distance>h.fit.diagnostics.requiredDistance);
 for(let t=333;t<2600;t+=33)h.fit.update(t);h.check();assert.ok(h.fit.diagnostics.distance<expanded*.9);
});
test('automatic fit adapts to orbit, portrait/landscape resize, offsets and UI-safe boundaries',()=>{
 const h=harness();h.setPoints(body(4.2,2.1));h.fit.update(0);h.check();
 for(const size of [{width:390,height:500},{width:844,height:280},{width:1536,height:622}]){
  h.setSize(size);h.person.set({turnDeg:37,upDeg:11});h.fit.reset();h.fit.update(200);h.check();
 }
 const v={left:0,right:1200,top:0,bottom:620,width:1200,height:620};const r=safeStageInsets(v,[{left:1164,right:1500,top:12,bottom:60}]);assert.deepEqual(r,{left:0,right:44,top:0,bottom:0});
 const top=safeStageInsets(v,[{left:0,right:1200,top:0,bottom:64}]);assert.equal(top.top,72);h.setInsets(top);h.fit.update(400);h.check();
});
test('no valid geometry keeps the last camera instead of producing NaN',()=>{
 const h=harness(),before=h.camera.position.clone();h.setPoints([]);assert.equal(h.fit.update(0),false);assert.deepEqual(h.camera.position,before);h.setPoints([new THREE.Vector3(NaN,0,0)]);assert.equal(h.fit.update(33),false);
});

test('morph excursions outside the cached weight contract fall back to exact bounds',()=>{
 const geometry=new THREE.BoxGeometry(.5,.5,.5);geometry.morphAttributes.position=[geometry.attributes.position.clone()];const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial()),root=new THREE.Group();root.add(mesh);mesh.updateMorphTargets();mesh.morphTargetInfluences[0]=2;
 const env=createAvatarEnvelope(root);assert.equal(env.diagnostics.fallbackMeshes,1);exactInsideSmall(mesh,env.update().box);function exactInsideSmall(m,box){const p=new THREE.Vector3();for(let i=0;i<m.geometry.attributes.position.count;i++){m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld);assert.ok(box.containsPoint(p));}}
});

test('asymmetric toolbar/playback insets use available height and keep pixels inside the actual safe area',()=>{
 const h=harness({fill:.97}),width=1536,height=710,top=86,bottom=138;h.setSize({width,height});h.setInsets({left:0,right:0,top,bottom});h.setPoints(body(2.7,1.85));h.fit.update(0);
 const projected=body(2.7,1.85).map(p=>p.project(h.camera)),ys=projected.map(p=>(1-p.y)*height/2);assert.ok(Math.min(...ys)>top&&Math.max(...ys)<height-bottom);assert.ok(Math.max(...ys)-Math.min(...ys)>(height-top-bottom)*.83);assert.equal(h.camera.view.offsetY,(bottom-top)/2);
});
test('相機遠近 (issue 222): 2x stands twice as far; 0.25x comes close and looks at her eyes',async()=>{
 const {cameraPreferences}=await import(`../src/devices/stage-camera/camera-settings.js?v=${JSON.parse(readFileSync(new URL('../version.json',import.meta.url))).version}`),setting=cameraPreferences(()=>({getItem:()=>null,setItem(){}})),at=zoom=>{setting.set({zoom});const h=harness();h.setPoints(body(.6,1.74));h.fit.update(0);return h;};
 const one=at(1),two=at(2),near=at(.25);setting.set({zoom:1});assert.ok(Math.abs(two.fit.diagnostics.distance-2*one.fit.diagnostics.distance)<1e-6);assert.ok(Math.abs(near.fit.diagnostics.distance-one.fit.diagnostics.distance/4)<1e-6);assert.ok(near.controls.target.y>one.controls.target.y+.5,'looks at her face');
});
test('issue 305 (hall): the program fits her and the person adjustment is added: their angle stays, their pinch multiplies the fitted distance',()=>{
 const h=harness();h.setPoints(body(2.6,1.74));h.fit.update(0);h.person.add({turnDeg:45});h.fit.update(33);const set=h.fit.diagnostics.camera;assert.equal(set.horizontalDeg,45);
 h.setPoints(body(4.1,2.25));h.fit.update(66);const wide=h.fit.diagnostics.camera;h.check(1.02);assert.equal(wide.horizontalDeg,45,'their angle stays');assert.ok(wide.distance>set.distance,'the program still fits her: arms out, farther');
 const fitted=h.fit.diagnostics.distance;h.person.add({zoom:.5});for(let t=100;t<4000;t+=33)h.fit.update(t);assert.equal(h.fit.diagnostics.personZoom,2);assert.ok(h.fit.diagnostics.distance<fitted*.75);
});
test('issue 907: lying or standing, from every side and height, all of her is in the picture, and her eyes are what it goes round',()=>{
 for(const [points,eyes] of [[body(.6,1.74),{x:0,y:1.6,z:0}],[body(1.9,.4),{x:-.85,y:.3,z:0}]])for(const turnDeg of [0,45,90,180,-120])for(const upDeg of [0,20,60]){
  const h=harness({getEyes:()=>eyes});h.setPoints(points);h.person.set({turnDeg,upDeg});h.fit.update(0);h.check();const from=new THREE.Vector3(eyes.x,eyes.y,eyes.z).distanceTo(h.camera.position);assert.ok(Math.abs(from-h.fit.diagnostics.distance)<1e-6);
  h.person.add({zoom:.5});h.fit.update(16);assert.ok(Math.abs(new THREE.Vector3(eyes.x,eyes.y,eyes.z).distanceTo(h.camera.position)/from-Math.max(.5,Math.min(1,.3/from)))<.02,`${turnDeg} ${upDeg}: along the line to her eyes, no nearer than her face (as everywhere) unless its own shot is`);
 }
});
test('issue 2150: the words beside her get a line more: she goes over to her new place in about a third of a second, not in one frame; a turned phone is there at once',()=>{
 const h=harness(),foot=()=>{const p=new THREE.Vector3(0,.02,0).project(h.camera);return p.y*190;};h.setSize({width:844,height:390});h.setPoints(body(1.2,2.1));h.setInsets({left:0,right:0,top:0,bottom:76});h.fit.update(0);let was=foot();const from=was;
 h.setInsets({left:0,right:0,top:0,bottom:96});let most=0,t=0;for(let i=0;i<60;i++){t+=16.7;h.fit.update(t);most=Math.max(most,Math.abs(foot()-was));was=foot();if(i===24)assert.ok(Math.abs(was-from)>8,`${was-from}`);}
 assert.ok(most<3,`${most} px in one frame`);const b=harness();b.setPoints(body(1.2,2.1));b.fit.update(0);b.setSize({width:390,height:844});b.setInsets({left:0,right:0,top:60,bottom:200});b.fit.update(17);const one=b.camera.position.clone();b.fit.update(34);assert.ok(b.camera.position.distanceTo(one)<.02,'turned');
});
test('issue 2150: up from a fold, arms out: the camera sets off and stops softly, she stays inside the picture and a little room is left round her; it went from standing to its full speed in one frame',()=>{
 const h=harness({fill:.97});h.setInsets({left:0,right:0,top:0,bottom:0});h.setSize({width:390,height:844});let t=0,was=0,pace=0,sharp=0;const at=s=>{const k=Math.max(0,Math.min(1,(s-1)/.8));return body(.9+.9*k,1.1+.65*k);};
 for(let i=0;i<150;i++){t=i/30;h.setPoints(at(t));h.fit.update(t*1000);h.check(1.001);const d=h.fit.diagnostics.distance;if(i>1){const now=Math.log(d/was)*30;sharp=Math.max(sharp,Math.abs(now-pace));pace=now;}was=d;}
 assert.ok(sharp<.45,`${sharp.toFixed(2)} of its size a second more from one frame to the next`);assert.ok(h.fit.diagnostics.distance<h.fit.diagnostics.requiredDistance*1.12);
});

// Two real phones, 0.20.92: up from the fold and then her arms out, the camera went back at 1.5 m/s, all but stopped (0.15) and shot back at 3.6.
test('issue 2604: up from a fold, her arms out after it: the camera goes back once, begun before she needs it, and she is in the picture all the way', async () => {
 const {coachMotionAt,coachTurn}=await import('../src/coach/lesson/course.js'),{LEAD}=await import('../src/devices/stage-camera/framing.js'),model=await loadCharacter(),pose=prepareStandingCoach(model),env=createAvatarEnvelope(model),stand=new THREE.Group();stand.add(model);
 const walk=early=>{const camera=new THREE.PerspectiveCamera(10,412/840,.1,100),stage=createStageCamera({camera,controls:createAim(camera)}),id='y1-fold';let at=0,n=0;const put=t=>{stand.rotation.y=coachTurn(coachMotionAt(id,t));};
  const fit=createAutoFraming({fill:.97,stageCamera:stage,getPoints:()=>env.update().points,getSize:()=>({width:412,height:840}),getInsets:()=>({left:0,right:0,top:70,bottom:190}),getSoon:()=>{if(!early)return null;if(n++%3)return [];const way=stand.rotation.y;put(at+LEAD);const p=pose.ahead(at+LEAD,id,coachMotionAt(id,at+LEAD),()=>env.update().points.map(q=>q.clone()));stand.rotation.y=way;stand.updateMatrixWorld(true);return p;}});
  const speeds=[];let was=null,least=9;for(at=26;at<39;at+=1/30){put(at);pose(at,id,coachMotionAt(id,at));fit.update(at*1000);const d=fit.diagnostics;if(was!=null)speeds.push((d.distance-was)*30);was=d.distance;least=Math.min(least,d.distance/d.requiredDistance);}
  const from=speeds.findIndex(v=>v>.4),top=speeds.indexOf(Math.max(...speeds)),after=speeds.findLastIndex(v=>v>.4);return {stop:Math.min(...speeds.slice(from,after+1)),fastest:speeds[top],least};};
 const now=walk(true),before=walk(false);assert.ok(before.stop<.2&&before.fastest>3,`as it was: ${JSON.stringify(before)}`);assert.ok(now.stop>.3&&now.fastest<2.5,`once: ${JSON.stringify(now)}`);assert.ok(now.least>.98,`never too near: ${now.least}`);
});
test('issue 2604: her pose a moment ahead is only looked at: she is as she was after it', async () => {
 const {coachMotionAt}=await import('../src/coach/lesson/course.js'),model=await loadCharacter(),pose=prepareStandingCoach(model),all=()=>{const out=[];model.updateMatrixWorld(true);model.traverse(o=>{if(o.isBone)out.push(...o.matrixWorld.elements);});return out;};
 for(const [id,t,later] of [['y1-fold',30,36],['y1-cobra',12,16],['y1-cobra',20,24],['y1-cobra',24,28],['reach',2,5]]){pose(t,id,coachMotionAt(id,t));pose.ahead(later,id,coachMotionAt(id,later),()=>0);pose(t,id,coachMotionAt(id,t));const was=all();let there;pose.ahead(later,id,coachMotionAt(id,later),()=>{there=all();});const is=all();
  assert.ok(Math.max(...was.map((v,i)=>Math.abs(v-is[i])))<1e-6,`${id} ${t}`);assert.ok(Math.max(...was.map((v,i)=>Math.abs(v-there[i])))>.05,`${id}: another pose was looked at`);}
});
test('issue 2150: the marks under her feet are there from the glide to the mat on, as the lesson\'s camera has left room for them: she and the room hopped in the lesson\'s first frame',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),line=/const inLesson=([\s\S]*?),warning=/.exec(app)[1],at=(source,phase,shows,time=5)=>Function('state','stageCamera','levels','COURSE_DURATION',`return Boolean(${line})`)({ready:true,time},{source},phase?{state:{phase},drivesCoach:()=>shows}:null,100);
 assert.equal(at('lesson'),true);assert.equal(at('lesson','lesson',false),true);assert.equal(at('show','lesson',false),true,'the glide');assert.equal(at('show','show',true),false);assert.equal(at('map'),false);assert.equal(at('map','town',false),false);assert.equal(at('show','lesson',false,0),false);
});
// The boxes are those measured on the OnePlus on its side (792 × 360).
test('issue 2745: on a phone on its side the hello leaves her the height of the picture, and the picture begins at the top',()=>{
 const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(css,/@media\(orientation:landscape\) and \(max-height:560px\)\{\.coach-hello\{left:max\(12px[^}]*transform:none/);
 assert.doesNotMatch(css,/\(orientation:landscape\)\{\.studio:has\(\.camera-debug-visible:not\(\[hidden\]\)\) #viewport\{top:/);
 const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top}),free=(view,hello)=>{const i=safeStageInsets(view,[hello,box(540,12,780,56)]);return view.height-i.top-i.bottom;};
 const before=free(box(0,48,594,272),box(320,203,472,252)),now=free(box(0,0,594,272),box(40,226,171,260));
 assert.ok(now>before*1.4,`${before} → ${now} px for her`);
});
