import test from 'node:test';
import assert from 'node:assert/strict';
import { courseFrame } from '../src/coach/lesson/course.js';
import { poseScores, ScoreDisplay, digit } from '../src/coach/watch/pose-score.js';
import { humanObservation, sensorContext, sensorText } from '../src/coach/talk/coach-context.js';
import { poseSample } from './helpers/pose-samples.js';
const score=(time=8,settings={})=>poseScores(poseSample(time,settings).landmarks[0],courseFrame(time),settings.aspect||.75);

test('a whole body that copies the coach scores 9 and 9',()=>{
 for(const time of [8,26,38]){const s=score(time);assert.equal(s.inFrame,9,`t=${time}`);assert.equal(s.match,9,`t=${time}`);}
});
test('lowered arms, bent elbows or leaning the wrong way lower the match number',()=>{
 const good=score(8).match;
 assert.ok(score(8,{armOffset:-.7}).match<good);
 assert.ok(score(8,{elbowBend:1}).match<good);
 assert.ok(score(26,{leanOffset:-.56}).match<score(26).match);
});
test('half body (head and both shoulders) is 5; more of the body counts up to 9',()=>{
 const only=ids=>poseSample(8).landmarks[0].map((p,i)=>ids.includes(i)?p:{...p,visibility:.1});
 const s=poseScores(only([0,11,12]),courseFrame(8),.75);
 assert.equal(s.inFrame,5);assert.equal(s.match,9,'像教練 compares only what is seen: level shoulders like the coach');
 const tilted=poseScores(only([0,11,12]).map((p,i)=>i===11?{...p,y:p.y-.12}:p),courseFrame(8),.75);assert.ok(tilted.match<9,'a tilted shoulder line is less like the coach');
 const one=poseScores(only([0,11,12,13,15,23,24]),courseFrame(8),.75);assert.ok(one.match>=7,'one arm seen like the coach: high, the unseen arm is not counted');
 assert.equal(poseScores(only([0]),courseFrame(8)).inFrame,2);
 assert.equal(poseScores(only([0,11]),courseFrame(8)).inFrame,3);
 assert.equal(poseScores(only([11,12]),courseFrame(8)).inFrame,3);
 assert.equal(poseScores(only([0,11,12,13,14,15,16,23,24]),courseFrame(8)).inFrame,6);
 assert.equal(poseScores(only([0,11,12,23,24,25,26]),courseFrame(8)).inFrame,7);
 assert.equal(poseScores(only([0,11,12,23,24,25,26,27,28]),courseFrame(8)).inFrame,8);
 assert.equal(digit(.5),5);
 assert.deepEqual(poseScores(null,courseFrame(8)),{inFrame:0,match:0,parts:{},missing:['全身'],worst:null});
});
test('half body with both arms in view (phone held close) still gets a match number',()=>{
 const half=(time,settings)=>poseSample(time,settings).landmarks[0].map((p,i)=>[0,11,12,13,14,15,16].includes(i)?p:{...p,visibility:.1});
 for(const time of [8,26,38]){
  const s=poseScores(half(time,{}),courseFrame(time),.75);
  assert.equal(s.inFrame,5,`t=${time}`);
  assert.ok(s.match>=8,`t=${time} copying the coach: ${s.match}`);
  assert.equal(s.parts.torso,undefined);assert.equal(s.parts.feet,undefined);
 }
 assert.ok(poseScores(half(8,{armOffset:-.7}),courseFrame(8),.75).match<poseScores(half(8,{}),courseFrame(8),.75).match);
 // Tilting the phone a little turns the shoulders and the arms together: about the same number.
 const tilt=(pts,a)=>pts.map(p=>({...p,x:.5+(p.x-.5)*Math.cos(a)-(p.y-.5)*Math.sin(a)/.75,y:.5+(p.x-.5)*Math.sin(a)*.75+(p.y-.5)*Math.cos(a)}));
 assert.ok(Math.abs(poseScores(tilt(half(8,{}),.15),courseFrame(8),.75).match-poseScores(half(8,{}),courseFrame(8),.75).match)<=1);
});
test('issue 220: a jump shows at once; a one-step wobble waits two samples; moving never freezes the number',()=>{
 const d=new ScoreDisplay();
 assert.deepEqual(d.update({inFrame:9,match:5}),{inFrame:9,match:5});
 assert.equal(d.update({inFrame:9,match:2}).match,2,'a jump of 3 shows at once');
 assert.equal(d.update({inFrame:9,match:3}).match,2,'one step: wait');
 assert.equal(d.update({inFrame:9,match:3}).match,3,'one step, twice: shown');
 assert.equal(d.update({inFrame:9,match:4}).match,3);
 assert.equal(d.update({inFrame:9,match:3}).match,3,'a wobble back resets nothing shown');
 // Moving steadily up: every sample is different; the number follows within two samples.
 const e=new ScoreDisplay();e.update({inFrame:9,match:1});const seen=[3,4,5,6,7,8].map(m=>e.update({inFrame:9,match:m}).match);
 assert.ok(seen.every((v,i)=>[3,4,5,6,7,8][i]-v<=1),String(seen));
});
test('the AI gets the two numbers with what they mean',()=>{
 const data=poseSample(8);data.context={frame:courseFrame(8)};
 const obs=humanObservation(data,{code:'x',valid:true},{code:'x',valid:true},{inFrame:9,match:7});
 assert.deepEqual(obs.scores,{inFrame:9,match:7});
 const ctx=sensorContext({capturedAtMs:1,human:{...obs,fresh:true,camera:'active'}});
 assert.deepEqual(ctx.human.scores,{inFrame:9,match:7});
 assert.deepEqual(sensorContext({human:{...obs,fresh:false}}).human.scores,{inFrame:null,match:null});
 assert.match(sensorText({human:{...obs,fresh:true}}),/inFrame.*match/);
 assert.deepEqual(humanObservation(data,{},{},{inFrame:12,match:-1}).scores,{inFrame:null,match:null});
});

