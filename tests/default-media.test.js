import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setupDefaultMedia} from '../src/flow/default-media.js';
import {mediaWishStore} from '../src/devices/platform/media-wish.js';
function harness({hidden=false,cameraError=false,voiceError=false,voiceHooks={},extra={}}={}){
 const nodes=new Map(),events={},calls=[],errors=[];let cameraState={phase:'idle',open:false},voiceState={phase:'off',active:false};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cameraState;},start(){calls.push('camera');cameraState={phase:'requesting',open:false};if(cameraError){cameraState={phase:'error',open:false};return Promise.reject(new Error('camera blocked'));}return new Promise(()=>{});}};
 const voice={get mediaStatus(){return voiceState;},enableListening(){calls.push('voice');voiceState={phase:'starting',active:false};if(voiceError){voiceState={phase:'error',active:false};throw new Error('gesture required');}},...voiceHooks};
 const controller=setupDefaultMedia({document,camera,voice,wishStore:mediaWishStore(()=>({getItem:()=>'on',setItem(){}})) /* the person said yes before */,onError:e=>errors.push(e),...extra});
 return {controller,document,events,calls,errors,node,setCamera:s=>cameraState=s,setVoice:s=>voiceState=s,click:()=>node('media-start').listeners.click({type:'click'})};
}
test('page defaults start camera and voice synchronously, without waiting for model downloads',()=>{
 const h=harness();assert.deepEqual(h.calls,['camera','voice']);assert.equal(h.controller.attempted,true);assert.equal(h.node('media-startup').hidden,false);assert.match(h.node('media-start-status').textContent,/等待相機權限/);
 h.click();assert.deepEqual(h.calls,['camera','voice'],'pending requests must not duplicate prompts');h.controller.dispose();
});
test('granted inputs hide startup controls; manually closed inputs are never automatically reopened',()=>{
 const h=harness();h.setCamera({phase:'active',open:true});h.setVoice({phase:'listening',active:true});h.controller.refresh();assert.equal(h.node('media-startup').hidden,true);
 h.setCamera({phase:'idle',open:false});h.controller.refresh();assert.equal(h.calls.length,2);assert.equal(h.node('media-startup').hidden,false);
 h.click();assert.deepEqual(h.calls,['camera','voice','camera'],'retry only the input that is off');h.controller.dispose();
});
test('blocked camera does not prevent starting voice; errors keep click-to-enable path available',async()=>{
 const h=harness({cameraError:true,voiceError:true});await Promise.resolve();assert.deepEqual(h.calls,['camera','voice']);assert.equal(h.errors.length,2);assert.equal(h.node('media-startup').hidden,false);
 h.click();assert.deepEqual(h.calls,['camera','voice','camera','voice']);await Promise.resolve();h.controller.dispose();
});
test('initial hidden page waits until first foreground; back from the background the wish reopens them (issue 219)',()=>{
 const h=harness({hidden:true});assert.equal(h.calls.length,0);assert.equal(h.controller.attempted,false);
 h.document.hidden=false;h.events.visibilitychange();assert.deepEqual(h.calls,['camera','voice']);
 h.document.hidden=true;h.setCamera({phase:'idle',open:false});h.setVoice({phase:'off',active:false});h.events.visibilitychange();h.document.hidden=false;h.events.visibilitychange();assert.deepEqual(h.calls,['camera','voice','camera','voice']);
 h.controller.dispose();h.click();assert.equal(h.calls.length,4);
});


