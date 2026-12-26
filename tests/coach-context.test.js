import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {humanObservation,humanContext,coachContext,modelSensorContext,sensorContext} from '../src/coach/talk/coach-context.js';
import { localAIMessages } from '../src/coach/talk/local-ai.js';
const state={time:7,playing:true,speed:.5},frame={lesson:{id:'reach'},localTime:7};
function sample(){return humanObservation({capturedAt:100,context:{frame},brightness:100,landmarks:[Array.from({length:33},()=>({x:.4,y:.2,z:-.1,visibility:.9}))]}, {code:'reach-seen',message:'雙手高於頭部',valid:true},{code:'reach-seen',message:'雙手高於頭部',valid:true});}
function context(){return {capturedAtMs:200,human:humanContext(sample(),{now:200,phase:'active',lesson:'reach'}),coach:coachContext({points:[[0,1,0],[.5,2,0]],edges:[[0,1]]},{now:200,names:['Hips','Head'],lesson:'reach',time:7,ready:true})};}
test('camera observation includes all 33 indexed joints with confidence and missing joints as null',()=>{
 const s=sample();assert.equal(s.joints.length,33);assert.deepEqual(s.joints[15],[400,200,-100,900]);
 const data={capturedAt:100,context:{frame},landmarks:[[...Array(33)].map(()=>({x:2,y:.3,visibility:1}))]};assert.ok(humanObservation(data,{},{}).joints.every(p=>p===null));
 data.landmarks.push([]);assert.ok(humanObservation(data,{},{}).joints.every(p=>p===null));
});
test('stale, wrong lesson and closed camera cannot expose old skeleton as a fresh observation',()=>{
 for(const opts of [{now:2000,phase:'active',lesson:'reach'},{now:200,phase:'off',lesson:'reach'},{now:200,phase:'active',lesson:'side'},{now:0,phase:'active',lesson:'reach'}]){
 const result=humanContext(sample(),opts);assert.equal(result.fresh,false);assert.deepEqual(result.joints,[]);assert.equal(result.observation.valid,false);}
});
test('coach bones remain independent of overlay visibility and preserve 3D named joints and edges',()=>{
 const c=context().coach;assert.equal(c.ready,true);assert.deepEqual(c.joints,[[0,1000,0],[500,2000,0]]);assert.deepEqual(c.order,['Hips','Head']);assert.match(c.coordinates,/not human/);
 assert.deepEqual(coachContext(null,{ready:false}).joints,[]);
});
test('dialogue prompts include both skeletons, observation and playback context',()=>{
 const c=context(),messages=localAIMessages('我的動作呢',state,[],c,4096);
 assert.match(messages[1].content,/reach-seen/);assert.match(messages[1].content,/Hips/);assert.match(messages[1].content,/400,200,-100,900/);
 assert.match(messages[0].content,/stable.valid/);assert.match(messages[1].content,/速度：0.5/);
});
test('sensor allowlist bounds numeric data and strips pixels, transcript and arbitrary diagnostics',()=>{
 const c=context();c.human.rgba='private-image';c.human.joints.push(...Array(100).fill([1,2,3,4]));c.coach.secret='private';c.interaction={listening:true,transcript:'private-speech'};
 const result=sensorContext(c);assert.equal(result.human.joints.length,33);assert.doesNotMatch(JSON.stringify(result),/private|rgba|transcript|secret/);
 c.human.fresh=false;assert.deepEqual(sensorContext(c).human.joints,[]);
});
test('4K keeps three exchanges cut to 96 characters while 16K carries six; both keep full sensor snapshot',()=>{
 const history=Array.from({length:12},(_,i)=>({role:i%2?'assistant':'user',content:'x'.repeat(512)}));
 const small=localAIMessages('問題',state,history,context(),4096),large=localAIMessages('問題',state,history,context(),16384);
 assert.equal(small.length,8);assert.equal(large.length,14);assert.equal(small[1].content.length,96);assert.equal(large[1].content.length,512);assert.equal(small.at(-1).content,large.at(-1).content);
});
test('1K uses bounded camera and skeleton summaries while preserving unknowns and source snapshots',()=>{
 const c=context(),full=JSON.stringify(c),messages=localAIMessages('a'.repeat(300),state,Array.from({length:12},()=>({role:'user',content:'x'.repeat(500)})),c,1024);
 assert.equal(messages.length,4);assert.equal(messages[1].content.length,24);assert.equal(messages.at(-1).content.split('他現在說：「')[1].split('」')[0].length,80);assert.match(messages.at(-1).content,/skeleton-summary/);assert.match(messages.at(-1).content,/reach-seen/);assert.doesNotMatch(messages.at(-1).content,/Hips|400,200,-100,900/);assert.equal(JSON.stringify(c),full);
 c.human.fresh=false;c.human.observation={code:'unavailable-or-stale',valid:false};assert.match(localAIMessages('怎麼樣',state,[],c,1024).at(-1).content,/"handsAboveHead":\[null,null\]/);
});
test('chat memory: 2K keeps the last round, 4K the last three, 16K six', () => {
  const history = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `第${i}句` }));
  const past = size => localAIMessages('嗨', state, history, null, size).filter(m => m.role !== 'system').length - 1;
  assert.equal(past(2048), 2); assert.equal(past(4096), 6); assert.equal(past(16384), 12);
});

