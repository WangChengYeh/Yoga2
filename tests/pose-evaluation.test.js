import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS, courseFrame } from '../src/coach/lesson/course.js';
import { bodyNow, evaluatePose, PoseEvaluationEngine, jointAngle2D, coursePoseTarget, trunkError } from '../src/coach/watch/pose-evaluation.js';
import { REQUIRED_POINTS } from '../src/coach/watch/pose-rules.js';
import { JOINTS } from '../src/coach/watch/pose-compare.js';
import { poseSample, comparedWith } from './helpers/pose-samples.js';
// The person (settings: their mistakes) against the coach doing the course at `time` (issue 1445: 骨架對齊比對 judges).
const against=(time,settings={})=>comparedWith(poseSample(time,settings).landmarks[0],poseSample(time,{aspect:settings.aspect||.75,mirror:settings.mirror||false}).landmarks[0]);
const evaluate=(time=8,settings={},options={})=>evaluatePose(poseSample(time,settings),courseFrame(time),{playing:true,now:0,aspect:settings.aspect||.75,compared:against(time,settings),...options});

test('who follows the coach is matched in every hold; the targets are the course motion',()=>{
 for(const time of [8,26,38])for(const mirror of [false,true]){
  const result=evaluate(time,{mirror});assert.equal(result.status,'matched',`${time} mirror=${mirror}`);assert.equal(result.hints.length,0);assert.equal(result.source,'original-mediapipe');
  assert.ok(Math.abs(result.metrics.leftArmElevation-result.target.armElevation)<.2);assert.equal(result.target.depthEvaluated,false);
 }
 assert.deepEqual([26,38].map(t=>{const {torsoLean,chestLean}=coursePoseTarget(courseFrame(t));return [torsoLean,chestLean];}),[[16,28.6],[-16,-28.6]]);
 assert.equal(evaluate(58).message,'很接近教練示範，保持呼吸與穩定。','its words when nothing is off (issue 1445)');
});
test('angles compensate camera aspect; zero-length bones never produce a verdict',()=>{
 for(const aspect of [.75,1,16/9])assert.equal(evaluate(8,{aspect}).status,'matched');
 assert.equal(jointAngle2D({x:0,y:1},{x:0,y:0},{x:1,y:0}),90);
 const data=poseSample();data.landmarks[0][13]={...data.landmarks[0][11]};
 assert.equal(evaluatePose(data,courseFrame(8),{playing:true,now:0,aspect:.75,compared:against(8)}).code,'degenerate');
});
test('issue 1445: the one correction is the joint most off, by its cue (「也換成它的」); no coach skeleton, no verdict',()=>{
 for(const settings of [{armOffset:-.7},{elbowBend:1},{leanOffset:-.56}]){
  const r=evaluate(settings.leanOffset?26:8,settings),c=against(settings.leanOffset?26:8,settings);
  assert.equal(r.status,'correction',JSON.stringify(settings));assert.equal(r.hints.length,1,'one correction');
  const hint=r.hints[0],joint=JOINTS.find(j=>j.key===hint.joint)||c.worst.j; // or a part of the whole body: the lean
 
  assert.equal(hint.code,`joint-${c.worst.j.key}`);assert.equal(hint.message,`${JOINTS.includes(joint)?c.worst.say:joint.cue}。`);assert.equal(r.message,hint.message);
  assert.equal(hint.severity,'correction');assert.equal(hint.expiresAt,1500);assert.equal(hint.ttlMs,1500);assert.ok(hint.confidence>=.65);assert.equal(hint.tolerance,16);
 }
 const r=evaluatePose(poseSample(),courseFrame(8),{playing:true,now:0,aspect:.75});assert.equal(r.code,'no-coach');assert.equal(r.valid,false);assert.deepEqual(r.hints,[]);
});
test('all confidence/framing/person/light/freshness gates yield unknown with no corrections',()=>{
 const mutations=[d=>d.landmarks=[],d=>d.landmarks.push(d.landmarks[0]),d=>d.brightness=10,d=>d.capturedAt=-1501,d=>d.capturedAt=1,
  ...REQUIRED_POINTS.map(i=>d=>d.landmarks[0][i].visibility=.1),d=>d.landmarks[0][15].x=1.1,d=>d.landmarks[0][13].x=NaN,
  d=>d.landmarks[0][15].presence=.1];
 for(const mutate of mutations){const data=poseSample();mutate(data);const r=evaluatePose(data,courseFrame(8),{now:0,playing:true,aspect:.75,compared:against(8)});assert.equal(r.status,'unknown');assert.deepEqual(r.hints,[]);assert.equal(r.valid,false);}
 assert.equal(evaluate(8,{}, {aspect:0}).code,'invalid-aspect');
 assert.equal(evaluatePose(poseSample(),null,{now:0}).code,'invalid-target');
});
test('pause, complete and transitions supply no corrections or praise',()=>{
 assert.equal(evaluate(8,{}, {playing:false}).status,'paused');
 for(const time of [2,17,30,45,50,65]){const r=evaluate(time);assert.equal(r.status,'transition');assert.equal(r.valid,false);assert.deepEqual(r.hints,[]);}
 assert.equal(evaluate(68).status,'paused');
});
const step=(engine,time,at,settings={})=>engine.update(poseSample(time,{...settings,capturedAt:at}),courseFrame(time),{now:at,playing:true,aspect:.75,compared:against(time,settings)});
function feed(engine,time,start,settings={}){let r;for(const offset of [0,250,500])r=step(engine,time,start+offset,settings);return r;}
test('independent samples confirm after 450 ms; corrected pose clears hints after confirmation',()=>{
 const engine=new PoseEvaluationEngine();assert.equal(step(engine,8,0).status,'stabilizing');
 let r=feed(engine,8,100,{armOffset:-.7});assert.equal(r.status,'correction');assert.ok(r.hints.length);
 r=step(engine,8,700);assert.equal(r.status,'stabilizing');assert.deepEqual(r.hints,[]);
 assert.equal(feed(engine,8,800).status,'matched');
});
// Its page has no hysteresis: a joint more than 8° off is told, within 8° it is matched (CLOSE, pose-compare.js).
test('issue 1445: more than 8° off is told, within it is matched',()=>{
 const engine=new PoseEvaluationEngine();assert.equal(feed(engine,8,0,{armOffset:-26/180*Math.PI}).status,'correction');
 assert.equal(feed(engine,8,1200,{armOffset:-4/180*Math.PI}).status,'matched');
});
test('unknown, expiry, duplicate frames, backward clocks, gaps and target changes cannot retain old hints',()=>{
 const engine=new PoseEvaluationEngine();feed(engine,8,0,{armOffset:-.7});assert.ok(engine.snapshot(600).hints.length);
 assert.equal(engine.snapshot(2000).status,'unknown');assert.deepEqual(engine.snapshot(2000).hints,[]);
 const bad=poseSample(8,{capturedAt:600});bad.landmarks[0][15].visibility=0;
 assert.equal(engine.update(bad,courseFrame(8),{now:600,playing:true,aspect:.75,compared:against(8)}).status,'unknown');
 assert.equal(feed(engine,8,700).status,'matched');
 const repeated=poseSample(8,{capturedAt:1200});assert.equal(engine.update(repeated,courseFrame(8),{now:1250,playing:true,aspect:.75,compared:against(8)}).code,'duplicate');
 assert.equal(step(engine,58,1300).status,'stabilizing');
 assert.equal(step(engine,58,3000).status,'stabilizing');
 assert.equal(step(engine,58,2000).status,'stabilizing');
});

