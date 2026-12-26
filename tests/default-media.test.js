import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setupDefaultMedia} from '../src/flow/default-media.js';
import {mediaWishStore} from '../src/devices/platform/media-wish.js';
function harness({hidden=false,cameraError=false,voiceError=false,voiceHooks={}}={}){
 const nodes=new Map(),events={},calls=[],errors=[];let cameraState={phase:'idle',open:false},voiceState={phase:'off',active:false};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cameraState;},start(){calls.push('camera');cameraState={phase:'requesting',open:false};if(cameraError){cameraState={phase:'error',open:false};return Promise.reject(new Error('camera blocked'));}return new Promise(()=>{});}};
 const voice={get mediaStatus(){return voiceState;},enableListening(){calls.push('voice');voiceState={phase:'starting',active:false};if(voiceError){voiceState={phase:'error',active:false};throw new Error('gesture required');}},...voiceHooks};
 const controller=setupDefaultMedia({document,camera,voice,wishStore:mediaWishStore(()=>({getItem:()=>'on',setItem(){}})) /* the person said yes before */,onError:e=>errors.push(e)});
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
test('issue 219: the person turning the camera off turns both off and keeps them off; refused permission leaves the wish on, with a mark (2026-12-15)',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const nodes=new Map(),events={},calls=[];let cam={phase:'active',open:true},mic={phase:'listening',active:true,wanted:true};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cam;},start(){calls.push('camera');cam={phase:'requesting',open:false};return new Promise(()=>{});},stop(){calls.push('camera-stop');cam={phase:'idle',open:false};}};
 const voice={get mediaStatus(){return mic;},enableListening(){calls.push('voice');mic={phase:'starting',active:false,wanted:true};},disableListening(){calls.push('voice-stop');mic={phase:'off',active:false,wanted:false};}};
 const wishStore=mediaWishStore(()=>storage);
 const c=setupDefaultMedia({document,camera,voice,wishStore,setInterval:()=>null});
 assert.deepEqual(calls,[]);
 node('camera-toggle').listeners.click();camera.stop();c.check();assert.equal(c.wish,false);assert.ok(calls.includes('voice-stop'));
 document.hidden=true;events.visibilitychange();document.hidden=false;events.visibilitychange();assert.ok(!calls.includes('camera'),'off stays off');
 node('media-start').listeners.click({type:'click'});assert.equal(c.wish,true);assert.deepEqual(calls.slice(-2),['camera','voice']);
 cam={phase:'error',open:false,error:'NotAllowedError'};c.check();assert.equal(c.wish,true,'refused: the person still wants it');
 assert.equal(node('camera-toggle').dataset.look,'blocked','the button says the system has not given the permission');
 c.dispose();
});
test('a refusal keeps the wish on; back in the app it asks again, and so does a tap; it never asks every few seconds (2026-12-15)',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const nodes=new Map(),events={},calls=[];let cam={phase:'idle',open:false},mic={phase:'off',active:false,wanted:false};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cam;},start(){calls.push('camera');cam={phase:'error',open:false,error:'NotAllowedError'};return Promise.resolve();},stop(){cam={phase:'idle',open:false};}};
 const voice={get mediaStatus(){return mic;},enableListening(){calls.push('voice');mic={phase:'error',active:false,wanted:false,denied:true};},disableListening(){calls.push('voice-stop');}};
 const c=setupDefaultMedia({document,camera,voice,wishStore:mediaWishStore(()=>storage),setInterval:()=>null});
 assert.deepEqual(calls,['camera','voice'],'the page load tries once');
 c.check();c.check();assert.equal(c.wish,true,'refused: the wish stays');
 assert.deepEqual(calls,['camera','voice'],'and the regular check does not ask again');
 const leave=()=>{document.hidden=true;events.visibilitychange();},comeBack=()=>{document.hidden=false;events.visibilitychange();};leave();comeBack();
 assert.deepEqual(calls,['camera','voice','camera','voice'],'back in the app: the permission is asked for again');
 events.visibilitychange();c.check();assert.equal(calls.length,4,'once per return, not once per event');
 c.check();assert.equal(c.wish,true,'refused again: still the person\'s wish');
 c.dispose();
});

