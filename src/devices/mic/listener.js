// 麥克風／聽人說話 (docs/MODULES.md, issue 584): the one place that makes a speech recogniser and reads what it
// heard. One Listener per conversation (voice-session.js), with its own state (wanted, recognition, the input
// counters; issue 657). What is heard is tested here for noise, for the coach's own echo (ports.echo) and for a
// still mouth, and only then given to the conversation through its ports: interruptForInput, acceptText,
// resumeAfterNothing, speak (「我沒有聽清楚」), emit; what the coach is saying it reads from ports too.
/** This phone, computer or browser cannot hear the app's language (issue 2871): no permission would help. In English the Chinese may still be heard. */
export function noLanguage(win=globalThis.window){const here=!appOf(win)?'這個瀏覽器':onComputer(win)?'這台電腦':'這支手機';return english()?`${here}聽不懂英文，請用按鈕或打字。要用說的，可以在 ⋯ 選單最上面選中文。`:`${here}聽不懂中文，請用按鈕或打字。`;}
export function recognitionMessage(code) {
  return ({ 'not-allowed':`未取得麥克風權限。${whereToAllow('麥克風')}，或用 ⋯ 選單裡「問教練」的按鈕和打字。`, 'service-not-allowed':whereToAllowSpeech()?`語音辨識沒有打開。${whereToAllowSpeech()}，或用 ⋯ 選單裡「問教練」的按鈕和打字。`:'語音服務沒有被允許，請用 ⋯ 選單裡「問教練」的按鈕。', network:'語音服務連線失敗，請重試或用 ⋯ 選單裡「問教練」的按鈕。', 'audio-capture':'找不到可用麥克風，請確認其他 App 沒有占用。', 'language-not-supported':noLanguage() })[code] || '語音聆聽已停止，請再按一次開啟，或用 ⋯ 選單裡「問教練」的按鈕。';
}