test('AI defaults on once; gesture prepares output without restarting active inputs or duplicating model preparation',()=>{
 let aiStarts=0,primes=0;const h=harness({voiceHooks:{enableAI(){aiStarts++;},primeAudio(){primes++;}}});
 assert.equal(aiStarts,1);assert.equal(primes,0,'no automatic silent speech before a click');
 h.setCamera({phase:'active',open:true});h.setVoice({phase:'listening',active:true,outputBlocked:true});h.controller.refresh();assert.equal(h.node('media-startup').hidden,false);assert.match(h.node('media-start-status').textContent,/語音輸出待啟用/);
 h.click();assert.equal(primes,1);assert.equal(aiStarts,1);assert.equal(h.calls.length,2);
 h.setVoice({phase:'listening',active:true,outputBlocked:false});h.controller.refresh();assert.equal(h.node('media-startup').hidden,true);
 h.events.click();assert.equal(primes,2);h.document.hidden=true;h.events.click();assert.equal(primes,2);h.controller.dispose();
});

test('entry starts AI without requesting a greeting before model activation',()=>{
 const calls=[];const h=harness({voiceHooks:{welcome(){calls.push('welcome');},enableAI(){calls.push('AI');}}});assert.deepEqual(calls,['AI']);
 h.click();assert.deepEqual(calls,['AI']);h.controller.dispose();
});
test('no premature welcome attempt can block standard AI initialization',()=>{
 let ai=0;const h=harness({voiceHooks:{welcome(){throw new Error('speech blocked');},enableAI(){ai++;}}});assert.equal(ai,1);assert.equal(h.errors.length,0);h.controller.dispose();
});

test('explicit greeting button stays visible after permissions until welcome completes and avoids capture/bubble double activation',()=>{
 let primes=0;const h=harness({voiceHooks:{primeAudio(){primes++;}}});
 h.setCamera({phase:'active',open:true});h.setVoice({phase:'listening',active:true,welcomePending:true});h.controller.refresh();assert.equal(h.node('media-startup').hidden,true);assert.equal(h.node('coach-hello').hidden,false);
 h.events.click({target:{closest:()=>true}});assert.equal(primes,0);h.node('coach-hello').listeners.click({type:'click'});assert.equal(primes,1);assert.equal(h.calls.length,2);
 h.setVoice({phase:'speaking',active:true,welcomePending:true,welcoming:true});h.controller.refresh();assert.equal(h.node('coach-hello').disabled,true);
 h.setVoice({phase:'listening',active:true,welcomePending:false});h.controller.refresh();assert.equal(h.node('coach-hello').hidden,true);h.controller.dispose();
});

test('no 重試聲音 button (issue 219); retrying audio never restarts camera, recognition, or AI',()=>{
 let retry=0,warm=0;const h=harness({voiceHooks:{primeAudio(){retry++;},prepareAudio(){warm++;}}});h.setVoice({phase:'error',active:true,outputBlocked:true,audioRetry:true,welcomePending:true});h.controller.refresh();
 assert.equal(h.node('audio-retry').hidden,true);assert.equal(h.node('coach-hello').hidden,true);
 h.events.click({target:{closest:()=>null}});assert.equal(warm,1);assert.equal(retry,0);
 h.events.click({target:{closest:()=>true}});h.node('audio-retry').listeners.click();assert.equal(retry,1);assert.deepEqual(h.calls,['camera','voice']);h.controller.dispose();
});