test('a low number says why: joints out of frame, and the part least like the coach with what to change',()=>{
 const only=ids=>poseSample(8).landmarks[0].map((p,i)=>ids.includes(i)?p:{...p,visibility:.1});
 const half=poseScores(only([0,11,12,13,14,15,16,23,24]),courseFrame(8),.75);
 assert.equal(half.inFrame,6);assert.deepEqual(half.missing,['左膝','右膝','左腳踝','右腳踝','左腳尖','右腳尖']);
 assert.deepEqual(score(8).missing,[],'all seen: nothing listed');assert.equal(score(8).worst,null,'a high match: nothing listed');
 const low=score(8,{armOffset:-1.2});assert.ok(low.match<=6,`match ${low.match}`);
 assert.equal(low.worst.advice,'雙手臂再舉高一點','both arms equally low: one advice');
 assert.equal(score(8,{elbowBend:1.6}).worst.advice,'雙手肘再伸直一點');
 const data=poseSample(8);data.context={frame:courseFrame(8)};
 const obs=humanObservation(data,{code:'x',valid:true},{code:'x',valid:true},{...half,match:3,worst:low.worst});
 assert.deepEqual(obs.scores.notInFrame,half.missing);assert.match(obs.scores.leastLikeCoach,/舉高/);
 const ctx=sensorContext({capturedAtMs:1,human:{...obs,fresh:true,camera:'active'}});
 assert.deepEqual(ctx.human.scores.notInFrame,half.missing,'kept for the AI');assert.match(ctx.human.scores.leastLikeCoach,/舉高/);
 assert.match(sensorText({human:{...obs,fresh:true}}),/notInFrame.*leastLikeCoach/);
 assert.equal(humanObservation(data,{},{},{inFrame:9,match:9,missing:[],worst:null}).scores.notInFrame,undefined);
});

// Issue 1445 (from the 骨架對齊比對 page, 「她是專業的、盡可能借用」): one part to fix first, where it is and by how many degrees.
import { focusOf } from '../src/coach/watch/pose-score.js';
import { drawPoseDebug } from '../src/coach/watch/pose-debug.js';
test('issue 1445: the part least like the coach is the focus, with its joints and its degrees; the AI hint reads the same part',()=>{
 const low=score(8,{armOffset:-.7});
 assert.ok(low.focus,'arms lowered: something to fix');
 assert.match(low.focus.part,/Arm$/);assert.ok(low.focus.joints.length>0);assert.ok(low.focus.off>10,`off ${low.focus.off}`);
 assert.ok(Number.isFinite(low.focus.want)&&Number.isFinite(low.focus.you));
 if(low.worst)assert.equal(low.worst.part,low.focus.part,'one logic: the hint and the ring are the same part');
 assert.equal(focusOf({a:{score:1,weight:1}}),null,'every part right: nothing circled');
 assert.equal(focusOf({torso:{score:.4,weight:1},leftArm:{score:.8,weight:1}},{torso:{joints:[11,12,23,24],want:0,you:20,off:20}}).name,'上身');
});
test('issue 1445: the skeleton view draws a ring round the focus and its words mirrored back',()=>{
 const calls=[];const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(...a)=>{calls.push([k,...a]);},set:(t,k,v)=>{t[k]=v;return true;}});
 const data={capturedAt:1000,landmarks:poseSample(8).landmarks};
 const focus={part:'leftArm',name:'左手臂',joints:[11,13],off:23,unit:'°'};
 const r=drawPoseDebug(ctx,{width:400,height:600},data,1100,focus);
 assert.equal(r.ring.part,'leftArm');assert.equal(r.ring.label,'左手臂 差 23°');
 assert.ok(calls.some(c=>c[0]==='scale'&&c[1]===-1),'words drawn mirrored back');
 assert.equal(drawPoseDebug(ctx,{width:400,height:600},data,1100,null).ring,null);
});
