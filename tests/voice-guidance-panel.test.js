import {SPEECH_SETTLE_MS} from '../src/devices/sound-out/speaker.js';
import {reducePlayback} from '../src/coach/lesson/course.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {setupVoicePanel,AI_TOO_SLOW} from '../src/coach/talk/voice-panel.js';
import {harness,ask} from './helpers/voice-panel.js';
// A line that cuts one being said is asked for SPEECH_SETTLE_MS later (#1482).
const settled=()=>new Promise(r=>setTimeout(r,SPEECH_SETTLE_MS+20));
test('playback wiring speaks movement names without microphone, pauses immediately and resumes current cue',()=>{
 const h=harness();try{
  assert.equal(h.spoken.length,0);h.state.playing=true;h.panel.playbackChanged({type:'toggle'});assert.match(h.spoken.at(-1).text,/站姿上舉伸展/);assert.equal(h.microphones,0);
  h.spoken.at(-1).onend();h.state.time=7;h.panel.playbackChanged({type:'tick'});assert.match(h.spoken.at(-1).text,/肩膀/);h.state.playing=false;h.panel.playbackChanged({type:'pause'});assert.equal(h.panel.diagnostics.kind,null);
  h.state.playing=true;h.panel.playbackChanged({type:'play'});assert.match(h.spoken.at(-1).text,/自然呼吸/);
 }finally{h.close();}
});
test('question freezes the course and resumes from the same time only after the spoken answer ends',()=>{
 const h=harness();try{
  h.state.time=7;h.dispatch({type:'play'});const time=h.state.time;
  h.element('voice-input').value='關鍵要領';h.element('voice-form').listeners.submit({preventDefault(){}});
  assert.equal(h.state.playing,false);assert.match(h.spoken.at(-1).text,/不必勉強/);const reply=h.spoken.at(-1),count=h.spoken.length;
  h.dispatch({type:'tick',delta:12});assert.equal(h.state.time,time);assert.equal(h.spoken.length,count);
  reply.onend();assert.equal(h.state.playing,true);assert.equal(h.state.time,time);assert.match(h.spoken.at(-1).text,/肩膀放鬆/);
  h.dispatch({type:'tick',delta:1});assert.equal(h.state.time,8);
 }finally{h.close();}
});
test('one line that failed does not silence the cues after it',()=>{
 const h=harness();try{
  h.state.playing=true;h.panel.playbackChanged({type:'play'});h.spoken.at(-1).onerror({error:'synthesis-failed'});const n=h.spoken.length;h.state.time=6;h.panel.playbackChanged({type:'tick'});assert.equal(h.spoken.length,n+1);
 }finally{h.close();}
});
test('mute, background and a browser that wants a tap stop guidance and never start microphone',()=>{
 const h=harness();try{
  h.state.playing=true;h.panel.playbackChanged({type:'play'});h.element('guidance-toggle').checked=false;h.element('guidance-toggle').listeners.change();h.state.time=6;h.panel.playbackChanged({type:'tick'});assert.equal(h.spoken.length,1);
  h.element('guidance-toggle').checked=true;h.element('guidance-toggle').listeners.change();h.spoken.at(-1).onerror({error:'not-allowed'});assert.equal(h.element('guidance-toggle').checked,true);assert.equal(h.panel.mediaStatus.outputBlocked,true);h.state.time=10;h.panel.playbackChanged({type:'tick'});assert.equal(h.spoken.length,2);
  h.element('guidance-toggle').checked=true;h.element('guidance-toggle').listeners.change();globalThis.document.hidden=true;h.events.visibilitychange();assert.equal(h.panel.diagnostics.kind,null);assert.equal(h.microphones,0);
 }finally{h.close();}
});


test('standard AI entry serves questions when ready while commands stay deterministic',async()=>{
 let options,requests=0,closed=0,resolve;const ai={phase:'off',get ready(){return this.phase==='ready';},enable(){this.phase='ready';options.onState({phase:'ready',message:'ready'});},disable(){closed++;this.phase='off';options.onState({phase:'off',message:'off'});},ask(){requests++;return new Promise(r=>resolve=r);}};
 const h=harness(o=>{options=o;return ai;});const ask=text=>{h.element('voice-input').value=text;h.element('voice-form').listeners.submit({preventDefault(){}});};
 try{
  assert.equal(h.element('local-ai-retry').hidden,undefined);ask('手可以彎一點嗎');assert.equal(requests,0);assert.match(h.spoken.at(-1).text,/完整對話暫時還沒準備好/);
  h.panel.enableAI();ask('暫停');assert.equal(requests,0);
  ask('手可以彎一點嗎');assert.equal(requests,1);h.state.playing=true;h.state.time=7;const count=h.spoken.length;h.panel.playbackChanged({type:'tick'});assert.equal(h.spoken.length,count);
  resolve('手臂自然伸展，不必鎖死。');await new Promise(r=>setImmediate(r));assert.match(h.spoken.at(-1).text,/不必鎖死/);
  globalThis.document.hidden=true;h.events.visibilitychange();assert.equal(closed,1);assert.equal(h.panel.diagnostics.localAI,'off');assert.equal(h.microphones,0);
  globalThis.document.hidden=false;h.events.visibilitychange();await new Promise(r=>setImmediate(r));ai.phase='ready';globalThis.document.hidden=true;h.events.visibilitychange();assert.equal(ai.phase,'off');
 }finally{h.close();}
});

// Issue 775 (「AI 無法現場下載」): on an iPhone's web page the AI cannot run; 重試 was pressed ten times and did nothing.
test('where the AI can never run there is the reason and no button to press',()=>{
 let options;const ai={phase:'off',diagnostics:{failure:{code:'IOS_USE_APP',stage:'environment'}},enable(){this.phase='error';options.onState({phase:'error',message:'iPhone 的網頁版不能下載 AI'});},disable(){},ready:false};
 const h=harness(o=>{options=o;return ai;});
 try{h.panel.enableAI();for(const id of ['local-ai-retry','local-ai-file-pick','local-ai-details','local-ai-redownload'])assert.equal(h.element(id).hidden,true,id);assert.match(h.element('local-ai-status').textContent,/不能下載 AI/);}finally{h.close();}
});

test('AI error exposes exact diagnostic and copy fallback never needs microphone',async()=>{
 let options;const ai={phase:'off',diagnostics:{failure:{code:'GPU_ADAPTER_NULL',stage:'adapter',error:{name:'Error',message:'returned null'}}},enable(){this.phase='error';options.onState({phase:'error',message:'GPU_ADAPTER_NULL: returned null'});},disable(){},ready:false};
 const h=harness(o=>{options=o;return ai;});
 try{
  h.panel.enableAI();assert.equal(h.element('local-ai-retry').hidden,false);assert.equal(h.element('local-ai-details').hidden,false);
  assert.match(h.element('local-ai-diagnostic').textContent,/GPU_ADAPTER_NULL/);
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  try{
   let copied;Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>copied=text}}});
   await h.element('local-ai-copy').listeners.click();assert.match(copied,/GPU_ADAPTER_NULL/);assert.match(h.element('local-ai-copy-status').textContent,/已複製/);
   Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}});await h.element('local-ai-copy').listeners.click();assert.equal(h.element('local-ai-details').open,true);assert.match(h.element('local-ai-copy-status').textContent,/長按/);assert.equal(h.microphones,0);
  }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;}
 }finally{h.close();}
});

