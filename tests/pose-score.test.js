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
test('only the upper body in view: low in-frame number, no match without both upper arms',()=>{
 const points=poseSample(8).landmarks[0].map((p,i)=>[0,11,12].includes(i)?p:{...p,visibility:.1});
 const s=poseScores(points,courseFrame(8),.75);
 assert.equal(s.inFrame,digit(3/15));assert.equal(s.match,null);
 assert.deepEqual(poseScores(null,courseFrame(8)),{inFrame:0,match:null,parts:{}});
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
