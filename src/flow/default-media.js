import { askTheSystem } from '../devices/body-camera/ask.js?v=0.21.23';
import { frontOf } from '../devices/display/front.js?v=0.21.23';
import { coachCalled, spaced } from '../coach/model/coaches.js?v=0.21.23';
import { mediaActions, mediaWishStore, deviceLook, MIC_KEY, MIC_OWN_KEY, ASK_KEYS } from '../devices/platform/media-wish.js?v=0.21.23';
import { onDocument } from '../devices/touch/index.js?v=0.21.23';
import { el } from '../devices/display/dom.js?v=0.21.23';
import { appOf, inApp, isIOS } from '../devices/platform/index.js?v=0.21.23';
import { canOpenSettings, openSettings, whereToAllow } from '../devices/platform/permission-help.js?v=0.21.23';
// Camera and microphone follow the person's wishes (issue 219, media-wish.js), one for each,
// saved; checked now, on every return to the front, and every few seconds. The person's camera and microphone buttons turn it over.
// ChengYeh, 2026-12-27 (issue 2774): 「第一次打開時就問同不同意，不同意就關著，顯示禁止，點禁止的時候才在問一次」. The app opened the first time asks for both, with the
// system's own question. 「不允許」 turns that one off, crossed out, and nothing asks again (no lesson, no return to the app, no tap elsewhere) but a press of that button.
const REFUSED=['NotAllowedError','SecurityError','PermissionDeniedError'];
/** No camera to open: asked again only when the person turns it on or comes back (one may be plugged in by then), not every few seconds (issue 2122). */
const MISSING=['NotFoundError','OverconstrainedError'];
/** The camera opened and what reads the picture could not start (its model does not come down), this many times: it is not tried again by itself. It
 *  went on and off all through a lesson, the 3D picture small and large with it (issue 2648). The person's 「再試一次」 tries again, and so does coming back. */