const recognitionResult=(recognition,text,final=true)=>{const results=recognition.results||=[],index=results.at(-1)?.isFinal?results.length:Math.max(0,results.length-1);results[index]=Object.assign([{transcript:text,confidence:.9}],{isFinal:final});recognition.results=results;recognition.onresult({resultIndex:index,results});};
test('speech onset pauses before final recognition; interim words never execute a command',()=>{
 const h=harness();try{
  h.element('guidance-toggle').checked=false;h.element('guidance-toggle').listeners.change();h.state.time=9;h.dispatch({type:'play'});
  h.panel.enableListening();const r=h.recognitions.at(-1);assert.equal(h.state.playing,true,'opening microphone alone is not speech');
  r.onspeechstart();assert.equal(h.state.playing,false);assert.equal(h.panel.diagnostics.resumeAfterReply,true);
  recognitionResult(r,'暫停',false);assert.equal(h.spoken.length,0);h.dispatch({type:'tick',delta:10});assert.equal(h.state.time,9);
  recognitionResult(r,'現在做什麼');assert.equal(h.state.playing,false);h.spoken.at(-1).onend();assert.equal(h.state.playing,true);assert.equal(h.state.time,9);
 }finally{h.close();}
});
test('interim text pauses even when browser omits speechstart',()=>{
 const h=harness();try{
  h.element('guidance-toggle').checked=false;h.element('guidance-toggle').listeners.change();h.dispatch({type:'play'});h.panel.enableListening();
  const r=h.recognitions.at(-1);recognitionResult(r,'關鍵',false);assert.equal(h.state.playing,false);assert.equal(h.spoken.length,0);
  recognitionResult(r,'關鍵要領');h.spoken.at(-1).onend();assert.equal(h.state.playing,true);
 }finally{h.close();}
});
test('already paused and explicit pause remain paused; resume and replay wait for answer completion',()=>{
 for(const [initial,text,shouldResume] of [[false,'關鍵要領',false],[true,'暫停',false],[false,'繼續',true],[true,'再一次',true]]){
  const h=harness();try{
   h.state.time=10;if(initial)h.dispatch({type:'play'});ask(h,text);assert.equal(h.state.playing,false,text);
   const time=h.state.time;h.dispatch({type:'tick',delta:10});assert.equal(h.state.time,time);
   h.spoken.at(-1).onend();assert.equal(h.state.playing,shouldResume,text);
   if(text==='再一次')assert.equal(h.state.time,0);
  }finally{h.close();}
 }
});
test('AI thinking and full spoken reply keep motion paused; answer resumes original playback',async()=>{
 let resolve;const ai={phase:'ready',ready:true,diagnostics:{},disable(){},ask:()=>new Promise(r=>resolve=r)};
 const h=harness(()=>ai);try{
  h.state.time=20;h.dispatch({type:'play'});ask(h,'手肘要稍微彎嗎？');assert.equal(h.state.playing,false);h.dispatch({type:'tick',delta:20});assert.equal(h.state.time,20);
  resolve('手肘自然伸直，不要鎖死。');await new Promise(r=>setImmediate(r));assert.equal(h.state.playing,false);assert.match(h.spoken.at(-1).text,/不要鎖死/);
  h.spoken.at(-1).onend();assert.equal(h.state.playing,true);assert.equal(h.state.time,20);
 }finally{h.close();}
});
test('stop, manual pause/seek, background and speech errors cancel any automatic resume',()=>{
 for(const outcome of ['stop','pause','seek','background','error']){
  const h=harness();try{
   h.dispatch({type:'play'});ask(h,'關鍵要領');const reply=h.spoken.at(-1),lateEnd=reply.onend;
   if(outcome==='stop')h.element('voice-stop').listeners.click();
   if(outcome==='pause')h.dispatch({type:'pause'});
   if(outcome==='seek')h.dispatch({type:'seek',time:30,pause:true});
   if(outcome==='background'){globalThis.document.hidden=true;h.events.visibilitychange();}
   if(outcome==='error')reply.onerror();
   lateEnd();assert.equal(h.state.playing,false,outcome);assert.equal(h.panel.diagnostics.resumeAfterReply,false);
  }finally{h.close();}
 }
});
test('muted replies release the pause after text appears; newer question preserves original resume intent',()=>{
 const h=harness();try{
  h.element('voice-output').checked=false;h.dispatch({type:'play'});ask(h,'現在做什麼');assert.equal(h.state.playing,true);assert.match(h.element('voice-reply').textContent,/站姿上舉/);
  h.element('voice-output').checked=true;ask(h,'關鍵要領');const lateEnd=h.spoken.at(-1).onend;ask(h,'還有多久');assert.equal(h.state.playing,false);
  lateEnd();assert.equal(h.state.playing,false);h.spoken.at(-1).onend();assert.equal(h.state.playing,true);
 }finally{h.close();}
});


test('auto-pause preserves the fresh pre-pause observation for posture questions',()=>{
 let h;h=harness(undefined,()=>h.state.playing?{active:true,valid:true,message:'雙手已上舉。',updatedAt:performance.now()}:{active:true,valid:false});
 try{h.dispatch({type:'play'});ask(h,'我的姿勢如何');assert.equal(h.state.playing,false);assert.match(h.spoken.at(-1).text,/雙手已上舉/);h.spoken.at(-1).onend();assert.equal(h.state.playing,true);}finally{h.close();}
});

test('fixed course cues bypass AI; live questions still use AI and preserve pause/resume',async()=>{
 let requests=0,resolve,guides=0;const ai={phase:'ready',ready:true,diagnostics:{},guide(){guides++;},ask(){requests++;return new Promise(r=>resolve=r);},disable(){}};
 const h=harness(()=>ai);try{
  h.dispatch({type:'play'});assert.match(h.spoken.at(-1).text,/站姿上舉伸展/);assert.equal(guides,0);assert.equal(h.panel.diagnostics.guidanceSource,'基本口令');
  ask(h,'關鍵要領');assert.equal(h.state.playing,false);assert.equal(requests,1);resolve('手臂放鬆，不必勉強。');await new Promise(r=>setImmediate(r));assert.equal(h.spoken.at(-1).text,'手臂放鬆，不必勉強。');h.spoken.at(-1).onend();assert.equal(h.state.playing,true);assert.equal(guides,0);
 }finally{h.close();}
});

test('default media entry starts listening idempotently while voice output remains checked',()=>{
 const h=harness();try{
  assert.equal(h.element('voice-output').checked,true);assert.equal(h.element('guidance-toggle').checked,true);
  h.panel.enableListening();assert.equal(h.microphones,1);assert.equal(h.panel.mediaStatus.active,true);h.panel.enableListening();assert.equal(h.microphones,1);
  h.recognitions[0].onerror({error:'not-allowed'});assert.equal(h.panel.mediaStatus.active,false);assert.equal(h.panel.mediaStatus.phase,'error');assert.equal(h.microphones,1,'permission errors never auto-retry');
  h.panel.enableListening();assert.equal(h.microphones,2);
 }finally{h.close();}
});

test('spoken barge-in interrupts coach reply with microphone retained and resumes only after the latest answer',async()=>{
 const h=harness();try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});const r=h.recognitions[0],cue=h.spoken.at(-1);cue.onstart();
  recognitionResult(r,'請問一下',false);assert.equal(h.state.playing,false);recognitionResult(r,'現在做什麼');await settled();
  const first=h.spoken.at(-1),late=first.onend;first.onstart();assert.equal(h.panel.mediaStatus.active,true);assert.equal(h.microphones,1);
  recognitionResult(r,'等一下',false);late();assert.equal(h.state.playing,false);assert.equal(h.panel.diagnostics.speaking,false);
  recognitionResult(r,'現在還有多久');await settled();const second=h.spoken.at(-1);second.onend();assert.equal(h.state.playing,true);assert.equal(h.state.time,7);assert.equal(h.microphones,2);assert.equal(r.onresult,null);
 }finally{h.close();}
});
test('speech while AI thinks cancels generation before accepting a new question and ignores its old result',async()=>{
 let resolve,cancelled=0;const ai={phase:'ready',get ready(){return this.phase==='ready';},disable(){},ask(){this.phase='thinking';return new Promise(r=>resolve=r);},cancelReply(){if(this.phase==='thinking'){cancelled++;this.phase='ready';}}};
 const h=harness(()=>ai);try{
  h.panel.enableListening();h.dispatch({type:'play'});ask(h,'手肘能彎嗎');const first=resolve,r=h.recognitions[0];
  recognitionResult(r,'再問一個',false);assert.equal(cancelled,0,'half a word leaves the answer on its way');assert.equal(h.panel.mediaStatus.active,true);
  recognitionResult(r,'手臂能放低嗎');assert.equal(resolve,first,'more talk waits for it');
  recognitionResult(r,'動作要領');assert.equal(cancelled,1,'what the rules know does not');const second=resolve;first('舊答案');await new Promise(r=>setImmediate(r));assert.ok(h.spoken.every(u=>u.text!=='舊答案'));assert.equal(h.state.playing,false);
  ai.phase='ready';second('新答案');await new Promise(r=>setImmediate(r));assert.equal(h.spoken.at(-1).text,'新答案');h.spoken.at(-1).onend();assert.equal(h.state.playing,true);
 }finally{h.close();}
});

