import { frontOf } from '../devices/display/front.js?v=0.20.112';
import { coachCalled, spaced } from '../coach/model/coaches.js?v=0.20.112';
import { mediaActions, mediaWishStore, deviceLook, MIC_KEY, ASK_KEYS } from '../devices/platform/media-wish.js?v=0.20.112';
import { onDocument } from '../devices/touch/index.js?v=0.20.112';
import { el } from '../devices/display/dom.js?v=0.20.112';
import { canOpenSettings, openSettings } from '../devices/platform/permission-help.js?v=0.20.112';
// Camera and microphone follow the person's wish (issue 219, media-wish.js): one wish for both,
// saved; checked now, on every return to the front, and every few seconds. The person's camera and
// microphone buttons turn that one wish over. Refused permission leaves the wish on: the button shows a mark, and
// the app asks again when the person comes back to it or turns the button on again, not at any other tap (issue 905).
const REFUSED=['NotAllowedError','SecurityError','PermissionDeniedError'];
/** No camera to open: asked again only when the person turns it on or comes back (one may be plugged in by then), not every few seconds (issue 2122). */
const MISSING=['NotFoundError','OverconstrainedError'];
/** The camera opened and what reads the picture could not start (its model does not come down), this many times: it is not tried again by itself. It
 *  went on and off all through a lesson, the 3D picture small and large with it (issue 2648). The person's 「再試一次」 tries again, and so does coming back. */