const GIVE_UP=2;
const who=()=>spaced(coachCalled()).trimStart(),hi=()=>`和${spaced(coachCalled())}打招呼`;
export function setupDefaultMedia({press=null /* devices/mic/tap.js: everywhere but in a lesson */,need=()=>({camera:true,mic:true}) /* does the program have a use for them now? */,soundWanted=()=>true,soundLacks=()=>null /* 'coach' or 'music': the AI has that one off, the other is heard */,micAsked=()=>{} /* the person's own press for the microphone */,checked=()=>{} /* the wish was looked at: turned on just now, back in front, every few seconds */,micOn=()=>{} /* (on) the page's own microphone is wanted, told before it is opened, or not any more: then the page mixes with other apps (the same file) */,micOff=()=>{} /* (now) the app gives the microphone back (devices/platform/sound-session.js); now: the button says off, not after her sentence */,document,camera,voice,onError=()=>{},wishStore=mediaWishStore(),micStore=mediaWishStore(undefined,MIC_KEY),micOwn=mediaWishStore(undefined,MIC_OWN_KEY,false),asks={camera:mediaWishStore(undefined,ASK_KEYS.camera,false),mic:mediaWishStore(undefined,ASK_KEYS.mic,false)},askPerson=null /* devices/platform/ask-person.js */,known={camera:mediaWishStore(undefined,'yoga2.media.known.v1',false),mic:mediaWishStore(undefined,'yoga2.mic.known.v1',false)} /* the system has asked for it once, and was answered */,askSystem=askTheSystem,stopsOthers=()=>!inApp()&&isIOS() /* the phone gives a page's microphone the sound alone: another app's voice ends (sound-session.js) */,startsShut=()=>false /* opened anew with 「讓 AI 操作」 on (devices/platform/remote-switch.js leftOn) */,everyMs=3000,setInterval=globalThis.setInterval}){
 const audioRetry=el(document, 'audio-retry'),hello=el(document, 'coach-hello'),root=el(document, 'media-startup'),button=el(document, 'media-start'),status=el(document, 'media-start-status');
 let attempted=false,disposed=false;
 // 讓 AI 操作 (issue 2774; the table in docs/REMOTE.md 「相機和麥克風」). ChengYeh, 2026-12-27: 「MCP 開啟時，要先關閉相機跟麥克風，要開的時候要同意畫面，點同意」「整個相機跟麥克風關到跟一開始打開app
 // 一樣要授權」. As that switch goes on both are shut and turned off, so nothing here opens them again by itself (every few seconds, back in front, a tap
 // elsewhere). The phone's own permission cannot be handed back, so the app asks in its place: each opens only as the person presses its button, and then 「同意」
 // on its own card (ask-person.js): 「MCP 的時候，先關閉，等人點打開」. No AI and no lesson brings that card. Agreed once, it holds until the switch goes on again or the app is opened anew with it on.
 // Until 2027-01-01 the microphone went with the camera: with the camera off it was shut, whatever its own wish said. It stays shut then, till the person presses it.
 if(!micOwn.value){if(wishStore.decided&&!wishStore.value)micStore.set(false);micOwn.set(true);}
 const micWanted=()=>(micStore.value||Boolean(press?.listening) /* this once */)&&!asks.mic.value;
 const CARD={camera:['相機','camera','相機畫面（你本人）會給連上的 AI；每拿一次，螢幕都會顯示「外部 AI 正在看相機」。'],mic:['麥克風','microphone','App 會聽你說話；辨識出來的字會給連上的 AI，不是錄音。']};
 function question(what,then){
  const [name,about,gives]=CARD[what];
  return askPerson?.ask({about:`${about} on`,title:`打開${name}？`,yes:'同意',words:`打開「讓 AI 操作」時，${name}關掉了。打開後，${gives}${what==='mic'&&stopsOthers()?'在 iPhone 的網頁上，別的 App 的語音（例如 Claude）會停下來。':''}`,
   does:()=>{asks[what].set(false);then();}});
 }
 /** May it be opened? If not, the person is being asked, and their 「同意」 goes on with then(). */
 // The system's question comes first (App Store: no screen with a 「不要」 before it): one that was never answered is asked for, then the card.
 const may=(what,then)=>{
  if(!asks[what].value)return true;
  if(known[what].value)question(what,then);
  else{const mic=what==='mic';if(mic){askingMic=true;micOn(true);}void askSystem(what).then(said=>{if(mic){askingMic=false;micOn(listens());}if(disposed||!asks[what].value)return;if(said!=='none')known[what].set(true);if(said==='no'){no[what]=true;refresh();}else question(what,then);});}
  return false;
 };
 /** Both, one card after the other: the camera opens on its own yes, whatever is said to the microphone. */
 const both=()=>{if(!may('camera',both))return;set(true);may('mic',()=>setMic(true));};
 let askingMic=false /* the system's own question for it is on the screen */;const no={camera:false,mic:false}; // the person said 「不允許」 to it
 const forget=()=>{for(const w in asks)asks[w].set(true);wishStore.set(false);micStore.set(false);refused=false;cameraFailed=0;retryNext=false;};
 /** Is the page's microphone open, on its way, or to be opened again by itself (a show holds it back)? Not one that is off or refused. */
 const listens=()=>{const v=voice.mediaStatus;return Boolean(askingMic||v.active||v.phase==='starting'||micWanted()&&!v.denied&&v.phase!=='unsupported');};
 const gaveUp=()=>{const c=camera.mediaStatus;return cameraFailed>=GIVE_UP&&!c.open&&c.phase==='error';};
 // Another reason has a rule of its own: refused, no camera, or in use by another app (asked for again: it may be free by now).
 const cameraCame=()=>{const c=camera.mediaStatus;cameraTook??=Date.now()-cameraTried;if(c.open){cameraFailed=0;check();}else if(c.phase==='error'&&![...REFUSED,...MISSING,'NotReadableError'].includes(c.error))cameraFailed++;refresh();};
 // Is a refusal an answer of the person's? After their tap it is, and when it took a person's time. One that comes at once and without a tap is the browser's, which
 // wants a tap first, or the system's, which keeps the answer it had: no question was on the screen, and the next tap tries.
 const PERSON_MS=800,answered=(tried,took)=>(afterTap()&&tried>=tappedAt)||(took??0)>=PERSON_MS;
 // In the Android and the Windows app (which asks by itself, windows/Yoga2/MediaConsent.cs) a refusal is always the person's: nothing there wants a tap first. How long it took says nothing: its question hides the page, camera and listening
 // stop, and what is asked for again on the way back is refused at once (issue 2796, seen on a Pixel 7). before: that refusal was there as a button was pressed.
 const sure=()=>['android','windows'].includes(appOf()),before={camera:false,mic:false};
 const pressAgain=()=>{const c=camera.mediaStatus;before.camera=c.phase==='error'&&REFUSED.includes(c.error);before.mic=Boolean(voice.mediaStatus.denied);};
 /** 「不允許」: that one is off from now on. Pressed on its own button and refused at once, the system asks no more: the app opens its page in the phone's settings, and
  *  the wish stays, for the way back. → whether something was turned off. */
 function answers(){
  const c=camera.mediaStatus,v=voice.mediaStatus,on=wishStore.value,pressed=buttonAt;let off=false;
  if(c.open&&on&&wishStore.decided===false)wishStore.set(true);if(v.active&&!v.asking&&micStore.decided===false)micStore.set(true); // allowed: kept. Asked, it is no answer yet (issue 2796)
  if(c.open&&!known.camera.value)known.camera.set(true);if(v.active&&!v.asking&&!known.mic.value)known.mic.set(true);
  if(v.denied)micTook??=Date.now()-micTried;
  const camNo=!c.open&&c.phase==='error'&&REFUSED.includes(c.error),micNo=!v.active&&Boolean(v.denied);if(!camNo)before.camera=false;if(!micNo)before.mic=false;
  const cam=on&&camNo&&!before.camera&&(sure()||cameraTried>0&&answered(cameraTried,cameraTook)),mic=(micStore.value||press?.listening)&&micNo&&!before.mic&&(sure()||micTried>0&&answered(micTried,micTook));
  const noCam=cam&&pressed==='camera'&&(cameraTook??0)<PERSON_MS,barred=noCam||mic&&pressed==='mic'&&(micTook??0)<PERSON_MS;
  if(barred&&canOpenSettings()){buttonAt=null;tappedAt=-Infinity;pressAgain();openSettings();return false;} // the wish waits for the way back
  // The press is answered before she speaks: her line changes the voice's state, and this is read again.
  if(barred){const name=noCam?'相機':'麥克風';buttonAt=null;voice.notice?.(`${name}還沒有允許。${whereToAllow(name)}，再按一次。`);} // no page of the settings to open here (a browser, Mac, Windows): the button was pressed and nothing came: she says why, and where
  if(pressed==='camera'&&on&&!c.open&&c.phase==='error'&&MISSING.includes(c.error)&&cameraTried>=tappedAt){buttonAt=null;voice.notice?.('這台裝置找不到相機。接上相機後再按一次。');}
  if(cam){wishStore.set(false);known.camera.set(true);no.camera=off=true;}if(mic){micStore.set(false);known.mic.set(true);no.mic=off=true;}
  if(cam&&pressed==='camera'||mic&&pressed==='mic')buttonAt=null;return off; // the other one's refusal does not take the press away (issue 2796)
 }
 function refresh(){
  if(disposed)return;
  if(answers())return check();
  const c=camera.mediaStatus,v=voice.mediaStatus;micOn(listens());
  audioRetry.hidden=true; // issue 219: no button to tap; the app retries itself, a tap anywhere replays
 audioRetry.textContent=v.needsGesture?(v.activationWelcome?hi():'開啟聲音'):'重試聲音';
  hello.hidden=!v.welcomePending||Boolean(v.audioRetry);hello.disabled=Boolean(v.welcoming||v.welcomePreparing);hello.textContent=v.welcomePreparing?`${who()}正在準備招呼…`:v.welcoming?`${who()}正在打招呼…`:hi();
  root.hidden=Boolean(c.open&&v.active&&!v.outputBlocked);
  {const b=el(document,'camera-again');if(b)b.hidden=!(wishStore.value&&need().camera!==false&&gaveUp());}
  status.textContent=[c.open?'相機已開啟':c.phase==='requesting'?'等待相機權限':c.phase==='loading'?'相機準備中':'相機尚未啟用',v.active?'語音輸入已開啟':v.phase==='starting'?'語音等待啟用':v.phase==='unsupported'?'此瀏覽器不支援語音輸入':'語音輸入尚未啟用',...(v.outputBlocked?['語音輸出待啟用']:[])].join(' · ');
  button.textContent='啟用相機與語音';
  // The three device buttons in the top bar: the person's wish, and a mark when the system has not given the permission.
  if(c.open)no.camera=false;if(v.active)no.mic=false;const blocked=REFUSED.includes(c.error)&&!c.open,missing=MISSING.includes(c.error);
  const looks={'camera-toggle':deviceLook({wish:wishStore.value,open:Boolean(c.open),refused:blocked,unsupported:Boolean(c.unsupported)||missing||gaveUp()}),'mic-toggle':deviceLook({wish:micWanted(),open:Boolean(v.active),refused:Boolean(v.denied),unsupported:v.phase==='unsupported'}),'sound-toggle':deviceLook({wish:soundWanted()!==false,open:!v.outputBlocked,denied:Boolean(v.outputBlocked)})},lacks=soundLacks();if(lacks&&looks['sound-toggle']==='on')looks['sound-toggle']='part';
  for(const [id,look] of Object.entries(looks)){const b=el(document,id);if(b){(b.dataset||(b.dataset={})).look=look;b.setAttribute?.('aria-pressed',look==='part'?'mixed':String(look==='on'));b.setAttribute?.('aria-label',`${{'camera-toggle':'相機','mic-toggle':'麥克風','sound-toggle':'聲音'}[id]}${look==='part'?lacks==='music'?'（音樂關著）':'（教練關著）':look==='blocked'?id==='mic-toggle'&&v.deafTo?'（聽不懂這個語言）':id==='camera-toggle'&&gaveUp()?'（開不起來）':id==='camera-toggle'&&missing?'（找不到相機）':'（開不起來）':look==='off'&&(id==='camera-toggle'?no.camera||blocked:id==='mic-toggle'&&(no.mic||Boolean(v.denied)))?'（未取得權限）':''}`); /* #1588: a refused one is not on */if(id==='camera-toggle')b.textContent=look==='off'?'開啟相機':'關閉相機';}}
 }
 function prime(event){if(event?.target?.closest?.('#media-start, #coach-hello, #audio-retry, #voice-stop, #voice-output, #guidance-toggle, #stage-play, #play, #restart, [data-voice-text], #voice-form'))return;if(disposed||document.hidden)return;try{if(event)voice.prepareAudio?.();else voice.primeAudio?.();}catch(error){onError(error);}}
 let holdMic=false,cameraFailed=0,cameraTried=0,micTried=0,cameraTook=null,micTook=null /* ms from the request to the refusal */,buttonAt=null /* 'camera' | 'mic': the button just pressed */,tappedAt=-Infinity,retryNext=false,refused=false /* 「不允許」 in answer to a tap of the person's */;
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
  answers();
  const retry=retryNext;retryNext=false;
  { const c=camera.mediaStatus,v=voice.mediaStatus; if(!retry&&afterTap()&&((cameraTried>=tappedAt&&REFUSED.includes(c.error))||(micTried>=tappedAt&&v.denied)))refused=true; }
  for(const action of mediaActions({wish:wishStore.value,micWish:micWanted(),visible:!document.hidden,holdMic,need:need(),retry,...state(retry)})){
   try{
    if(action==='camera-start'){cameraTried=Date.now();cameraTook=null;Promise.resolve(camera.start()).catch(onError).finally(cameraCame);}
    else if(action==='camera-stop')camera.stop?.();
    else if(action==='mic-start'){micTried=Date.now();micTook=null;micOn(true);voice.enableListening();}
    else if(action==='mic-stop'){voice.disableListening?.();micOff(!micWanted());}
   }catch(error){onError(error);}
  }
  refresh();checked();
 }
 function start(event){
  if(disposed||document.hidden)return;
  if(event&&(asks.camera.value||asks.mic.value))return both();
  const first=!attempted;attempted=true;
  if(event){pressAgain();wishStore.set(true);micStore.set(true);cameraTried=0;micTried=0;tappedAt=Date.now();} // 「啟用相機與語音」: both; the person's tap tries again at once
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
  if(on){pressAgain();tappedAt=Date.now();cameraTried=micTried=0;retryNext=true;}
  check();
 }
 // The microphone's own switch: it turns the microphone alone, whatever the camera does (devices/mic/rules.js, rule 2).
 const openInTap=()=>{pressAgain();refused=false;tappedAt=Date.now();cameraTried=micTried=0;retryNext=true;};
 function setMic(on){
  if(disposed)return;
  if(on&&!may('mic',()=>setMic(true)))return;
  micStore.set(on);
  if(on)openInTap();
  check();if(!on)micOff(true); // also one that a show had let go only after her sentence
 }
 // A refused one looks shut: a press of it is always 「打開」.
 const refusedNow=what=>{const c=camera.mediaStatus;return what==='camera'?!c.open&&c.phase==='error'&&REFUSED.includes(c.error):Boolean(voice.mediaStatus.denied);};
 el(document,'camera-toggle')?.addEventListener('click',()=>{const on=!wishStore.value||refusedNow('camera');if(on)buttonAt='camera';set(on);});
 // Said (「打開相機」「關閉相機」): the wish itself, on or off, not a press that turns it over.
 const setCamera=on=>{if(on)buttonAt='camera';set(on);};
 for(const id of ['mic-toggle','voice-toggle'])el(document,id)?.addEventListener('click',()=>{const deaf=voice.mediaStatus.deafTo;if(deaf){voice.notice?.(deaf);return;} /* no permission would help (issue 2871) */const on=!micWanted()||refusedNow('mic');if(on)buttonAt='mic';setMic(on);if(on)micAsked();});
 /** The button to talk with. With the microphone off it listens this once and is off again; one that was never agreed to is asked for first. */
 function pressTalk(){
  if(disposed||!press)return;const deaf=voice.mediaStatus.deafTo;if(deaf){voice.notice?.(deaf);return;}
  if(!press.listening&&!may('mic',()=>{micStore.set(true);pressTalk();}))return;
  if(press.press()){buttonAt='mic';openInTap();micAsked();}
  check();
 }
 /** It may be opened at once, with no question to the person: as the finger comes down, not only as it goes up. */
 const talkReady=()=>!asks.mic.value&&Boolean(known.mic.value)&&!voice.mediaStatus.denied&&!voice.mediaStatus.deafTo;
 /** The finger stays on the button: a whole conversation (devices/mic/tap.js). */
 function holdTalk(){const was=press?.listening;if(disposed||!press?.hold())return;if(!was){buttonAt='mic';openInTap();micAsked();}check();}
 onDocument(document,'click',event=>{prime(event);retryInTap(event);},{capture:true});
 // Any tap: what the wish wants but is closed is started inside the tap, where iPhone allows it (a
 // start outside a tap was refused, or the system closed it). A refusal here is the person's own.
 let lastTapTry=0;
 function retryInTap(event){
  if(disposed||document.hidden||!wishStore.value&&!micWanted()||Date.now()-lastTapTry<3000)return;
  if(event?.target?.closest?.('#camera-toggle, #voice-toggle, #mic-toggle, #talk-button, #media-start'))return; // their own handlers
  // 「不允許」 is an answer: no other tap asks again, only the button or coming back to the app (issue 905).
  const st=state();if(refused||st.camera.denied||st.mic.denied)return;if((st.camera.open||st.camera.unsupported||!wishStore.value)&&(st.mic.open||st.mic.unsupported||holdMic||!micWanted()))return;
  lastTapTry=Date.now();tappedAt=lastTapTry;cameraTried=0;micTried=0;check();
 }
 button.addEventListener('click',start);
 el(document,'camera-again')?.addEventListener('click',()=>{cameraFailed=GIVE_UP-1;set(true);}); // failed once more: the button is there again
 hello.addEventListener('click',start);
 audioRetry.addEventListener('click',()=>{if(!disposed&&!document.hidden)voice.primeAudio?.();refresh();});
 // Back in the app: is what the person asked for open again? If the permission is not there, ask for it
 // (「app 切換回來，就要看權限回來沒，沒有就去要」). At most once every 5 s: the three events come together.
 let backAt=-Infinity;
 // The system's own question takes the focus and gives it back, and on Android the page is hidden behind it: that is an answer, not a return. Taken for one, what was
 // asked was forgotten, and the 「不允許」 with it: the app asked again at the next start (issue 2796). The page may hear of the way back twice (shown, then the focus).
 const ANSWER_MS=5000;let answerUntil=-Infinity;
 const asking=()=>{const v=voice.mediaStatus;return camera.mediaStatus.phase==='requesting'||v.phase==='starting'||Boolean(v.active&&v.asking);};
 const left=()=>{if(asking())answerUntil=Infinity;else if(answerUntil!==Infinity)answerUntil=-Infinity;} /* the focus goes first, then the page is hidden */,answer=()=>{if(answerUntil===Infinity)answerUntil=Date.now()+ANSWER_MS;return Date.now()<answerUntil;};
 const back=()=>{if(disposed||document.hidden)return;if(answer())return check();if(Date.now()-backAt>5000){backAt=Date.now();tappedAt=-Infinity;cameraTried=0;micTried=0;refused=false;retryNext=true;}check();};
 const unwatch=frontOf(document).on({away:left,blur:left,back(){if(attempted)back();else start();},focus:back});
 const timer=setInterval?.(()=>{if(!document.hidden)check();},everyMs);timer?.unref?.(); // (Node tests: do not keep the process alive)
 if(startsShut())forget();
 refresh();start();
 return {refresh,start,check,set,setMic,setCamera,pressTalk,holdTalk,get talkReady(){return talkReady();},
  /** 「停止聆聽」: said, as good as the button. */ stopListening(){setMic(false);},
  /** 「讓 AI 操作」 is being turned on: both shut, as when the app was first opened. */
  shutOut(){if(disposed)return;forget();check();micOff(true);},
  /** Neither is open, nor on its way to be. */
  get shut(){const c=camera.mediaStatus,v=voice.mediaStatus;return !c.open&&!['requesting','loading'].includes(c.phase)&&!v.active&&v.phase!=='starting';},
  /** 「讓 AI 操作」 is off again: what is shut stays shut, and a press of its button is enough once more. */
  letGo(){for(const w in asks)asks[w].set(false);},
  // A show stops listening while it plays and lets go after (the microphone open and the sound used are two things).
  holdMic(on){holdMic=Boolean(on);if(!holdMic)check();},
  /** Wished for, and the phone allows it. */
  get mayListen(){const v=voice.mediaStatus;return Boolean(micWanted()&&!v.denied&&v.phase!=='unsupported');},
  /** Can what the person says be heard now, without a press? If not, she names the buttons, not words to say. */
  get hears(){const v=voice.mediaStatus;return Boolean((!press?.place||press.state==='camera')&&micWanted()&&!v.denied&&v.phase!=='unsupported');},
  get wish(){return wishStore.value;},get micWish(){return micWanted();},/** Here one presses to talk. */ get presses(){return Boolean(press?.place);},
  dispose(){disposed=true;unwatch();clearInterval(timer);},get attempted(){return attempted;}};
}