test('AI-ready welcome speaks before practice and does not repeat after completion',async()=>{
 const h=harness(()=>({phase:'ready',ready:true,disable(){}}));try{
  h.panel.enableListening();assert.equal(h.state.playing,false);h.panel.welcome();await new Promise(r=>setImmediate(r));const greeting=h.spoken.at(-1);
  assert.match(greeting.text,/我是 Luna/);assert.match(greeting.text,/先聊聊/);assert.equal(h.panel.diagnostics.kind,'welcome');assert.equal(h.microphones,1);
  h.panel.welcome();assert.equal(h.spoken.length,1);greeting.onstart();assert.equal(h.panel.diagnostics.welcomeDelivered,true);greeting.onend();
  h.panel.primeAudio();h.panel.welcome();assert.equal(h.spoken.length,1);assert.equal(h.state.playing,false);
 }finally{h.close();}
});
test('blocked arrival speech retries audibly on a gesture without requiring course start',async()=>{
 const h=harness(()=>({phase:'ready',ready:true,disable(){}}));try{
  h.panel.enableListening();h.panel.welcome();await new Promise(r=>setImmediate(r));h.spoken.at(-1).onerror({error:'not-allowed'});assert.equal(h.panel.mediaStatus.outputBlocked,true);
  h.panel.primeAudio();assert.equal(h.spoken.length,2);assert.equal(h.primers.length,0);const greeting=h.spoken.at(-1);greeting.onstart();greeting.onend();
  assert.equal(h.panel.mediaStatus.outputBlocked,false);assert.equal(h.state.playing,false);assert.equal(h.microphones,2);
 }finally{h.close();}
});
test('Android app speech (own TextToSpeech) greets on open without a tap; the web page still waits for one',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userActivation:{isActive:false,hasBeenActive:false}}});
 try{
  for(const [app,spoken] of [[true,1],[false,0]]){
   const h=harness(()=>({phase:'ready',ready:true,disable(){}}),undefined,undefined,undefined,app?{window:{__yoga2Tts:{receive(){}}}}:{});try{
    h.panel.enableListening();h.panel.welcome();await new Promise(r=>setImmediate(r));
    assert.equal(h.spoken.length,spoken);assert.equal(h.panel.mediaStatus.outputBlocked,!app);
   }finally{h.close();}
  }
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;}
});
test('a person can interrupt welcome; a late welcome event cannot start practice or greet again',async()=>{
 const h=harness(()=>({phase:'ready',ready:true,disable(){}}));try{
  h.panel.enableListening();h.panel.welcome();await new Promise(r=>setImmediate(r));const greeting=h.spoken.at(-1),late=greeting.onend;greeting.onstart();const r=h.recognitions[0];
  recognitionResult(r,'哈囉',false);assert.equal(h.panel.diagnostics.speaking,false);recognitionResult(r,'哈囉');await settled();assert.match(h.spoken.at(-1).text,/嗨，我在這裡/);
  late();assert.equal(h.state.playing,false);h.spoken.at(-1).onend();h.panel.primeAudio();assert.equal(h.spoken.length,2);assert.equal(h.state.playing,false);
  recognitionResult(h.recognitions.at(-1),'準備好了');assert.equal(h.state.playing,false);h.spoken.at(-1).onend();assert.equal(h.state.playing,true);
 }finally{h.close();}
});
test('welcome respects mute, background, ongoing practice, and an already active conversation',()=>{
 for(const reason of ['mute','background','practice','conversation']){
  const h=harness();try{
   if(reason==='mute')h.element('voice-output').checked=false;
   if(reason==='background')globalThis.document.hidden=true;
   if(reason==='practice')h.state.playing=true;
   if(reason==='conversation')ask(h,'你好');
   const count=h.spoken.length;h.panel.welcome();h.panel.primeAudio();assert.equal(h.spoken.length,count,reason);
  }finally{h.close();}
 }
});
test('AI is standard in the page; failures have retry and returning to foreground prepares it without reopening microphone',async()=>{
 const {readFile}=await import('node:fs/promises');const html=await readFile(new URL('../src/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/id="local-ai-toggle"/);assert.match(html,/id="local-ai-retry"/);
 let options,enabled=0;const ai={phase:'off',enable(){enabled++;this.phase='error';options.onState({phase:'error',message:'specific failure'});},disable(){this.phase='off';},cancelReply(){}};
 const h=harness(o=>{options=o;return ai;});try{
  h.panel.enableAI();assert.equal(enabled,1);assert.equal(h.element('local-ai-retry').hidden,false);assert.match(h.element('local-ai-status').textContent,/specific failure/);
  h.element('local-ai-retry').listeners.click();assert.equal(enabled,2);
  globalThis.document.hidden=true;h.events.visibilitychange();globalThis.document.hidden=false;h.events.visibilitychange();assert.equal(enabled,3);assert.equal(h.microphones,0);
 }finally{h.close();}
});

test('in the apps listening comes back after switching away; off stays off, and the web page does not reopen it',()=>{
 for(const [app,listen,after] of [[true,true,2],[true,false,0],[false,true,1]]){
  const h=harness(undefined,undefined,undefined,undefined,app?{window:{__yoga2App:'android'}}:{});try{
   if(listen)h.panel.enableListening();
   globalThis.document.hidden=true;h.events.visibilitychange();globalThis.document.hidden=false;h.events.visibilitychange();
   assert.equal(h.microphones,after,`app ${app} listening ${listen}`);assert.equal(h.panel.mediaStatus.active,app&&listen,`active app ${app}`);
  }finally{h.close();}
 }
});
test('AI control: an answer that does not come in time says so instead of 「好。」',async()=>{
 const ai={phase:'ready',ready:true,enable(){},disable(){},cancelReply(){},command:async()=>null,ask:async()=>null};
 globalThis.__yoga2AIControl=true;const h=harness(()=>ai);try{
  ask(h,'聽得到我聲音嗎');for(let i=0;i<5;i++)await new Promise(r=>setImmediate(r));
  assert.equal(h.element('voice-reply').textContent,AI_TOO_SLOW);
 }finally{h.close();delete globalThis.__yoga2AIControl;}
});
test('download and activation must finish before AI generates its greeting; ready alone never starts practice',async()=>{
 let options,resolve,requests=0;const ai={phase:'off',get ready(){return this.phase==='ready';},enable(){this.phase='loading';options.onState({phase:'loading',message:'downloading'});},disable(){this.phase='off';},greet(){requests++;this.phase='thinking';return new Promise(r=>resolve=r);}};
 const h=harness(o=>{options=o;return ai;});try{
  h.panel.enableListening();h.panel.enableAI();h.panel.welcome();h.panel.primeAudio();await new Promise(r=>setImmediate(r));assert.equal(requests,0);assert.equal(h.spoken.length,0);
  ai.phase='ready';options.onState({phase:'ready',message:'ready'});await new Promise(r=>setImmediate(r));assert.equal(requests,1);assert.equal(h.spoken.length,0);assert.equal(h.panel.mediaStatus.welcomePreparing,true);
  ai.phase='ready';options.onState({phase:'ready',message:'ready'});resolve('你好，我是 Luna，今天想先聊聊嗎？');await new Promise(r=>setImmediate(r));assert.equal(h.spoken.at(-1).text,'你好，我是 Luna，今天想先聊聊嗎？');assert.equal(h.state.playing,false);
  h.spoken.at(-1).onstart();assert.equal(h.panel.diagnostics.welcomeCompleted,false);h.spoken.at(-1).onend();assert.equal(h.panel.diagnostics.welcomeCompleted,true);assert.equal(h.panel.mediaStatus.welcomePending,false);assert.equal(h.state.playing,false);assert.equal(h.microphones,2);
 }finally{h.close();}
});
test('interrupted pending greeting cannot arrive late over a user question or after background',async()=>{
 for(const reason of ['question','background','practice']){
  let resolve;const ai={phase:'ready',get ready(){return this.phase==='ready';},greet(){this.phase='thinking';return new Promise(r=>resolve=r);},cancelReply(){this.phase='ready';},disable(){this.phase='off';},ask:async()=> '我在聽'};
  const h=harness(()=>ai);try{
   h.panel.welcome();await new Promise(r=>setImmediate(r));
   if(reason==='question')ask(h,'手要怎麼放');if(reason==='background'){globalThis.document.hidden=true;h.events.visibilitychange();}if(reason==='practice')h.dispatch({type:'play'});
   resolve('過時的招呼');await new Promise(r=>setImmediate(r));assert.ok(h.spoken.every(u=>u.text!=='過時的招呼'),reason);
  }finally{h.close();}
 }
});
test('enabling microphone does not cancel or restart a welcome already speaking',async()=>{
 const h=harness(()=>({phase:'ready',ready:true,disable(){}}));try{
  h.panel.welcome();await new Promise(r=>setImmediate(r));const first=h.spoken.at(-1);first.onstart();
  h.panel.enableListening();assert.equal(h.panel.diagnostics.welcomeCompleted,false);assert.equal(h.panel.mediaStatus.welcomePending,true);
  h.panel.primeAudio();assert.equal(h.spoken.length,1);h.spoken.at(-1).onend();assert.equal(h.panel.diagnostics.welcomeCompleted,true);assert.equal(h.state.playing,false);
 }finally{h.close();}
});

test('retrying an AI greeting generation failure allows one fresh greeting after activation',async()=>{
 let options,calls=0;const ai={phase:'off',get ready(){return this.phase==='ready';},enable(){this.phase='ready';options.onState({phase:'ready',message:'ready'});},disable(){this.phase='off';},greet(){calls++;if(calls===1){this.phase='error';options.onState({phase:'error',message:'generation failed'});return Promise.resolve(null);}return Promise.resolve('嗨，我準備好了，想先聊聊嗎？');}};
 const h=harness(o=>{options=o;return ai;});try{
  h.panel.enableAI();await new Promise(r=>setImmediate(r));assert.equal(h.spoken.length,0);assert.equal(h.element('local-ai-retry').hidden,false);
  h.element('local-ai-retry').listeners.click();await new Promise(r=>setImmediate(r));assert.equal(calls,2);assert.equal(h.spoken.at(-1).text,'嗨，我準備好了，想先聊聊嗎？');assert.equal(h.state.playing,false);
 }finally{h.close();}
});

test('a failed answer replays on a tap anywhere (issue 219), microphone retained, course not resumed',()=>{
 const h=harness();try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});ask(h,'關鍵要領');const answer=h.spoken.at(-1);answer.onerror({error:'synthesis-failed'});
  assert.equal(h.state.playing,false);assert.equal(h.panel.mediaStatus.audioRetry,true);const count=h.spoken.length;
  h.panel.prepareAudio();assert.equal(h.spoken.at(-1).text,answer.text);assert.equal(h.spoken.length,count+1);h.spoken.at(-1).onstart();h.spoken.at(-1).onend();
  assert.equal(h.state.playing,false);assert.equal(h.panel.mediaStatus.active,true);assert.equal(h.microphones,2);assert.equal(h.panel.mediaStatus.audioRetry,false);
 }finally{h.close();}
});

