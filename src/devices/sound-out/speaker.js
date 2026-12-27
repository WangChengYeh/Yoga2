// 聲音輸出／教練說話 (docs/MODULES.md, issue 584): one sentence at a time through the voice the device gives
// (speech.synthesis), with the start and playback watchdogs, the retry after a failure, and the tap an iPhone
// may want first. One Speaker per conversation (voice-session.js), with its own state (utterance, speechKind,
// failedSpeech, the audio fields; issue 657). What it needs from the conversation comes as ports: timer /
// cancelTimer, emit, finishInput, cancelInput, listen / scheduleListen (to hear again after a sentence),
// echo.remember / echo.expire, and whether the microphone is on.
import { inApp } from '../platform/index.js?v=0.20.132';
import { english, isChinese, tr } from '../language/index.js?v=0.20.132';
/** After the speech is stopped, the next sentence waits this long; a sentence that ended unsaid is asked for again after it, UNSAID_TRIES times (#1482). */
export const SPEECH_SETTLE_MS=300,UNSAID_TRIES=1;
/** The longest a sentence may take: about twice a slow voice (four characters a second; in English about ten letters). */
export const sentenceMs=text=>Math.min(60000,4000+String(text).length*(isChinese(text)||!english()?350:130));
/** How long a sentence takes to say, known before it is said (the person, 2026-12-21: 「語音一句多長應該事先就知道，就應該講完，
 *  不應該有講不完，被下一句打斷」; 「動作跟說話要一致」): SPEECH_CHAR_MS a character at rate 1, and SPEECH_PAD_MS. A lesson's step
 *  lasts at least this long for its words (courses/kit.js), and a line waits for the one being said (below). */
export const SPEECH_CHAR_MS=230,SPEECH_PAD_MS=300,SPEECH_RATE=.95;
/** A letter of an English line, spaces and marks counted: about 15 a second, 170 words a minute. */
export const SPEECH_LETTER_MS=65;
export const speechMs=(text,rate=SPEECH_RATE)=>Math.round(String(text??'').length*(english()&&!isChinese(text)?SPEECH_LETTER_MS:SPEECH_CHAR_MS)/rate+SPEECH_PAD_MS);
/** English voices that sound like a teacher, best first. Apple lists its joke voices (Albert, Bells, Zarvox) as en-US too: one that is neither here nor the
 *  system's own choice is never picked, the system picks by the language. */
