// 「暫停」「繼續」「安靜」 where no lesson is on: between two courses or levels of the Tour, and in a show (coach/talk/voice-panel.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {SPEECH_SETTLE_MS} from '../src/devices/sound-out/speaker.js';
import {harness,ask} from './helpers/voice-panel.js';

test('issue 1949: between two courses of the Tour or Yoga 「暫停」 has her wait, and 「繼續」 goes on with it, not 「這段課程已完成」',async()=>{
 const asked=[];let held=false;const h=harness(undefined,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>false,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>false,tourWait:on=>{asked.push(on);const was=held;held=on;return on||was;}}});try{
  h.state.playing=false;h.state.time=1e6;ask(h,'暫停');await new Promise(r=>setTimeout(r,0));assert.deepEqual(asked,[true]);
  ask(h,'繼續');await new Promise(r=>setTimeout(r,0));assert.deepEqual(asked,[true,false]);assert.match(h.spoken.at(-1).text,/我們繼續/);
  ask(h,'繼續');await new Promise(r=>setTimeout(r,0));assert.match(h.spoken.at(-1).text,/已完成/);
 }finally{h.close();}
});

test('issue 1954: on the page of a level done 「繼續」 goes on with the Tour that waits there; 「安靜」 is heard in a show and drops the lines still to come; a line cut by leaving the app is said again',async()=>{
 let page='result',held=true;const h=harness(undefined,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>true,showing:()=>page,tourWait:on=>{const was=held;held=on;return on||was;}}});
 const later=()=>new Promise(r=>setTimeout(r,SPEECH_SETTLE_MS+200)),said=()=>h.spoken.map(u=>u.text);
 try{
  ask(h,'繼續');await later();assert.match(said().at(-1),/我們繼續/);h.spoken.at(-1).onstart();h.spoken.at(-1).onend();
  ask(h,'繼續');await later();assert.match(said().at(-1),/這一關做完了/);h.spoken.at(-1).onstart();h.spoken.at(-1).onend();
  page='show';h.panel.sayInTurn('第一站的問題。',{keep:60000});h.panel.sayInTurn('可以選的。',{keep:60000});await later();assert.equal(said().at(-1),'第一站的問題。');h.spoken.at(-1).onstart();
  globalThis.document.hidden=true;h.events.visibilitychange();globalThis.document.hidden=false;h.events.visibilitychange();await later();assert.equal(said().filter(x=>x==='第一站的問題。').length,2,'from its start');h.spoken.at(-1).onstart();
  h.element('voice-stop').click=()=>h.element('voice-stop').listeners.click();ask(h,'安靜');await later();assert.doesNotMatch(said().at(-1),/表演時間/);for(let i=0;i<3;i++){h.spoken.at(-1).onend?.();await later();}assert.equal(said().includes('可以選的。'),false);
 }finally{globalThis.document.hidden=false;h.close();}
});