test('first-interaction greeting is shown as activation, not an automatic playback failure',()=>{
 const h=harness();h.setVoice({phase:'awaiting-gesture',active:true,outputBlocked:true,needsGesture:true,activationWelcome:true,audioRetry:true,welcomePending:true});h.controller.refresh();assert.equal(h.node('audio-retry').hidden,true,'issue 219: no button; a tap anywhere greets');h.controller.dispose();
});
test('issue 219: the person turning the camera off keeps it off, and the microphone as it is; refused, it is off too (issue 2774)',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const nodes=new Map(),events={},calls=[];let cam={phase:'active',open:true},mic={phase:'listening',active:true,wanted:true};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cam;},start(){calls.push('camera');cam={phase:'requesting',open:false};return new Promise(()=>{});},stop(){calls.push('camera-stop');cam={phase:'idle',open:false};}};
 const voice={get mediaStatus(){return mic;},enableListening(){calls.push('voice');mic={phase:'starting',active:false,wanted:true};},disableListening(){calls.push('voice-stop');mic={phase:'off',active:false,wanted:false};}};
 const wishStore=mediaWishStore(()=>storage);
 const c=setupDefaultMedia({document,camera,voice,wishStore,setInterval:()=>null});
 assert.deepEqual(calls,[]);
 node('camera-toggle').listeners.click();camera.stop();c.check();assert.equal(c.wish,false);assert.ok(!calls.includes('voice-stop'));
 document.hidden=true;events.visibilitychange();document.hidden=false;events.visibilitychange();assert.ok(!calls.includes('camera'),'off stays off');
 node('media-start').listeners.click({type:'click'});assert.equal(c.wish,true);assert.equal(calls.at(-1),'camera');
 cam={phase:'error',open:false,error:'NotAllowedError'};c.check();assert.equal(c.wish,false,'refused: off');
 assert.equal(node('camera-toggle').dataset.look,'off','crossed out');
 c.dispose();
});

test('the camera turned off stays closed: nothing asks again',()=>{
 const h=harness();h.setVoice({phase:'listening',active:true});h.setCamera({phase:'active',open:true});h.controller.set(false);h.setCamera({phase:'idle',open:false});const n=h.calls.length;
 h.controller.check();h.controller.check();assert.equal(h.calls.length,n);assert.equal(h.controller.wish,false);h.controller.dispose();
});

// Issue 1428 「麥克風可以獨立關閉，不用跟camera 同步」; ChengYeh, 2027-01-01: 「看不到嘴巴，就只靠mic」: the camera's button is the camera's alone.
test('issue 1428: each button turns its own: the microphone alone, the camera alone, either with the other off', () => {
 const h=harness();const stops=[];h.controller.dispose();
 const v=h.controller; // a fresh one with a voice that records its stop
 const nodes=new Map(),events={},calls=[];let cam={phase:'active',open:true},mic={phase:'listening',active:true};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{listeners:{},attributes:{},dataset:{},addEventListener(type,fn){this.listeners[type]=fn;},setAttribute(k,val){this.attributes[k]=val;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cam;},start(){calls.push('camera');cam={phase:'active',open:true};return Promise.resolve();},stop(){calls.push('camera-stop');cam={phase:'idle',open:false};}};
 const voice={get mediaStatus(){return mic;},enableListening(){calls.push('voice');mic={phase:'listening',active:true};},disableListening(){calls.push('voice-stop');mic={phase:'off',active:false};}};
 const c=setupDefaultMedia({document,camera,voice,wishStore:mediaWishStore(()=>({getItem:()=>'on',setItem(){}})),everyMs:1e9});const tap=id=>node(id).listeners.click({type:'click'});
 tap('mic-toggle');assert.deepEqual(calls.slice(-1),['voice-stop'],'the microphone alone');assert.equal(cam.open,true,'the camera stays');assert.equal(c.micWish,false);assert.equal(node('mic-toggle').dataset.look,'off');assert.equal(node('camera-toggle').dataset.look,'on');
 c.check();assert.equal(mic.active,false,'and stays closed');
 tap('mic-toggle');assert.equal(mic.active,true,'on again');
 tap('camera-toggle');assert.equal(cam.open,false);assert.equal(mic.active,true,'the camera off: the microphone goes on');assert.equal(node('mic-toggle').dataset.look,'on');assert.equal(c.hears,true);
 tap('mic-toggle');assert.equal(mic.active,false);assert.equal(c.hears,false);tap('mic-toggle');assert.equal(mic.active,true,'on with the camera off');assert.equal(cam.open,false,'which stays off');
 tap('camera-toggle');assert.equal(cam.open,true);assert.equal(mic.active,true);
 c.setMic(false);c.check();assert.equal(mic.active,false,'「停止聆聽」: the microphone alone');assert.equal(cam.open,true);c.dispose();
});
test('issue 1428: a microphone that was shut only because the camera was off does not open by itself after the update; once its wish is its own, it is kept', () => {
 const at=(wish,own)=>{const mic={value:true,set(v){this.value=v;}},o={value:own,set(v){this.value=v;}},h=harness({extra:{wishStore:{value:wish,decided:true,set(v){this.value=v;}},micStore:mic,micOwn:o}});h.controller.dispose();return [mic.value,o.value];};
 assert.deepEqual(at(false,false),[false,true]);assert.deepEqual(at(true,false),[true,true]);assert.deepEqual(at(false,true),[true,true]);
});