test('iPhone: a line dropped without starting replays on the next tap anywhere',()=>{
 const h=harness();try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});ask(h,'關鍵要領');const answer=h.spoken.at(-1);answer.onerror({error:'start-timeout'});
  const count=h.spoken.length;
  h.panel.prepareAudio();assert.equal(h.spoken.length,count+1);assert.equal(h.spoken.at(-1).text,answer.text);
 }finally{h.close();}
});

test('guidance failure remains replayable after narrator suspension; seeking discards stale instructions',()=>{
 const h=harness();try{
  h.panel.enableListening();h.dispatch({type:'play'});const cue=h.spoken.at(-1);cue.onerror({error:'synthesis-failed'});assert.equal(h.panel.mediaStatus.audioRetry,true);
  h.panel.primeAudio();assert.equal(h.spoken.at(-1).text,cue.text);h.spoken.at(-1).onerror({error:'synthesis-failed'});h.dispatch({type:'seek',time:20,pause:true});assert.equal(h.panel.mediaStatus.audioRetry,false);
 }finally{h.close();}
});

test('audio failure diagnostic is copyable without answer text and remains selectable if clipboard fails',async()=>{
 const h=harness();const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');try{
  ask(h,'關鍵要領');h.spoken.at(-1).onerror({error:'synthesis-failed'});assert.equal(h.element('audio-details').hidden,false);assert.match(h.element('audio-diagnostic').textContent,/synthesis-failed/);assert.doesNotMatch(h.element('audio-diagnostic').textContent,/不必勉強|關鍵要領/);
  let copied;Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>copied=text}}});await h.element('audio-copy').listeners.click();assert.match(copied,/recognitionAttached/);
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async()=>{throw new Error('blocked');}}}});await h.element('audio-copy').listeners.click();assert.equal(h.element('audio-details').open,true);assert.match(h.element('audio-copy-status').textContent,/長按/);
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;h.close();}
});

test('input error during welcome does not cancel speech and exposes a recoverable independent warning',async()=>{
 const h=harness(()=>({phase:'ready',ready:true,disable(){}}));try{
  h.panel.enableListening();h.panel.welcome();await new Promise(r=>setImmediate(r));const utterance=h.spoken.at(-1);utterance.onstart();const count=h.cancelled;
  h.recognitions[0].onerror({error:'network'});assert.equal(h.cancelled,count);assert.equal(h.panel.diagnostics.speaking,true);assert.equal(h.element('voice-input-error').hidden,false);assert.match(h.element('voice-input-error').textContent,/network/);
  h.panel.enableListening();assert.equal(h.spoken.length,1);assert.equal(h.element('voice-input-error').hidden,true);utterance.onend();assert.equal(h.panel.diagnostics.welcomeCompleted,true);assert.equal(h.state.playing,false);
 }finally{h.close();}
});
test('coaching generation does not compete with pending welcome playback',async()=>{
 let guides=0;const ai={phase:'ready',ready:true,disable(){},guide(){guides++;return Promise.resolve('雙手慢慢舉高。');},greet:async()=> '嗨，我是 Luna'};
 const h=harness(()=>ai);try{
  h.panel.welcome();await new Promise(r=>setImmediate(r));for(let i=0;i<5;i++)h.panel.update(i*100);assert.equal(guides,0);
  h.spoken.at(-1).onstart();h.spoken.at(-1).onend();h.panel.update(1000);assert.equal(guides,0);
 }finally{h.close();}
});

test('microphone error while answering preserves speech but cancels automatic motion resume',()=>{
 const h=harness();try{
  h.panel.enableListening();h.dispatch({type:'play'});ask(h,'關鍵要領');const utterance=h.spoken.at(-1);utterance.onstart();h.recognitions[0].onerror({error:'audio-capture'});
  assert.equal(h.panel.diagnostics.speaking,true);assert.equal(h.state.playing,false);utterance.onend();assert.equal(h.state.playing,false);assert.equal(h.panel.diagnostics.lastRecognitionError.code,'audio-capture');
 }finally{h.close();}
});

