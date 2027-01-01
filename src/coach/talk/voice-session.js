// 對話 (docs/MODULES.md: the coach layer's talk): one conversation between the person and the coach. Whose turn
// it is, who may cut in on whom, waiting for the AI's answer. Saying a sentence is the sound-out device's
// (devices/sound-out/speaker.js), hearing one the microphone's (devices/mic/listener.js, echo.js). Each keeps its
// own state; the conversation holds the three and is the only one that knows them all: each gets, by name, only
// the conversation's steps it needs (its ports), and says what happened through them (issue 657: they used to be
// installed on this class and read and wrote one another's fields).
import { Speaker } from '../../devices/sound-out/speaker.js?v=0.21.23';
import { Listener, Echo, recognitionMessage, isNoise } from '../../devices/mic/index.js?v=0.21.23';

export { recognitionMessage, isNoise };

export class VoiceSession {
  constructor({ offered = () => [], Recognition, Utterance, synthesis, onText = () => '', onState = () => {}, onReply = () => {}, onSpeaking = () => {}, onSpeechError = () => {}, onInputStart = () => {}, onReplyEnd = () => {}, onInputCancel = () => {}, onAudioState = () => {}, onSpeechEnd = () => {}, onMicrophoneEvent = () => {}, onInterrupt = () => {}, holdWhileThinking = () => false, soundsPause = () => true /* a sound alone, before any word, stops everything */, sung = () => '' /* what a song sings just now */, mouthOpen = () => true, mouthSeen = () => true /* there is a mouth to go by (devices/mic/rules.js, rule 2) */, held = () => false /* the button is held down: the microphone is open while she speaks */, oneByOne = () => false /* not in a lesson: a sentence is over SETTLE_MS after its last word */, pressed = () => false /* the person pressed the button for this sentence (devices/mic/tap.js) */, mouthUnseen = () => false /* the camera is on but had no reading to see the mouth by */, stops = () => false, cries = () => false /* are these words to stop? (devices/mic/rules.js) */, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id), audioEnabled = () => true, getActivation = () => globalThis.navigator?.userActivation, refreshRecognitionAfterSpeech = false, onFailure = () => {}, soundSettles = () => 0, now = () => performance.now() }) {
    this.onFailure=onFailure;
    Object.assign(this,{ Recognition, Utterance, synthesis, onText, onState, onReply, onSpeaking, onSpeechError, onInputStart, onReplyEnd, onInputCancel, onAudioState, onSpeechEnd, onMicrophoneEvent, onInterrupt, holdWhileThinking, soundsPause, sung, mouthSeen, mouthOpen, mouthUnseen, pressed, held, oneByOne, stops, cries, setTimer, clearTimer, audioEnabled, getActivation, refreshRecognitionAfterSpeech, soundSettles });
    this.epoch = 0; this.timers = new Set();
    const session = this, call = name => (...a) => session[name](...a);
    this.echo = new Echo({ timer: call('timer'), cancelTimer: call('cancelTimer'), offered, now });
    const shared = { timer: call('timer'), cancelTimer: call('cancelTimer'), emit: call('emit'), cancelInput: call('cancelInput'), onFailure: call('onFailure'), echo: this.echo, now,
      get epoch() { return session.epoch; }, get inputActive() { return session.inputActive; } };
    // What saying a sentence needs from the conversation.
    this.speaker = new Speaker(Object.defineProperties({ ...shared, finishInput: call('finishInput'), listen: call('listen'), scheduleListen: call('scheduleListen'),
      refreshListeningAfterOutput: call('refreshListeningAfterOutput'), nextTurn: () => ++session.turn,
      onReply: call('onReply'), onSpeaking: call('onSpeaking'), onAudioState: call('onAudioState'), onSpeechError: call('onSpeechError'), onSpeechEnd: call('onSpeechEnd'),
      audioEnabled: call('audioEnabled'), getActivation: call('getActivation'), soundSettles: call('soundSettles') }, Object.getOwnPropertyDescriptors({
      get epoch() { return session.epoch; }, get inputActive() { return session.inputActive; }, get wanted() { return session.listener.wanted; },
      get recognition() { return session.listener.recognition; }, get synthesis() { return session.synthesis; }, get Utterance() { return session.Utterance; } })));
    // What hearing one needs from it.
    this.listener = new Listener(Object.defineProperties({ ...shared, interruptForInput: call('interruptForInput'), acceptText: call('acceptText'), resumeAfterNothing: call('resumeAfterNothing'),
      speak: call('speak'), onMicrophoneEvent: call('onMicrophoneEvent'), onState: call('onState'), mouthOpen: call('mouthOpen'), mouthSeen: call('mouthSeen'), mouthUnseen: call('mouthUnseen'), pressed: call('pressed'), oneByOne: call('oneByOne'), held: call('held'), stops: call('stops'), cries: call('cries'), soundsPause: call('soundsPause'), sung: call('sung') }, Object.getOwnPropertyDescriptors({
      get epoch() { return session.epoch; }, get inputActive() { return session.inputActive; }, get utterance() { return session.speaker.utterance; },
      get speechKind() { return session.speaker.speechKind; }, get speaking() { return session.speaker.speaking; }, get thinking() { return session.thinking; },
      get Recognition() { return session.Recognition; }, get refreshRecognitionAfterSpeech() { return session.refreshRecognitionAfterSpeech; } })));
  }
  interruptForInput(){
    // Remember what the coach was saying: if the sound turns out to be nothing, it is said again.
    if(this.utterance&&this.speechKind)this.resumable={text:this.utterance.text,kind:this.speechKind};
    this.cutSentence=this.sentence;
    if(this.utterance||this.speechKind==='reply'){
      this.cancelSpeech(undefined,{preserveInput:true});this.onInterrupt();
    }
    this.beginInput();
  }
  beginInput(){this.failedSpeech=null;if(!this.inputActive){this.inputActive=true;this.onInputStart();}}
  finishInput(reason){if(this.inputActive){this.inputActive=false;this.onReplyEnd({reason});}}
  /** While what was said is being carried out (onText), nothing cancels the conversation: 「停止聆聽」 and 「停止語音」 turn the microphone
   *  or her voice off, and her answer, on its way, still ends it. */
  cancelInput(){if(this.inputActive&&!this.answering){this.inputActive=false;this.onInputCancel();}}
  /** The microphone has been open once: the person allowed it. */
  get micOpened() { return this.listener.opened; }
  emit(phase,message) { this.onState({phase,message,active:this.wanted}); }
  timer(fn,ms) { const id=this.setTimer(()=>{this.timers.delete(id);fn();},ms);this.timers.add(id);return id; }
  cancelTimer(id) { this.clearTimer(id);this.timers.delete(id); }
  stop(announce=true) {
    ++this.epoch;this.wanted=false;this.cancelInput();
    for(const id of this.timers)this.clearTimer(id);this.timers.clear();
    this.speechTimer=null;this.echo.timerId=null;this.echo.forget();this.failedSpeech=null;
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
    // What she goes on with by herself (the lesson's cue, a story's line) may be that very sentence, begun again already. A correction
    // comes again by itself while it is still true (hint-speech.js): said from here, nothing would stop it when the hold is over.
    if(cut&&cut.kind!=='correction'&&!this.utterance&&!this.speechKind)this.speak(cut.text,{kind:cut.kind});
  }
  /** Waiting for the AI's answer to the last sentence (nothing said yet). */
  get thinking(){return this.awaiting!=null&&this.awaiting===this.turn&&this.speechKind==='reply'&&!this.utterance;}
  acceptText(text,{source='manual'}={}) {
    if(source==='recognition'&&isNoise(text)){this.inputEvent('noise-ignored');this.resumeAfterNothing();return;}
    // The AI is still answering the last sentence (a phone takes ~20 s): talking again does not restart it,
    // only a fixed command (暫停, 慢一點…) does; otherwise it was cancelled each time and never answered.
    if(this.thinking&&this.holdWhileThinking(String(text))){this.inputEvent('held-while-thinking');this.emit('thinking','還在想上一句，請稍等。');return false;}
    this.resumable=null;
    if(source!=='recognition')this.inputEvent('manual-input');
    if(!this.inputActive)this.cutSentence=this.sentence;
    this.cancelSpeech(undefined,{preserveInput:true});
    this.onInterrupt();
    this.beginInput();
    const turn=this.turn=(this.turn||0)+1,epoch=this.epoch;
    let reply;
    this.answering=true;
    try{reply=this.onText(String(text).slice(0,300));}
    catch{reply='暫時無法處理這句話，請使用觸控操作。';}
    finally{this.answering=false;}
    if(reply&&typeof reply.then==='function'){
      this.speechKind='reply';this.awaiting=turn;this.emit('thinking','正在準備 AI 回覆，說「暫停」可以打斷。');this.listen();
      const done=()=>{if(this.awaiting===turn)this.awaiting=null;};
      Promise.resolve(reply).then(text=>{
        done();if(this.epoch===epoch&&this.turn===turn)this.speak(text||'AI 暫時無法回覆，請使用基本指令。');
      },()=>{done();if(this.epoch===epoch&&this.turn===turn)this.speak('AI 暫時無法回覆，請使用基本指令。');});
    }else this.speak(reply);
  }
}
// The conversation's own face stays as it was for its callers (voice-panel.js, the tests): the speaker's and the
// listener's state and steps read through it, each forwarded to its one owner.
const forward = (owner, names) => { for (const name of names) Object.defineProperty(VoiceSession.prototype, name, { configurable: true,
  get() { const v = this[owner][name]; return typeof v === 'function' ? v.bind(this[owner]) : v; }, set(value) { this[owner][name] = value; } }); };
