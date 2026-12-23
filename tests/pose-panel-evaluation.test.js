import test from 'node:test';
import assert from 'node:assert/strict';
import { setupPosePanel, MIN_ANALYSIS_FPS } from '../src/coach/watch/pose-panel.js';
import { courseFrame, COURSE_DURATION } from '../src/coach/lesson/course.js';
import { feedbackKey } from '../src/coach/watch/pose-rules.js';
import { poseSample, bonesOf } from './helpers/pose-samples.js';
function harness(caps={camera:60,analysis:15},view=null /* any lesson: at → { frame, coach, data } (helpers/lesson-camera.js) */){
 let time=0,courseTime=8,playing=true,options;const timers=new Map(),nodes=new Map(),saved={document:globalThis.document,window:globalThis.window};
 const context={clearRect(){}};
 const document={documentElement:{dataset:{visionRoot:"https://example.invalid/vision/",poseModelUrl:"https://example.invalid/pose.task"}},getElementById(id){if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:false,style:{},dataset:{},textContent:'',listeners:{},videoWidth:480,videoHeight:640,width:480,height:640,classList:{toggle(){}},setAttribute(){},getContext:()=>context,addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);},createElement:()=>({getContext:()=>null}),querySelector:()=>({classList:{toggle(){}}}),addEventListener(){}};
 globalThis.document=document;globalThis.window={isSecureContext:true,addEventListener(){}};
 const session={phase:'active',stream:null,fpsDiagnostics:{requested:20,negotiated:20,status:'active'},diagnostics:{},setFPS(){},start(){},stop(){}};
 const panel=setupPosePanel({coachPoints:()=>view?{points:view(time).coach}:({points:bonesOf(poseSample(courseTime).landmarks[0])}) /* the coach doing the course (issue 1445) */,getCaps:()=>caps,createSession:opts=>{options=opts;return session;},getFrame:()=>view?view(time).frame:courseFrame(courseTime),isPlaying:()=>playing,isPowerSaving:()=>false,now:()=>time,setTimer:(fn,delay)=>{const id=Symbol();timers.set(id,{fn,at:time+delay});return id;},clearTimer:id=>timers.delete(id)});
 if(view)nodes.get('camera-video').videoWidth=640*8/7;  // the picture lesson-camera.js draws (its ASPECT)
 options.onState({phase:'active',message:'active',preview:true});
 return {panel,nodes,timers,options,setCourse(value){courseTime=value;panel.contextChanged();},pause(){playing=false;panel.contextChanged();},send(at,{ghost=false,nobody=false,half=false /* the legs out of the picture */,late=0 /* how long the detection took */,...settings}={}){time=at;const data=view?{...view(at).data,capturedAt:at-late}:poseSample(courseTime,{...settings,capturedAt:at-late});if(nobody)data.landmarks=[],data.worldLandmarks=[];if(half)for(const i of [25,26,27,28,31,32])if(data.landmarks[0])data.landmarks[0][i].visibility=.1;if(ghost)data.landmarks.push(data.landmarks[0].map(p=>({...p})));data.context=options.getContext();options.onResult(data,time);},expire(at){time=at;for(const [id,timer] of [...timers])if(timer.at<=time){timers.delete(id);timer.fn();}},dispose(){globalThis.document=saved.document;globalThis.window=saved.window;}};
}
test('camera integration exposes stable structured evaluation, expires UI and stops stale praise',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-1});assert.equal(h.panel.diagnostics.evaluation.status,'correction');assert.equal(h.nodes.get('camera-feedback').dataset.kind,'hint');assert.equal(h.panel.summary.valid,true);
  h.expire(2000);assert.equal(h.panel.summary.valid,false);assert.equal(h.nodes.get('camera-feedback').dataset.kind,'setup');assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
  // Its smoothing (0.38 a sample) takes a few samples to come back from the mistake.
  for(let t=2100;t<=4100;t+=250)h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched');
  assert.match(h.nodes.get('camera-feedback').textContent,/（吻合 \d+%・保持 \d+\.\d 秒）$/,'吻合 and 保持 in the words under the camera');
  assert.match(h.panel.displayHint.tally,/^吻合 \d+%・保持 \d+\.\d 秒$/,'and in the bar under the coach, its second line');
  h.pause();assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
 }finally{h.dispose();}
});
test('a previous course result clears feedback; camera stale and off reset structured state',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-1});h.setCourse(58);
  const old=poseSample(8,{capturedAt:600});old.context.key=feedbackKey(courseFrame(8),true);h.options.onResult(old,600);
  assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);
  for(const t of [700,950,1200])h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched');
  h.options.onStale();assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);
  for(const t of [1300,1550,1800])h.send(t);h.options.onState({phase:'off',message:'off',preview:false});
  assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
 }finally{h.dispose();}
});

