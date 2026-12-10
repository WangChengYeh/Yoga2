import test from 'node:test';
import assert from 'node:assert/strict';
import { courseFrame } from '../src/course.js';
import { poseScores, ScoreDisplay, digit } from '../src/pose-score.js';
import { humanObservation, sensorContext, sensorText } from '../src/coach-context.js';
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
 assert.equal(s.inFrame,5);assert.equal(s.match,null);
 assert.equal(poseScores(only([0]),courseFrame(8)).inFrame,2);
 assert.equal(poseScores(only([0,11]),courseFrame(8)).inFrame,3);
 assert.equal(poseScores(only([11,12]),courseFrame(8)).inFrame,3);
 assert.equal(poseScores(only([0,11,12,13,14,15,16,23,24]),courseFrame(8)).inFrame,6);
 assert.equal(poseScores(only([0,11,12,23,24,25,26]),courseFrame(8)).inFrame,7);
 assert.equal(poseScores(only([0,11,12,23,24,25,26,27,28]),courseFrame(8)).inFrame,8);
 assert.equal(digit(.5),5);
 assert.deepEqual(poseScores(null,courseFrame(8)),{inFrame:0,match:null,parts:{},missing:['全身'],worst:null});
});
test('the shown numbers change only after holding for three samples',()=>{
 const d=new ScoreDisplay(3);
 assert.deepEqual(d.update({inFrame:9,match:5}),{inFrame:9,match:5});
 assert.equal(d.update({inFrame:9,match:2}).match,5);
 assert.equal(d.update({inFrame:9,match:2}).match,5);
 assert.equal(d.update({inFrame:9,match:2}).match,2);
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