test('exported package diagnostics include observed microphone lifecycle and counts instead of only wanted flags',()=>{
 const h=harness();try{
  h.panel.enableListening();const r=h.recognitions[0];r.onaudiostart();r.onsoundstart();r.onspeechstart();recognitionResult(r,'現在做什麼');
  const d=h.panel.diagnostics.microphone;assert.equal(d.wanted,true);assert.equal(d.recognitionAttached,true);assert.equal(d.observed.audioActive,true);assert.equal(d.counts.acceptedFinals,1);assert.doesNotMatch(JSON.stringify(d),/現在做什麼/);
 }finally{h.close();}
});
test('production voice panel reconnects after each answer and accepts three consecutive spoken turns without toggle',()=>{
 const h=harness();try{
  h.panel.enableListening();
  for(let turn=0;turn<3;turn++){
   const r=h.recognitions.at(-1);recognitionResult(r,'現在做什麼');const answer=h.spoken.at(-1);answer.onstart();
   assert.equal(h.microphones,turn+1);assert.equal(typeof r.onresult,'function');answer.onend();
   assert.equal(h.microphones,turn+2);assert.equal(r.onresult,null);assert.equal(h.panel.mediaStatus.active,true);
  }
  assert.equal(h.panel.diagnostics.microphone.counts.acceptedFinals,3);assert.equal(h.panel.diagnostics.microphone.counts.reconnects,3);
 }finally{h.close();}
});
test('pose questions reach LLM with live human and coach context instead of stopping at static pose rules',async()=>{
 const snapshots=[],c={human:{fresh:true,joints:[[100,200,0,900]]},coach:{ready:true,joints:[[0,1000,0]]}};
 const h=harness(()=>({phase:'ready',ready:true,disable(){},ask:async(text,state,context)=>{snapshots.push({text,state,context});return '我目前收到雙手上舉的觀察。';}}),()=>({active:true,valid:true,message:'雙手高於頭部',updatedAt:performance.now()}),()=>c);
 try{ask(h,'我的姿勢如何');await new Promise(r=>setImmediate(r));assert.equal(snapshots.length,1);assert.equal(snapshots[0].context.human,c.human);assert.equal(snapshots[0].context.coach,c.coach);assert.equal(snapshots[0].context.interaction.conversationPaused,true);assert.equal(h.spoken.at(-1).text,'我目前收到雙手上舉的觀察。');}finally{h.close();}
});
test('context selection defaults to 4K and reloads selected mode while pausing motion and retaining listening',()=>{
 const loads=[],logs=[],ai={phase:'ready',ready:true,diagnostics:{context:{selected:4096,active:4096,status:'ready'}},disable(){this.phase='off';},enable(options){loads.push(options);this.phase='loading';}};
 const h=harness(()=>ai,()=>null,()=>null,(type,data)=>logs.push({type,...data}));try{
  assert.equal(h.element('ai-context-window').value,'2048');h.panel.enableListening();h.dispatch({type:'play'});const r=h.recognitions.at(-1),old=h.spoken.at(-1),late=old.onend;
  h.element('ai-context-window').value='16384';h.element('ai-context-window').listeners.change();assert.equal(h.state.playing,false);assert.equal(h.panel.mediaStatus.active,true);assert.equal(r.onresult!=null,true);assert.deepEqual(loads,[{contextWindow:16384}]);late();assert.equal(h.state.playing,false);
  assert.equal(h.panel.diagnostics.contextPreference.selected,16384);assert.ok(logs.some(e=>e.type==='ai-context'&&e.selected===16384&&e.active===4096));
  h.element('ai-context-window').value='4096';h.element('ai-context-window').listeners.change();assert.equal(loads.at(-1).contextWindow,4096);assert.equal(h.panel.mediaStatus.active,true);
 }finally{h.close();}
});

test('shared correction uses TTS without AI; corrected pose or a user question cancels it',()=>{
 let hint=null,guides=0;const ai={phase:'ready',ready:true,diagnostics:{},guide(){guides++;},disable(){}};
 const h=harness(()=>ai,()=>null,()=>null,()=>{},{getHint:()=>hint});try{
  h.state.time=8;h.dispatch({type:'play'});hint={id:'left-elbow-bent',code:'left-elbow-bent',kind:'hint',message:'留意手肘。',timestamp:performance.now(),expiresAt:performance.now()+1500,context:{scope:'reach-hold:true',generation:1}};
  h.spoken.at(-1).onend();h.panel.refreshHints();assert.equal(h.panel.diagnostics.kind,'correction');assert.equal(h.spoken.at(-1).text,hint.message);assert.equal(guides,0);h.spoken.at(-1).onstart();assert.equal(h.panel.diagnostics.hintSpeech.ttsPlayed,1);
  hint=null;h.panel.refreshHints();assert.equal(h.panel.diagnostics.kind,null);assert.equal(h.state.playing,true);
  h.state.time=10;h.dispatch({type:'tick'});assert.equal(h.panel.diagnostics.kind,'guidance');ask(h,'暫停');assert.equal(h.panel.diagnostics.kind,'reply');assert.equal(h.state.playing,false);
 }finally{h.close();}
});

test('a failed correction is not replayable after the source pose is cleared',()=>{
 let hint=null;const h=harness(undefined,()=>null,()=>null,()=>{},{getHint:()=>hint});try{
  h.state.time=8;h.dispatch({type:'play'});hint={id:'left-elbow-bent',code:'left-elbow-bent',kind:'hint',message:'留意手肘。',timestamp:performance.now(),expiresAt:performance.now()+1500,context:{scope:'reach-hold:true',generation:1}};
  h.spoken.at(-1).onend();h.panel.refreshHints();h.spoken.at(-1).onerror({error:'synthesis-failed'});assert.equal(h.panel.diagnostics.audioRetryAvailable,true);
  hint=null;h.panel.refreshHints();assert.equal(h.panel.diagnostics.audioRetryAvailable,false);assert.equal(h.state.playing,true);
 }finally{h.close();}
});