// Issue 905 (「點相機不允許，還是無法禁止」), issue 907: every button turns the same wish over, whatever the device does.
function refusing(){
 const nodes=new Map(),events={},calls=[];let cam={phase:'idle',open:false},mic={phase:'off',active:false};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{listeners:{},attributes:{},addEventListener(type,fn){this.listeners[type]=fn;},setAttribute(k,v){this.attributes[k]=v;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 const camera={get mediaStatus(){return cam;},start(){calls.push('camera');cam={phase:'error',open:false,error:'NotAllowedError'};return Promise.resolve();},stop(){cam={phase:'idle',open:false};}};
 const voice={get mediaStatus(){return mic;},enableListening(){calls.push('voice');mic={phase:'error',active:false,denied:true};},disableListening(){mic={phase:'off',active:false};}};
 const c=setupDefaultMedia({document,camera,voice,wishStore:mediaWishStore(()=>({getItem:()=>'off',setItem(){}})),setInterval:()=>null});
 const tap=(id,target={closest:()=>null})=>{events.click({target:id?{closest:q=>q.includes('#'+id)}:target});if(id)node(id).listeners.click();};
 return {c,calls,node,tap};
}
test('refused: the camera button turns it off again, and nothing is asked',()=>{
 for(const id of ['camera-toggle']){ // the microphone's own buttons: issue 1428 below
  const h=refusing();assert.deepEqual(h.calls,[]);
  h.tap(id);assert.equal(h.c.wish,true);const asked=h.calls.length;assert.ok(asked>=1);assert.equal(h.node('camera-toggle').dataset.look,'blocked');
  h.tap(id);assert.equal(h.c.wish,false,`${id}: off`);assert.equal(h.calls.length,asked,`${id}: not asked again`);assert.equal(h.node('camera-toggle').dataset.look,'off');assert.equal(h.node('camera-toggle').attributes['aria-pressed'],'false');
  h.tap(id);assert.equal(h.c.wish,true);assert.ok(h.calls.length>asked,`${id}: turned on again it asks`);h.c.dispose();
 }
});
test('「不允許」 is an answer: taps anywhere else never ask again',()=>{
 const h=refusing();h.tap('camera-toggle');h.c.check();const asked=h.calls.length;
 const was=Date.now;try{for(const s of [4,12,40,300]){const at=was()+s*1000;Date.now=()=>at;h.tap(null);h.c.check();}}finally{Date.now=was;}
 assert.equal(h.calls.length,asked);assert.equal(h.c.wish,true);h.c.dispose();
});
test('the camera turned off stays closed: nothing asks again',()=>{
 const h=harness();h.setVoice({phase:'listening',active:true});h.setCamera({phase:'active',open:true});h.controller.set(false);h.setVoice({phase:'off',active:false});h.setCamera({phase:'idle',open:false});const n=h.calls.length;
 h.controller.check();h.controller.check();assert.equal(h.calls.length,n);assert.equal(h.controller.wish,false);h.controller.dispose();
});

// Issue 1428 「麥克風可以獨立關閉，不用跟camera 同步」「Camera 開，麥克風開或關，camera 關，麥克風就關」.
test('issue 1428: with the camera on the microphone turns alone; the camera off closes it; on again, the microphone as it was', () => {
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
 tap('camera-toggle');assert.equal(cam.open,false);assert.equal(mic.active,false,'the camera off: the microphone off');assert.equal(node('mic-toggle').dataset.look,'off');
 tap('camera-toggle');assert.equal(cam.open,true);assert.equal(mic.active,true,'the camera on: the microphone as it was (on)');
 tap('mic-toggle');tap('camera-toggle');tap('camera-toggle');assert.equal(cam.open,true);assert.equal(mic.active,false,'... and as it was (off)');
 tap('camera-toggle');tap('mic-toggle');assert.equal(cam.open,true,'the microphone turned on with the camera off: both');assert.equal(mic.active,true);
 c.setMic(false);c.check();assert.equal(mic.active,false,'「停止聆聽」: the microphone alone');assert.equal(cam.open,true);c.dispose();
});

test('issue 1845: 「打開相機」 said with the camera refused keeps the wish on and asks again; 「關閉相機」 turns it off',()=>{
 let starts=0,cam={phase:'error',error:'NotAllowedError',open:false};const saved={},store={getItem:()=>'on',setItem(k,v){saved[k]=v;}},node=()=>({addEventListener(){}});
 const c=setupDefaultMedia({document:{hidden:false,getElementById:node,addEventListener(){}},camera:{get mediaStatus(){return cam;},start(){starts++;return Promise.resolve();},stop(){}},voice:{mediaStatus:{phase:'off',active:false},enableListening(){}},wishStore:mediaWishStore(()=>store),everyMs:1e9});
 const before=starts;c.setCamera(true);assert.equal(c.wish,true);assert.equal(starts,before+1);c.setCamera(false);assert.equal(c.wish,false);c.dispose();
});

// The quality check, 2026-12-21: 「第一次打開連跳權限」. Until the person has said, nothing is asked for; the first 「開始帶練」 is the wish.
test('first open: the camera and the microphone are not asked for until 開始帶練 (or their own buttons); then it is saved',()=>{
 const nodes=new Map(),calls=[],saved={};let cameraState={phase:'idle',open:false},voiceState={phase:'off',active:false};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener(){}};
 const camera={get mediaStatus(){return cameraState;},start(){calls.push('camera');cameraState={phase:'requesting',open:false};return new Promise(()=>{});}};
 const voice={get mediaStatus(){return voiceState;},enableListening(){calls.push('voice');voiceState={phase:'starting',active:false};}};
 const storage={getItem:k=>saved[k]??null,setItem:(k,v)=>{saved[k]=v;}};
 const wishStore=mediaWishStore(()=>storage,undefined,false);
 assert.equal(wishStore.decided,false);assert.equal(wishStore.value,false);
 const c=setupDefaultMedia({document,camera,voice,wishStore,setInterval:()=>null});
 assert.deepEqual(calls,[],'the app opened: nothing asked for');assert.equal(node('camera-toggle').dataset.look,'off');
 c.check();assert.deepEqual(calls,[],'nor at the checks every few seconds');
 node('stage-play').listeners.click({type:'click'});
 assert.deepEqual(calls,['camera','voice'],'開始帶練: asked for inside the tap');assert.equal(wishStore.decided,true);assert.equal(Object.values(saved).includes('on'),true);
 node('stage-play').listeners.click({type:'click'});assert.deepEqual(calls,['camera','voice'],'the next 開始帶練 asks nothing more');
 c.dispose();
 // Said before: the next start opens them without a tap, as always.
 const again=mediaWishStore(()=>storage,undefined,false);assert.equal(again.decided,true);assert.equal(again.value,true);
});

test('first open: a person who turns the camera off and plays is not asked by 開始帶練',()=>{
 const nodes=new Map(),calls=[],saved={};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener(){}};
 const camera={mediaStatus:{phase:'idle',open:false},start(){calls.push('camera');return new Promise(()=>{});},stop(){}};
 const voice={mediaStatus:{phase:'off',active:false},enableListening(){calls.push('voice');},disableListening(){}};
 const wishStore=mediaWishStore(()=>({getItem:k=>saved[k]??null,setItem:(k,v)=>{saved[k]=v;}}),undefined,false);
 const c=setupDefaultMedia({document,camera,voice,wishStore,setInterval:()=>null});
 c.set(false);node('stage-play').listeners.click({type:'click'});
 assert.deepEqual(calls,[]);assert.equal(wishStore.value,false);c.dispose();
});