const TEACHERS=/^(?:Ava|Zoe|Samantha|Allison|Joelle|Susan|Google US English|Microsoft (?:Aria|Jenny|Ava|Emma|Zira))/;
const JOKES=/^(?:Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
/** The voice for a line: Chinese for Chinese; in the English app an English one. → { lang, voice } */
export function voiceFor(text,voices=[]){
  const of=(lang,list=voices)=>list.find(v=>v.lang===lang&&v.localService)||list.find(v=>v.lang?.startsWith(lang.slice(0,2))&&v.localService)||list.find(v=>v.lang===lang)||list.find(v=>v.lang?.startsWith(lang.slice(0,2)))||null;
  const said=String(text),han=(said.match(/[\u3400-\u9fff]/g)||[]).length;
  if(!english()||han*4>said.length)return {lang:'zh-TW',voice:of('zh-TW')};
  // The device's own first: one that is not sends her words to the browser's company (issue 2878, as privacy-web.html says). Only Apple's joke voices here: none, and the system picks by the language.
  const speaks=voices.filter(v=>v.lang?.startsWith('en')),own=speaks.filter(v=>v.localService),good=list=>of('en-US',list.filter(v=>TEACHERS.test(v.name||'')))||list.find(v=>v.default)||null;
  return {lang:'en-US',voice:own.length?good(own)||of('en-US',own.filter(v=>!JOKES.test(v.name||''))):good(speaks)};
}
/** Lines that wait for each other instead of cutting: the course's own words. A reply to the person still cuts in, and a warning (over) cuts a
 *  correction. One line waits: the newest cue, never replaced by a correction, and only as long as it is still true (within). */
const WAITS=['guidance','correction'];
export class Speaker {
  /** ports: what it needs from the conversation (voice-session.js), by name, nothing else (issue 657). */
  constructor(ports) {
    this.p = ports;
    // Its own state: utterance, speechKind, failedSpeech, speechTimer, speaking, the audio* fields, systemVoice
    // (the rest start unset, as they did on the conversation).
    this.utterance = null; this.speaking = false;
    this.token = null; this.unsaid = null; // the sentence she is on (one token through its tries), and the one that waits to be asked for again
  }
  /** The sentence she is on, from the moment it is asked for until it is over or stopped; the same one while it is tried again. */
  get sentence(){return this.utterance||this.unsaid||this.retrying?this.token:null;}
  primeAudio(){
    // A zero-volume utterance is not proof of audible readiness and can occupy
    // the native queue. Only warm the voice list/resume; real speech confirms start.
    if((!this.p.audioEnabled('reply')&&!this.p.audioEnabled('guidance'))||!this.p.synthesis||!this.p.Utterance)return;
    try{this.p.synthesis.getVoices?.();if(this.p.synthesis.paused)this.p.synthesis.resume?.();}catch{/* Real speech reports errors. */}
  }
  audioSnapshot(event,utterance=this.utterance){
    let voices=[];try{voices=this.p.synthesis?.getVoices?.()||[];}catch{/* diagnostics must not throw */}
    const activation=this.p.getActivation();
    // How long the sentence is, not its words (spoken text stays out of reports): with started/ended it shows a
    // sentence cut short (issue 420, 「一句話沒講完整，就切畫面」).
    const snapshot={event,at:new Date().toISOString(),chars:String(utterance?.text||'').length,userActivation:activation?{active:Boolean(activation.isActive),hasBeenActive:Boolean(activation.hasBeenActive)}:null,requestedVoiceLanguage:utterance?.voice?.lang||null,language:utterance?.lang||null,paused:Boolean(this.p.synthesis?.paused),speaking:Boolean(this.p.synthesis?.speaking),pending:Boolean(this.p.synthesis?.pending),voiceCount:voices.length,voiceMode:this.systemVoice?'system-default':'preferred-local',recognitionAttached:Boolean(this.p.recognition),wanted:this.p.wanted,kind:this.speechKind||null,characters:String(utterance?.text||'').length};
    this.audioEvents=(this.audioEvents||[]).concat(snapshot).slice(-40);return snapshot;
  }
  // No 重試聲音 button (issue 219, the person: 「需要人點？」): a failed line is tried again by itself
  // once, and a tap anywhere replays it (iPhone may need one). A line older than 20 s is let go:
  // the lesson has moved on.
  retryDropped(){
    if(!this.failedSpeech)return false;
    // The first greeting waits for the first tap however late it comes.
    if(this.failedSpeech.kind!=='welcome'&&Date.now()-(this.failedSpeech.at||0)>20000){this.failedSpeech=null;return false;}
    return this.retryAudio();
  }
  /** Nothing can be said before a tap. The only failure that stops the lines after it: one that just failed says nothing
   *  about the next (it used to silence all of them until a tap). */
  get waitsForTap(){return Boolean(this.audioBlocked&&(this.audioNeedsGesture||this.lastAudioError==='not-allowed'));}
  /** A line that failed is said once more in a moment: the one after it waits. */
  get retrying(){return Boolean(this.again&&this.again===this.failedSpeech&&!this.utterance);}
  retryAudio(){
    if(this.utterance)return Boolean(this.failedSpeech);
    if(!this.failedSpeech||(this.p.inputActive&&!this.audioNeedsGesture)||!this.p.audioEnabled(this.failedSpeech.kind))return false;
    const failed=this.failedSpeech;this.audioSnapshot('manual-retry');
    this.speak(failed.text,{kind:failed.kind,rate:failed.rate,retry:true,sentence:failed.sentence});return true;
  }
  audioFailure(code){
    this.audioBlocked=true;this.audioPrimed=false;this.lastAudioError=code;
    // In words for the person (#1577: 「瀏覽器回報」 and a code in brackets were a developer's); the code stays in the diagnostics.
    const reason=code==='not-allowed'?'還沒有允許播放聲音':code==='start-timeout'?'聲音沒有開始播放':code==='language-unavailable'?'這支手機的語音引擎沒有中文':'聲音播放中斷了';
    // #1631: retrying cannot help; the person adds a Chinese voice in the phone's settings.
    const message=code==='language-unavailable'?`教練的聲音沒有播出來：${reason}。文字已保留；請到手機的「設定 → 文字轉語音」下載中文（台灣）語音，或安裝 Google 語音服務。`:`教練的聲音沒有播出來：${reason}。文字已保留；會自己再試，點畫面任何地方也會重播這句。`;
    this.p.onAudioState({blocked:true,code,message});return message;
  }
  /** Whatever is being said is dropped, without the end-of-sentence steps (the conversation is stopping). */
  dropSpeech(){
    this.clearQueue();const utterance=this.utterance;this.utterance=null;this.unsaid=null;this.again=null;
    if(utterance){utterance.onstart=null;utterance.onend=null;utterance.onerror=null;this.stop();}
  }
  clearQueue(){this.queued=null;if(this.queueTimer){this.p.cancelTimer(this.queueTimer);this.queueTimer=null;}}
  /** kind: only a sentence of that kind, said or waiting; a line of another kind that waited for it is said now. */
  cancelSpeech(kind,{preserveInput=false,quiet=false}={}) {
    if(!kind||this.queued?.kind===kind)this.clearQueue();
    if(!this.utterance){
      // A sentence that waits to be tried again is stopped too: it was said 0.3 s or 1.5 s later, into the pause.
      if(this.again&&(!kind||this.again.kind===kind)){if(this.failedSpeech===this.again)this.failedSpeech=null;this.again=null;}
      const waits=this.speechKind;if(!waits||(kind&&kind!==waits)||(waits!=='reply'&&!this.unsaid))return false;
      this.unsaid=null;this.speechKind=null;if(waits==='reply'){this.p.nextTurn();if(!preserveInput)this.p.cancelInput();}
      this.p.scheduleListen();if(!quiet)this.next();return true;
    }
    if(kind&&this.speechKind!==kind)return false;
    if(this.failedSpeech&&(!kind||this.failedSpeech.kind===kind))this.failedSpeech=null;
    if(this.speechTimer){this.p.cancelTimer(this.speechTimer);this.speechTimer=null;}
    const utterance=this.utterance;this.utterance=null;const cancelledKind=this.speechKind;this.speechKind=null;
    utterance.onstart=utterance.onend=utterance.onerror=null;this.p.echo.expire();
    try{this.stop();}catch{/* Already stopped by the browser. */}
    this.speaking=false;this.p.onSpeaking(false);
    if(cancelledKind==='reply'&&!preserveInput)this.p.cancelInput(); // after the stop: it may begin a line that waited
    this.p.scheduleListen();if(!quiet&&!this.utterance)this.next();return true;
  }
  /** Stops the browser's speech; when it cut one of ours while it was being said, notes when: a sentence asked for right
   *  after that is dropped on iPhone (#1482: each line cut the one before, and ended 5–18 ms later unsaid). */
  stop(){if(this.speaking)this.stoppedAt=Date.now();this.p.synthesis?.cancel();}
  /** The sentence being said is taken as over, without stopping the browser's speech. */
  endedQuietly(){const u=this.utterance;if(!u)return;u.onstart=u.onend=u.onerror=null;if(this.speechTimer){this.p.cancelTimer(this.speechTimer);this.speechTimer=null;}
    this.utterance=null;const kind=this.speechKind;this.speechKind=null;this.speaking=false;this.p.onSpeaking(false);this.p.echo.expire();this.p.onSpeechEnd(kind);}
  /** The kind of the line waiting for the one being said, or null. */
  get queuedKind(){return this.queued?.kind??null;}
  get queuedText(){return this.queued?.text??null;}
  /** The line that waits is said once the sentence being said must be over (its end may never come). Counted from when her voice began it; not
   *  begun yet, it is given its whole time again (one that never begins fails by itself). */
  assumeEnd(){const now=this.utterance,left=(this.startedAt??Date.now())+speechMs(now.text,now.rate)*1.5-Date.now();
    this.queueTimer=this.p.timer(()=>{this.queueTimer=null;if(!this.queued)return;if(this.utterance!==now||this.startedAt==null){if(this.utterance)this.assumeEnd();return;}this.audioSnapshot('end-assumed',now);this.endedQuietly();this.next();},Math.max(0,left));}
  /** The line that waited, if any, is said now, unless its time is over. */
  next(){if(this.queueTimer){this.p.cancelTimer(this.queueTimer);this.queueTimer=null;}const q=this.queued;this.queued=null;if(!q)return;if(Date.now()>q.until){this.audioSnapshot('too-late');return;}this.speak(q.text,{kind:q.kind,rate:q.rate});}
  speak(text,{kind='reply',rate=.95,retry=false,unsaid=0,sentence=null,within=Infinity /* ms it may wait for the line being said */,over=false}={}) {
    if(kind==='correction'&&this.queued?.kind==='guidance'&&!over&&!retry)return false;
    this.unsaid=null;
    if(retry){this.audioBlocked=false;if(this.audioNeedsGesture||this.lastAudioError==='start-timeout')this.systemVoice=true;this.audioNeedsGesture=false;}
    if(['guidance','correction'].includes(kind)&&['reply','welcome'].includes(this.speechKind))return false;
    // A course line while another is being said waits for it to end (a newer cue takes the place of one that waits: it
    // no longer matches the coach). An end the browser never sends (#1482: iPhone) is taken as come after half again the
    // time the sentence takes, without stopping it: stopping it dropped the line after it.
    if(WAITS.includes(kind)&&this.utterance&&WAITS.includes(this.speechKind)&&!(over&&this.speechKind==='correction')){
      this.queued={text:String(text),kind,rate,until:Date.now()+within};
      if(!this.queueTimer)this.assumeEnd();
      this.audioSnapshot('queued');return true;
    }
    if(this.speechTimer){this.p.cancelTimer(this.speechTimer);this.speechTimer=null;}
    if(this.utterance){this.utterance.onend=null;this.utterance.onerror=null;this.utterance.onstart=null;this.utterance=null;this.stop();}
    this.speaking=false;this.p.onSpeaking(false);
    this.speechKind=kind;this.p.onReply(text,kind);
    if(this.audioBlocked&&!this.waitsForTap)this.audioBlocked=false;
    // Nothing to say is not said (a walk found it: 「回瑜伽館」 in the 瑜伽館 answered '', and a sentence of no words never starts: start-timeout after 10 s).
    if(this.audioBlocked||!String(text??'').trim()||!this.p.audioEnabled(kind)||!this.p.synthesis||!this.p.Utterance){
      if(this.audioBlocked&&this.p.audioEnabled(kind))this.failedSpeech={text:String(text),kind,rate,at:Date.now()};
      this.speechKind=null;if(kind==='reply')this.p.finishInput('text');this.p.emit('text','已顯示文字回覆。');this.p.scheduleListen();return;
    }
    const activation=this.p.getActivation();
    if(!retry&&activation?.hasBeenActive===false){
      this.failedSpeech={text:String(text),kind,rate,at:Date.now()};this.audioBlocked=true;this.audioNeedsGesture=true;this.speechKind=null;
      this.audioSnapshot('awaiting-gesture');
      const message=kind==='welcome'?'教練已準備好，點「打招呼」就能開始說話。':'點「開啟聲音」就能播放教練的回覆。';
      this.p.onAudioState({blocked:true,needsGesture:true,code:'activation-required',message});this.p.emit('awaiting-gesture',message);return;
    }
    const token=this.p.epoch,words=tr(String(text)) /* in English: said and heard back in English, kept as written for everything else */,utterance=new this.p.Utterance(words);this.utterance=utterance;this.startedAt=null;const said=this.token=sentence||{};this.p.echo.remember(words);
    utterance.rate=Math.max(.8,Math.min(1.25,rate));
    let voices=[];try{voices=this.p.synthesis.getVoices?.()||[];}catch{/* Let the browser choose its default voice. */}
    if(inApp())voices=voices.filter(voice=>voice.localService!==false); // privacy.html: in the apps no sentence goes to a voice on the network
    utterance.volume=1;utterance.pitch=1;
    const how=voiceFor(words,voices);utterance.lang=how.lang;utterance.voice=this.systemVoice?null:how.voice;
    const current=()=>token===this.p.epoch&&this.utterance===utterance;
    const fail=code=>{
      if(!current())return;const failedKind=this.speechKind;
      this.lastAudioSnapshot=this.audioSnapshot(code,utterance);
      const failed={text:String(text),kind:failedKind,rate,at:Date.now(),sentence:said};
      this.cancelSpeech(failedKind,{quiet:true});this.failedSpeech=failed;const message=this.audioFailure(code);
      this.p.onSpeechError(failedKind,{code,message});
      // Tried again by itself once (not when the browser wants a tap: that waits for the next tap), unless it was stopped meanwhile.
      if(!retry&&code!=='not-allowed'&&code!=='language-unavailable'&&!this.audioNeedsGesture&&this.failedSpeech===failed&&!this.utterance){this.again=failed;this.p.timer(()=>{if(this.again!==failed)return;this.again=null;if(this.failedSpeech===failed&&!this.utterance)this.retryAudio();if(!this.utterance)this.next();},1500);}
      else if(this.waitsForTap)this.clearQueue();else if(!this.utterance)this.next(); // the line that waited
      try{this.p.onFailure('speech',code,{stage:'speak',context:{audio:this.lastAudioSnapshot,rate}});}catch{/* diagnostics only */}this.p.emit('error',message);
    };
    let watchdog=this.p.timer(()=>fail('start-timeout'),10000);this.speechTimer=watchdog;
    utterance.onstart=()=>{
      if(!current())return;
      this.p.cancelTimer(watchdog);// The end that never comes (issue 768; iPhone: a sentence cut by another sound): after twice the time it takes to say it,
      // it is over. Not a failure to say again: the lines after it are waiting, and they used to be dropped.
      watchdog=this.p.timer(()=>{if(!current())return;const over=utterance.onend;utterance.onend=utterance.onerror=null;
        const audio=this.audioSnapshot('end-lost',utterance);try{this.p.onFailure('speech','end-lost',{stage:'speak',context:{audio,rate}});}catch{/* diagnostics only */}
        try{this.stop();}catch{/* already stopped */}over();},sentenceMs(words));this.speechTimer=watchdog;
      started=true;this.startedAt=Date.now();this.failedSpeech=null;this.audioBlocked=false;this.audioPrimed=true;this.p.onAudioState({blocked:false,message:'語音播放已準備好。'});
      this.audioSnapshot('started',utterance);this.speaking=true;this.p.onSpeaking(true);this.p.emit('speaking',this.p.wanted?'教練回話中，仍在聆聽，可直接說話打斷。':'教練回話中；語音輸入未啟用，可用文字互動。');
    };
    let started=false;
    utterance.onend=()=>{
      if(!current())return;
      // An end with no start: the sentence was never said (#1482 「聲音斷斷續續」: on iPhone, each line after the first ended
      // 5–18 ms after it was asked for, silently). It is asked for once more after a moment, not taken as said.
      if(!started&&unsaid<UNSAID_TRIES){this.p.cancelTimer(watchdog);this.speechTimer=null;this.utterance=null;this.unsaid=said;this.audioSnapshot('ended-unsaid',utterance);
        this.p.timer(()=>{if(token===this.p.epoch&&!this.utterance&&this.unsaid===said)this.speak(text,{kind,rate,retry,unsaid:unsaid+1,sentence:said});},SPEECH_SETTLE_MS);return;}
      this.p.cancelTimer(watchdog);this.speechTimer=null;this.utterance=null;this.speechKind=null;this.speaking=false;this.p.onSpeaking(false);
      this.audioSnapshot('ended',utterance);this.p.echo.expire();this.p.onSpeechEnd(kind);this.p.emit('waiting',this.p.wanted?'教練回覆完畢，仍在聆聽。':'教練說完了；語音輸入沒開，可以按按鈕或打字。');this.p.refreshListeningAfterOutput(kind);if(kind==='reply')this.p.finishInput('ended');if(this.p.wanted)this.p.scheduleListen();
      this.next();
    };
    utterance.onerror=event=>fail(event?.error||'synthesis-error');
    this.p.listen();this.p.emit('replying',this.p.wanted?'正在準備教練回覆，仍可說話打斷。':'正在準備教練回覆；可用文字互動。');
    if(!current())return;
    const go=()=>{if(!current())return;try{
      // A previous native utterance may have lost its end event. Clear only an
      // orphan queue, keeping the microphone attached and no synthetic primer.
      if(this.p.synthesis.pending||this.p.synthesis.speaking){this.audioSnapshot('reset-orphan-queue',utterance);this.stop();}
      // Just stopped: asked for now, iPhone drops it (#1482); it waits until SPEECH_SETTLE_MS after the stop.
      if(Date.now()-(this.stoppedAt??-Infinity)<SPEECH_SETTLE_MS){this.stoppedAt=null;this.audioSnapshot('wait-after-stop',utterance);this.p.timer(say,SPEECH_SETTLE_MS);}else say();}catch(error){fail(error.name||'speak-error');}};
    const say=()=>{if(!current())return;try{this.p.synthesis.resume?.();this.audioSnapshot('speak-request',utterance);this.p.synthesis.speak(utterance);}catch(error){fail(error.name||'speak-error');}};
    // The music has just been started again: a sentence now would have no sound (issue 783).
    const wait=this.p.soundSettles?.()||0;if(wait>0){this.audioSnapshot('wait-for-sound',utterance);this.p.timer(go,wait);}else go();
  }
}