test('low GPU budget preserves deterministic correction and user question routing',async()=>{
 let hint=null,asks=0;const ai={phase:'ready',ready:true,disable(){},ask:async()=>{asks++;return '保持自然呼吸。';}};
 const h=harness(()=>ai,()=>null,()=>null,()=>{},{getHint:()=>hint,getBudget:()=>({optionalLLM:false,cooldownScale:4})});try{
  h.state.time=8;h.dispatch({type:'play'});hint={id:'elbow',code:'elbow',kind:'hint',message:'留意手肘。',timestamp:performance.now(),expiresAt:performance.now()+1500,context:{scope:'reach',generation:1}};
  h.spoken.at(-1).onend();h.panel.refreshHints();assert.equal(h.panel.diagnostics.kind,'correction');assert.equal(h.panel.diagnostics.hintSpeech.policy.cooldownMs,80000);assert.equal(asks,0);ask(h,'如何呼吸？');await new Promise(r=>setImmediate(r));assert.equal(asks,1);assert.equal(h.spoken.at(-1).text,'保持自然呼吸。');
 }finally{h.close();}
});
test('free speech: the AI picks a command, the app runs it; chat still gets an AI answer',async()=>{
 // A sentence the rules do not know (「這速度我有點吃不消」 is a rule now, 2026-12-14).
 const asked=[],commands=[];const ai={phase:'ready',ready:true,diagnostics:{},disable(){},cancelReply(){},
  command:text=>{commands.push(text);return Promise.resolve(text.includes('腿有點抖')?'慢一點':null);},ask:text=>{asked.push(text);return Promise.resolve('聊天回答');}};
 const h=harness(()=>ai);try{
  h.state.speed=1;h.element('voice-input').value='我的腿有點抖';h.element('voice-form').listeners.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,0));await new Promise(r=>setTimeout(r,0));
  assert.equal(h.state.speed,1);assert.match(h.spoken.at(-1).text,/你是要「慢一點」嗎/);assert.deepEqual(asked,[]);
  h.element('voice-input').value='對';h.element('voice-form').listeners.submit({preventDefault(){}});
  assert.equal(h.state.speed,.5);assert.match(h.spoken.at(-1).text,/慢動作兩倍/);assert.equal(h.element('voice-transcript').textContent,'對 → 慢一點');
  h.element('voice-input').value='今天練得真開心';h.element('voice-form').listeners.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,0));await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(asked,['今天練得真開心']);assert.equal(h.state.speed,.5);
  // A yes long after, or to nothing, does nothing.
  h.element('voice-input').value='對';h.element('voice-form').listeners.submit({preventDefault(){}});assert.equal(h.state.speed,.5);
  // Fixed phrases never wait for the AI.
  h.element('voice-input').value='慢一點';h.element('voice-form').listeners.submit({preventDefault(){}});
  assert.equal(h.state.speed,.25);assert.deepEqual(commands,['我的腿有點抖','今天練得真開心']);
 }finally{h.close();}
});
test('AI control mode: other sentences go to the AI and its command runs at once; slow/pause/go on are fixed (issue 391)',async()=>{
 const asked=[],commands=[];globalThis.__yoga2AIControl=true;
 const ai={phase:'ready',ready:true,diagnostics:{},disable(){},cancelReply(){},
  command:text=>{commands.push(text);return Promise.resolve({'放慢速度好嗎':'慢一點','慢一點':'一倍速'}[text]||null);},ask:text=>{asked.push(text);return Promise.resolve('聊天回答');}};
 const h=harness(()=>ai);const say=async text=>{h.element('voice-input').value=text;h.element('voice-form').listeners.submit({preventDefault(){}});for(let i=0;i<3;i++)await new Promise(r=>setTimeout(r,0));};
 try{
  // A fixed phrase runs itself; the AI is not asked (it took 「太快了我跟不上」 for 停下來 on the map).
  await say('慢一點');assert.equal(h.state.speed,.5);
  await say('今天練得真開心');assert.deepEqual(asked,['今天練得真開心']);
  assert.deepEqual(commands,['今天練得真開心']);
 }finally{delete globalThis.__yoga2AIControl;h.close();}
});
test('AI control mode falls back to the fixed phrases when the AI cannot run on this device',async()=>{
 globalThis.__yoga2AIControl=true;let commands=0;
 const ai={phase:'error',ready:false,diagnostics:{},disable(){},cancelReply(){},enable(){},command:()=>{commands++;return Promise.resolve(null);}};
 const h=harness(()=>ai);
 try{
  h.state.speed=1;h.element('voice-input').value='慢一點';h.element('voice-form').listeners.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,0));
  assert.equal(h.state.speed,.5);assert.equal(commands,0);
 }finally{delete globalThis.__yoga2AIControl;h.close();}
});
test('AI control mode while the AI is still loading: fixed phrases work, other sentences wait',async()=>{
 globalThis.__yoga2AIControl=true;let commands=0;
 const ai={phase:'loading',ready:false,diagnostics:{},disable(){},cancelReply(){},enable(){},command:()=>{commands++;return Promise.resolve(null);}};
 const h=harness(()=>ai);
 try{
  h.state.speed=1;h.element('voice-input').value='慢一點';h.element('voice-form').listeners.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,0));assert.equal(h.state.speed,.5);
  h.element('voice-input').value='我想要舒服一點';h.element('voice-form').listeners.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,0));assert.match(h.spoken.at(-1).text,/AI 還在準備/);assert.equal(commands,0);
 }finally{delete globalThis.__yoga2AIControl;h.close();}
});
test('AI control mode on a slow device: once the AI took longer than the reply limit, fixed phrases answer first',async()=>{
 const commands=[];globalThis.__yoga2AIControl=true;const realNow=performance.now;let clock=0;performance.now=()=>clock;
 const ai={phase:'ready',ready:true,diagnostics:{},disable(){},cancelReply(){},
  command:text=>{commands.push(text);clock+=20000;return Promise.resolve(null);},ask:()=>Promise.resolve('聊天回答')};
 const h=harness(()=>ai);const say=async text=>{h.element('voice-input').value=text;h.element('voice-form').listeners.submit({preventDefault(){}});for(let i=0;i<3;i++)await new Promise(r=>setTimeout(r,0));};
 try{
  await say('今天練得真開心');assert.deepEqual(commands,['今天練得真開心'],'a fast-enough start: every sentence to the AI');
  await say('慢一點');assert.equal(h.state.speed,.5,'the AI took 20 s: the fixed phrase now runs at once');assert.deepEqual(commands,['今天練得真開心']);
  await say('今天心情不錯');assert.deepEqual(commands,['今天練得真開心','今天心情不錯'],'sentences the phrases do not know still go to the AI');
 }finally{performance.now=realNow;delete globalThis.__yoga2AIControl;h.close();}
});

test('the full test, 2026-12-14: a lesson paused by a conversation comes back when the answer fails to play',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{conversationResumeMs:20});try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});ask(h,'關鍵要領');
  assert.equal(h.state.playing,false,'paused while the coach answers');
  h.spoken.at(-1).onerror({error:'synthesis-failed'});
  assert.equal(h.state.playing,false,'not at once: a tap can still replay the answer (issue 219)');
  await new Promise(r=>setTimeout(r,60));
  assert.equal(h.state.playing,true,'the lesson goes on by itself');
 }finally{h.close();}
});
test('the full test, 2026-12-14: the person pausing meanwhile keeps the lesson paused',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{conversationResumeMs:20});try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});ask(h,'關鍵要領');
  h.spoken.at(-1).onerror({error:'synthesis-failed'});
  h.dispatch({type:'seek',time:20,pause:true});
  await new Promise(r=>setTimeout(r,60));
  assert.equal(h.state.playing,false);
 }finally{h.close();}
});
test('the full test, 2026-12-14: a conversation that never ends gives the lesson back',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{conversationStuckMs:30});try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});ask(h,'關鍵要領');
  h.spoken.at(-1).onstart();                                     // the answer starts and never ends
  assert.equal(h.state.playing,false);
  await new Promise(r=>setTimeout(r,80));
  assert.equal(h.state.playing,true);
 }finally{h.close();}
});

test('the full test, 2026-12-14 (third run): a second conversation before the lesson came back still gives it back',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{conversationResumeMs:200});try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});ask(h,'關鍵要領');
  h.spoken.at(-1).onerror({error:'synthesis-failed'});               // the first conversation is cancelled: the lesson is owed
  assert.equal(h.state.playing,false);
  ask(h,'關鍵要領');                                                   // a second one starts at once, the lesson still paused
  const last=h.spoken.at(-1);if(!h.state.playing&&last?.onend){last.onstart?.();last.onend();}   // its answer ends (or was shown as text)
  assert.equal(h.state.playing,true,'the lesson comes back');
 }finally{h.close();}
});

test('the full test, 2026-12-14 (fourth run): one conversation after another cannot hold the lesson past the limit',async()=>{
 const h=harness(undefined,undefined,undefined,undefined,{conversationResumeMs:1000,conversationStuckMs:60});try{
  h.panel.enableListening();h.state.time=7;h.dispatch({type:'play'});
  ask(h,'關鍵要領');h.spoken.at(-1).onerror({error:'synthesis-failed'});        // cancelled: owed
  for(let k=0;k<4;k++){await new Promise(r=>setTimeout(r,25));ask(h,'關鍵要領');}  // talk again and again, never finishing
  await new Promise(r=>setTimeout(r,80));
  assert.equal(h.state.playing,true);
 }finally{h.close();}
});

test('Android app full test, 2026-12-14: in a level\'s lesson nothing heard moves the coach out of it',async()=>{
 const runs=[],tools=[];const ai={phase:'ready',ready:true,diagnostics:{},disable(){},cancelReply(){},command:()=>Promise.resolve(null),ask:()=>Promise.resolve('好'),tools:t=>{tools.push(t);return Promise.resolve([{name:'walk',arguments:{distanceCm:100}}]);}};
 let inLevel=true;
 const h=harness(()=>ai,undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:(s)=>{runs.push(s);return '走';},speech(){},level:()=>null,levels:()=>[],inLevel:()=>inLevel}});try{
  ask(h,'往前走兩公尺');await new Promise(r=>setTimeout(r,0));
  ask(h,'嗯那個好像');await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(runs,[],'no movement in a lesson');assert.deepEqual(tools,[],'the AI is not asked for movements');
  inLevel=false;ask(h,'往前走兩公尺');await new Promise(r=>setTimeout(r,0));
  assert.equal(runs.length,1,'on the map she walks');
 }finally{h.close();}
});

