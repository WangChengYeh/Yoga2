import test from 'node:test';
import assert from 'node:assert/strict';
import {speechMs} from '../src/devices/sound-out/speaker.js';
import {HintSpeechRouter,hintSpeechPreferences,validHintExplanation} from '../src/coach/talk/hint-speech.js';
function harness(policy={intervalMs:15000,cooldownMs:20000}){
 let now=0,hint=null,enabled=true,busy=false;const spoken=[],requests=[],published=[];let cancelled=0,speechCancelled=0;
 const ai={ready:true,answerMs:800,explainHint(h,stats){return new Promise(resolve=>requests.push({h,stats,resolve}));},cancelGuidance(){cancelled++;}};
 const router=new HintSpeechRouter({getHint:()=>hint,now:()=>now,enabled:()=>enabled,canSpeak:()=>!busy,canExplain:()=>!busy,ai,speak:text=>{spoken.push(text);return true;},cancelSpeech:()=>speechCancelled++,publish:(h,t)=>{published.push({h,t});return true;},getState:()=>({time:8,playing:true}),getPolicy:()=>policy,setTimer:()=>1,clearTimer(){}});
 return {router,spoken,requests,published,ai,get cancelled(){return cancelled;},get speechCancelled(){return speechCancelled;},sample(at,id='left-elbow-bent',generation=1){now=at;hint={id,code:id,message:'手肘可在舒適範圍內伸展。',kind:'hint',timestamp:at,expiresAt:at+1500,context:{scope:'reach-hold:true',generation},values:{error:40,measured:140,target:180}};router.tick();},poll(){router.tick();},set enabled(v){enabled=v;},set busy(v){busy=v;},clear(at){now=at;hint=null;router.tick();},expire(at){now=at;router.tick();}};
}
test('high-rate repeated fixed corrections produce one local TTS and one aggregate LLM request',()=>{
 const h=harness();h.sample(0);h.router.speechStarted();h.router.speechEnded();for(let t=200;t<=10000;t+=200)h.sample(t);
 assert.equal(h.spoken.length,1);assert.equal(h.requests.length,1);assert.ok(h.requests[0].stats.samples>3);assert.equal(h.router.diagnostics.queueSize,0);assert.equal(h.router.diagnostics.ttsPlayed,1);
});
test('render/display polling never counts as independent sensor observations',()=>{
 const h=harness();h.sample(0);for(let i=0;i<1000;i++)h.poll();assert.equal(h.router.diagnostics.generated,1);assert.equal(h.requests.length,0);
});
test('delayed explanation uses a fresh TTL and the speech interval while correction remains current',async()=>{
 const h=harness();for(const t of [0,1000,2000,3000])h.sample(t);h.requests[0].resolve('影像中的手肘角度與參考值有差距，請維持舒適幅度。');await new Promise(r=>setImmediate(r));
 assert.equal(h.published.length,1);assert.equal(h.published[0].h.expiresAt,4500);assert.equal(h.router.diagnostics.pendingSpeech,true);assert.equal(h.spoken.length,1);
 h.router.speechEnded();for(let t=4000;t<=31000;t+=1000)h.sample(t);assert.equal(h.spoken.length,2);assert.equal(h.router.diagnostics.pendingSpeech,false);assert.equal(h.requests.length,1);
});
test('changed/expired/paused hints cancel output, invalidate replies and retain a single flight',async()=>{
 const h=harness({intervalMs:1000,cooldownMs:20000});for(const t of [0,1000,2000,3000])h.sample(t);const stale=h.requests[0];
 h.sample(4000,'right-elbow-bent',2);for(const t of [5000,6000,7000])h.sample(t,'right-elbow-bent',2);assert.equal(h.requests.length,1);assert.equal(h.cancelled,1);
 stale.resolve('保持舒適幅度，自然呼吸。');await new Promise(r=>setImmediate(r));assert.equal(h.published.length,0);assert.equal(h.router.diagnostics.pendingLLM,false);
 h.expire(9000);assert.equal(h.router.diagnostics.aggregate,null);assert.ok(h.speechCancelled>=1);h.sample(10000);h.enabled=false;h.poll();assert.equal(h.router.diagnostics.aggregate,null);
});
test('user-priority busy state does not enqueue auto speech/LLM, cooldown spans semantic changes',async()=>{
 const h=harness({intervalMs:1000,cooldownMs:20000});h.busy=true;for(const t of [0,1000,2000,3000])h.sample(t);assert.equal(h.spoken.length,0);assert.equal(h.requests.length,0);
 h.busy=false;h.sample(4000);h.requests[0].resolve(null);await new Promise(r=>setImmediate(r));
 for(const t of [5000,6000,7000,8000])h.sample(t,'right-arm-elevation',2);assert.equal(h.requests.length,1);
 h.sample(24000,'right-arm-elevation',2);assert.equal(h.requests.length,2);assert.equal(h.router.diagnostics.queueSize,0);
});
test('automatic explanation validation and preferences reject unsafe/new movement text',()=>{
 for(const text of ['姿勢正確，繼續。','換邊並向後仰。','下蹲十次。','左手上舉。','轉成 90 度。','abc'])assert.equal(validHintExplanation(text),null);
 assert.ok(validHintExplanation('影像角度有差距，請維持舒適幅度。'));
 let saved;const p=hintSpeechPreferences(()=>({getItem:()=>null,setItem:(_,v)=>saved=v}));assert.equal(p.value.intervalMs,7000,'7 s by default (issue 1445)');p.set({intervalMs:10000,cooldownMs:60000});assert.match(saved,/60000/);p.set({intervalMs:1});assert.equal(p.value.intervalMs,7000);p.set({intervalMs:15000});assert.equal(p.value.intervalMs,15000,'the others stay');
});
test('the same correction: said, said again after 30 s, then not again until the pose changes or the person speaks',()=>{
 const h=harness({intervalMs:10000,cooldownMs:20000});h.router.canExplain=()=>false;
 const run=(from,to,id)=>{for(let t=from;t<=to;t+=500){h.sample(t,id,Math.floor(t/2000));h.router.speechEnded();}};
 run(0,29000);assert.equal(h.spoken.length,1);
 run(29500,31000);assert.equal(h.spoken.length,2);
 run(31500,120000);assert.equal(h.spoken.length,2);
 h.router.allowAgain();run(120500,121000);assert.equal(h.spoken.length,3);
 run(121500,160000,'other');run(181000,182000);assert.equal(h.spoken.at(-1),'手肘可在舒適範圍內伸展。');
});
// One correction at a time, whole: said(h) hands the router a hint as the camera's readings do.
function talk(){
 let now=0,hint=null,left=Infinity;const asked=[],cut=[];let on=null;
 const router=new HintSpeechRouter({getHint:()=>hint,now:()=>now,timeLeft:()=>left,canSpeak:over=>over?Boolean(on):!on,speak:(text,{over})=>{if(over&&on)cut.push(on);on=text;asked.push(text);},cancelSpeech:()=>{if(on)cut.push(on);on=null;},getState:()=>({}),getPolicy:()=>({intervalMs:7000,cooldownMs:20000}),setTimer:()=>1,clearTimer(){}});
 return {router,asked,cut,set left(v){left=v;},end(){on=null;router.speechEnded();},at(ms,code,{kind='hint',scope='hold:true',warning=false}={}){now=ms;hint=code&&{id:code,code,message:code,kind,warning,timestamp:ms,expiresAt:ms+1500,context:{scope,generation:ms}};router.tick();}};
}
test('issue 1445: she ends the correction she is on while others or 「正在確認動作」 come in the same hold; right, gone or another hold, she stops',()=>{
 const still={kind:'info'};
 for(const [what,...last] of [['the pose is right','reach-matched',{kind:'observed'}],['no reading',null],['another hold','stabilizing',{kind:'info',scope:'next:true'}]]){
  const h=talk();h.at(0,'elbow');h.at(300,'stabilizing',still);h.at(1200,'knee');h.at(1500,'stabilizing',still);h.at(2400,'elbow');
  assert.deepEqual([h.asked,h.cut],[['elbow'],[]],'not stopped');h.at(2700,...last);assert.deepEqual(h.cut,['elbow'],what);
 }
});
test('issue 1445: one reading in which a wrist is not seen does not stop the correction; the person gone from the picture does',()=>{
 const gone={kind:'setup'},h=talk();h.at(0,'elbow');h.at(500,'uncertain',gone);h.at(900,'elbow');h.at(1400,'uncertain',gone);h.at(1900,'stabilizing',{kind:'info'});h.at(2400,'elbow');
 assert.deepEqual([h.asked,h.cut],[['elbow'],[]]);h.at(3000,'missing',gone);h.at(3500,'missing',gone);assert.deepEqual(h.cut,[]);h.at(4300,'missing',gone);assert.deepEqual(h.cut,['elbow']);
});
test('issue 1445: a correction that was cut is not taken as said: it comes again without waiting 30 s; one heard whole waits',()=>{
 const h=talk();h.at(0,'elbow');h.at(1000,'reach-matched',{kind:'observed'});h.at(8000,'elbow');assert.deepEqual(h.asked,['elbow','elbow']);
 h.end();h.at(16000,'elbow');assert.equal(h.asked.length,2);h.at(38500,'elbow');assert.equal(h.asked.length,3);
 h.end();for(let t=43000;t<=69000;t+=5000)h.at(t,'elbow');assert.equal(h.asked.length,3,'twice whole is enough');
});
test('issue 1966: put right, and off again in the next hold: said there too; in the same hold it waits',()=>{
 const h=talk(),right={kind:'observed'};h.at(0,'elbow');h.end();h.at(4000,'reach-matched',right);h.at(9000,'elbow');h.at(14000,'elbow');assert.equal(h.asked.length,1);
 h.at(16000,'reach-matched',right);h.at(22000,'elbow',{scope:'next:true'});assert.equal(h.asked.length,2);h.end();h.at(30000,'elbow',{scope:'third:true'});assert.equal(h.asked.length,2,'not put right between them: as before');
});
// 扭轉課程, too small a turn all through: 「上半身往左轉」 at 31 s of 左右扭轉, and in the 12 s of 進階左右扭轉's first hold only on the screen, while the person looks to the side.
test('issue 2150: the same correction in the next movement is said there too; in the same movement it waits its 30 s',()=>{
 let now=0,move='1:y1-twist-both',scope='a:true';const spoken=[],say='上半身往左轉。',router=new HintSpeechRouter({getMove:()=>move,getHint:()=>({id:'joint-turn',code:'joint-turn',say,message:say,kind:'hint',timestamp:now,expiresAt:now+1500,context:{scope,generation:1}}),getPolicy:()=>({intervalMs:7000,cooldownMs:20000}),getState:()=>({}),speak:x=>{spoken.push(now);return true;},now:()=>now,setTimer:()=>1,clearTimer(){}});
 const to=ms=>{for(;now<=ms;now+=250)router.tick();router.speechEnded();};to(5000);scope='b:true';to(12000);assert.deepEqual(spoken,[0],'the next hold of the same movement');
 move='2:y1-twist-deep';scope='c:true';to(20000);assert.equal(spoken.length,2);to(24000);assert.equal(spoken.length,2);
});
test('issue 1445: what can hurt is said at once in place of a correction, and no correction stops it',()=>{
 const h=talk();h.at(0,'elbow');h.at(900,'knees-in',{warning:true});assert.deepEqual([h.asked,h.cut],[['elbow','knees-in'],['elbow']]);
 h.at(1200,'elbow');h.at(1500,'foot-on-knee',{warning:true});assert.deepEqual(h.cut,['elbow'],'the warning goes on');
 h.end();h.at(8200,'elbow');assert.equal(h.asked.at(-1),'elbow','the one it cut comes again');
});
test('issue 1445: a correction that cannot end before the hold does is not begun; a warning is',()=>{
 const h=talk(),text='左膝彎曲幅度再調整，對齊腳尖方向。';h.left=speechMs(text)-100;h.at(0,text);assert.equal(h.asked.length,0);h.at(300,'knees-in',{warning:true});assert.equal(h.asked.length,1);
 h.end();h.left=speechMs(text)+500;h.at(8000,text);assert.equal(h.asked.length,2);
});
test('issue 1445: the AI is asked for a reason only when its own last answer took a second at most; not measured yet, it is not asked',()=>{
 for(const [ms,asks] of [[null,0],[1000,1],[1001,0]]){const h=harness();h.ai.answerMs=ms;for(let t=0;t<=4000;t+=500)h.sample(t);assert.equal(h.requests.length,asks,String(ms));}
});
test('issue 1985: put right, the same joint has another sentence: it is said once it holds; a steady one is said again after 30 s',()=>{
 let now=0,hint=null;const spoken=[],router=new HintSpeechRouter({getHint:()=>hint,now:()=>now,speak:text=>{spoken.push([now,text]);return true;},canExplain:()=>false,getPolicy:()=>({intervalMs:7000,cooldownMs:20000}),setTimer:()=>1,clearTimer(){}});
 const see=(to,say)=>{for(;now<=to;now+=500){hint={id:'joint-lsh',code:'joint-lsh',say,message:say,kind:'hint',timestamp:now,expiresAt:now+1500,context:{scope:'child:hold',generation:1},values:{error:30}};router.tick();router.speechEnded();}};
 see(4000,'臀部往後坐一點');see(4500,'上半身再低一點');see(9000,'臀部往後坐一點');assert.deepEqual(spoken.map(s=>s[1]),['臀部往後坐一點'],'one reading is no change');
 see(20000,'上半身再低一點');assert.equal(spoken.length,2);assert.equal(spoken[1][1],'上半身再低一點');see(39000,'上半身再低一點');assert.equal(spoken.length,2);see(60000,'上半身再低一點');assert.equal(spoken.length,3);see(120000,'上半身再低一點');assert.equal(spoken.length,3);
});
test('issue 2150: the same words for the other leg are another correction: 「前膝…」 on the second side is said too',()=>{
 let now=0,limb='left';const spoken=[],say='前膝對齊第二腳趾，不要往內倒。',router=new HintSpeechRouter({getHint:()=>({id:'k',code:'k',say,message:say,limb,warning:true,kind:'hint',timestamp:now,expiresAt:now+1500,context:{scope:'warrior:hold',generation:1},values:{error:30}}),now:()=>now,speak:text=>{spoken.push(now);return true;},canExplain:()=>false,getPolicy:()=>({intervalMs:7000,cooldownMs:20000}),setTimer:()=>1,clearTimer(){}});
 const see=to=>{for(;now<=to;now+=500){router.tick();router.speechEnded();}};
 see(12000);assert.equal(spoken.length,1);limb='right';see(24000);assert.equal(spoken.length,2);limb=null;
});
test('issue 2659: only a device that answers within a second explains, and the menu says so with the same number',async()=>{
 const {EXPLAIN_WITHIN_MS}=await import('../src/coach/talk/hint-speech.js'),{readFileSync}=await import('node:fs'),{SETTINGS}=await import('../src/flow/remote-menu.js');
 const html=readFileSync(new URL('../src/index.html',import.meta.url),'utf8'),within=new RegExp(`${EXPLAIN_WITHIN_MS/1000} 秒內`);
 const options=html.slice(html.indexOf('id="hint-speech-options"'),html.indexOf('id="local-ai-options"')),guidance=html.slice(html.indexOf('class="guidance-options"'),html.indexOf('id="guidance-status"'));
 for(const words of [options,guidance,SETTINGS.ai_prompt_seconds[1]])assert.match(words,within);
});
