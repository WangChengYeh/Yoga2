// 對話 (docs/MODULES.md: the coach layer's talk): one conversation between the person and the coach. Whose turn
// it is, who may cut in on whom, waiting for the AI's answer. Saying a sentence is the sound-out device's
// (devices/sound-out/speaker.js), hearing one the microphone's (devices/mic/listener.js, echo.js): their methods
// are installed on the conversation below, so the three share one state and the steps keep their order.
import { speakerMethods } from '../../devices/sound-out/speaker.js?v=0.17.71';
import { listenerMethods, echoMethods, recognitionMessage, isNoise } from '../../devices/mic/index.js?v=0.17.71';

export { recognitionMessage, isNoise };

export class VoiceSession {
  constructor({ Recognition, Utterance, synthesis, onText = () => '', onState = () => {}, onReply = () => {}, onSpeaking = () => {}, onSpeechError = () => {}, onInputStart = () => {}, onReplyEnd = () => {}, onInputCancel = () => {}, onAudioState = () => {}, onSpeechEnd = () => {}, onMicrophoneEvent = () => {}, onInterrupt = () => {}, holdWhileThinking = () => false, mouthOpen = () => true, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id), audioEnabled = () => true, getActivation = () => globalThis.navigator?.userActivation, refreshRecognitionAfterSpeech = false, onFailure = () => {} }) {
    this.onFailure=onFailure;
    Object.assign(this,{ Recognition, Utterance, synthesis, onText, onState, onReply, onSpeaking, onSpeechError, onInputStart, onReplyEnd, onInputCancel, onAudioState, onSpeechEnd, onMicrophoneEvent, onInterrupt, holdWhileThinking, mouthOpen, setTimer, clearTimer, audioEnabled, getActivation, refreshRecognitionAfterSpeech });
    this.wanted = false; this.epoch = 0; this.recognition = null; this.utterance = null; this.speaking = false; this.emptyTurns = 0; this.emptyOnsets = 0; this.onsetOnly = false;
    this.timers = new Set();this.inputHistory=[];this.inputLastEvents={};this.inputPhase='off';this.inputObserved={audioActive:null,soundActive:null,speechActive:null};this.inputCounts={starts:0,audioStarts:0,soundStarts:0,speechStarts:0,resultEvents:0,acceptedFinals:0,echoResults:0,manualInputs:0,noMatches:0,errors:0,reconnects:0};
  }
  interruptForInput(){
    // Remember what the coach was saying: if the sound turns out to be nothing, it is said again.
    if(this.utterance&&this.speechKind)this.resumable={text:this.utterance.text,kind:this.speechKind};
    if(this.utterance||this.speechKind==='reply'){
      this.cancelSpeech(undefined,{preserveInput:true});this.onInterrupt();
    }
    this.beginInput();
  }
  beginInput(){this.failedSpeech=null;if(!this.inputActive){this.inputActive=true;this.onInputStart();}}
  finishInput(reason){if(this.inputActive){this.inputActive=false;this.onReplyEnd({reason});}}
  cancelInput(){if(this.inputActive){this.inputActive=false;this.onInputCancel();}}
  emit(phase,message) { this.onState({phase,message,active:this.wanted}); }
  timer(fn,ms) { const id=this.setTimer(()=>{this.timers.delete(id);fn();},ms);this.timers.add(id);return id; }
  cancelTimer(id) { this.clearTimer(id);this.timers.delete(id); }
  stop(announce=true) {
    ++this.epoch;this.wanted=false;this.cancelInput();
    for(const id of this.timers)this.clearTimer(id);this.timers.clear();
    this.speechTimer=null;this.echoTimer=null;this.echoText='';this.failedSpeech=null;
    this.detachRecognition();
    this.dropSpeech();
    this.speaking=false;this.speechKind=null;this.onSpeaking(false);this.inputEvent('stopped');
    if(announce)this.emit('off','語音已關閉。觸控與文字問答仍可使用。');
  }
  resumeAfterNothing(){
    const cut=this.resumable;this.resumable=null;
    if(this.onsetOnly){this.onsetOnly=false;this.emptyOnsets=(this.emptyOnsets||0)+1;}
    if(!this.inputActive||this.utterance||this.speechKind)return;
    this.finishInput('noise');
    if(cut)this.speak(cut.text,{kind:cut.kind});
  }
  /** Waiting for the AI's answer to the last sentence (nothing said yet). */
  get thinking(){return this.awaiting!=null&&this.awaiting===this.turn&&this.speechKind==='reply'&&!this.utterance;}
  acceptText(text,{source='manual'}={}) {
    if(source==='recognition'&&isNoise(text)){this.inputEvent('noise-ignored');this.resumeAfterNothing();return;}
    // The AI is still answering the last sentence (a phone takes ~20 s): talking again does not restart it,
    // only a fixed command (暫停, 慢一點…) does; otherwise it was cancelled each time and never answered.
    if(this.thinking&&this.holdWhileThinking(String(text))){this.inputEvent('held-while-thinking');this.emit('thinking','還在想上一句，請稍等。');return;}
    this.resumable=null;
    if(source!=='recognition')this.inputEvent('manual-input');
    this.cancelSpeech(undefined,{preserveInput:true});
    this.onInterrupt();
    this.beginInput();
    const turn=this.turn=(this.turn||0)+1,epoch=this.epoch;
    let reply;
    try{reply=this.onText(String(text).slice(0,300));}
    catch{reply='暫時無法處理這句話，請使用觸控操作。';}
    if(reply&&typeof reply.then==='function'){
      this.speechKind='reply';this.awaiting=turn;this.emit('thinking','正在準備 AI 回覆，說「暫停」可以打斷。');this.listen();
      const done=()=>{if(this.awaiting===turn)this.awaiting=null;};
      Promise.resolve(reply).then(text=>{
        done();if(this.epoch===epoch&&this.turn===turn)this.speak(text||'AI 暫時無法回覆，請使用基本指令。');
      },()=>{done();if(this.epoch===epoch&&this.turn===turn)this.speak('AI 暫時無法回覆，請使用基本指令。');});
    }else this.speak(reply);
  }
}
for (const methods of [speakerMethods, listenerMethods, echoMethods]) Object.defineProperties(VoiceSession.prototype, Object.getOwnPropertyDescriptors(methods));
