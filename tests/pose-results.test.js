// What is said of a move once it is done (coach/watch/pose-panel.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { courseFrame, COURSE_DURATION } from '../src/coach/lesson/course.js';
import { harness } from './helpers/pose-panel.js';
test('issue 1978: the result of a move is told once, before the next one\'s hold; a move left for a show gets none when the next lesson begins',()=>{
 const h=harness(),fb=()=>h.nodes.get('camera-feedback').textContent,runs=[];try{
  for(let t=0;t<=(COURSE_DURATION-1)*1000;t+=500){h.setCourse(t/1000);h.send(t);const name=fb().match(/^(.*?)做完/)?.[1]??'';if(name!==runs.at(-1))runs.push(name);}
  const told=runs.filter(Boolean);assert.ok(told.length>=2,runs.join('|'));assert.equal(new Set(told).size,told.length,told.join('|'));
 }finally{h.dispose();}
 const k=harness();try{
  let t=0;for(;t<=8000;t+=250){k.setCourse(t/1000);k.send(t);}k.options.onPoseRest();t+=1000;
  for(let c=courseFrame(8).lesson.duration+.1;c<20;c+=.25){k.setCourse(c);k.send(t+=250);assert.doesNotMatch(k.nodes.get('camera-feedback').textContent,/做完/,`${c}`);}
 }finally{k.dispose();}
});
test('issue 1978: the course done, they walk up to the phone: the last result stays, and no word on stepping back; nothing judged, the course\'s own words',()=>{
 const h=harness(),fb=()=>h.nodes.get('camera-feedback').textContent;try{
  let t=0;for(let c=COURSE_DURATION-20;c<COURSE_DURATION;c+=.25){h.setCourse(c);h.send(t+=250);}h.setCourse(COURSE_DURATION);h.send(t+=250);assert.match(fb(),/做完/);
  for(let i=0;i<120;i++){h.expire(t+=250);h.send(t,{half:true});assert.match(fb(),/做完/,`${i}`);}assert.match(h.panel.displayHint.message,/做完/);h.expire(t+60000);assert.match(fb(),/做完/);
 }finally{h.dispose();}
 const k=harness();try{k.setCourse(COURSE_DURATION);k.send(250,{half:true});assert.match(k.nodes.get('camera-feedback').textContent,/今天的練習完成了/);assert.equal(k.panel.displayHint,null);}finally{k.dispose();}
});
test('issue 2012: 「保持」, the average and the best are of the holds alone, not of getting ready and coming back; the same on a slow phone and at half speed',()=>{
 const {lesson}=courseFrame(8),still=lesson.holds.reduce((sum,[from,to])=>sum+to-from,0);assert.ok(still<lesson.duration/2,'most of this move is the way in and out');
 const walk=(gap,speed,settings=()=>({}))=>{const h=harness();try{
  let t=0;const step=gap/1000*speed;for(let c=.1;c<lesson.duration+step;c+=step){h.setCourse(c);h.send(t+=gap,{late:gap>1000?900:0,...settings(c)});}
  const text=h.nodes.get('camera-feedback').textContent;const said=text.match(/平均 (\d+)%，最高 (\d+)%，保持 ([\d.]+) 秒/);assert.ok(said,text);return said.slice(1).map(Number);
 }finally{h.dispose();}};
 for(const [gap,speed] of [[100,1],[333,1],[1400,1],[333,.5],[900,.5]]){const [, ,held]=walk(gap,speed);assert.ok(Math.abs(held-still/speed)<=.15,`every ${gap} ms at ${speed}: ${held} s of ${still/speed}`);}
 const inHold=c=>lesson.holds.some(([from,to])=>c>=from-1.5&&c<to);
 const [average,best,held]=walk(333,1,c=>inHold(c)?{armOffset:-2.4}:{});assert.equal(held,0,'right on the way only');assert.ok(average<85&&best<85,`${average} ${best}`);
});
test('issue 2012: the shortest move has its result on the slowest camera too; one only passed by has none',()=>{
 const {lesson}=courseFrame(8),walk=(gap,from,to)=>{const h=harness();try{let t=0;for(let c=from;c<to;c+=gap/1000){h.setCourse(c);h.send(t+=gap,{late:Math.min(1400,gap/2)});}h.setCourse(lesson.duration+.2);h.send(t+=gap,{late:100});return h.nodes.get('camera-feedback').textContent;}finally{h.dispose();}};
 for(const gap of [333,1600,1800,2400])assert.match(walk(gap,.1,lesson.duration),/做完：/,`every ${gap} ms`);assert.doesNotMatch(walk(333,7.5,8.6),/做完：/);
});
test('issue 2137: the move just done has the big line for 4 s, then it is the next step\'s own words; under the menu the result stays',()=>{
 const h=harness();try{
  let t=0,c=6;const end=courseFrame(8).lesson.duration;for(;c<end+.5;c+=.25){h.setCourse(c);h.send(t+=250);}
  assert.equal(h.panel.displayHint?.code,'compare-done');for(;c<end+5;c+=.25){h.setCourse(c);h.send(t+=250);}
  assert.equal(h.panel.displayHint,null);assert.match(h.nodes.get('camera-feedback').textContent,/做完/);
 }finally{h.dispose();}
});