test('issue 1965: a show begins: the last numbers and words are taken back; a mouth reading alone changes none of them',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-1});assert.equal(h.panel.summary.valid,true);assert.ok(h.panel.latestScores);
  h.options.onPoseRest();assert.equal(h.panel.summary.valid,false);assert.equal(h.panel.latestScores,null);assert.equal(h.timers.size,0);
  const words=h.nodes.get('camera-feedback').textContent,mouth=h.panel.mouth.samples;h.options.onResult({pose:false,landmarks:[],jawOpen:.2,context:null,capturedAt:900},1000);
  assert.equal(h.nodes.get('camera-feedback').textContent,words);assert.equal(h.panel.mouth.samples,mouth+1);assert.equal(h.panel.latestScores,null);
  for(const t of [1300,1550,1800])h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched','and the lesson after it is judged again');
 }finally{h.dispose();}
});

test('CPU factor scales camera/pose budgets from user settings, including initial camera request',()=>{
 const h=harness({camera:60,analysis:15,cpuFactor:.25});try{assert.equal(h.options.requestedFPS,5);assert.equal(h.options.minInterval(),1000/MIN_ANALYSIS_FPS,'but a lesson is read often enough to say something');assert.equal(h.panel.diagnostics.effective.analysis,MIN_ANALYSIS_FPS);}finally{h.dispose();}
});