test('issue 2122: a computer without a camera is not asked for one every few seconds; its button says so; coming back or turning it on asks once more', () => {
 const h=harness(),cameras=()=>h.calls.filter(c=>c==='camera').length;h.node('camera-toggle').setAttribute=function(k,v){this[k]=v;};h.setCamera({phase:'error',open:false,error:'NotFoundError'});h.setVoice({phase:'listening',active:true});
 const real=Date.now;try{for(const s of [20,40,60]){Date.now=()=>real()+s*1000;h.controller.holdMic(false);}}finally{Date.now=real;}
 assert.equal(cameras(),1);h.controller.refresh();assert.equal(h.node('camera-toggle').dataset.look,'blocked');assert.match(h.node('camera-toggle')['aria-label'],/找不到相機/);
 h.controller.setCamera(false);h.controller.setCamera(true);assert.equal(cameras(),2);h.controller.dispose();
});
test('issue 2128: with the camera refused only its own button is crossed out: what is said is heard by the microphone alone', () => {
 const h=harness();h.node('mic-toggle').setAttribute=function(k,v){this[k]=v;};h.setVoice({phase:'listening',active:true});h.setCamera({phase:'active',open:true});h.controller.refresh();
 assert.equal(h.node('mic-toggle').dataset.look,'on');assert.equal(h.controller.hears,true);
 h.setCamera({phase:'error',open:false,error:'NotAllowedError'});h.controller.refresh();assert.equal(h.node('mic-toggle').dataset.look,'on');assert.equal(h.node('camera-toggle').dataset.look,'off');assert.equal(h.controller.hears,true);h.controller.dispose();
});
test('issue 2648: the camera that opened and could not read (its model did not come down) twice is not opened again by itself: the reason and 「再試一次」 stay, and a press tries again',async()=>{
 const h=harness({cameraError:true}),was=Date.now,settle=()=>new Promise(r=>setImmediate(r)),cams=()=>h.calls.filter(c=>c==='camera').length,again=h.node('camera-again');let t=was();Date.now=()=>t;
 try{await settle();h.controller.refresh();assert.equal(again.hidden,true,'once is nothing yet');
 for(let i=0;i<20;i++){t+=16000;h.controller.check();await settle();}assert.equal(cams(),2);assert.equal(again.hidden,false);
 h.events.click({target:{closest:()=>null}});await settle();assert.equal(cams(),2,'not at any tap');
 again.listeners.click();await settle();assert.equal(cams(),3);assert.equal(again.hidden,false,'failed again: it stays');
 h.setCamera({phase:'error',open:false,error:'NotReadableError'});assert.match(readFileSync(new URL('../src/index.html',import.meta.url),'utf8'),/id="camera-again"[^>]*hidden>[^<]+<b>再試一次/);
 }finally{Date.now=was;h.controller.dispose();}
});