// Issue 831: in the side stretch Luna herself was told to lean to the side: the program wanted 28.6°, her shoulders show 16°.
test('the side stretch asks for the lean that Luna shows',async()=>{
 const THREE=await import('three'),{loadCharacter}=await import('./helpers/character.js'),{prepareStandingCoach}=await import('../src/coach/lesson/rig.js');
 const model=await loadCharacter('public/models/luna-v2.glb'),pose=prepareStandingCoach(model),at=n=>model.getObjectByName(n).getWorldPosition(new THREE.Vector3());
 for(const t of [8,10,20,22]){pose(t,'side');model.updateMatrixWorld(true);const s=at('LeftArm').add(at('RightArm')).multiplyScalar(.5),h=at('LeftUpLeg').add(at('RightUpLeg')).multiplyScalar(.5);
  const shown=Math.atan2(h.x-s.x,s.y-h.y)*180/Math.PI,{torsoLean}=coursePoseTarget(courseFrame(16+t));assert.ok(Math.abs(shown-torsoLean)<2,`${t} s: shows ${shown.toFixed(1)}, asked ${torsoLean}`);}
 for(const lean of [16,22,28.6])assert.equal(trunkError(lean,{torsoLean:16,chestLean:28.6}),0);assert.equal(trunkError(4,{torsoLean:16,chestLean:28.6}),12);assert.equal(Math.round(trunkError(-40,{torsoLean:-16,chestLean:-28.6})*10)/10,11.4);
 assert.equal(evaluate(26).status,'matched');
});
// 「調整左手臂高度，讓上臂與軀幹夾角接近目標」 stood there for an arm too low and for one too high: with the sound off nobody knew which.
test('issue 2150: the words on the screen say which way, as she does: an arm too low and one too high are two sentences',()=>{
 for(const [at,by,way] of [[8,-.7,'抬高'],[56,-.6,'抬高'],[56,.6,'放低']])assert.match(evaluate(at,{armOffset:by}).message,new RegExp(`^[左右]手${way}一點。$`),`${at} ${by}`);
 const words=new Set(JOINTS.map(j=>j.cue));for(const settings of [{armOffset:-.7},{elbowBend:1}])assert.ok(!words.has(evaluate(8,settings).message.replace(/。$/,'')),JSON.stringify(settings));
});
// 星星式 with the feet near read 「影像角度 2° · 參考 3°」: how many hips apart they are, called degrees.
test('issue 2150: what is not measured in degrees has no 「影像角度」 beside it: the feet apart, the other leg',async()=>{
 const {lessonCamera,ASPECT}=await import('./helpers/lesson-camera.js'),see=await lessonCamera(),{createPoseCompare}=await import('../src/coach/watch/pose-compare.js');
 const told=(id,t,change)=>{const {data,frame,coach}=see(id,{t,at:1000,change}),c=createPoseCompare({now:()=>1000});return evaluatePose(data,frame,{now:1000,playing:true,aspect:ASPECT,compared:c.update(data.landmarks[0],coach,id,1000,ASPECT,1000,false,true,bodyNow(data,frame,{aspect:ASPECT}))}).hints[0];};
 const near=told('star',9,m=>({...m,legSpread:.1}));assert.match(near.message,/^雙腳再打開一點/);assert.equal(near.measured,null);assert.equal(near.target,null);
 const wrong=told('y1-warrior-2',ALL_LESSONS['y1-warrior-2'].holds[0][0]+3,m=>({...m,lunge:{...m.lunge,front:m.lunge.front==='left'?'right':'left'}}));assert.match(wrong.message,/^換邊/);assert.equal(wrong.measured,null);
 const back=told('y1-twist',ALL_LESSONS['y1-twist'].holds[1][0]+3,m=>({...m,twist:-m.twist}));assert.match(back.message,/^從胸口往你的左邊轉/);assert.equal(back.measured,null,'turned the other way: 「影像角度 -12°」');
 const low=told('star',9,m=>({...m,left:{...m.left,arm:.8,forearm:.8}}));assert.match(low.message,/抬高一點/);assert.ok(Number.isFinite(low.measured));
});