// The clock is the test's own: nothing here waits for real time.
const pass=async(t,ms)=>{for(let i=0;i<ms;i+=10){t.mock.timers.tick(10);await Promise.resolve();}};
test('the sound check, 2026-12-14: a line said after the current one waits for it; both are heard whole', async t => { t.mock.timers.enable({apis:['setTimeout']});
 const h=harness();try{
  h.panel.say('完成了，放鬆肩膀，休息一下。');const first=h.spoken.at(-1);first.onstart();
  h.panel.sayAfter('這一節做完了，辛苦了！');
  await pass(t,50);
  assert.equal(h.spoken.at(-1),first,'not cut: the first is still the one being said');
  first.onend();await pass(t,450);
  assert.match(h.spoken.at(-1).text,/這一節做完了/,'then the second');
 }finally{h.close();}
});

test('the sound check, 2026-12-14: a show\'s lines are said in turn, none cut by the next; a line that waited 6 s is dropped', async t => { t.mock.timers.enable({apis:['setTimeout']});
 const h=harness();try{
  h.panel.sayInTurn('第一回合');const first=h.spoken.at(-1);first.onstart();
  h.panel.sayInTurn('開打！');
  await pass(t,200);
  assert.equal(h.spoken.at(-1),first,'the second waits');
  first.onend();await pass(t,250);
  assert.equal(h.spoken.at(-1).text,'開打！','then it is said');
 }finally{h.close();}
});

test('a line waiting for her to finish (sayAfter) is dropped by quiet and silence (issue 653); paused (hush), it waits and is said after',async t=>{ t.mock.timers.enable({apis:['setTimeout']});
 for(const stop of ['quiet','hush','silence']){
  const h=harness();try{
   h.panel.say('第一句。');h.panel.sayAfter('等一下的那句。');if(stop==='hush')h.panel.holdLines();h.panel[stop]();
   await pass(t,450);
   assert.equal(h.spoken.some(u=>u.text==='等一下的那句。'),false,`${stop}: the waiting line was spoken`);
   if(stop==='hush'){h.panel.unhush();h.panel.goLines();assert.equal(h.spoken.at(-1).text,'等一下的那句。');}
  }finally{h.close();}
 }
});

// Issue 861 (the random person, 2026-12-17): with the ⋯ menu open she answered 「好，走去第 2 關」 and stood still: the menu
// holds the pause. Told to move or to go on, the panel says so (app.js closes the menu); a setting leaves it open.
test('issue 861: told to move or to go on, the menu closes first; a question or a setting leaves it open',async()=>{
  const did=[],play={setMode:on=>(did.push(`mode ${on}`),'好。'),active:()=>true,run:()=>(did.push('run'),'好。'),level:()=>(did.push('level'),'好。'),levels:()=>[],inLevel:()=>false,speech(){}};
  const h=harness(undefined,undefined,undefined,undefined,{play,onMove:()=>did.push('menu closes')});
  try{
    for(const [text,what] of [['去第二關','level'],['跳三下','run'],['回瑜伽館','mode false']]){did.length=0;ask(h,text);await Promise.resolve();assert.deepEqual(did,['menu closes',what],text);}
    did.length=0;ask(h,'你會什麼');ask(h,'關閉聆聽');assert.deepEqual(did,[]);
  }finally{h.close();}
  const l=harness(undefined,undefined,undefined,undefined,{onMove:()=>did.push('menu closes')});
  try{for(const text of ['開始','從頭開始']){did.length=0;ask(l,text);assert.ok(did.includes('menu closes'),text);}}finally{l.close();}
});
// issue 1662: the course's lines one after another were written to voice-reply, which the hint line shows as 「教練：…」 for 8 s:
// the pose hints hardly ever showed, and 回報這句 could report a scripted line. Only the coach's answers go there now.
test('issue 1662: the course\'s own lines do not go to voice-reply; the coach\'s answer does',async()=>{
 const h=harness();try{
  h.state.playing=true;h.panel.playbackChanged({type:'toggle'});assert.match(h.spoken.at(-1).text,/站姿上舉伸展/);
  h.spoken.at(-1).onend();h.state.time=7;h.panel.playbackChanged({type:'tick'});assert.match(h.spoken.at(-1).text,/肩膀/);
  assert.equal(h.element('voice-reply').textContent,'','a course line is not the coach\'s answer');
  h.panel.say('好，我們慢一點。');assert.equal(h.element('voice-reply').textContent,'好，我們慢一點。');
 }finally{h.close();}
});

// Logic round 1: 「從本機檔案載入模型」 pressed in the town was kept, and the app's file picker opened by itself at the next yoga hall.
test('issue 1661: the app\'s file picker opens at its press or not at all; the AI itself still loads on the way back',()=>{
 let wanted=false;const loads=[],h=harness(()=>({native:{pickFile(){}},phase:'off',enable:o=>loads.push(o)}),undefined,undefined,undefined,{aiWanted:()=>wanted});
 try{const press=()=>h.element('local-ai-file-pick').listeners.click({preventDefault(){}});
  press();assert.equal(loads.length,0);assert.match(h.element('local-ai-status').textContent,/回到瑜伽館/);
  wanted=true;h.panel.startAI();assert.equal(loads.length,1);assert.equal(loads[0].pickFile,undefined);press();assert.equal(loads[1].pickFile,true);
 }finally{h.close();}
});

