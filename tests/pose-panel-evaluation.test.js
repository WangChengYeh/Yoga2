import test from 'node:test';
import assert from 'node:assert/strict';
import { setupPosePanel, MIN_ANALYSIS_FPS } from '../src/coach/watch/pose-panel.js';
import { courseFrame, COURSE_DURATION } from '../src/coach/lesson/course.js';
import { feedbackKey } from '../src/coach/watch/pose-rules.js';
import { poseSample, bonesOf } from './helpers/pose-samples.js';
function harness(caps={camera:60,analysis:15}){
 let time=0,courseTime=8,playing=true,options;const timers=new Map(),nodes=new Map(),saved={document:globalThis.document,window:globalThis.window};
 const context={clearRect(){}};
 const document={documentElement:{dataset:{visionRoot:"https://example.invalid/vision/",poseModelUrl:"https://example.invalid/pose.task"}},getElementById(id){if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:false,style:{},dataset:{},textContent:'',listeners:{},videoWidth:480,videoHeight:640,width:480,height:640,classList:{toggle(){}},setAttribute(){},getContext:()=>context,addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);},createElement:()=>({getContext:()=>null}),querySelector:()=>({classList:{toggle(){}}}),addEventListener(){}};
 globalThis.document=document;globalThis.window={isSecureContext:true,addEventListener(){}};
 const session={phase:'active',stream:null,fpsDiagnostics:{requested:20,negotiated:20,status:'active'},diagnostics:{},setFPS(){},start(){},stop(){}};
 const panel=setupPosePanel({coachPoints:()=>({points:bonesOf(poseSample(courseTime).landmarks[0])}) /* the coach doing the course (issue 1445) */,getCaps:()=>caps,createSession:opts=>{options=opts;return session;},getFrame:()=>courseFrame(courseTime),isPlaying:()=>playing,isPowerSaving:()=>false,now:()=>time,setTimer:(fn,delay)=>{const id=Symbol();timers.set(id,{fn,at:time+delay});return id;},clearTimer:id=>timers.delete(id)});
 options.onState({phase:'active',message:'active',preview:true});
 return {panel,nodes,timers,options,setCourse(value){courseTime=value;panel.contextChanged();},pause(){playing=false;panel.contextChanged();},send(at,{ghost=false,...settings}={}){time=at;const data=poseSample(courseTime,{...settings,capturedAt:at});if(ghost)data.landmarks.push(data.landmarks[0].map(p=>({...p})));data.context=options.getContext();options.onResult(data,time);},expire(at){time=at;for(const [id,timer] of [...timers])if(timer.at<=time){timers.delete(id);timer.fn();}},dispose(){globalThis.document=saved.document;globalThis.window=saved.window;}};
}
test('camera integration exposes stable structured evaluation, expires UI and stops stale praise',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-.7});assert.equal(h.panel.diagnostics.evaluation.status,'correction');assert.equal(h.nodes.get('camera-feedback').dataset.kind,'hint');assert.equal(h.panel.summary.valid,true);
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
  for(const t of [0,250,500])h.send(t,{armOffset:-.7});h.setCourse(58);
  const old=poseSample(8,{capturedAt:600});old.context.key=feedbackKey(courseFrame(8),true);h.options.onResult(old,600);
  assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);
  for(const t of [700,950,1200])h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched');
  h.options.onStale();assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);
  for(const t of [1300,1550,1800])h.send(t);h.options.onState({phase:'off',message:'off',preview:false});
  assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
 }finally{h.dispose();}
});

test('CPU factor scales camera/pose budgets from user settings, including initial camera request',()=>{
 const h=harness({camera:60,analysis:15,cpuFactor:.25});try{assert.equal(h.options.requestedFPS,5);assert.equal(h.options.minInterval(),1000/MIN_ANALYSIS_FPS,'but a lesson is read often enough to say something');assert.equal(h.panel.diagnostics.effective.analysis,MIN_ANALYSIS_FPS);}finally{h.dispose();}
});

test('issue 1587: a busy phone (the load control at 25 %) still says how the person does, not 「正在確認動作」 for the whole hold',()=>{
 const h=harness({camera:60,analysis:15,cpuFactor:.25});try{
  const gap=h.options.minInterval()+120+33,seen={};  // a detection of 120 ms and the wait for the next picture
  for(let t=0;t<12000;t+=gap){h.expire(t);h.send(t);const s=h.panel.diagnostics.evaluation.status;seen[s]=(seen[s]||0)+1;}
  assert.ok(seen.matched>15&&seen.stabilizing<=2,JSON.stringify(seen));
 }finally{h.dispose();}
});
test('issue 1445: the last move of a course says its result when the course ends, and once',()=>{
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