test('issue 1835: a busy phone (the load control at 25 %) still says how the person does, not 「正在確認動作」 for the whole hold',()=>{
 const h=harness({camera:60,analysis:15,cpuFactor:.25});try{
  const gap=h.options.minInterval()+120+33,seen={};  // a detection of 120 ms and the wait for the next picture
  for(let t=0;t<12000;t+=gap){h.expire(t);h.send(t);const s=h.panel.diagnostics.evaluation.status;seen[s]=(seen[s]||0)+1;}
  assert.ok(seen.matched>15&&seen.stabilizing<=2,JSON.stringify(seen));
 }finally{h.dispose();}
});
// A slow phone: [how long a detection takes, the least time between two (its reading speed)]; it rests half as long as it worked (devices/body-camera/session.js).
const SLOW=[[500,500],[600,333],[700,333],[1000,333],[1400,333]],pace=([took,least])=>took+Math.max(least,took/2)+30;
test('issue 1835: a detection of half a second to 1.4 s still tells how the person does, and the words do not come and go',()=>{
 for(const phone of SLOW){const h=harness();try{
  const [took]=phone,gap=pace(phone),fb=()=>h.nodes.get('camera-feedback').textContent;let told=false,n=0;
  for(let t=0;t<30000;t+=gap){h.expire(t+took-1);if(told)assert.match(fb(),/很接近/,`${took} ms: before reading ${n}`);h.send(t+took,{late:took});n++;told||=/很接近/.test(fb());if(n>=5)assert.ok(told,`${took} ms: told after ${n} readings`);}
  assert.ok(h.panel.diagnostics.compare.held>15,`held ${h.panel.diagnostics.compare.held}`);
  h.expire(60000);assert.match(fb(),/已過期/,'no reading at all: the words go');assert.equal(h.panel.summary.valid,false);
 }finally{h.dispose();}}
});
test('issue 1748: on a slow phone too a foot on the standing knee is told, and its mark on her does not flicker',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();
 const move=p=>{const down=p[27][1]-(p[26][1]+.06);for(const i of [27,29,31])p[i][1]-=down;};
 for(const phone of SLOW.filter((_,i)=>i%2===0)){const h=harness(undefined,at=>see('y1-tree',{at,move}));try{
  const [took]=phone,gap=pace(phone);let n=0,drawn=false;
  for(let t=0;t<9000;t+=gap){if(drawn)for(let u=t+took-gap+50;u<t+took;u+=50){h.expire(u);assert.equal(h.panel.warning?.key,'tree-foot-knee',`${took} ms, reading ${n}`);assert.match(h.nodes.get('camera-feedback').textContent,/避開膝蓋/);}
   h.expire(t+took-1);h.send(t+took,{late:took});n++;drawn||=Boolean(h.panel.warning);if(n>=4)assert.ok(drawn,`${took} ms`);}
 }finally{h.dispose();}}
});
test('issue 1837: a reading without the person lets their points go, not the seconds held; one result for each move, with all of it',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent,held=()=>h.panel.diagnostics.compare.held,name=courseFrame(8).lesson.name;let t=0;
  for(let i=0;i<12;i++)h.send(t+=333);const was=held();assert.ok(was>3);
  h.send(t+=333,{nobody:true});assert.doesNotMatch(fb(),/做完/);assert.equal(h.panel.scores.match,0);
  h.send(t+=20000);assert.equal(held(),was,'the time away is not held');for(let i=0;i<3;i++)h.send(t+=333);assert.ok(held()>was+.9&&held()<was+1.1,`it goes on: ${was} → ${held()}`);
  const all=held();h.send(t+=333,{nobody:true});h.setCourse(30);h.send(t+=333,{nobody:true});h.pause();h.send(t+=333);
  assert.match(fb(),new RegExp(`^${name}做完：平均吻合 \\d+%，最高 \\d+%，保持 ≥85% 共 ${all} 秒`),'the next move began while nobody was seen');
 }finally{h.dispose();}
});
test('issue 1837: the last move of a course says its result when the course ends, and once',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent,first=courseFrame(COURSE_DURATION-10).lesson;let t=0;
  for(let c=COURSE_DURATION-10;c<COURSE_DURATION;c+=.333){h.setCourse(c);h.send(t+=333);}
  h.setCourse(COURSE_DURATION);h.pause();h.send(t+=333);
  assert.match(fb(),new RegExp(`^${first.name}做完：平均吻合 \\d+%`));
  const said=fb();h.send(t+=333);assert.equal(fb(),said);
 }finally{h.dispose();}
});
test('issue 1797: a ghost for a frame or two changes nothing; a second person who stays is told',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent;let t=0;for(let i=0;i<6;i++)h.send(t+=333);
  const held=h.panel.diagnostics.compare.held,scores=h.panel.scores;assert.ok(held>0);
  for(let i=0;i<2;i++){h.send(t+=333,{ghost:true});assert.doesNotMatch(fb(),/只留一位/);assert.match(fb(),/很接近/);}
  assert.ok(h.panel.diagnostics.compare.held>held,'the seconds go on');assert.equal(h.panel.scores.match,scores.match);
  h.send(t+=333);for(let i=0;i<5;i++)h.send(t+=333,{ghost:true});assert.match(fb(),/只留一位/,'over a second of two');
  h.send(t+=333);assert.doesNotMatch(fb(),/只留一位/,'gone, gone at once');
  const p=h.panel.diagnostics.people;assert.equal(p.foundTwo,7);assert.equal(p.together,1);assert.equal(p.last.kept,1);
 }finally{h.dispose();}
});
test('issue 1748: on the page, a foot on the standing knee is the words shown and the voice\'s hint, and 保持 stays at 0',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();
 const move=p=>{const down=p[27][1]-(p[26][1]+.06);for(const i of [27,29,31])p[i][1]-=down;};
 const h=harness(undefined,at=>see('y1-tree',{at,move}));try{
  for(let t=0;t<=3000;t+=300)h.send(t);
  assert.match(h.nodes.get('camera-feedback').textContent,/^腳掌放在大腿內側或小腿，避開膝蓋。（吻合 \d+%・保持 0\.0 秒）$/);
  const hint=h.panel.displayHint;assert.equal(hint.message,'腳掌放在大腿內側或小腿，避開膝蓋。');assert.equal(hint.kind,'hint');assert.ok(!Number.isFinite(hint.values.measured),'no 「影像角度」 for it');
  assert.equal(h.panel.scores.worst.advice,'腳掌放在大腿內側或小腿，避開膝蓋','and what the AI is told');
 }finally{h.dispose();}
});
test('issue 1748: on the page, the warning to draw on her comes with the words, stays through a missed reading, goes when put right, on pause and with the camera',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();let wrong=true;
 const move=p=>{if(!wrong)return;const down=p[27][1]-(p[26][1]+.06);for(const i of [27,29,31])p[i][1]-=down;},on={key:'tree-foot-knee',sides:['Left']}; // his right knee: her left
 const h=harness(undefined,at=>see('y1-tree',{at,move}));try{
  let t=0;const send=(n,w)=>{wrong=w;for(let i=0;i<n;i++)h.send(t+=300);return h.panel.warning;};
  assert.equal(send(1,true),null);assert.equal(send(1,true),null);assert.deepEqual(send(2,true),on);assert.match(h.panel.displayHint.message,/避開膝蓋/);
  assert.deepEqual(send(1,false),on);assert.deepEqual(send(1,true),on);assert.equal(send(5,false),null,'put right');
  assert.deepEqual(send(4,true),on);h.expire(t+1600);assert.equal(h.panel.warning,null,'no new reading');t+=1600;
  assert.deepEqual(send(4,true),on);h.options.onState({phase:'off',message:'off',preview:false});assert.equal(h.panel.warning,null);
  h.options.onState({phase:'active',message:'active',preview:true});assert.deepEqual(send(4,true),on);h.pause();assert.equal(h.panel.warning,null,'paused, the words have none either');assert.equal(send(5,true),null);
 }finally{h.dispose();}
});
test('issue 1782: on the page, half of the deep fold in 晚間放鬆前彎 is right and its seconds are held',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera(),change=m=>({...m,fold:1.4});
 const h=harness(undefined,at=>see('y1-evening',{at,change}));try{
  for(let t=0;t<=3000;t+=300)h.send(t);
  assert.match(h.nodes.get('camera-feedback').textContent,/^很接近教練示範，保持呼吸與穩定。（吻合 (9\d|100)%・保持 [23]\.\d 秒）$/);
 }finally{h.dispose();}
});
test('issue 1836: 「保持」 is real seconds on a slow phone too (a reading every 2 s and more); the time nobody was seen is not held',()=>{
 for(const [took,gap] of [[120,333],[900,1700],[1400,2250]]){const h=harness();try{
  const held=()=>h.panel.diagnostics.compare.held;let t=took;for(;t<=30000;t+=gap)h.send(t,{late:took});t-=gap;
  assert.ok(Math.abs(held()-(t-took)/1000)<.2,`${took} ms: held ${held()} of ${(t-took)/1000}`);
  const was=held();h.send(t+=gap,{nobody:true,late:took});h.send(t+=gap,{late:took});assert.equal(held(),was);h.send(t+=20000,{late:took});assert.ok(held()-was<=3,`a camera that stood still 20 s: ${held()-was}`);
 }finally{h.dispose();}}
});

