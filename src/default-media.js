import { mediaActions, mediaWishStore } from './media-wish.js?v=0.16.11';
// Camera and microphone follow the person's wish (issue 219, media-wish.js): one wish for both,
// saved; checked now, on every return to the front, and every few seconds. The person's camera or
// microphone button sets the wish for both. Refused permission turns the wish off.
export function setupDefaultMedia({document,camera,voice,onError=()=>{},wishStore=mediaWishStore(),everyMs=3000,setInterval=globalThis.setInterval}){
 const audioRetry=document.getElementById('audio-retry'),hello=document.getElementById('coach-hello'),root=document.getElementById('media-startup'),button=document.getElementById('media-start'),status=document.getElementById('media-start-status');
 let attempted=false,disposed=false;
 function refresh(){
  if(disposed)return;
  const c=camera.mediaStatus,v=voice.mediaStatus;
  audioRetry.hidden=!v.audioRetry;audioRetry.textContent=v.needsGesture?(v.activationWelcome?'和 Luna 打招呼':'開啟聲音'):'重試聲音';
  hello.hidden=!v.welcomePending||Boolean(v.audioRetry);hello.disabled=Boolean(v.welcoming||v.welcomePreparing);hello.textContent=v.welcomePreparing?'Luna 正在準備招呼…':v.welcoming?'Luna 正在打招呼…':'和 Luna 打招呼';
  root.hidden=Boolean(c.open&&v.active&&!v.outputBlocked);
  status.textContent=[c.open?'相機已開啟':c.phase==='requesting'?'等待相機權限':c.phase==='loading'?'相機準備中':'相機尚未啟用',v.active?'語音輸入已開啟':v.phase==='starting'?'語音等待啟用':v.phase==='unsupported'?'此瀏覽器不支援語音輸入':'語音輸入尚未啟用',...(v.outputBlocked?['語音輸出待啟用']:[])].join(' · ');
  button.textContent='啟用相機與語音';
 }
 function prime(event){if(event?.target?.closest?.('#media-start, #coach-hello, #audio-retry, #voice-toggle, #voice-stop, #voice-output, #guidance-toggle, #stage-play, #play, #restart, [data-voice-text], #voice-form'))return;if(disposed||document.hidden)return;try{if(event)voice.prepareAudio?.();else voice.primeAudio?.();}catch(error){onError(error);}}
 let holdMic=false,cameraTried=0;
 const state=()=>{const c=camera.mediaStatus,v=voice.mediaStatus;return {
  camera:{open:Boolean(c.open),
   // Failed for another reason (busy elsewhere, NotReadableError): tried again, but not more than every 15 s.
   busy:['requesting','loading'].includes(c.phase)||(c.phase==='error'&&Date.now()-cameraTried<15000),
   denied:['NotAllowedError','SecurityError','PermissionDeniedError'].includes(c.error),
   unsupported:Boolean(c.unsupported)||['NotFoundError','OverconstrainedError'].includes(c.error)},
  mic:{open:Boolean(v.active),busy:v.phase==='starting',denied:Boolean(v.denied),unsupported:v.phase==='unsupported'}};};
 // Does what the wish asks now. Both starts run in the caller's stack (a tap's, when there is
 // one) for browsers that need it; the camera's models are not awaited before the microphone.
 function check(){
  if(disposed)return;
  for(const action of mediaActions({wish:wishStore.value,visible:!document.hidden,holdMic,...state()})){
   try{
    if(action==='wish-off')wishStore.set(false);
    else if(action==='camera-start'){cameraTried=Date.now();Promise.resolve(camera.start()).catch(onError);}
    else if(action==='camera-stop')camera.stop?.();
    else if(action==='mic-start')voice.enableListening();
    else if(action==='mic-stop')voice.disableListening?.();
   }catch(error){onError(error);}
  }
  refresh();
 }
 function start(event){
  if(disposed||document.hidden)return;
  const first=!attempted;attempted=true;
  if(event){wishStore.set(true);cameraTried=0;} // the person's tap tries again at once
  check();
  if(event)prime();
  if(first){
   try{voice.enableAI?.();}catch(error){onError(error);}
  }
  refresh();
 }
 // The person's own camera or microphone button: what it turns to is the wish for both (taken
 // before the button's own handler runs; the other one follows right after).
 const toggled=(id,isOn)=>document.getElementById(id)?.addEventListener('click',()=>{if(disposed)return;wishStore.set(!isOn());queueMicrotask(check);},{capture:true});
 toggled('camera-toggle',()=>{const c=camera.mediaStatus;return Boolean(c.open)||['requesting','loading','active'].includes(c.phase);});
 toggled('voice-toggle',()=>Boolean(voice.mediaStatus.wanted??voice.mediaStatus.active));
 document.addEventListener('click',prime,{capture:true});
 button.addEventListener('click',start);
 hello.addEventListener('click',start);
 audioRetry.addEventListener('click',()=>{if(!disposed&&!document.hidden)voice.primeAudio?.();refresh();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!attempted)start();else check();});
 globalThis.addEventListener?.('pageshow',()=>check());
 globalThis.addEventListener?.('focus',()=>check());
 const timer=setInterval?.(()=>{if(!document.hidden)check();},everyMs);timer?.unref?.(); // (Node tests: do not keep the process alive)
 refresh();start();
 return {refresh,start,check,
  // A show stops listening while it plays and lets go after (the microphone open and the sound used are two things).
  holdMic(on){holdMic=Boolean(on);if(!holdMic)check();},
  get wish(){return wishStore.value;},
  dispose(){disposed=true;clearInterval(timer);},get attempted(){return attempted;}};
}