// Recognised "speech" that is only noise: hums and fillers (嗯嗯啊啊), one sound repeated
// (的的的的), or no word at all. It is dropped before it can interrupt the coach or reach the AI.
// A word said again and again (抽筋抽筋抽筋, 休息休息休息) is that word, not noise: whoever is hurt shouts it. Of one sound alone only the ones
// that mean something: stop, wait, pain, and an answer (對對對, 好好好).
const CRY = /[停痛疼暈晕昏喘救傷伤累]|不要|不行/, MEANT = /[停等痛疼暈晕昏喘救累悶闷麻對对好是要]/;
const FILLER = /^[嗯恩啊阿呃額喔哦噢欸誒唉哎哈呵嘿哼嘛呀耶吼齁咦嗚唔ㄜ]+$/u;
/** The same in English: hums, laughs, and a sound with no word in it. A cry (「ow」) is none. */
const HUMS = /^(?:(?:u+m+|u+h+|h+m+|m+h*m*|a+h+|o+h+|e+r+m*|e+h+|huh|(?:ha|he)+h?|mhm|uh ?huh|la|na|da|ooh|aah|phew|psst|tsk)\s*)+$/;
export function isNoise(text) {
  if (english()) { const said = String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim(); if (!/[\p{L}\p{N}]/u.test(said) || HUMS.test(said)) return true; if (!isChinese(said)) return false; }
  const t = String(text || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
  if (!t || !/[\p{L}\p{N}]/u.test(t)) return true;
  if (FILLER.test(t)) return true;
  if (CRY.test(t)) return false;
  const chars = [...t], kinds = new Set(chars).size;
  if (chars.length >= 3 && kinds === 1) return !MEANT.test(t);
  if (chars.length >= 6 && kinds === 2 && chars.some(c => FILLER.test(c))) return true;
  // Mostly fillers (嗯嗯啊對啊嗯): at least 4 sounds and under a third of them anything else.
  if (chars.length >= 4 && chars.filter(c => !FILLER.test(c)).length * 3 < chars.length) return true;
  return false;
}

import { FINAL_LAG, isSung } from './echo.js?v=0.21.43';
import { english, isChinese } from '../language/index.js?v=0.21.43';
import { mayHear } from './rules.js?v=0.21.43';
import { whereToAllow, whereToAllowSpeech } from '../platform/permission-help.js?v=0.21.43';
import { appOf, onComputer } from '../platform/index.js?v=0.21.43';

/** The recogniser is asked again this long after it ended. One that ends within QUICK of its start with nothing heard, several times in a row
 *  (a phone whose browser ends it at once: 71 starts in 10 s, for ever, issue 1972), is asked less and less often, up to SLOWEST. listen()
 *  itself keeps to it (notBefore): each sentence of hers asks for it too, and in a lesson that had it back at every 150 ms. */
export const AGAIN = 150, QUICK = 1000, SLOWEST = 3000, againAfter = quick => Math.min(SLOWEST, AGAIN * 2 ** Math.max(0, quick - 2));

/** Everywhere but in a lesson: this long with no new word, and the sentence is over. */
export const SETTLE_MS = 1500;
/** Somebody was heard and everything stands still for them, and no word comes for this long: it is over as if the recogniser had ended it. Google's on a Pixel 7 never
 *  does: beside a song, 3 of 6 「暫停」 had no words and the MV stood still for more than a minute (0.21.30, 2027-01-02). The words of a real sentence come within 2 s. */
export const NO_WORDS_MS = 6000;
/** The button was turned off in the middle of one: this long after that. */
export const HURRY_MS = 700;

export class Listener {
  /** ports: what it needs from the conversation (voice-session.js), by name, nothing else (issue 657). */
  constructor(ports) {
    this.p = ports;
    this.wanted = false; this.opened = false; this.recognition = null; this.emptyTurns = 0; this.emptyOnsets = 0; this.onsetOnly = false;
    this.inputHistory = []; this.inputLastEvents = {}; this.inputPhase = 'off'; this.inputObserved = { audioActive: null, soundActive: null, speechActive: null };
    this.inputCounts = { starts: 0, audioStarts: 0, soundStarts: 0, speechStarts: 0, resultEvents: 0, acceptedFinals: 0, echoResults: 0, manualInputs: 0, noMatches: 0, errors: 0, reconnects: 0 };
  }
  /** Rule 2 (rules.js), asked at the first sound and at every result. */
  /** No mouth is to be seen: the microphone alone decides (rules.js, rule 2 B). */
  get alone(){return !this.pressed&&!this.p.mouthOpen()&&this.p.mouthSeen?.()===false;}
  /** The person has the button on (rules.js, 1b). */
  get pressed(){return Boolean(this.settles||this.p.pressed?.());}
  mayHear(text=''){return this.pressed||mayHear({mouthMoving:this.p.mouthOpen(),seen:!this.alone,thinking:this.p.thinking,unseen:this.p.mouthUnseen(),stops:Boolean(text)&&this.p.stops(text)});}
  inputEvent(type,{native=false,code,final}={}){
    const derived=['echo-result','accepted-final'].includes(type),at=new Date().toISOString(),entry={at,type,origin:derived?'recognition-result':native?'browser-event':'controller',outputKind:this.p.speechKind||null,whileSpeaking:this.p.speaking};
    if(code)entry.code=code;if(typeof final==='boolean')entry.final=final;
    if(native&&!derived)this.lastNativeInputAt=at;this.inputLastEvents[type]=at;
    const counter={started:'starts','audio-start':'audioStarts','sound-start':'soundStarts','speech-start':'speechStarts',result:'resultEvents','accepted-final':'acceptedFinals','echo-result':'echoResults','manual-input':'manualInputs','no-match':'noMatches',error:'errors',reconnect:'reconnects'}[type];if(counter)this.inputCounts[counter]++;
    if(type==='audio-start'){this.inputObserved.audioActive=true;this.opened=true;} // the person allowed it: 'started' alone comes while the system still asks (issue 2796)
    if(type==='audio-end')this.inputObserved.audioActive=false;
    if(type==='sound-start')this.inputObserved.soundActive=true;
    if(type==='sound-end')this.inputObserved.soundActive=false;
    if(type==='speech-start')this.inputObserved.speechActive=true;
    if(type==='speech-end')this.inputObserved.speechActive=false;
    if(type==='ended')this.inputObserved={audioActive:false,soundActive:false,speechActive:false};
    if(['detached','disabled','stopped','error'].includes(type))this.inputObserved={audioActive:null,soundActive:null,speechActive:null};
    if(['starting','started','audio-start','audio-end','sound-start','sound-end','speech-start','speech-end','detached','ended','disabled','stopped','error'].includes(type))this.inputPhase=type;
    this.inputHistory=this.inputHistory.concat(entry).slice(-24);this.p.onMicrophoneEvent(entry);
  }
  get microphoneDiagnostics(){return {wanted:this.wanted,recognitionAttached:Boolean(this.recognition),phase:this.inputPhase,observed:{...this.inputObserved},counts:{...this.inputCounts},eventHandlersExposed:this.inputCapabilities||null,lastNativeEventAt:this.lastNativeInputAt||null,lastEvents:{...this.inputLastEvents},lastError:this.lastRecognitionError||null,history:this.inputHistory.map(e=>({...e})),note:'Recognition events only; no microphone waveform, level meter, recording or transcript. Missing events do not prove silence or a working microphone.'};}
  detachRecognition() {
    const recognition=this.recognition;this.recognition=null;
    if(recognition){recognition.onaudiostart=recognition.onaudioend=recognition.onsoundstart=recognition.onsoundend=recognition.onspeechend=recognition.onnomatch=null;recognition.onspeechstart=null;recognition.onresult=null;recognition.onend=null;recognition.onerror=null;recognition.onstart=null;try{recognition.abort();}catch{/* already ended */}this.inputEvent('detached');}
    if(this.listenTimer){this.p.cancelTimer(this.listenTimer);this.listenTimer=null;}
    if(this.againTimer){this.p.cancelTimer(this.againTimer);this.againTimer=null;}
  }
  enable() {
    if(this.wanted&&this.recognition)return;
    this.detachRecognition();
    if(!this.p.Recognition){this.wanted=false;this.p.emit('unsupported','這裡不支援語音辨識，可用 ⋯ 選單裡「問教練」的按鈕或打字問。');return;}
    this.wanted=true;this.emptyTurns=0;this.quickEnds=0;this.notBefore=0;this.listen();
  }
  disableListening(announce=true){
    this.wanted=false;this.detachRecognition();this.p.cancelInput();this.inputEvent('disabled');
    if(announce)this.p.emit('off','聆聽已關閉；教練仍可發聲。');
  }
  /** Shut, while what was said is still being answered: the conversation goes on. */
  rest(){if(!this.wanted)return;this.wanted=false;this.detachRecognition();this.inputEvent('disabled');if(this.p.thinking)this.p.emit('thinking','教練正在想，請等一下。');else if(!this.p.speechKind)this.p.emit('off','聆聽已關閉；教練仍可發聲。');}
  failListening(code,message,native=false){
    this.lastRecognitionError={code,at:new Date().toISOString()};
    this.disableListening(false);this.inputEvent('error',{native,code});try{this.p.onFailure('voice',code,{stage:'recognition',context:{native,microphone:this.microphoneDiagnostics}});}catch{/* diagnostics only */}this.p.onState({phase:'error',message,active:false,inputCode:code});
  }
  refreshListeningAfterOutput(kind) {
    this.notBefore=0; // she has finished: the person may answer now, so it is tried once at once, whatever came before
    // Some native continuous recognizers stop producing callbacks after TTS,
    // without firing onend/error. Rotate the input session at turn boundaries.
    // Never suspend input during speech or reopen input the user switched off.
    if(!this.p.refreshRecognitionAfterSpeech||!['welcome','reply'].includes(kind)||!this.wanted||!this.recognition||this.p.utterance)return;
    this.inputEvent('reconnect',{code:'output-ended'});
    this.detachRecognition();this.listen();
  }
  scheduleListen() {
    if(this.recognition)return;
    if(!this.wanted){this.p.emit('off','可以再開啟語音，或用 ⋯ 選單裡「問教練」的按鈕。');return;}
    const token=this.p.epoch;if(this.againTimer)this.p.cancelTimer(this.againTimer); // one is waiting at most
    this.againTimer=this.p.timer(()=>{this.againTimer=null;if(token===this.p.epoch&&this.wanted)this.listen();},Math.max(AGAIN,(this.notBefore||0)-this.p.now()));
  }
  listen() {
    if(!this.wanted||this.recognition)return;
    if(this.p.now()<(this.notBefore||0)){this.scheduleListen();return;}
    const token=this.p.epoch;let recognition;const finals=new Set(),since=new Map() /* each result's words: when they were first heard */;
    try{recognition=new this.p.Recognition();}catch{this.failListening('recognition-create-error','瀏覽器無法建立語音辨識；教練仍可發聲，可使用文字問答。');return;}
    const began=this.p.now();let heard=false,unheard=null;
    this.recognition=recognition;this.inputObserved={audioActive:null,soundActive:null,speechActive:null};this.inputCapabilities=Object.fromEntries(['onaudiostart','onaudioend','onsoundstart','onsoundend','onspeechstart','onspeechend','onnomatch','onresult'].map(key=>[key,key in recognition]));
    recognition.lang=english()?'en-US':'zh-TW';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
    const current=()=>token===this.p.epoch&&this.recognition===recognition&&this.wanted;
    // One sentence at a time, everywhere but in a lesson: some recognisers end it seconds after the last word, or never. SETTLE_MS with no new word and it is over.
    let half=null,settling=null;const settle=()=>{if(settling)this.p.cancelTimer(settling);settling=null;const h=half;half=null;if(!h||!current())return false;const results=h.results.slice();results[h.at]=Object.assign([{transcript:h.text,confidence:0}],{isFinal:true});for(let i=h.at+1;i<results.length;i++)finals.add(i);this.settles=true;try{recognition.onresult({resultIndex:h.at,results});}finally{this.settles=false;}
      if(this.recognition===recognition&&this.p.pressed?.()){this.detachRecognition();this.listen();} // it stays open: the next sentence is not to be the rest of this one
      return true;};
    this.hurry=()=>{if(current()&&half?.text){if(settling)this.p.cancelTimer(settling);settling=this.p.timer(settle,HURRY_MS);}};
    const empty=(ended=true)=>{
      if(!current()||settle())return;
      if(ended)this.inputEvent('ended',{native:true});this.detachRecognition();
      this.quickEnds=!heard&&this.p.now()-began<QUICK?(this.quickEnds||0)+1:0;const wait=againAfter(this.quickEnds);this.notBefore=wait>AGAIN?this.p.now()+wait:0;
      if(this.pressed||this.p.utterance||this.p.speechKind==='reply'){this.scheduleListen();return;}
      if(this.p.inputActive&&this.onsetOnly){this.onsetOnly=false;this.emptyOnsets=(this.emptyOnsets||0)+1;}
      if(this.p.inputActive){this.p.speak('我沒有聽清楚，請再說一次。');this.scheduleListen();return;}
      this.emptyTurns++;
      this.p.emit('waiting','仍在聆聽，隨時可以說話。');this.scheduleListen();
    };
    recognition.onstart=()=>{if(current()){this.inputEvent('started',{native:true});if(this.lastRecognitionError)this.lastRecognitionError={...this.lastRecognitionError,recoveredAt:new Date().toISOString()};if(this.listenTimer)this.p.cancelTimer(this.listenTimer);this.listenTimer=null;this.p.emit('listening','正在聽，請說一句指令或課程問題。');}};
    // A sound alone pauses the coach so the person can talk; after two sounds in a row that held no words (a fan,
    // music, the coach's own voice coming back), a sound alone does not, until words come: interim words still
    // pause at once (onresult). Each empty one used to pause the lesson and say 「我沒有聽清楚」 (the full test, 2026-12-14).
    recognition.onspeechstart=()=>{if(!current())return;heard=true;this.inputEvent('speech-start',{native:true});if(!this.mayHear()){this.inputEvent('mouth-still',{native:true});return;}if(this.emptyOnsets>=2||this.alone||this.pressed||this.p.soundsPause?.()===false){this.inputEvent('onset-ignored',{native:true});return;}if(!this.p.utterance&&!this.p.echo.text&&!this.p.thinking){this.onsetOnly=true;this.p.interruptForInput();if(unheard)this.p.cancelTimer(unheard);unheard=this.p.timer(()=>{unheard=null;if(current()&&this.onsetOnly&&this.p.inputActive)empty(false);},NO_WORDS_MS);}};
    for(const [handler,type] of Object.entries({onaudiostart:'audio-start',onaudioend:'audio-end',onsoundstart:'sound-start',onsoundend:'sound-end',onspeechend:'speech-end',onnomatch:'no-match'}))recognition[handler]=()=>{if(current()){if(type==='sound-start')heard=true;this.inputEvent(type,{native:true});}};
    recognition.onend=()=>empty(true);
    recognition.onerror=(event)=>{
      if(!current())return;
      if(event.error==='no-speech'||event.error==='aborted'){this.inputEvent('error',{native:true,code:event.error});empty(false);return;}
      this.failListening(event.error||'recognition-error',recognitionMessage(event.error),true);
    };
    recognition.onresult=(event)=>{
      if(!current())return;heard=true;
      const results=event.results;if(!this.settles&&(this.pressed||this.p.oneByOne?.()&&this.mayHear())){if(settling)this.p.cancelTimer(settling);const list=Array.from(results),at=list.findIndex((r,i)=>i>=(event.resultIndex||0)&&!r.isFinal&&!finals.has(i));half=at<0?null:{at,results:list,text:list.slice(at).map(r=>String(r[0]?.transcript||'')).join('').trim()};settling=half?.text?this.p.timer(settle,SETTLE_MS):null;}
      this.inputEvent('result',{native:true,final:Array.from(results).slice(event.resultIndex||0).some(result=>result.isFinal)});
      for(let index=event.resultIndex||0;index<results.length;index++)if(!since.has(index))since.set(index,this.p.now()-(results[index]?.isFinal?FINAL_LAG:0));
      // Only while the camera sees the mouth moving (the person, 2026-12-14: 「camera 看到嘴巴在動，才把聲音分析，其它時候都
      // 忽略麥克風的聲音，聲音讀進來不處理」): otherwise what the microphone heard is dropped, unread.
      // A word to stop, while the AI thinks, is the one thing heard without it (rules.js, issue 2366): the whole of it, not half a word.
      let blind=false;
      if(!this.mayHear()){
        blind=true;let stop=false;
        for(let index=event.resultIndex||0;index<results.length;index++)if(results[index]?.isFinal&&!finals.has(index)){if(this.mayHear(String(results[index][0]?.transcript||'').trim()))stop=true;else finals.add(index);}
        if(!stop){this.inputEvent('mouth-still',{native:true});return;}
      }
      for(let index=event.resultIndex||0;index<results.length;index++){
        const result=results[index],alternative=result?.[0],text=String(alternative?.transcript||'').trim();
        if(!text||finals.has(index)||(blind&&!result.isFinal))continue;
        // The coach's own voice, a cough, a dog: not the person. It does not cut the coach off, and
        // if a half-heard word already did, the practice goes on and the cut sentence is said again.
        // A cry of a few letters is never hers, though she says the same words just now (「頭暈就先停一下」, issue 2641): a lesson stopped for nothing goes on again.
        const alone=this.alone,echo=(this.p.echo.is(text,{since:since.get(index),final:Boolean(result.isFinal)})&&!(result.isFinal&&text.length<=(english()?24:5)&&this.p.cries(text)))||(alone||this.pressed)&&!this.p.stops(text)&&this.p.echo.hers(text),noise=!echo&&(isNoise(text)||isSung(text,this.p.sung?.(),alone));
        if(echo||noise){
          this.inputEvent(echo?'echo-result':'noise-result',{native:true,final:Boolean(result.isFinal)});
          if(result.isFinal){finals.add(index);if(!this.pressed)this.p.resumeAfterNothing();} // pressed: a cough is not what it was pressed for, it goes on listening
          continue;
        }
        if(!this.pressed&&alternative.confidence>0&&alternative.confidence<.55){
          if(result.isFinal&&alone){finals.add(index);this.p.resumeAfterNothing();continue;} // somebody else, the television: she doesn't ask the room to say it again
          if(result.isFinal){finals.add(index);if(!this.p.utterance&&!this.p.speechKind){this.p.interruptForInput();this.p.speak('我沒有聽清楚，請再說一次。');}}
          continue;
        }
        // Half-heard words that are mostly hers, while she talks or just did, do not pause her; the final words decide,
        // after the echo test (「站直」 half-heard as 「正直」 paused the lesson for 26 s). Other words still cut in at once.
        if(!result.isFinal&&this.p.echo.likely(text))continue;
        // While the AI thinks, only the final words are for the conversation to take or to hold (acceptText): half a word threw its answer away.
        const thinking=this.p.thinking;if(!thinking){this.onsetOnly=false;this.p.interruptForInput();}
        if(!result.isFinal)continue;
        finals.add(index);this.emptyTurns=0;this.emptyOnsets=0;this.onsetOnly=false;this.inputEvent('accepted-final',{native:true});this.p.acceptText(text,{source:'recognition'});
      }
    };
    this.inputEvent('starting');this.p.emit('starting','正在開啟語音，請允許瀏覽器使用麥克風。');
    try{
      this.listenTimer=this.p.timer(()=>{if(current()){this.failListening('recognition-start-timeout','語音辨識在 12 秒內未啟動，請點擊重新啟用；教練仍可發聲。');}},12000);
      recognition.start();
    }catch{this.failListening('recognition-start-error','瀏覽器無法啟動聆聽，請再點一次；教練仍可發聲。');}
  }
}
