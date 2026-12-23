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