test('issue 2593: what the person said stands last and by itself, to be answered first; hearing and seeing are told as facts, only when asked; her own greeting is not their words', () => {
 const state={time:12,playing:true,speed:1},last=(text,c=null,size=4096,ours)=>localAIMessages(text,state,[],c,size,ours).at(-1).content,seen=context();seen.human.fresh=true;
 for(const size of [1024,4096,16384]){const m=localAIMessages('台灣最高的山是哪一座',state,[],null,size),t=m.at(-1).content;
  assert.match(t,/他現在說：「台灣最高的山是哪一座」\n直接回答這一句/);assert.ok(t.indexOf('他現在說')>t.indexOf('課程'),'after the lesson, not before');assert.doesNotMatch(m[0].content+t,/聽得到/,'said each time, every answer began with it');}
 assert.match(last('你聽得到我說話嗎'),/事實：你聽得到他。/);assert.match(last('你看得到我嗎'),/事實：相機現在看不到他/);assert.match(last('看得到我嗎',seen),/事實：相機現在看得到他。/);
 assert.doesNotMatch(last('請主動打招呼',null,4096,true),/他現在說|直接回答/);
});

test('issue 2593: 「這個動作練到哪裡」: what the lesson says it trains is told as a fact; to another question it is not', async () => {
 const {ALL_LESSONS,courseFrame,useCourse}=await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync('package.json','utf8')).version}`) /* the one the messages read */,asked=text=>localAIMessages(text,{time:3,playing:true,speed:1},[],null,4096).at(-1).content,ids=Object.keys(ALL_LESSONS);
 try{useCourse({id:'t',name:'t',lessons:[ids.find(id=>ALL_LESSONS[id].muscle)]});const {muscle,name}=courseFrame(3).lesson;assert.ok(muscle);
  for(const q of ['這個動作練到哪裡','這是練什麼的','哪裡要用力'])assert.ok(asked(q).includes(`事實：${name}主要練${muscle}。`),q);
  for(const q of ['台灣最高的山是哪一座','這個動作要練多久'])assert.doesNotMatch(asked(q),/主要練/,q);
 }finally{useCourse(null);}
});

// Counted on the web page: a question with the camera on was 2063 tokens of 2048, and the AI ended with INFERENCE_ERROR.
test('issue 2150: a 2048 window gets the camera as a summary, so a question and its answer fit; from 4096 up the joints themselves', () => {
 const now={...context(),coach:coachContext({points:Array.from({length:33},(_,i)=>[.123+i/50,1.234,-.056]),edges:[[0,1]]},{now:200,names:Array.from({length:33},(_,i)=>`joint${i}`),lesson:'reach',time:7,ready:true})};
 const size=w=>localAIMessages('我今天有點累，想聊聊天',{time:7,playing:true,speed:1},[],now,w).reduce((n,m)=>n+m.content.length,0);
 assert.equal(modelSensorContext(now,2048).representation,'skeleton-summary');assert.notEqual(modelSensorContext(now,4096).representation,'skeleton-summary');assert.ok(size(2048)<1900,`${size(2048)}`);assert.ok(size(4096)>size(2048)+500);
});
