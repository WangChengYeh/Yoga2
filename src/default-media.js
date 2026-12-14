import { mediaActions, mediaWishStore } from './media-wish.js?v=0.17.64';
import { onDocument } from './devices/touch/index.js?v=0.17.64';
// Camera and microphone follow the person's wish (issue 219, media-wish.js): one wish for both,
// saved; checked now, on every return to the front, and every few seconds. The person's camera or
// microphone button sets the wish for both. Refused permission turns the wish off.
export function setupDefaultMedia({soundWanted=()=>true,document,camera,voice,onError=()=>{},wishStore=mediaWishStore(),everyMs=3000,setInterval=globalThis.setInterval}){
 const audioRetry=document.getElementById('audio-retry'),hello=document.getElementById('coach-hello'),root=document.getElementById('media-startup'),button=document.getElementById('media-start'),status=document.getElementById('media-start-status');
 let attempted=false,disposed=false;
 function refresh(){
  if(disposed)return;
  const c=camera.mediaStatus,v=voice.mediaStatus;
  audioRetry.hidden=true; // issue 219: no button to tap; the app retries itself, a tap anywhere replays
 audioRetry.textContent=v.needsGesture?(v.activationWelcome?'和 Luna 打招呼':'開啟聲音'):'重試聲音';
  hello.hidden=!v.welcomePending||Boolean(v.audioRetry);hello.disabled=Boolean(v.welcoming||v.welcomePreparing);hello.textContent=v.welcomePreparing?'Luna 正在準備招呼…':v.welcoming?'Luna 正在打招呼…':'和 Luna 打招呼';
  root.hidden=Boolean(c.open&&v.active&&!v.outputBlocked);
  status.textContent=[c.open?'相機已開啟':c.phase==='requesting'?'等待相機權限':c.phase==='loading'?'相機準備中':'相機尚未啟用',v.active?'語音輸入已開啟':v.phase==='starting'?'語音等待啟用':v.phase==='unsupported'?'此瀏覽器不支援語音輸入':'語音輸入尚未啟用',...(v.outputBlocked?['語音輸出待啟用']:[])].join(' · ');
  button.textContent='啟用相機與語音';
 }
 function prime(event){if(event?.target?.closest?.('#media-start, #coach-hello, #audio-retry, #voice-toggle, #voice-stop, #voice-output, #guidance-toggle, #stage-play, #play, #restart, [data-voice-text], #voice-form'))return;if(disposed||document.hidden)return;try{if(event)voice.prepareAudio?.();else voice.primeAudio?.();}catch(error){onError(error);}}
 let holdMic=false,cameraTried=0,micTried=0,tappedAt=-Infinity;
 // A refusal counts only right after the person's own tap (TAP_MS): iPhone refuses a start outside a
 // tap with the same NotAllowedError / not-allowed as a real refusal; that must not turn the wish off.
 const TAP_MS=20000,afterTap=()=>Date.now()-tappedAt<TAP_MS;
 const state=()=>{const c=camera.mediaStatus,v=voice.mediaStatus;return {
  camera:{open:Boolean(c.open),
   // Failed for another reason (busy elsewhere, NotReadableError): tried again, but not more than every 15 s.
   busy:['requesting','loading'].includes(c.phase)||(c.phase==='error'&&Date.now()-cameraTried<15000)||(c.phase==='error'&&!afterTap()&&['NotAllowedError','SecurityError','PermissionDeniedError'].includes(c.error)),
   denied:afterTap()&&cameraTried>=tappedAt&&['NotAllowedError','SecurityError','PermissionDeniedError'].includes(c.error),
   unsupported:Boolean(c.unsupported)||['NotFoundError','OverconstrainedError'].includes(c.error)},
  // Refused outside a tap: tried again on the next tap (prime below), not every few seconds.
  mic:{open:Boolean(v.active),busy:v.phase==='starting'||(Boolean(v.denied)&&!afterTap())||(Date.now()-micTried<15000&&v.phase==='error'),denied:afterTap()&&micTried>=tappedAt&&Boolean(v.denied),unsupported:v.phase==='unsupported'}};};
 // Does what the wish asks now. Both starts run in the caller's stack (a tap's, when there is
 // one) for browsers that need it; the camera's models are not awaited before the microphone.
 function check(){
  if(disposed)return;
  for(const action of mediaActions({wish:wishStore.value,visible:!document.hidden,holdMic,...state()})){
   try{
    if(action==='wish-off')wishStore.set(false);
    else if(action==='camera-start'){cameraTried=Date.now();Promise.resolve(camera.start()).catch(onError);}
    else if(action==='camera-stop')camera.stop?.();
    else if(action==='mic-start'){micTried=Date.now();voice.enableListening();}
    else if(action==='mic-stop')voice.disableListening?.();
   }catch(error){onError(error);}
  }
  refresh();
 }
 function start(event){
  if(disposed||document.hidden)return;
  const first=!attempted;attempted=true;
  if(event){wishStore.set(true);cameraTried=0;micTried=0;tappedAt=Date.now();} // the person's tap tries again at once
  check();
  if(event)prime();
  if(first){
   try{voice.enableAI?.();}catch(error){onError(error);}
  }
  refresh();
 }
 // The person's own camera or microphone button: what it turns to is the wish for both (taken
 // before the button's own handler runs; the other one follows right after).
 const toggled=(id,isOn)=>document.getElementById(id)?.addEventListener('click',()=>{if(disposed)return;const on=!isOn();wishStore.set(on);if(on){tappedAt=Date.now();cameraTried=micTried=tappedAt;}queueMicrotask(check);},{capture:true}); // their own handler starts it, inside this tap
 toggled('camera-toggle',()=>{const c=camera.mediaStatus;return Boolean(c.open)||['requesting','loading','active'].includes(c.phase);});
 toggled('voice-toggle',()=>Boolean(voice.mediaStatus.wanted??voice.mediaStatus.active));
 onDocument(document,'click',event=>{prime(event);retryInTap(event);},{capture:true});
 // Any tap: what the wish wants but is closed is started inside the tap, where iPhone allows it (a
 // start outside a tap was refused, or the system closed it). A refusal here is the person's own.
 let lastTapTry=0;
 function retryInTap(event){
  if(disposed||document.hidden||!wishStore.value||Date.now()-lastTapTry<3000)return;
  if(event?.target?.closest?.('#camera-toggle, #voice-toggle, #media-start'))return; // their own handlers
  const st=state();if((st.camera.open||st.camera.unsupported)&&(st.mic.open||st.mic.unsupported||holdMic))return;
  lastTapTry=Date.now();tappedAt=lastTapTry;cameraTried=0;micTried=0;check();
 }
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
