import test from 'node:test';
import assert from 'node:assert/strict';
import { setupCameraGestures, GESTURE_ZOOM } from '../src/devices/touch/lesson-gestures.js';
function element(){const l={};return {l,addEventListener:(t,f)=>l[t]=f,removeEventListener:t=>delete l[t]};}
test('two fingers apart come closer, together go farther, within limits (issue 241)',()=>{
 const el=element(),g=setupCameraGestures(el,{now:()=>0});
 el.l.pointerdown({pointerId:1,pointerType:'touch',clientX:100,clientY:300});el.l.pointerdown({pointerId:2,pointerType:'touch',clientX:200,clientY:300});
 el.l.pointermove({pointerId:2,clientX:300,clientY:300});assert.equal(g.zoom,.5,'fingers twice as far apart: twice as close');
 el.l.pointermove({pointerId:2,clientX:900,clientY:300});assert.equal(g.zoom,.5,'no closer than twice as close (it was never closer than her whole body, issue 341, until 2026-12-14)');
 el.l.pointermove({pointerId:2,clientX:150,clientY:300});assert.ok(g.zoom>1,'together: farther');
 for(let i=0;i<20;i++){el.l.pointermove({pointerId:2,clientX:1000,clientY:300});el.l.pointermove({pointerId:2,clientX:120,clientY:300});}
 assert.ok(g.zoom<=GESTURE_ZOOM.max&&g.zoom>=GESTURE_ZOOM.min);
 el.l.pointerup({pointerId:2});const before=g.zoom;el.l.pointermove({pointerId:1,clientX:0,clientY:0});assert.equal(g.zoom,before);
 g.dispose();assert.deepEqual(Object.keys(el.l),[]);
});
test('wheel zooms; double tap resets; nothing happens when the page says no (shows, auto-framing off)',()=>{
 let on=true,resets=0,t=0;const el=element(),g=setupCameraGestures(el,{enabled:()=>on,onReset:()=>resets++,now:()=>t});
 el.l.wheel({deltaY:-200,preventDefault(){}});assert.ok(g.zoom<1&&g.zoom>=.5,'the wheel comes closer than her whole body, to twice as close at most');
 for(let i=0;i<9;i++)el.l.wheel({deltaY:-200,preventDefault(){}});assert.equal(g.zoom,.5);
 for(let i=0;i<9;i++)el.l.wheel({deltaY:200,preventDefault(){}});assert.ok(g.zoom>1);
 el.l.pointerdown({pointerId:1,pointerType:'touch',clientX:5,clientY:5});el.l.pointerup({pointerId:1});t=200;el.l.pointerdown({pointerId:1,pointerType:'touch',clientX:5,clientY:5});el.l.pointerup({pointerId:1});
 assert.equal(resets,1);assert.equal(g.zoom,1);
 on=false;el.l.wheel({deltaY:-200,preventDefault(){}});assert.equal(g.zoom,1);
});
test('issue 305: a pinch or wheel says the person is taking the camera, with the zoom before the change',()=>{
 const el=element(),seen=[],g=setupCameraGestures(el,{now:()=>0,onGesture:z=>seen.push(z)});
 el.l.wheel({deltaY:100,preventDefault(){}});assert.deepEqual(seen,[1]);
 el.l.pointerdown({pointerId:1,pointerType:'touch',clientX:100,clientY:300});el.l.pointerdown({pointerId:2,pointerType:'touch',clientX:200,clientY:300});
 el.l.pointermove({pointerId:2,clientX:300,clientY:300});assert.equal(seen.length,2);assert.equal(seen[1],seen[0]*Math.exp(.15));
});