test('issue 1966: with the legs out of the picture nothing is judged and no 保持 is counted, though the arms are right; back in it, it goes on',()=>{
 const h=harness(),held=()=>h.panel.diagnostics.compare?.held??0;try{
  h.send(0,{half:true});for(let t=250;t<=4000;t+=250)h.send(t,{half:true});assert.ok(held()<=.5,`${held()} s`);assert.match(h.nodes.get('camera-feedback').textContent,/暫停動作判斷/);
  for(let t=4250;t<=8000;t+=250)h.send(t);assert.ok(held()>=3,`${held()} s`);
 }finally{h.dispose();}
});
test('issue 1966: a move with short holds gets its result on a slow phone too: the way in and out of a hold can be judged, half a body cannot',()=>{
 const h=harness(),name=courseFrame(8).lesson.name;let told='';try{
  for(let t=0;t<=30000&&!told;t+=900){h.setCourse(t/1000);h.send(t,{late:600});const text=h.nodes.get('camera-feedback').textContent;if(text.includes('做完'))told=text;}
  assert.ok(told.startsWith(`${name}做完`),told||'no result');
 }finally{h.dispose();}
});
test('issue 1970: the result of a move is told once, before the next one\'s hold; a move left for a show gets none when the next lesson begins',()=>{
 const h=harness(),fb=()=>h.nodes.get('camera-feedback').textContent,runs=[];try{
  for(let t=0;t<=(COURSE_DURATION-1)*1000;t+=500){h.setCourse(t/1000);h.send(t);const name=fb().match(/^(.*?)做完/)?.[1]??'';if(name!==runs.at(-1))runs.push(name);}
  const told=runs.filter(Boolean);assert.ok(told.length>=2,runs.join('|'));assert.equal(new Set(told).size,told.length,told.join('|'));
 }finally{h.dispose();}
 const k=harness();try{
  let t=0;for(;t<=8000;t+=250){k.setCourse(t/1000);k.send(t);}k.options.onPoseRest();t+=1000;
  for(let c=courseFrame(8).lesson.duration+.1;c<20;c+=.25){k.setCourse(c);k.send(t+=250);assert.doesNotMatch(k.nodes.get('camera-feedback').textContent,/做完/,`${c}`);}
 }finally{k.dispose();}
});
