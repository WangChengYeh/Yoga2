// 聲音輸出／教練說話 (docs/MODULES.md, issue 584): one sentence at a time through the voice the device gives
// (speech.synthesis), with the start and playback watchdogs, the retry after a failure, and the tap an iPhone
// may want first. These are the "say" methods of one conversation (voice-session.js): they are installed on
// it and share its state (utterance, speechKind, failedSpeech, the timers), so the order of every step is
// exactly what it was in one file. What they need from the conversation: timer / cancelTimer, emit,
// finishInput, cancelInput, listen / scheduleListen (to hear again after a sentence), rememberSpeech / expireEcho.
export const speakerMethods = {
  primeAudio(){
    // A zero-volume utterance is not proof of audible readiness and can occupy
    // the native queue. Only warm the voice list/resume; real speech confirms start.
    if((!this.audioEnabled('reply')&&!this.audioEnabled('guidance'))||!this.synthesis||!this.Utterance)return;
    try{this.synthesis.getVoices?.();if(this.synthesis.paused)this.synthesis.resume?.();}catch{/* Real speech reports errors. */}
  },
  audioSnapshot(event,utterance=this.utterance){
    let voices=[];try{voices=this.synthesis?.getVoices?.()||[];}catch{/* diagnostics must not throw */}
    const activation=this.getActivation();
    // How long the sentence is, not its words (spoken text stays out of reports): with started/ended it shows a
    // sentence cut short (issue 420, 「一句話沒講完整，就切畫面」).
    const snapshot={event,at:new Date().toISOString(),chars:String(utterance?.text||'').length,kind:this.kind||null,userActivation:activation?{active:Boolean(activation.isActive),hasBeenActive:Boolean(activation.hasBeenActive)}:null,requestedVoiceLanguage:utterance?.voice?.lang||null,language:utterance?.lang||null,paused:Boolean(this.synthesis?.paused),speaking:Boolean(this.synthesis?.speaking),pending:Boolean(this.synthesis?.pending),voiceCount:voices.length,voiceMode:this.systemVoice?'system-default':'preferred-local',recognitionAttached:Boolean(this.recognition),wanted:this.wanted,kind:this.speechKind||null,characters:String(utterance?.text||'').length};
    this.audioEvents=(this.audioEvents||[]).concat(snapshot).slice(-40);return snapshot;
  },
  // No 重試聲音 button (issue 219, the person: 「需要人點？」): a failed line is tried again by itself
  // once, and a tap anywhere replays it (iPhone may need one). A line older than 20 s is let go:
  // the lesson has moved on.
  retryDropped(){
    if(!this.failedSpeech)return false;
    // The first greeting waits for the first tap however late it comes.
    if(this.failedSpeech.kind!=='welcome'&&Date.now()-(this.failedSpeech.at||0)>20000){this.failedSpeech=null;return false;}
    return this.retryAudio();
  },
  retryAudio(){
    if(this.utterance)return Boolean(this.failedSpeech);
    if(!this.failedSpeech||(this.inputActive&&!this.audioNeedsGesture)||!this.audioEnabled(this.failedSpeech.kind))return false;
    const failed=this.failedSpeech;this.audioSnapshot('manual-retry');
    this.speak(failed.text,{kind:failed.kind,rate:failed.rate,retry:true});return true;
  },
  audioFailure(code){
    this.audioBlocked=true;this.audioPrimed=false;this.lastAudioError=code;
    const reason=code==='not-allowed'?'瀏覽器尚未允許發聲':code==='start-timeout'?'10 秒內未收到開始播放事件；尚不能確定是播放限制、語音佇列或裝置音訊問題':code==='playback-timeout'?'語音播放超過 60 秒仍未結束':`瀏覽器回報 ${code}`;
    const message=`語音播放未完成 [${code}]：${reason}。文字已保留；會自己再試，點畫面任何地方也會重播這句。`;
    this.onAudioState({blocked:true,code,message});return message;
  },
  /** Whatever is being said is dropped, without the end-of-sentence steps (the conversation is stopping). */
  dropSpeech(){
    const utterance=this.utterance;this.utterance=null;
    if(utterance){utterance.onstart=null;utterance.onend=null;utterance.onerror=null;this.synthesis?.cancel();}
  },
  cancelSpeech(kind,{preserveInput=false}={}) {
    if(!this.utterance){if(this.speechKind==='reply'&&(!kind||kind==='reply')){++this.turn;this.speechKind=null;if(!preserveInput)this.cancelInput();this.scheduleListen();return true;}return false;}
    if(kind&&this.speechKind!==kind)return false;
    if(this.failedSpeech&&(!kind||this.failedSpeech.kind===kind))this.failedSpeech=null;
    if(this.speechTimer){this.cancelTimer(this.speechTimer);this.speechTimer=null;}
    const utterance=this.utterance;this.utterance=null;const cancelledKind=this.speechKind;this.speechKind=null;
    if(cancelledKind==='reply'&&!preserveInput)this.cancelInput();
    utterance.onstart=utterance.onend=utterance.onerror=null;this.expireEcho();
    try{this.synthesis?.cancel();}catch{/* Already stopped by the browser. */}
    this.speaking=false;this.onSpeaking(false);this.scheduleListen();return true;
  },
  speak(text,{kind='reply',rate=.95,retry=false}={}) {
    if(retry){this.audioBlocked=false;if(this.audioNeedsGesture||this.lastAudioError==='start-timeout')this.systemVoice=true;this.audioNeedsGesture=false;}
    if(['guidance','correction'].includes(kind)&&['reply','welcome'].includes(this.speechKind))return false;
    if(kind==='guidance'&&this.speechKind==='correction')return false;
    if(this.speechTimer){this.cancelTimer(this.speechTimer);this.speechTimer=null;}
    if(this.utterance){this.utterance.onend=null;this.utterance.onerror=null;this.utterance.onstart=null;this.utterance=null;this.synthesis?.cancel();}
    this.speaking=false;this.onSpeaking(false);
    this.speechKind=kind;this.onReply(text,kind);
    if(this.audioBlocked||!this.audioEnabled(kind)||!this.synthesis||!this.Utterance){
      if(this.audioBlocked&&this.audioEnabled(kind))this.failedSpeech={text:String(text),kind,rate,at:Date.now()};
      this.speechKind=null;if(kind==='reply')this.finishInput('text');this.emit('text','已顯示文字回覆。');this.scheduleListen();return;
    }
    const activation=this.getActivation();
    if(!retry&&activation?.hasBeenActive===false){
      this.failedSpeech={text:String(text),kind,rate,at:Date.now()};this.audioBlocked=true;this.audioNeedsGesture=true;this.speechKind=null;
      this.audioSnapshot('awaiting-gesture');
      const message=kind==='welcome'?'Luna 已準備好，點「和 Luna 打招呼」就能開始說話。':'點「開啟聲音」就能播放教練的回覆。';
      this.onAudioState({blocked:true,needsGesture:true,code:'activation-required',message});this.emit('awaiting-gesture',message);return;
    }
    const token=this.epoch,utterance=new this.Utterance(String(text));this.utterance=utterance;this.rememberSpeech(text);
    utterance.lang='zh-TW';utterance.rate=Math.max(.8,Math.min(1.25,rate));
    let voices=[];try{voices=this.synthesis.getVoices?.()||[];}catch{/* Let the browser choose its default voice. */}
    utterance.volume=1;utterance.pitch=1;
    utterance.voice=this.systemVoice?null:voices.find((voice)=>voice.lang==='zh-TW'&&voice.localService)||voices.find((voice)=>voice.lang?.startsWith('zh')&&voice.localService)||voices.find((voice)=>voice.lang==='zh-TW')||voices.find((voice)=>voice.lang?.startsWith('zh'))||null;
    const current=()=>token===this.epoch&&this.utterance===utterance;
    const fail=code=>{
      if(!current())return;const failedKind=this.speechKind;
      this.lastAudioSnapshot=this.audioSnapshot(code,utterance);
      const failed={text:String(text),kind:failedKind,rate,at:Date.now()};
      this.cancelSpeech(failedKind);this.failedSpeech=failed;const message=this.audioFailure(code);
      // Tried again by itself once (not when the browser wants a tap: that waits for the next tap).
      if(!retry&&code!=='not-allowed'&&!this.audioNeedsGesture)this.timer(()=>{if(this.failedSpeech===failed&&!this.utterance)this.retryAudio();},1500);
      this.onSpeechError(failedKind,{code,message});try{this.onFailure('speech',code,{stage:'speak',context:{audio:this.lastAudioSnapshot,rate}});}catch{/* diagnostics only */}this.emit('error',message);
    };
    let watchdog=this.timer(()=>fail('start-timeout'),10000);this.speechTimer=watchdog;
    utterance.onstart=()=>{
      if(!current())return;
      this.cancelTimer(watchdog);watchdog=this.timer(()=>fail('playback-timeout'),60000);this.speechTimer=watchdog;
      this.failedSpeech=null;this.audioBlocked=false;this.audioPrimed=true;this.onAudioState({blocked:false,message:'語音播放已準備好。'});
      this.audioSnapshot('started',utterance);this.speaking=true;this.onSpeaking(true);this.emit('speaking',this.wanted?'教練回話中，仍在聆聽，可直接說話打斷。':'教練回話中；語音輸入未啟用，可用文字互動。');
    };
    utterance.onend=()=>{
      if(!current())return;
      this.cancelTimer(watchdog);this.speechTimer=null;this.utterance=null;this.speechKind=null;this.speaking=false;this.onSpeaking(false);
      this.audioSnapshot('ended',utterance);this.expireEcho();this.onSpeechEnd(kind);this.emit('waiting','教練回覆完畢，仍在聆聽。');this.refreshListeningAfterOutput(kind);if(kind==='reply')this.finishInput('ended');if(this.wanted)this.scheduleListen();
    };
    utterance.onerror=event=>fail(event?.error||'synthesis-error');
    this.listen();this.emit('replying',this.wanted?'正在準備教練回覆，仍可說話打斷。':'正在準備教練回覆；可用文字互動。');
    if(!current())return;
    try{
      // A previous native utterance may have lost its end event. Clear only an
      // orphan queue, keeping the microphone attached and no synthetic primer.
      if(this.synthesis.pending||this.synthesis.speaking){this.audioSnapshot('reset-orphan-queue',utterance);this.synthesis.cancel();}
      this.synthesis.resume?.();this.audioSnapshot('speak-request',utterance);this.synthesis.speak(utterance);}catch(error){fail(error.name||'speak-error');}
  },
};