// ChengYeh, 2026-12-27 (issue 2774): 「第一次打開時就問同不同意，不同意就關著，顯示禁止，點禁止的時候才在問一次」.
/** A phone: ask(what) → 'yes' | 'no' after the person has read it (2 s), 'silent': refused at once, no question on the screen. */
function phone(answer,{app='',saved=new Map(),behind=false /* Android: the page is hidden behind the question, and listening 「started」 before the answer */}={}){
 const nodes=new Map(),events={},asked=[],opened=[],told=[],was=globalThis.window;let at=1e6,c;const real=Date.now;Date.now=()=>at;
 globalThis.window={__yoga2App:app,...(app==='android'?{Yoga2SettingsNative:{open:()=>{opened.push(1);return true;}}}:{})};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{listeners:{},attributes:{},addEventListener(type,fn){this.listeners[type]=fn;},setAttribute(k,v){this.attributes[k]=v;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn},store=key=>mediaWishStore(()=>({getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}),key);
 let cam={phase:'idle',open:false},mic={phase:'off',active:false},pending=[];const said={}; // what the person answered, as the system keeps it
 const camera={get mediaStatus(){return cam;},start(){if(!said.camera||!behind)asked.push('camera');cam={phase:'requesting',open:false};return new Promise(done=>pending.push(['camera',a=>{cam=a==='yes'?{phase:'active',open:true}:{phase:'error',open:false,error:a==='gone'?'NotFoundError':'NotAllowedError'};done();}]));},stop(){cam={phase:'idle',open:false};}};
 const voice={get mediaStatus(){return mic;},enableListening(){if(!said.mic||!behind)asked.push('mic');mic=behind?{phase:'listening',active:true,asking:true}:{phase:'starting',active:false};pending.push(['mic',a=>{mic=a==='yes'?{phase:'listening',active:true}:{phase:'error',active:false,denied:true};c?.refresh();}]);},disableListening(){mic={phase:'off',active:false};},notice(text){told.push(text);c.refresh();/* her line changes the voice's state */}};
 c=setupDefaultMedia({document,camera,voice,wishStore:store('w'),micStore:store('m'),micOwn:{value:true,set(){}},setInterval:()=>null});
 const settle=async()=>{while(pending.length){const now=pending;pending=[];
  // Android: the questions are on the screen and hide the page; camera and listening stop (pose-panel.js, voice-panel.js away) and nobody hears the answers. Back in
  // front the panel listens again by itself, before this module is told, and whatever is asked for is answered at once by what was said.
  if(behind&&now.some(([what])=>!said[what])){c.check();document.hidden=true;const listened=mic.active;cam={phase:'idle',open:false};mic={phase:'off',active:false};events.visibilitychange();
   for(const [what] of now)if(!said[what]){at+=3000;said[what]=answer(what);}
   document.hidden=false;if(listened){mic={phase:'listening',active:true,asking:true};pending.push(['mic',a=>{mic=a==='yes'?{phase:'listening',active:true}:{phase:'error',active:false,denied:true};c?.refresh();}]);}events.visibilitychange();continue;}
  for(const [what,f] of now){const a=behind?said[what]:answer(what);if(!behind&&a!=='silent')at+=2000;f(a);await new Promise(r=>setImmediate(r));}}};
 return {c,asked,opened,told,saved,settle,node,look:()=>['camera','mic'].map(w=>node(`${w}-toggle`).dataset.look),tap:async id=>{at+=5000;if(behind)for(const w in said)if(said[w]==='no')delete said[w]; /* a press asks once more (issue 2797) */events.click({target:{closest:q=>id&&q.includes('#'+id)}});if(id)node(id).listeners.click?.();await settle();},wait:async s=>{at+=s*1000;c.check();await settle();},
  away:async()=>{document.hidden=true;events.visibilitychange();at+=60000;document.hidden=false;events.visibilitychange();await settle();},done(){c.dispose();Date.now=real;globalThis.window=was;}};
}
test('issue 2774: the app opened the first time asks for both at once; allowed, they are open, and the next time nothing is asked of the person',async()=>{
 const p=phone(()=>'yes');try{assert.deepEqual(p.asked,['camera','mic']);await p.settle();assert.deepEqual(p.look(),['on','on']);assert.deepEqual([...p.saved.values()],['on','on']);}finally{p.done();}
});
test('issue 2774: 「不允許」: that one is shut and crossed out, the other as it was answered; no lesson, no return, no tap elsewhere and no new start asks again; its own button does',async()=>{
 for(const [no,look] of [['camera',['off','on']],['mic',['on','off']]]){let say=what=>what===no?'no':'yes';const saved=new Map(),p=phone(w=>say(w),{saved});
  try{await p.settle();assert.deepEqual(p.look(),look,no);assert.match(p.node(`${no}-toggle`).attributes['aria-label'],/未取得權限/);const n=p.asked.length;
   for(const s of [3,20,300])await p.wait(s);await p.away();await p.tap('stage-play');await p.tap(null);assert.equal(p.asked.length,n,`${no}: nobody asks`);assert.deepEqual(p.look(),look);
   say=()=>'yes';await p.tap(`${no}-toggle`);assert.ok(p.asked.slice(n).includes(no),'its own button asks once more');assert.equal(p.look()[no==='camera'?0:1],'on');
  }finally{p.done();}}
 const saved=new Map(),a=phone(()=>'no',{saved});await a.settle();a.done();const b=phone(()=>'yes',{saved});try{await b.settle();assert.deepEqual(b.asked,[],'opened again: the answer stands');assert.deepEqual(b.look(),['off','off']);}finally{b.done();}
});
test('issue 2796: 「不允許」 on Android, where the question hides the page and listening has begun behind it: kept, so the next start asks nothing; the first press of a button asks',async()=>{
 for(const [no,look] of [['camera mic',['off','off']],['camera',['off','on']],['mic',['on','off']]]){
  const saved=new Map(),answer=w=>{assert.equal(saved.get(w==='mic'?'m':'w'),undefined,`${no}: nothing is kept while the question is on the screen`);return no.includes(w)?'no':'yes';},p=phone(answer,{saved,app:'android',behind:true});
  try{await p.wait(0);assert.deepEqual(p.look(),look,no);
   assert.equal(saved.get('w'),no.includes('camera')?'off':'on',no);if(no.includes('mic'))assert.equal(saved.get('m'),'off',no);
   const n=p.asked.length;for(const s of [6,20])await p.wait(s);await p.away();assert.equal(p.asked.length,n,`${no}: nobody asks`);}finally{p.done();}
  const b=phone(w=>no.includes(w)?'no':'yes',{saved,app:'android',behind:true});try{await b.settle();const gone=no.split(' ');for(const w of gone)assert.ok(!b.asked.includes(w),`${no}: opened again, it is not asked`);assert.deepEqual(b.look(),look);
   const n=b.asked.length;await b.tap(`${gone[0]}-toggle`);assert.ok(b.asked.slice(n).includes(gone[0]),`${no}: the first press asks`);}finally{b.done();}
 }
});
test('issue 2774: the Windows app asks by itself: 「不允許」 is kept however quickly it comes, nothing asks again but the button, and that asks once more',async()=>{
 const saved=new Map(),p=phone(()=>'silent',{saved,app:'windows'});try{await p.settle();assert.deepEqual(p.look(),['off','off']);assert.equal(saved.get('w'),'off');const n=p.asked.length;for(const s of [6,20])await p.wait(s);await p.away();await p.tap(null);assert.equal(p.asked.length,n);await p.tap('camera-toggle');assert.ok(p.asked.slice(n).includes('camera'));}finally{p.done();}
 const b=phone(()=>'yes',{saved,app:'windows'});try{await b.settle();assert.deepEqual(b.asked,[],'opened again: the answer stands');}finally{b.done();}
});
test('issue 2796: the refusal of the other one does not take a press away',async()=>{
 const saved=new Map([['m','on']]),p=phone(()=>'silent',{saved,app:'android'});try{await p.settle();await p.tap('camera-toggle');assert.equal(p.opened.length,1);}finally{p.done();}
});
test('issue 2774: a browser that wants a tap first refuses with no question on the screen: that is no answer, the first tap asks',async()=>{
 let say='silent';const p=phone(()=>say);try{await p.settle();assert.equal(p.c.wish,true);say='yes';await p.tap(null);assert.deepEqual(p.look(),['on','on']);}finally{p.done();}
});
test('issues 1588, 2774: the system asks no more: in the Android app the button opens the phone\'s settings, back from there with the permission it is open; on the web it stays shut',async()=>{
 let say='no';const p=phone(()=>say,{app:'android'});try{await p.settle();say='silent';await p.tap('camera-toggle');assert.deepEqual(p.opened,[1]);assert.equal(p.look()[0],'off');await p.tap(null);assert.deepEqual(p.opened,[1],'not at any tap');
  await p.tap('camera-toggle');assert.equal(p.opened.length,2);say='yes';await p.away();assert.equal(p.look()[0],'on');}finally{p.done();}
 say='no';const w=phone(()=>say);try{await w.settle();say='silent';await w.tap('camera-toggle');assert.deepEqual(w.look(),['off','off']);}finally{w.done();}
});
test('issue 2150: refused before, the button pressed again in a browser: she says that it is not allowed and where to allow it; not for the 「不允許」 itself, nor where the app opens the settings',async()=>{
 let say='no';const w=phone(()=>say);try{await w.settle();assert.deepEqual(w.told,[]);say='silent';await w.tap('camera-toggle');assert.match(w.told.join(),/^相機還沒有允許。在瀏覽器.*，再按一次。$/);say='no';w.told.length=0;await w.tap('camera-toggle');assert.deepEqual(w.told,[],'the question was on the screen, and answered');}finally{w.done();}
 say='no';const p=phone(()=>say,{app:'android'});try{await p.settle();say='silent';await p.tap('camera-toggle');assert.deepEqual(p.told,[]);}finally{p.done();}
});
test('issue 2150: the reason is said once; the camera alone refused, the microphone\'s button is the microphone\'s: nothing is said of the camera, no settings open',async()=>{
 let say=w=>w==='camera'?'no':'yes';const w=phone(x=>say(x));try{await w.settle();say=x=>x==='camera'?'silent':'yes';await w.tap('camera-toggle');assert.equal(w.told.length,1,w.told.join());w.told.length=0;
  await w.tap('mic-toggle');await w.tap('mic-toggle');assert.deepEqual(w.told,[]);assert.equal(w.look()[1],'on');}finally{w.done();}
 say=x=>x==='camera'?'no':'yes';const p=phone(x=>say(x),{app:'android'});try{await p.settle();say=x=>x==='camera'?'silent':'yes';await p.tap('mic-toggle');await p.tap('mic-toggle');assert.deepEqual(p.opened,[]);assert.deepEqual(p.told,[]);assert.deepEqual(p.look(),['off','on']);}finally{p.done();}
});
test('issue 2150: a computer with no camera: the microphone\'s button works, each press of the camera\'s says why, once; back from the settings with nothing allowed, the next press opens them again',async()=>{
 const w=phone(x=>x==='camera'?'gone':'yes');try{await w.settle();assert.equal(w.look()[1],'on');for(let i=1;i<=3;i++){w.c.set(false);w.told.length=0;await w.tap('camera-toggle');assert.equal(w.told.length,1,`press ${i}`);assert.match(w.told[0],/^這台裝置找不到相機。/);}}finally{w.done();}
 let say=x=>x==='camera'?'no':'yes';const p=phone(x=>say(x),{app:'android'});try{await p.settle();say=x=>x==='camera'?'silent':'yes';for(const n of [1,2,3]){await p.tap('camera-toggle');assert.equal(p.opened.length,n);await p.away();}}finally{p.done();}
});