// The review, 2026-12-21: a lesson started from Tour, Yoga, a level or a spoken 「開始」 (no 開始帶練 tap) opened neither, and no score came.
test('first open: a lesson started any other way is the wish too (begun)',()=>{
 const nodes=new Map(),calls=[],saved={};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener(){}};
 const camera={mediaStatus:{phase:'idle',open:false},start(){calls.push('camera');return new Promise(()=>{});}};
 const voice={mediaStatus:{phase:'off',active:false},enableListening(){calls.push('voice');}};
 const wishStore=mediaWishStore(()=>({getItem:k=>saved[k]??null,setItem:(k,v)=>{saved[k]=v;}}),undefined,false);
 const c=setupDefaultMedia({document,camera,voice,wishStore,setInterval:()=>null});
 assert.deepEqual(calls,[]);c.begun();assert.deepEqual(calls,['camera','voice']);assert.equal(wishStore.decided,true);
 c.begun();assert.deepEqual(calls,['camera','voice']);c.dispose();
 // Said no before: a lesson does not ask.
 const off=mediaWishStore(()=>({getItem:()=>'off',setItem(){}}),undefined,false),calls2=[];
 const c2=setupDefaultMedia({document,camera:{...camera,start(){calls2.push('camera');}},voice:{...voice,enableListening(){calls2.push('voice');}},wishStore:off,setInterval:()=>null});
 c2.begun();assert.deepEqual(calls2,[]);c2.dispose();
});
test('the app says begun every frame a lesson plays',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(app,/if \(state\.playing\) defaultMedia\?\.begun\(\);/);
});