forward('speaker', ['utterance', 'sentence', 'speechKind', 'queuedKind', 'queuedText', 'failedSpeech', 'speechTimer', 'speaking', 'audioEvents', 'audioBlocked', 'audioNeedsGesture', 'waitsForTap', 'retrying', 'audioPrimed', 'systemVoice', 'lastAudioError', 'lastAudioSnapshot',
  'primeAudio', 'audioSnapshot', 'retryDropped', 'retryAudio', 'audioFailure', 'dropSpeech', 'cancelSpeech', 'speak']);
forward('listener', ['wanted', 'recognition', 'listenTimer', 'emptyTurns', 'emptyOnsets', 'onsetOnly', 'inputHistory', 'inputLastEvents', 'inputPhase', 'inputObserved', 'inputCounts', 'inputCapabilities',
  'lastNativeInputAt', 'lastRecognitionError', 'microphoneDiagnostics', 'inputEvent', 'detachRecognition', 'enable', 'disableListening', 'rest', 'failListening', 'refreshListeningAfterOutput', 'scheduleListen', 'listen']);
Object.defineProperty(VoiceSession.prototype, 'echoText', { configurable: true, get() { return this.echo.text; } });
Object.defineProperty(VoiceSession.prototype, 'echoTimer', { configurable: true, get() { return this.echo.timerId; }, set(v) { this.echo.timerId = v; } });
for (const [name, to] of [['rememberSpeech', 'remember'], ['expireEcho', 'expire'], ['likelyEcho', 'likely'], ['isEcho', 'is']]) VoiceSession.prototype[name] = function (...a) { return this.echo[to](...a); };
