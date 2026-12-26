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
test('issue 1985: 「音樂太吵了」 and 「關掉音樂」 in a show say where the button is; 「慢一點」 still gets the show\'s words',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>true,showing:()=>'show',tourWait:()=>false}});
 try{for(const [t,says] of [['音樂太吵了',/請按上面的「聲音」/],['關掉音樂',/請按上面的「聲音」/],['慢一點',/表演時間/]]){ask(h,t);assert.match(h.element('voice-reply').textContent,says,t);}}finally{h.close();}
});
test('issue 2009: 「現在做什麼」 and 「還有多久」 where no lesson is on: that there is none, not a movement nobody does',async()=>{
 for(const [showing,says] of [[null,/沒有在上課/],['choose',/沒有在上課/],['show',/表演時間/]]){
  const h=harness(undefined,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>Boolean(showing),showing:()=>showing,tourWait:()=>false}});
  try{for(const t of ['現在做什麼','還有多久']){ask(h,t);assert.match(h.element('voice-reply').textContent,says,`${showing} ${t}`);}}finally{h.close();}
 }
});
test('issue 2011: words nobody understands, and 「你會什麼」: she tells what can be said where she is, and that is understood there',async()=>{
 for(const [showing,inLevel,says] of [[null,false,/「去健身房」.*「回瑜伽館」/],['choose',true,/畫面上的選項.*「回地圖」/],['show',true,/「跳過」/],['result',true,/「下一關」/],[null,true,/開始/]]){
  const h=harness(undefined,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:()=>'好。',speech(){},level:()=>null,levels:()=>[],inLevel:()=>inLevel,showing:()=>showing,tourWait:()=>false}}),reply=()=>h.element('voice-reply').textContent;
  try{for(const t of ['這裡有什麼好玩的','你會什麼']){ask(h,t);assert.match(reply(),says,`${showing} ${t}`);if(showing!=null||!inLevel)assert.doesNotMatch(reply(),/開始/);}
   if(!inLevel)for(const t of ['轉身','跳舞']){ask(h,t);assert.equal(reply(),'好。',t);}}finally{h.close();}
 }
});
const townOf=(showing=null,inLevel=false,more={})=>({play:{setMode:()=>'',active:()=>true,run:()=>'好。',speech(){},level:()=>null,levels:()=>[],inLevel:()=>inLevel,showing:()=>showing,tourWait:()=>false,...more}});
test('issue 2150: 「回報問題，太快了」 and 「回報問題，她的手怪怪的」 in one breath are a report in a show, a room and the town too',()=>{
 for(const [showing,inLevel] of [['show',true],['choose',true],[null,false]])for(const t of ['回報問題，太快了','回報問題，她的手怪怪的']){
  const h=harness(undefined,undefined,undefined,undefined,townOf(showing,inLevel));try{ask(h,t);assert.match(h.element('voice-reply').textContent,/公開.*「對」/,`${showing} ${t}`);ask(h,'不要');}finally{h.close();}
 }
});
test('issue 2012: 「好了」 and 「休息夠了」 go on with a lesson; where none is on they are talk: the AI answers, or she tells what can be said',async()=>{
 for(const t of ['好了','可以了','我好了','休息夠了','我休息好了']){
  let h=harness(undefined,undefined,undefined,undefined,townOf());try{ask(h,t);assert.match(h.element('voice-reply').textContent,/我在這裡.*「去健身房」/,t);assert.equal(h.state.playing,false,t);}finally{h.close();}
  h=harness(undefined,undefined,undefined,undefined,townOf(null,true));try{ask(h,t);assert.match(h.element('voice-reply').textContent,/繼續帶練/,`a level's lesson: ${t}`);}finally{h.close();}
  h=harness();try{ask(h,t);assert.match(h.element('voice-reply').textContent,/繼續帶練/,`the hall: ${t}`);}finally{h.close();}
 }
 const asked=[],ai=()=>({ready:true,phase:'ready',enable(){},disable(){},cancelReply(){},cancelGuidance(){},tools:async()=>[],ask:async t=>{asked.push(t);return '太好了！';}}),h=harness(ai,undefined,undefined,undefined,townOf());
 try{ask(h,'好了');await new Promise(r=>setTimeout(r,20));assert.deepEqual(asked,['好了']);}finally{h.close();}
});
test('issue 2012: a greeting and a rest where no lesson is on teach no 「開始」 or 「繼續」; a speed there changes nothing',()=>{
 for(const [showing,inLevel] of [[null,false],['choose',true],['result',true]]){
  const h=harness(undefined,undefined,undefined,undefined,townOf(showing,inLevel)),reply=()=>h.element('voice-reply').textContent;
  try{for(const t of ['你好','我累了','休息一下']){ask(h,t);assert.doesNotMatch(reply(),/開始|叫我繼續/,`${showing} ${t}`);assert.match(reply(),/「.+」/);}
   if(showing!=='result'){ask(h,'快一點');assert.match(reply(),/沒有在上課/);}assert.equal(h.state.speed,1);}finally{h.close();}
 }
 const h=harness(undefined,undefined,undefined,undefined,townOf(null,false,{tourWait:()=>true}));try{ask(h,'休息一下');assert.match(h.element('voice-reply').textContent,/再叫我繼續/,'the Tour waits for it');}finally{h.close();}
});
test('issue 2012: 「怎麼呼吸」 and 「這動作怎麼做」 where no lesson is on: that there is none, not a movement nobody does; a movement by its name is told',()=>{
 const h=harness(undefined,undefined,undefined,undefined,townOf()),reply=()=>h.element('voice-reply').textContent;
 try{for(const t of ['怎麼呼吸','這動作怎麼做','還剩幾個動作']){ask(h,t);assert.match(reply(),/沒有在上課/,t);}ask(h,'仙人掌手臂要注意什麼');assert.match(reply(),/^仙人掌手臂。/);}finally{h.close();}
});
test('issue 2128: listening with a camera that cannot be had: the voice card says that nothing is heard, and says 「正在聽」 again with the camera back', () => {
 const h=harness(null);try{h.panel.enableListening();assert.match(h.element('voice-status').textContent,/正在聽/);h.panel.cameraGone(true);assert.match(h.element('voice-status').textContent,/相機沒開，聽不到/);h.panel.cameraGone(false);assert.match(h.element('voice-status').textContent,/正在聽/);}finally{h.close();}
});
test('issue 2150: 「暫停」 at a level\'s door, where nothing waits yet: she promises no waiting; in the level\'s lesson she does',()=>{
 const h=harness(undefined,undefined,undefined,undefined,townOf(null,true)),reply=()=>h.element('voice-reply').textContent;
 try{ask(h,'暫停');assert.match(reply(),/正要進門/);assert.doesNotMatch(reply(),/叫我繼續/);}finally{h.close();}
});
test('issue 2150: 「靜音」 and 「安靜」 are taken back by 「可以說話了」 or 帶練語音 on, in the same show; 「我這樣做對嗎」 where no lesson is on says so',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,townOf('show',true)),later=()=>new Promise(r=>setTimeout(r,SPEECH_SETTLE_MS+200)),reply=()=>h.element('voice-reply').textContent;
 try{
  h.element('voice-stop').click=()=>h.element('voice-stop').listeners.click();h.element('guidance-toggle').dispatchEvent=()=>h.element('guidance-toggle').listeners.change();
  for(const [off,on] of [['靜音','取消靜音'],['安靜','可以說話了']]){
   ask(h,off);assert.match(reply(),/先安靜/,off);await later();h.spoken.at(-1).onend?.();assert.equal(h.panel.sayInTurn('第二站。',{keep:60000}).state,'over',off);
   ask(h,on);assert.match(reply(),/開啟帶練語音/,on);await later();h.spoken.at(-1).onend?.();assert.notEqual(h.panel.sayInTurn('第三站。',{keep:60000}).state,'over',on);h.panel.linesOver();
  }
  ask(h,'我這樣做對嗎');assert.match(reply(),/上課的時候我才看.*「跳過」/);
 }finally{h.close();}
});
test('issue 2381: pain or dizziness said in a show stops the show, and she says what to do; other words get the show\'s',()=>{
 const asked=[],h=harness(undefined,undefined,undefined,undefined,townOf('show',true,{level:l=>{asked.push(l.name);return l.name==='show_pause'?'好，先停在這裡，想看再說「繼續」。':null;}})),reply=()=>h.element('voice-reply').textContent,stops=()=>asked.splice(0).filter(n=>n==='show_pause').length;
 try{
  for(const t of ['我頭暈','膝蓋好痛','喘不過來']){ask(h,t);assert.equal(stops(),1,t);assert.match(reply(),/看醫生/,t);}
  ask(h,'我不行了');assert.equal(stops(),1);assert.match(reply(),/不舒服嗎/);
  ask(h,'停停停');assert.equal(stops(),1,'the shout too');
  ask(h,'慢一點');assert.equal(stops(),0);assert.match(reply(),/表演時間/);
 }finally{h.close();}
});
test('issue 2150: a word said twice or shouted is the one word it is: 「停停停」 halts her in the town as 「停」 does, 「繼續繼續」 goes on, 「慢一點慢一點」 is slower',()=>{
 const ran=[],h=harness(undefined,undefined,undefined,undefined,townOf(null,false,{run:steps=>{ran.push(steps[0].name);return '好，停下來。';}}));
 try{for(const t of ['停','停停停','停停','停下來停下來']){ask(h,t);assert.equal(ran.pop(),'stop',t);assert.match(h.element('voice-reply').textContent,/停下來/,t);}ask(h,'我頭暈');assert.equal(ran.length,0);assert.match(h.element('voice-reply').textContent,/看醫生/);}finally{h.close();}
 const l=harness();try{ask(l,'慢一點慢一點');assert.equal(l.state.speed,.5);ask(l,'暫停暫停');assert.equal(l.state.playing,false);for(const t of ['繼續繼續','好了好了']){ask(l,t);assert.match(l.element('voice-reply').textContent,/繼續帶練/,t);}ask(l,'好痛好痛');assert.match(l.element('voice-reply').textContent,/看醫生/);}finally{l.close();}
});