// issue 1664: begun() runs from the animation loop, not a tap. A camera refused then (the iPhone wants a tap) is not the person's
// 「不允許」: the person's next tap asks again. Before, it was marked as theirs and no tap ever asked.
test('issue 1664: a lesson begun without a tap: a refusal then is not the person\'s, the next tap asks again',()=>{
 const nodes=new Map(),saved={},events={},calls=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,listeners:{},dataset:{},addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);};
 const document={hidden:false,getElementById:node,addEventListener:(type,fn)=>events[type]=fn};
 let cam={phase:'idle',open:false};
 const camera={get mediaStatus(){return cam;},start(){calls.push('camera');cam={phase:'error',open:false,error:'NotAllowedError'};return Promise.resolve();},stop(){}};
 const voice={mediaStatus:{phase:'off',active:false},enableListening(){},disableListening(){}};
 const wishStore=mediaWishStore(()=>({getItem:k=>saved[k]??null,setItem:(k,v)=>{saved[k]=v;}}),undefined,false);
 const c=setupDefaultMedia({document,camera,voice,wishStore,setInterval:()=>null});
 c.begun();c.check();assert.equal(c.wish,true);assert.deepEqual(calls,['camera']);
 events.click({target:{closest:()=>null}});
 assert.deepEqual(calls,['camera','camera'],'the person\'s tap asks again');
 c.dispose();
});
test('issue 2122: a computer without a camera is not asked for one every few seconds; its button says so; coming back or turning it on asks once more', () => {
 const h=harness(),cameras=()=>h.calls.filter(c=>c==='camera').length;h.node('camera-toggle').setAttribute=function(k,v){this[k]=v;};h.setCamera({phase:'error',open:false,error:'NotFoundError'});h.setVoice({phase:'listening',active:true});
 const real=Date.now;try{for(const s of [20,40,60]){Date.now=()=>real()+s*1000;h.controller.holdMic(false);}}finally{Date.now=real;}
 assert.equal(cameras(),1);h.controller.refresh();assert.equal(h.node('camera-toggle').dataset.look,'blocked');assert.match(h.node('camera-toggle')['aria-label'],/找不到相機/);
 h.controller.setCamera(false);h.controller.setCamera(true);assert.equal(cameras(),2);h.controller.dispose();
});
test('issue 2128: with the camera refused nothing said is heard: the button of the microphone and the words say so, and she names buttons, not words to say', () => {
 const told=[],h=harness({voiceHooks:{cameraGone:gone=>told.push(gone)}});h.node('mic-toggle').setAttribute=function(k,v){this[k]=v;};h.setVoice({phase:'listening',active:true});h.setCamera({phase:'active',open:true});h.controller.refresh();
 assert.equal(h.node('mic-toggle').dataset.look,'on');assert.equal(h.controller.hears,true);assert.equal(told.at(-1),false);
 h.setCamera({phase:'error',open:false,error:'NotAllowedError'});h.controller.refresh();assert.equal(h.node('mic-toggle').dataset.look,'blocked');assert.match(h.node('mic-toggle')['aria-label'],/相機沒開，聽不到/);assert.equal(h.controller.hears,false);assert.equal(told.at(-1),true);h.controller.dispose();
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
