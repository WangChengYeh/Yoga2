// 「暫停」「繼續」「安靜」 where no lesson is on: between two courses or levels of the Tour, and in a show (coach/talk/voice-panel.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {SPEECH_SETTLE_MS} from '../src/devices/sound-out/speaker.js';
import {harness,ask} from './helpers/voice-panel.js';

test('issue 1966: 「安靜」 in a show: the rest of it is on the screen only; the next show is told again; 「再一次」 there gets the show\'s words',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>true,showing:()=>'show',tourWait:()=>false}}),later=()=>new Promise(r=>setTimeout(r,SPEECH_SETTLE_MS+200)),said=()=>h.spoken.map(u=>u.text);
 try{
  h.element('voice-stop').click=()=>h.element('voice-stop').listeners.click();ask(h,'再一次');await later();assert.match(said().at(-1),/表演時間/);h.spoken.at(-1).onstart();h.spoken.at(-1).onend();
  ask(h,'安靜');await later();h.spoken.at(-1).onend?.();const line=h.panel.sayInTurn('第二站。',{keep:60000});assert.equal(line.state,'over');await later();assert.equal(said().includes('第二站。'),false);
  h.panel.linesOver();h.panel.sayInTurn('下一場。',{keep:60000});await later();assert.equal(said().at(-1),'下一場。');
 }finally{h.close();}
});