test('issue 1751: a model file chosen on the web page is loaded, also after the model failed here before; away from yoga it waits for the way back',()=>{
 const was=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),kept=new Map(),FAILED='yoga2.llm.webFailed';
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,String(v)),removeItem:k=>kept.delete(k)}});
 let wanted=true;const loads=[],h=harness(()=>({phase:'error',enable:o=>loads.push({...o,failed:[...kept.keys()].filter(k=>k===FAILED).length})}),undefined,undefined,undefined,{aiWanted:()=>wanted});
 try{
  const input=h.element('local-ai-file'),file={name:'m-web.litertlm',size:5},pick=f=>{input.files=f?[f]:[];input.value='C:/fakepath/m';input.listeners.change();},fail=()=>kept.set(FAILED,'["web@0.0.0"]');
  pick(null);assert.equal(loads.length,0,'nothing chosen');
  fail();pick(file);assert.equal(loads.at(-1).modelFile,file);assert.equal(loads.at(-1).failed,0,'what failed before is tried again');assert.equal(input.value,'','the same file can be chosen again');
  fail();h.element('local-ai-redownload').listeners.click();assert.equal(loads.at(-1).reset,true);assert.equal(loads.at(-1).failed,0);
  let stopped=false;h.element('local-ai-file-pick').listeners.click({preventDefault(){stopped=true;}});assert.equal(stopped,false,'the browser\'s own picker opens');assert.equal(loads.length,2);
  wanted=false;pick(file);assert.equal(loads.length,2,'in the town no model is loaded');wanted=true;h.panel.startAI();assert.equal(loads.at(-1).modelFile,file);
 }finally{h.close();if(was)Object.defineProperty(globalThis,'localStorage',was);else delete globalThis.localStorage;}
});
test('issue 1577: a voice that fails at once is asked twice for a cue, not at every moment until the next one', async t => { t.mock.timers.enable({apis:['setTimeout']});
 const h=harness();try{
  let answered=0;const fail=()=>{for(;answered<h.spoken.length;answered++)h.spoken[answered].onerror({error:'network'});};
  h.dispatch({type:'play'});for(let i=0;i<50;i++){fail();h.dispatch({type:'tick',delta:.1});await pass(t,100);}
  assert.equal(h.state.playing,true);assert.deepEqual(h.spoken.map(u=>u.text===h.spoken[0].text),[true,true]);
  h.state.time=6;h.dispatch({type:'tick',delta:.1});assert.equal(h.spoken.length,3,'the next cue is tried');assert.notEqual(h.spoken[2].text,h.spoken[0].text);
 }finally{h.close();}
});
test('issue 1985: the box is empty once the sentence is taken, so the next one is not typed after it; its examples are understood',async()=>{
 const h=harness();try{
  ask(h,'怎麼呼吸');assert.equal(h.element('voice-input').value,'');
  const {readFileSync}=await import('node:fs'),{classifyUtterance}=await import('../src/coach/talk/voice-intents.js'),told=readFileSync('src/index.html','utf8').match(/id="voice-input"[^>]*placeholder="例如：([^"]+)"/)[1].split('、');
  assert.ok(told.length>1);for(const t of [...told,'今天怎麼練'])assert.notEqual(classifyUtterance(t),'unknown',t);
 }finally{h.close();}
});
test('issue 2150: asked politely it is the same command, with no AI; a question about it is not',()=>{
 for(const text of ['可以暫停一下嗎','能不能暫停','我要暫停一下','麻煩暫停好嗎？']){const h=harness();try{h.dispatch({type:'play'});ask(h,text);h.spoken.at(-1).onend?.();assert.equal(h.state.playing,false,text);}finally{h.close();}}
 const h=harness();try{h.dispatch({type:'play'});const speed=h.state.speed;ask(h,'呼吸要慢一點嗎');assert.equal(h.state.speed,speed);ask(h,'可以再慢一點嗎');assert.ok(h.state.speed<speed);}finally{h.close();}
});
test('issue 2150: in the apps a whole command is done by the rules, not guessed by the AI; while it loads, what the rules know is answered; outside yoga, what can be said there',async()=>{
 globalThis.__yoga2AIControl=true;const commands=[],wait=async()=>{for(let i=0;i<3;i++)await new Promise(r=>setTimeout(r,0));};
 const ai=ready=>()=>({phase:ready?'ready':'loading',ready,diagnostics:{},disable(){},cancelReply(){},enable(){},command:text=>{commands.push(text);return Promise.resolve(null);},ask:()=>Promise.resolve('聊天回答')});
 try{
  let h=harness(ai(true));try{h.dispatch({type:'play'});ask(h,'還剩多久');await wait();assert.match(h.spoken.at(-1).text,/秒|分/);ask(h,'關閉受力點');await wait();ask(h,'重來');await wait();assert.deepEqual(commands,[]);ask(h,'今天練得真開心');await wait();assert.deepEqual(commands,['今天練得真開心']);}finally{h.close();}
  h=harness(ai(false));try{ask(h,'怎麼呼吸');assert.match(h.spoken.at(-1).text,/呼吸|吸氣|吐氣/);assert.doesNotMatch(h.spoken.at(-1).text,/AI 還在準備/);}finally{h.close();}
  h=harness(ai(false),undefined,undefined,undefined,{play:{setMode:()=>'',active:()=>true,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>false}});try{ask(h,'這裡是哪裡');assert.match(h.spoken.at(-1).text,/回瑜伽館/);}finally{h.close();}
 }finally{delete globalThis.__yoga2AIControl;}
});
test('issue 2150: 「離開瑜伽館」 while the AI thinks: she goes, and the old answer is not said',async()=>{
 let answer;const modes=[];const ai={phase:'ready',ready:true,diagnostics:{},disable(){},cancelReply(){},command:()=>Promise.resolve(null),ask:()=>new Promise(r=>{answer=r;})};
 const h=harness(()=>ai,undefined,undefined,undefined,{play:{setMode:on=>{modes.push(on);return '好，出門。';},active:()=>false,run:()=>null,speech(){},level:()=>null,levels:()=>[],inLevel:()=>false}});try{
  ask(h,'今天練得真開心');for(let i=0;i<3;i++)await new Promise(r=>setTimeout(r,0));ask(h,'我要離開瑜伽館');for(let i=0;i<3;i++)await new Promise(r=>setTimeout(r,0));assert.deepEqual(modes,[true]);
  answer?.('聊天回答');for(let i=0;i<3;i++)await new Promise(r=>setTimeout(r,0));assert.ok(!h.spoken.some(s=>s.text==='聊天回答'));
 }finally{h.close();}
});
test('issue 2150: the menu says 「仍在聆聽」 only while she can hear: not before the microphone is on, refused, or with the camera gone',()=>{
 const h=harness();try{
  const status=()=>h.element('voice-status').textContent,wrong=h.element('voice-input-error'),say=()=>{h.panel.primeAudio?.();ask(h,'關鍵要領');const u=h.spoken.at(-1);u.onstart();const during=status();u.onend();return [during,status()];};
  for(const words of say())assert.doesNotMatch(words,/仍在聆聽/,'never turned on'); assert.match(status(),/語音輸入沒開/);
  h.panel.enableListening();assert.match(say()[0],/仍在聆聽/);
  h.panel.cameraGone(true);for(const words of say())assert.match(words,/相機沒開，聽不到你說話/);h.panel.cameraGone(false);
  h.recognitions.at(-1).onerror({error:'not-allowed'});assert.equal(wrong.hidden,false);for(const words of say())assert.doesNotMatch(words,/仍在聆聽/);
  h.panel.enableListening();assert.equal(wrong.hidden,true);assert.match(say()[1],/仍在聆聽|正在聽/);
 }finally{h.close();}
});
test('issue 2150: before anything was started the menu does not say that she is getting ready to speak: without the AI she never is',async()=>{
 const {readFileSync}=await import('node:fs');for(const f of ['../src/index.html','../index.html']){const [,first]=/id="voice-status"[^>]*>([^<]*)</.exec(readFileSync(new URL(f,import.meta.url),'utf8'));assert.doesNotMatch(first,/正在準備/);assert.match(first,/按上面的麥克風/);assert.match(readFileSync(new URL(f,import.meta.url),'utf8'),/id="media-start"/);}
});
test('issue 2150: while another app has a call the menu says why she does not listen, 「關閉聆聽」 is the button, and no level tells the person to speak',async()=>{
 let call=false;const h=harness(undefined,undefined,undefined,undefined,{micLent:()=>call});try{
  const status=()=>h.element('voice-status').textContent,button=()=>h.element('voice-toggle').textContent;
  h.panel.enableListening();h.recognitions.at(-1).onstart?.();call=true;h.panel.disableListening();
  assert.match(status(),/別的 App 正在通話或播放聲音，先不聽/);assert.equal(button(),'關閉聆聽','a press turns the wish over: it is on');
  call=false;h.panel.cameraGone(false);assert.doesNotMatch(status(),/別的 App/);h.panel.enableListening();h.recognitions.at(-1).onstart?.();assert.equal(button(),'關閉聆聽');h.panel.disableListening();assert.equal(button(),'開啟聆聽');
  const {readFileSync}=await import('node:fs');assert.match(readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),/hears: \(\) => defaultMedia\?\.hears !== false && !soundSession\.call/);
 }finally{h.close();}
});
test('issue 3041: 「暫停」 written down as the name 「鄭婷」 stops the lesson; a sentence about somebody of that name does not', () => {
 for(const [says,plays] of [['鄭婷',false],['郑婷。',false],['鄭婷昨天去看電影',true],['我的朋友鄭婷',true]]){const h=harness();try{h.dispatch({type:'play'});h.state.time=5;ask(h,says);h.spoken.at(-1)?.onstart?.();h.spoken.at(-1)?.onend?.();assert.equal(h.state.playing,plays,says);}finally{h.close();}}
});
test('issue 2639: she asks 「你不舒服嗎？」: 「有」 is told to rest and get help, the lesson waits; 「沒事」 goes on with it; half a minute later neither is an answer; issue 2637: 瑜珈 is 瑜伽', t => {
 for(const [says,want,plays] of [['有一點',/坐下來休息.*找人陪/,false],['沒事了',/沒事就好.*繼續/,true],['我很好',/沒事就好/,true]]){
  const h=harness();try{h.dispatch({type:'play'});h.state.time=5;ask(h,'我好像怪怪的');assert.equal(h.state.playing,false);assert.match(h.spoken.at(-1).text,/你不舒服嗎？.*說「沒事」/);
   ask(h,says);assert.match(h.spoken.at(-1).text,want,says);h.spoken.at(-1).onstart();h.spoken.at(-1).onend();assert.equal(h.state.playing,plays,says);}finally{h.close();}
 }
 const h=harness();try{h.dispatch({type:'play'});h.state.time=5;ask(h,'我好像怪怪的');const now=performance.now()+31000;t.mock.method(performance,'now',()=>now);ask(h,'有一點');assert.doesNotMatch(h.spoken.at(-1).text,/坐下來休息/);
  ask(h,'開始瑜珈');assert.equal(h.element('voice-transcript').textContent.includes('珈'),false);}finally{h.close();}
});
