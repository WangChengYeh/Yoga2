import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupPlayMode } from '../src/coach/roam/play-mode.js';
import { createPlayCoach } from '../src/coach/roam/play-motion.js';
import { levelOrder, chapterMap, doorFront, TOWN } from '../src/coach/roam/level-layout.js';
import { LEVELS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { checkTool, parseMovement } from '../src/coach/talk/coach-tools.js';

// Issue 227: a cheer dance asked by voice waits until her answer ends; every step is on the timeline.
function world(more={}){
 let now=0;globalThis.performance={now:()=>now};
 const document={getElementById:()=>null,addEventListener(){},removeEventListener(){},documentElement:{dataset:{}}};
 const controls={target:new THREE.Vector3(),update(){},addEventListener(){},minDistance:1,maxDistance:10,minPolarAngle:0,maxPolarAngle:Math.PI};
 const camera=new THREE.PerspectiveCamera();camera.position.set(0,1.4,4);
 const play=setupPlayMode({document,scene:new THREE.Scene(),coachStage:new THREE.Group(),camera,controls,...more});
 play.setMode(true);
 const tick=(s)=>{for(let i=0;i<s*20;i++){now+=50;play.update(.05);}};
 return {play,tick};
}
test('voice: she answers first, then dances; the timeline says what happened in order',()=>{
 const {play,tick}=world();
 const reply=play.run([checkTool('dance',{style:'homerun',seconds:10})],{afterSpeech:true,said:'全壘打'});
 assert.equal(reply,'好，全壘打舞！');
 play.speech(true);tick(1);
 assert.equal(play.state.doing,null,'no dancing while she talks');assert.equal(play.state.waiting,true);
 play.speech(false);tick(.2);
 assert.equal(play.state.doing,'dance');
 tick(11);
 const events=play.timeline.map(e=>e.event).filter(e=>!e.startsWith('camera-'));
 assert.deepEqual(events.filter(e=>e!=='music-stop'),['command','wait-speech','speech-start','speech-end','go','dance-start','homerun-turn','dance-end']);
 const go=play.timeline.find(e=>e.event==='go');assert.equal(go.reason,'speech-ended');
 const start=play.timeline.find(e=>e.event==='dance-start');assert.equal(start.speaking,false);assert.equal(start.shot,'dance');
});
test('no speech (voice off): she goes after 1.5 s; the tool API and buttons do not wait',()=>{
 const {play,tick}=world();
 play.run([checkTool('dance',{style:'hit',seconds:3})],{afterSpeech:true});
 tick(1);assert.equal(play.state.doing,null);tick(1);assert.equal(play.state.doing,'dance');
 assert.equal(play.timeline.find(e=>e.event==='go').reason,'no-speech');
 const b=world();b.play.run([checkTool('dance',{style:'hit',seconds:3})]);b.tick(.1);assert.equal(b.play.state.doing,'dance');
});
test('a new dance stops the one she is dancing (music too) before she answers; slow frames do not slow the dance',()=>{
 const {play,tick}=world();
 play.run([checkTool('dance',{style:'homerun',seconds:10})]);tick(1);
 play.run([checkTool('dance',{style:'hit',seconds:4})],{afterSpeech:true});
 assert.equal(play.state.doing,null,'the home-run dance stopped at once');
 tick(2);assert.equal(play.state.dance?.style,'hit');
 // Frames 1 s apart (update dt capped at 0.25 s by the app): the dance still ends on time.
 globalThis.performance.now=(n=>()=>n)(globalThis.performance.now());
 const s=play.timeline.find(e=>e.event==='dance-start'&&e.style==='hit').at;let t=s*1000+600;
 globalThis.performance.now=()=>t;for(let i=0;i<5;i++){t+=1000;play.update(.25);}
 assert.equal(play.state.doing,null,'4 s dance done after 5 s of slow frames');
});
test('issue 2074: with the menu open the whole dance waits, and goes on from its own place: no jump ahead of the music',()=>{
 const {play}=world();let t=0;globalThis.performance.now=()=>t;const go=(s,dt=.05)=>{for(let i=0;i<Math.round(s*20);i++){t+=50;play.update(dt);}};
 play.run([checkTool('dance',{style:'homerun',seconds:10})]);go(2);const was=play.state.dance.t;assert.ok(was>1);
 go(4,0);assert.equal(play.state.dance.t,was,'the menu is open');go(1);assert.ok(Math.abs(play.state.dance.t-was-1)<.2,`${was} → ${play.state.dance.t}`);
});
test('issue 2150: what she tells one to say as she comes out of the hall keeps her on the map: no 「往前走」 of hers ends in the door across the street',()=>{
 const {play}=world();play.setMode(false);const told=[...play.setMode(true).matchAll(/「([^」]+)」/g)].map(m=>m[1]);assert.ok(told.length>4,told.join());
 const order=levelOrder(LEVELS,CHAPTERS),map=chapterMap(order,order[0].chapter,{},{all:true}),hall=map.gates.find(g=>g.id===order.find(l=>l.kind==='hall').id),at=doorFront(hall.spot);
 let walks=0;for(const say of told){const steps=parseMovement(say);if(!steps)continue;walks++;
  const coach=createPlayCoach();coach.place(at.x,at.z,hall.spot.heading);coach.run(steps);
  for(let t=0;t<12;t+=.05){coach.update(.05);const s=coach.state,into=map.gates.find(g=>Math.hypot(g.spot.x-s.x,g.spot.z-s.z)<TOWN.reach);assert.equal(into?.name,undefined,`「${say}」 at the hall's door ends in ${into?.name}`);}
 }
 assert.ok(walks>=4);
});
test('issue 2150: a cat or her own pet tapped while she dances has her stop for it: danced on, the picture out of her eyes went round with her head',()=>{
 for(const key of ['petPlace','kittens']){
  const {play,tick}=world();play.setPet({kind:'dog',look:'brown'});tick(.5);
  assert.equal(play.api[key].busy,false);
  play.run([checkTool('dance',{style:'spin',seconds:10})]);tick(1);assert.equal(play.state.doing,'dance');
  const place=play.api[key];assert.equal(place.busy,true);place.hold();tick(.2);assert.equal(play.state.doing,null);assert.equal(play.api[key].busy,false);
 }
});

test('issue 2150: 「聲音：開」 in the middle of a dance: its music comes in at the place where she is',()=>{
 const starts=[];const cheer={muted:true,playing:null,state:'running',start(style,seconds,{from=0}={}){if(this.muted)return false;starts.push([style,+from.toFixed(1)]);this.playing=style;return true;},stop(){this.playing=null;}};
 const {play,tick}=world({cheer});play.run([checkTool('dance',{style:'hit',seconds:10})]);tick(4);assert.equal(play.state.doing,'dance');assert.deepEqual(starts,[]);
 cheer.muted=false;tick(2);assert.equal(starts.length,1,'once');assert.ok(starts[0][1]>3&&starts[0][1]<4.5,`${starts[0][1]}`);tick(8);assert.equal(cheer.playing,null);
});
test('issue 2655: 「往前走兩公尺，然後跳舞」: the walk from the street\'s view, the dance from its own shot; and every step between commas is done',()=>{
 const {play,tick}=world(),names=t=>parseMovement(t)?.map(s=>s.name).join(' ');
 play.run(parseMovement('往前走兩公尺，然後跳舞'));assert.equal(play.state.shot,'street');let i=0;while(play.state.doing!=='dance'&&i++<200)tick(.1);tick(.1);assert.equal(play.state.doing,'dance');assert.equal(play.state.shot,'dance');
 assert.equal(names('走兩公尺，跳三下，跳舞'),'walk jump dance');assert.equal(names('向左轉九十度，往前走兩公尺，然後跳舞'),'turn walk dance');assert.equal(names('今天好累，不想跳舞'),undefined);assert.equal(names('跳舞，好不好'),names('跳舞好不好'));
});