const GIVE_UP=2;
const who=()=>spaced(coachCalled()).trimStart(),hi=()=>`和${spaced(coachCalled())}打招呼`;
export function setupDefaultMedia({outside=()=>false /* another AI may operate the app (flow/remote.js): a lesson may be its doing */,playing=()=>true /* the lesson goes on after a press of 「開始帶練」/「暫停」 */,need=()=>({camera:true,mic:true}) /* does the program have a use for them now? */,soundWanted=()=>true,soundLacks=()=>null /* 'coach' or 'music': the AI has that one off, the other is heard */,micAsked=()=>{} /* the person's own press for the microphone */,checked=()=>{} /* the wish was looked at: turned on just now, back in front, every few seconds */,micOff=()=>{} /* (now) the app gives the microphone back (devices/platform/sound-session.js); now: the button says off, not after her sentence */,document,camera,voice,onError=()=>{},wishStore=mediaWishStore(undefined,undefined,false) /* not asked for until the person says: media-wish.js */,micStore=mediaWishStore(undefined,MIC_KEY),asks={camera:mediaWishStore(undefined,ASK_KEYS.camera,false),mic:mediaWishStore(undefined,ASK_KEYS.mic,false)},askPerson=null /* devices/platform/ask-person.js */,startsShut=()=>false /* opened anew with 「讓 AI 操作」 on (devices/platform/remote-switch.js leftOn) */,everyMs=3000,setInterval=globalThis.setInterval}){
 const audioRetry=el(document, 'audio-retry'),hello=el(document, 'coach-hello'),root=el(document, 'media-startup'),button=el(document, 'media-start'),status=el(document, 'media-start-status');
 let attempted=false,disposed=false;
 // 讓 AI 操作 (issue 2774; the table in docs/REMOTE.md 「相機和麥克風」). ChengYeh, 2026-12-27: 「MCP 開啟時，要先關閉相機跟麥克風，要開的時候要同意畫面，點同意」「整個相機跟麥克風關到跟一開始打開app
 // 一樣要授權」. As that switch goes on both are shut and what was wished is forgotten, so nothing here opens them again by itself (every few seconds, back in front, a tap
 // elsewhere). The phone's own permission cannot be handed back, so the app asks in its place: each opens only after 「同意」 on its own card (ask-person.js), whoever wants
 // it and however. Agreed once, it holds until the switch goes on again or the app is opened anew with it on.
 const micWanted=()=>micStore.value&&!asks.mic.value;
 const CARD={camera:['相機','camera','相機畫面（你本人）會給連上的 AI；每拿一次，螢幕都會顯示「外部 AI 正在看相機」。'],mic:['麥克風','microphone','App 會聽你說話；辨識出來的字會給連上的 AI，不是錄音。']};
 function question(what,then,{ai=false,lips=false}={}){
  const [name,about,gives]=CARD[what];
  return askPerson?.ask({about:`${about} on`,title:`打開${name}？`,yes:'同意',words:`${ai?`外部 AI 請你打開${name}。`:`打開「讓 AI 操作」時，${name}關掉了。`}${lips?'App 要看得到你的嘴巴在動才會聽，所以先開相機，再問麥克風。':''}${ai||outside()?`打開後，${gives}`:'要再打開，要你同意。'}`,
   does:()=>{asks[what].set(false);then();return `按了同意。get_state 的 ${about}_on 變成 true 才是開好了；手機可能還會問一次權限。`;},not:()=>{if(!wishStore.decided)wishStore.set(false);refresh();}})??{ok:false,why:'這裡不能問使用者。'};
 }
 /** May it be opened? If not, the person is being asked, and their 「同意」 goes on with then(). */
 const may=(what,then,how)=>{if(!asks[what].value)return true;question(what,then,how);return false;};
 /** Both, one card after the other: the camera opens on its own yes, whatever is said to the microphone. */
 const both=()=>{if(!may('camera',both))return;set(true);may('mic',()=>setMic(true));};
 const forget=()=>{for(const w in asks)asks[w].set(true);wishStore.forget();micStore.forget();refused=false;cameraFailed=0;retryNext=false;};
 /** The camera cannot be had: the person's mouth is not seen, so nothing said is heard (devices/mic/rules.js, rule 2). */
 const unseen=()=>{const c=camera.mediaStatus;return !c.open&&c.phase==='error'&&(REFUSED.includes(c.error)||MISSING.includes(c.error)||Boolean(c.unsupported));};
 const gaveUp=()=>{const c=camera.mediaStatus;return cameraFailed>=GIVE_UP&&!c.open&&c.phase==='error';};
 // Another reason has a rule of its own: refused, no camera, or in use by another app (asked for again: it may be free by now).
 const cameraCame=()=>{const c=camera.mediaStatus;if(c.open){cameraFailed=0;check();}else if(c.phase==='error'&&![...REFUSED,...MISSING,'NotReadableError'].includes(c.error))cameraFailed++;refresh();};
 function refresh(){
  if(disposed)return;
  const c=camera.mediaStatus,v=voice.mediaStatus;
  audioRetry.hidden=true; // issue 219: no button to tap; the app retries itself, a tap anywhere replays
 audioRetry.textContent=v.needsGesture?(v.activationWelcome?hi():'開啟聲音'):'重試聲音';
  hello.hidden=!v.welcomePending||Boolean(v.audioRetry);hello.disabled=Boolean(v.welcoming||v.welcomePreparing);hello.textContent=v.welcomePreparing?`${who()}正在準備招呼…`:v.welcoming?`${who()}正在打招呼…`:hi();
  root.hidden=Boolean(c.open&&v.active&&!v.outputBlocked);
  {const b=el(document,'camera-again');if(b)b.hidden=!(wishStore.value&&need().camera!==false&&gaveUp());}
  status.textContent=[c.open?'相機已開啟':c.phase==='requesting'?'等待相機權限':c.phase==='loading'?'相機準備中':'相機尚未啟用',v.active?'語音輸入已開啟':v.phase==='starting'?'語音等待啟用':v.phase==='unsupported'?'此瀏覽器不支援語音輸入':'語音輸入尚未啟用',...(v.outputBlocked?['語音輸出待啟用']:[])].join(' · ');
  button.textContent='啟用相機與語音';
  // The three device buttons in the top bar: the person's wish, and a mark when the system has not given the permission.
  const blocked=REFUSED.includes(c.error),missing=MISSING.includes(c.error),deaf=unseen();voice.cameraGone?.(deaf);
  const looks={'camera-toggle':deviceLook({wish:wishStore.value,open:Boolean(c.open),denied:blocked,unsupported:Boolean(c.unsupported)||missing||gaveUp()}),'mic-toggle':deviceLook({wish:wishStore.value&&micWanted(),open:Boolean(v.active)&&!deaf,denied:Boolean(v.denied)||deaf,unsupported:v.phase==='unsupported'}),'sound-toggle':deviceLook({wish:soundWanted()!==false,open:!v.outputBlocked,denied:Boolean(v.outputBlocked)})},lacks=soundLacks();if(lacks&&looks['sound-toggle']==='on')looks['sound-toggle']='part';
  for(const [id,look] of Object.entries(looks)){const b=el(document,id);if(b){(b.dataset||(b.dataset={})).look=look;b.setAttribute?.('aria-pressed',look==='part'?'mixed':String(look==='on'));b.setAttribute?.('aria-label',`${{'camera-toggle':'相機','mic-toggle':'麥克風','sound-toggle':'聲音'}[id]}${look==='part'?lacks==='music'?'（音樂關著）':'（教練關著）':look==='blocked'?id==='camera-toggle'&&gaveUp()?'（開不起來）':id==='camera-toggle'&&missing?'（找不到相機）':id==='mic-toggle'&&deaf&&!v.denied?'（相機沒開，聽不到）':'（未取得權限）':''}`); /* #1588: a refused one is not on */if(id==='camera-toggle')b.textContent=look==='off'?'開啟相機':'關閉相機';}}
 }
 function prime(event){if(event?.target?.closest?.('#media-start, #coach-hello, #audio-retry, #voice-stop, #voice-output, #guidance-toggle, #stage-play, #play, #restart, [data-voice-text], #voice-form'))return;if(disposed||document.hidden)return;try{if(event)voice.prepareAudio?.();else voice.primeAudio?.();}catch(error){onError(error);}}
 let holdMic=false,cameraFailed=0,cameraTried=0,micTried=0,tappedAt=-Infinity,retryNext=false,refused=false /* 「不允許」 in answer to a tap of the person's */;
 // A refusal counts only right after the person's own tap (TAP_MS): iPhone refuses a start outside a
 // tap with the same NotAllowedError / not-allowed as a real refusal; that must not turn the wish off.
 const TAP_MS=20000,afterTap=()=>Date.now()-tappedAt<TAP_MS;
 // asking: back in the app, or the person's tap. A refusal then no longer counts as "wait": it is asked again.
 const state=(asking=false)=>{const c=camera.mediaStatus,v=voice.mediaStatus;return {
  camera:{open:Boolean(c.open),
   // Failed for another reason (busy elsewhere, NotReadableError): tried again, but not more than every 15 s.
   busy:['requesting','loading'].includes(c.phase)||(c.phase==='error'&&Date.now()-cameraTried<15000)||(!asking&&c.phase==='error'&&!afterTap()&&REFUSED.includes(c.error)),
   denied:afterTap()&&cameraTried>=tappedAt&&REFUSED.includes(c.error),
   unsupported:Boolean(c.unsupported)||(!asking&&(MISSING.includes(c.error)||gaveUp()))},
  // Refused outside a tap: tried again on the next tap (prime below), not every few seconds.
  mic:{open:Boolean(v.active),busy:v.phase==='starting'||(!asking&&Boolean(v.denied)&&!afterTap())||(Date.now()-micTried<15000&&v.phase==='error'),denied:afterTap()&&micTried>=tappedAt&&Boolean(v.denied),unsupported:v.phase==='unsupported'}};};
 // Does what the wish asks now. Both starts run in the caller's stack (a tap's, when there is
 // one) for browsers that need it; the camera's models are not awaited before the microphone.
 function check(){
  if(disposed)return;
  const retry=retryNext;retryNext=false;
  { const c=camera.mediaStatus,v=voice.mediaStatus; if(!retry&&afterTap()&&((cameraTried>=tappedAt&&REFUSED.includes(c.error))||(micTried>=tappedAt&&v.denied)))refused=true; }
  const deaf=!retry&&unseen(); // the microphone's button shows it as shut: an open one is shut, and none is opened
  for(const action of mediaActions({wish:wishStore.value,micWish:micWanted()&&!(deaf&&voice.mediaStatus.active),visible:!document.hidden,holdMic:holdMic||deaf,need:need(),retry,...state(retry)})){
   try{
    if(action==='camera-start'){cameraTried=Date.now();Promise.resolve(camera.start()).catch(onError).finally(cameraCame);}
    else if(action==='camera-stop')camera.stop?.();
    else if(action==='mic-start'){micTried=Date.now();voice.enableListening();}
    else if(action==='mic-stop'){voice.disableListening?.();micOff(!wishStore.value||!micWanted()||unseen());}
   }catch(error){onError(error);}
  }
  refresh();checked();
 }
 function start(event){
  if(disposed||document.hidden)return;
  if(event&&(asks.camera.value||asks.mic.value))return both();
  const first=!attempted;attempted=true;
  if(event){wishStore.set(true);micStore.set(true);cameraTried=0;micTried=0;tappedAt=Date.now();} // 「啟用相機與語音」: both; the person's tap tries again at once
  check();
  if(event)prime();
  if(first){
   try{voice.enableAI?.();}catch(error){onError(error);}
  }
  refresh();
 }
 // The camera, the microphone and 「聆聽」 button are one switch (issues 219, 907): a tap turns the wish over, whatever
 // the device is doing. The camera button asked whether the camera was open: refused it was not, so every tap meant
 // 「on」 and asked for the permission once more (issue 905: 「點相機不允許，還是無法禁止」). Nobody else listens to them.
 // What is said (「停止聆聽」) turns the same switch: it closed the microphone alone, and the next check opened it again.
 function set(on){
  if(disposed||on&&!may('camera',()=>set(true)))return;
  wishStore.set(on);refused=false;
  if(on){tappedAt=Date.now();cameraTried=micTried=0;retryNext=true;}
  check();if(!on)micOff(true); // also one that a show had let go only after her sentence
 }
 // The microphone's own switch, under the camera's (issue 1428: 「Camera 開，麥克風開或關，camera 關，麥克風就關」): with the camera
 // on it turns the microphone alone; with the camera off, turning it on turns both on (the microphone is read only while the camera sees the mouth).
 function setMic(on){
  if(disposed)return;
  if(on&&!wishStore.value&&!may('camera',()=>{set(true);setMic(true);},{lips:true}))return;
  if(on&&!may('mic',()=>setMic(true)))return;
  micStore.set(on);
  if(on&&!wishStore.value)return set(true);
  if(on){refused=false;tappedAt=Date.now();micTried=0;retryNext=true;}
  check();if(!on)micOff(true);
 }
 // #1588: the refused button, tapped, takes the person to the settings where the app can (permission-help.js); elsewhere it turns as always.
 const refusedTap=id=>el(document,id)?.dataset?.look==='blocked'&&canOpenSettings()&&openSettings();
 el(document,'camera-toggle')?.addEventListener('click',()=>{if(!refusedTap('camera-toggle'))set(!wishStore.value);});
 // Said (「打開相機」「關閉相機」): the wish itself, on or off, not a press that turns it over.
 const setCamera=on=>{if(!(on&&refusedTap('camera-toggle')))set(on);};
 // The first 「開始帶練」 is the wish while nothing was said yet: the camera and the microphone are asked for here, inside the tap,
 // and not when the app opens (media-wish.js). Said before, on or off, it changes nothing.
 // A lesson that starts any other way (Tour, Yoga, a level, a spoken 「開始」) is the same wish: begun() (app.js, each frame a lesson plays).
 // While another AI may operate the app only the person's own press is (docs/REMOTE.md: 打開相機只有使用者自己), and 「暫停」 in a lesson the AI began is no 「開始」.
 const begin=event=>{if(outside()&&(event?.isTrusted!==true||!playing()))return;if(wishStore.decided===false)both();};
 for(const id of ['stage-play','play'])el(document,id)?.addEventListener('click',begin);
 // begun() is called from the animation loop, not a tap (#1664): the wish, but no tappedAt — a camera the iPhone blocks for want of
 // a tap is not the person's 「不允許」.
 const begunNoTap=()=>{if(disposed||wishStore.decided!==false||outside())return;if(asks.camera.value||asks.mic.value)return both();wishStore.set(true);refused=false;cameraTried=micTried=0;retryNext=true;check();};
 for(const id of ['mic-toggle','voice-toggle'])el(document,id)?.addEventListener('click',()=>{if(refusedTap('mic-toggle'))return;const on=!(wishStore.value&&micWanted());setMic(on);if(on)micAsked();});
 onDocument(document,'click',event=>{prime(event);retryInTap(event);},{capture:true});
 // Any tap: what the wish wants but is closed is started inside the tap, where iPhone allows it (a
 // start outside a tap was refused, or the system closed it). A refusal here is the person's own.
 let lastTapTry=0;
 function retryInTap(event){
  if(disposed||document.hidden||!wishStore.value||Date.now()-lastTapTry<3000)return;
  if(event?.target?.closest?.('#camera-toggle, #voice-toggle, #mic-toggle, #media-start'))return; // their own handlers
  // 「不允許」 is an answer: no other tap asks again, only the button or coming back to the app (issue 905).
  const st=state();if(refused||st.camera.denied||st.mic.denied)return;if((st.camera.open||st.camera.unsupported)&&(st.mic.open||st.mic.unsupported||holdMic||!micWanted()))return;
  lastTapTry=Date.now();tappedAt=lastTapTry;cameraTried=0;micTried=0;check();
 }
 button.addEventListener('click',start);
 el(document,'camera-again')?.addEventListener('click',()=>{cameraFailed=GIVE_UP-1;set(true);}); // failed once more: the button is there again
 hello.addEventListener('click',start);
 audioRetry.addEventListener('click',()=>{if(!disposed&&!document.hidden)voice.primeAudio?.();refresh();});
 // Back in the app: is what the person asked for open again? If the permission is not there, ask for it
 // (「app 切換回來，就要看權限回來沒，沒有就去要」). At most once every 5 s: the three events come together.
 let backAt=-Infinity;
 // The system's own question takes the focus and gives it back: that is an answer, not a return.
 let asked=false;
 const asking=()=>camera.mediaStatus.phase==='requesting'||voice.mediaStatus.phase==='starting';
 const back=()=>{if(disposed||document.hidden)return;if(Date.now()-backAt>5000){backAt=Date.now();tappedAt=-Infinity;cameraTried=0;micTried=0;refused=false;retryNext=true;}check();};
 const unwatch=frontOf(document).on({back(){if(attempted)back();else start();},focus(){if(asked){asked=false;check();}else back();},blur(){asked=asking();}});
 const timer=setInterval?.(()=>{if(!document.hidden)check();},everyMs);timer?.unref?.(); // (Node tests: do not keep the process alive)
 if(startsShut())forget();
 refresh();start();
 return {refresh,start,check,set,setMic,setCamera,
  /** 「停止聆聽」: said, as good as the button. */ stopListening(){setMic(false);},
  /** 「讓 AI 操作」 is being turned on: both shut, as when the app was first opened. */
  shutOut(){if(disposed)return;forget();check();micOff(true);},
  /** Neither is open, nor on its way to be. */
  get shut(){const c=camera.mediaStatus,v=voice.mediaStatus;return !c.open&&!['requesting','loading'].includes(c.phase)&&!v.active&&v.phase!=='starting';},
  /** That AI would like one open: 'camera' or 'mic'. The person is asked each time. → { ok, why } (ask-person.js) */
  askFor(what){const mic=()=>question('mic',()=>setMic(true),{ai:true});return what==='camera'?question('camera',()=>set(true),{ai:true}):wishStore.value?mic():question('camera',()=>{set(true);mic();},{ai:true,lips:true});},
  /** A lesson has begun, however it was started: while the person has not said yet, that is the wish (media-wish.js). */
  begun:begunNoTap,
  // A show stops listening while it plays and lets go after (the microphone open and the sound used are two things).
  holdMic(on){holdMic=Boolean(on);if(!holdMic)check();},
  /** Can what the person says be heard now? If not, she names the buttons, not words to say. */
  get hears(){const v=voice.mediaStatus;return Boolean(wishStore.value&&micWanted()&&!v.denied&&v.phase!=='unsupported'&&!unseen());},
  get wish(){return wishStore.value;},get micWish(){return wishStore.value&&micWanted();},
  dispose(){disposed=true;unwatch();clearInterval(timer);},get attempted(){return attempted;}};
}
