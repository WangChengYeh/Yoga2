import {sentenceMs,SPEECH_SETTLE_MS,speechMs} from '../src/devices/sound-out/speaker.js';
import { classifyUtterance } from '../src/coach/talk/voice-intents.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { toldToSay } from '../src/devices/mic/echo.js';
import { AGAIN, NO_WORDS_MS } from '../src/devices/mic/listener.js';
import { VoiceSession, isNoise } from '../src/coach/talk/voice-session.js';

// A sentence the browser says: it starts, then ends (an end with no start was never said, #1482).
const said=(u)=>{u.onstart();u.onend();};
function harness(extra={}) {
  const instances=[],utterances=[],states=[],texts=[],replies=[],mouth=[],timers=new Map();let next=0,cancelled=0;
  class Recognition{
    constructor(){instances.push(this);this.aborted=false;this.results=[];}
    start(){this.onstart?.();}
    abort(){this.aborted=true;this.onend?.();}
    result(text,confidence=.9,isFinal=true){const index=this.results.at(-1)?.isFinal?this.results.length:Math.max(0,this.results.length-1);this.results[index]=Object.assign([{transcript:text,confidence}],{isFinal});this.onresult?.({resultIndex:index,results:this.results});}
  }
  class Utterance{constructor(text){this.text=text;}}
  const synthesis={getVoices:()=>[{lang:'zh-TW',localService:true,name:'test'}],speak:(utterance)=>{assert.ok(!session.wanted||session.recognition,'enabled microphone must stay attached during output');utterances.push(utterance);},cancel:()=>cancelled++};
  const session=new VoiceSession({Recognition,Utterance,synthesis,onText:(text)=>{texts.push(text);return '好，已處理。';},onState:(state)=>states.push(state),onReply:(reply)=>replies.push(reply),onSpeaking:(value)=>mouth.push(value),
    setTimer:(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;},clearTimer:(id)=>timers.delete(id),...extra});
  return {session,instances,utterances,states,texts,replies,mouth,timers,get cancelled(){return cancelled;},run(ms){for(const [id,timer] of [...timers])if(timer.ms===ms){timers.delete(id);timer.fn();}}};
}
test('microphone is opt-in and unsupported browsers retain text replies',()=>{
  const h=harness();assert.equal(h.instances.length,0);h.session.acceptText('現在做什麼');assert.equal(h.instances.length,0);
  h.session.stop();const unsupported=harness({Recognition:null});unsupported.session.enable();assert.equal(unsupported.states.at(-1).phase,'unsupported');
  unsupported.session.acceptText('怎麼做');assert.equal(unsupported.replies.length,1);unsupported.session.stop();
});
test('recognition only acts on final results and executes one final result once',()=>{
  const h=harness();h.session.enable();const recognizer=h.instances[0];
  recognizer.result('暫停',.9,false);assert.equal(h.texts.length,0);
  recognizer.result('暫停');recognizer.onresult({resultIndex:0,results:recognizer.results});assert.deepEqual(h.texts,['暫停']);recognizer.result('繼續');assert.deepEqual(h.texts,['暫停','繼續']);h.session.stop();
});
test('low confidence requests a repeat without executing a command; zero confidence is unspecified',()=>{
  const h=harness();h.session.enable();h.instances[0].result('暫停',.2);assert.equal(h.texts.length,0);assert.match(h.replies[0],/聽清楚/);h.session.stop();
  h.session.enable();h.instances.at(-1).result('暫停',0);assert.equal(h.texts.length,1);h.session.stop();
});
test('microphone stays active through guidance and reply; echo cannot answer itself',()=>{
  const h=harness();h.session.enable();const r=h.instances[0];
  h.session.speak('雙手慢慢向上伸展。',{kind:'guidance'});const cue=h.utterances.at(-1);cue.onstart();
  assert.equal(r.aborted,false);assert.equal(r.continuous,true);r.onspeechstart();
  r.result('雙手',.9,false);r.result('雙手慢慢',.9,false);r.result('雙手慢慢向上伸展。');assert.equal(h.texts.length,0);assert.equal(h.session.utterance,cue);
  r.result('我想問問題',.9,false);assert.equal(h.session.utterance,null);assert.equal(h.mouth.at(-1),false);
  r.result('我想問問題');assert.deepEqual(h.texts,['我想問問題']);h.run(SPEECH_SETTLE_MS);const reply=h.utterances.at(-1);reply.onstart();
  r.result('好，已處理。');assert.equal(h.texts.length,1);r.result('暫停');assert.deepEqual(h.texts,['我想問問題','暫停']);assert.equal(r.aborted,false);h.session.stop();
});
test('permission/network/microphone failures stop listening without retry loops',()=>{
  for(const error of ['not-allowed','service-not-allowed','network','audio-capture','language-not-supported']){
    const h=harness();h.session.enable();h.instances[0].onerror({error});assert.equal(h.session.wanted,false);assert.equal(h.states.at(-1).phase,'error');assert.equal(h.timers.size,0);
  }
});
test('idle recognition endings restart without disabling the microphone',()=>{
  let clock=0;const h=harness({now:()=>clock});h.session.enable();
  for(let i=0;i<3;i++){clock+=8000;h.instances.at(-1).onend();h.run(150);} // a quiet room: each listened for some seconds
  assert.equal(h.instances.length,4);assert.equal(h.session.wanted,true);h.session.stop();assert.equal(h.timers.size,0);
});
test('stop cancels microphone, queued speech, mouth animation and delayed restarts',()=>{
  const h=harness();h.session.enable();h.instances[0].result('再一次');const utterance=h.utterances[0];utterance.onstart();const lateEnd=utterance.onend;
  h.session.stop();lateEnd();h.run(150);assert.equal(h.instances.length,1);assert.equal(h.mouth.at(-1),false);assert.equal(h.cancelled,1);assert.equal(h.timers.size,0);
});
test('speech service failure keeps the written reply and closes the mouth',()=>{
  const h=harness();h.session.enable();h.instances[0].result('再一次');h.utterances[0].onstart();h.utterances[0].onerror();
  assert.equal(h.replies[0],'好，已處理。');assert.equal(h.states.at(-1).phase,'error');assert.equal(h.mouth.at(-1),false);assert.equal(h.session.wanted,true);assert.equal(h.session.audioBlocked,true);h.session.stop();
});
test('missing or muted synthesis preserves commands and text without opening mouth',()=>{
  for(const options of [{synthesis:null},{audioEnabled:()=>false}]){
    const h=harness(options);h.session.enable();h.instances[0].result('暫停');assert.equal(h.texts.length,1);assert.equal(h.replies.length,1);assert.equal(h.mouth.includes(true),false);h.session.stop();
  }
});
test('hanging recognition and synthesis expire; recognizer construction/start errors are recoverable',()=>{
  const h=harness({Recognition:class{start(){}abort(){}}});h.session.enable();h.run(12000);assert.match(h.states.at(-1).message,/12 秒/);assert.equal(h.session.wanted,false);h.session.stop();
  const speech=harness();speech.session.acceptText('暫停');speech.run(10000);assert.equal(speech.states.at(-1).phase,'error');assert.equal(speech.mouth.at(-1),false);
  for(const Recognition of [class{constructor(){throw new Error();}},class{start(){throw new Error();}abort(){}}]){
    const failed=harness({Recognition});failed.session.enable();assert.equal(failed.states.at(-1).phase,'error');assert.equal(failed.session.wanted,false);
  }
});
test('automatic guidance uses synthesis without ever opening microphone',()=>{
 const h=harness();h.session.speak('肩膀放鬆。',{kind:'guidance',rate:1.1});assert.equal(h.instances.length,0);assert.equal(h.utterances[0].rate,1.1);assert.equal(h.session.speechKind,'guidance');h.session.stop();
});
test('manual replies preempt guidance, and automatic cues cannot interrupt a reply',()=>{
 const h=harness();h.session.speak('上舉。',{kind:'guidance'});const old=h.utterances[0],oldEnd=old.onend;h.session.acceptText('現在做什麼');assert.equal(h.cancelled,1);assert.equal(h.session.speechKind,'reply');h.session.speak('放下。',{kind:'guidance'});assert.equal(h.utterances.length,2);oldEnd();assert.equal(h.session.speechKind,'reply');assert.equal(h.session.cancelSpeech('guidance'),false);h.session.stop();
});
test('guidance-only cancellation preserves enabled listening, while muted replies do not block future cues',()=>{
 const h=harness();h.session.enable();h.session.speak('換邊。',{kind:'guidance'});h.session.cancelSpeech('guidance');assert.equal(h.session.wanted,true);h.run(150);assert.equal(h.instances.length,1);h.session.stop();
 const muted=harness({audioEnabled:kind=>kind==='guidance'});muted.session.acceptText('要領');assert.equal(muted.session.speechKind,null);muted.session.speak('自然呼吸。',{kind:'guidance'});assert.equal(muted.utterances.length,1);muted.session.stop();
});
test('synthesis failure reports the failed channel so guidance can stop retrying automatically',()=>{
 const failed=[],h=harness({onSpeechError:kind=>failed.push(kind)});h.session.speak('自然呼吸。',{kind:'guidance'});h.utterances[0].onerror();assert.deepEqual(failed,['guidance']);assert.equal(h.session.utterance,null);assert.equal(h.session.speechKind,null);h.session.stop();
});

test('async AI reply is cancelled by stop, newer command and seek-style cancellation',async()=>{
 for(const action of ['stop','newer','cancel']){
  const spoken=[];let resolve;const session=new VoiceSession({onText:text=>text==='AI'?new Promise(r=>resolve=r):'已暫停',Utterance:class{constructor(text){this.text=text;}},synthesis:{cancel(){},speak:u=>spoken.push(u),getVoices:()=>[]}});
  session.acceptText('AI');assert.equal(session.speechKind,'reply');assert.equal(session.listenTimer,undefined);
  if(action==='stop')session.stop();else if(action==='cancel')session.cancelSpeech();else session.acceptText('暫停');
  resolve('過時回覆');await Promise.resolve();await Promise.resolve();assert.ok(spoken.every(u=>u.text!=='過時回覆'));session.stop();
 }
});
test('async AI answer keeps microphone while thinking and speaking',async()=>{
 const spoken=[];let resolve,microphones=0;const session=new VoiceSession({Recognition:class{constructor(){microphones++;}start(){}abort(){}},onText:()=>new Promise(r=>resolve=r),Utterance:class{constructor(text){this.text=text;}},synthesis:{cancel(){},speak:u=>spoken.push(u),getVoices:()=>[]}});
 session.acceptText('AI');session.wanted=true;session.listen();assert.equal(microphones,1);
 resolve('肩膀放鬆');await Promise.resolve();await Promise.resolve();assert.equal(spoken[0].text,'肩膀放鬆');session.stop();
});

test('input starts once on speechstart/interim/final, and finishes only after reply, never for guidance',()=>{
 const events=[],h=harness({onInputStart:()=>events.push('start'),onReplyEnd:()=>events.push('end'),onInputCancel:()=>events.push('cancel')});
 h.session.enable();const r=h.instances[0];r.onspeechstart();r.onspeechstart();r.result('關鍵',.9,false);assert.deepEqual(events,['start']);
 r.result('關鍵要領');assert.deepEqual(events,['start']);said(h.utterances.at(-1));assert.deepEqual(events,['start','end']);
 h.session.speak('雙手上舉',{kind:'guidance'});said(h.utterances.at(-1));assert.deepEqual(events,['start','end']);h.session.stop();
});
test('speech with no final text asks for clarification and finishes after prompt; stale events cannot pause',()=>{
 const events=[],h=harness({onInputStart:()=>events.push('start'),onReplyEnd:()=>events.push('end'),onInputCancel:()=>events.push('cancel')});
 h.session.enable();const r=h.instances[0],late=r.onspeechstart;r.onspeechstart();r.onend();assert.match(h.replies.at(-1),/聽清楚/);assert.deepEqual(events,['start']);
 said(h.utterances.at(-1));assert.deepEqual(events,['start','end']);h.session.stop();late();assert.deepEqual(events,['start','end']);
});

test('blocked speech retains microphone and replays the failed AI answer audibly on explicit retry',async()=>{
 let resolve;const audio=[],h=harness({onText:()=>new Promise(r=>resolve=r),onAudioState:s=>audio.push(s)});
 h.session.enable();h.instances[0].result('問題');resolve('AI 的回答');await Promise.resolve();await Promise.resolve();
 h.utterances[0].onerror({error:'not-allowed'});assert.equal(h.session.wanted,true);assert.equal(h.session.audioBlocked,true);assert.match(audio.at(-1).message,/點畫面任何地方/);
 h.session.primeAudio();assert.equal(h.utterances.length,1);assert.equal(h.session.audioBlocked,true,'warming cannot claim playback succeeded');
 assert.equal(h.session.retryAudio(),true);const retried=h.utterances.at(-1);assert.equal(retried.text,'AI 的回答');assert.equal(retried.volume,1);retried.onstart();retried.onend();assert.equal(h.session.audioBlocked,false);assert.equal(h.instances.length,1);
 h.instances[0].result('下一個問題');resolve('新的 AI 回答');await Promise.resolve();await Promise.resolve();assert.equal(h.utterances.at(-1).text,'新的 AI 回答');h.session.stop();
});
test('start timeout retry uses browser default voice; a sentence whose end never comes is over and mute forbids retry',()=>{
 const h=harness();h.session.acceptText('問題');const old=h.utterances.at(-1),lateStart=old.onstart;h.run(10000);assert.equal(h.session.lastAudioError,'start-timeout');
 assert.equal(h.session.retryAudio(),true);const retry=h.utterances.at(-1);assert.equal(retry.voice,null);lateStart();assert.equal(h.session.speaking,false);retry.onstart();h.run(sentenceMs(retry.text));assert.equal(h.session.audioEvents.some(e=>e.event==='end-lost'),true);assert.equal(h.session.speaking,false);assert.equal(h.session.lastAudioError,'start-timeout','a lost end is over, not a failure said again (issue 768)');h.session.stop();
 const muted=harness();muted.session.speak('話');muted.run(10000);muted.session.audioEnabled=()=>false;muted.session.primeAudio();assert.equal(muted.session.retryAudio(),false);assert.equal(muted.utterances.length,1);muted.session.stop();
});
test('preparation never creates zero-volume utterances, marks readiness or adds timers',()=>{
 const h=harness();h.session.enable();for(let i=0;i<4;i++)h.session.primeAudio();assert.equal(h.utterances.length,0);assert.equal(h.session.audioPrimed,undefined);assert.equal(h.timers.size,0);assert.equal(h.instances[0].aborted,false);h.session.stop();
});
test('local Chinese voice is preferred to an unavailable network voice',()=>{
 const remote={lang:'zh-TW',localService:false},local={lang:'zh-CN',localService:true};const h=harness();h.session.synthesis.getVoices=()=>[remote,local];h.session.acceptText('問題');assert.equal(h.utterances.at(-1).voice,local);h.session.stop();
});

test('barge-in cancels stale answer completion and preserves one conversation until the new answer ends',()=>{
 const events=[],h=harness({onInputStart:()=>events.push('start'),onReplyEnd:()=>events.push('end'),onInputCancel:()=>events.push('cancel')});
 h.session.enable();const r=h.instances[0];r.result('問題一');const first=h.utterances.at(-1),late=first.onend;first.onstart();
 r.result('等一下',.9,false);assert.equal(h.session.utterance,null);assert.equal(r.aborted,false);late();assert.deepEqual(events,['start']);
 r.result('問題二');h.run(SPEECH_SETTLE_MS);said(h.utterances.at(-1));assert.deepEqual(events,['start','end']);assert.deepEqual(h.texts,['問題一','問題二']);h.session.stop();
});
test('continuous recognition restarts during coach speech and ignores callbacks from the ended recognizer',()=>{
 const h=harness();h.session.enable();h.session.speak('保持自然呼吸',{kind:'guidance'});const r=h.instances[0],late=r.onresult,cue=h.utterances.at(-1);
 r.onend();h.run(150);assert.equal(h.instances.length,2);assert.equal(h.session.utterance,cue);assert.equal(h.session.wanted,true);
 late({resultIndex:0,results:[Object.assign([{transcript:'暫停',confidence:.9}],{isFinal:true})]});assert.equal(h.texts.length,0);
 h.instances[1].result('暫停');assert.deepEqual(h.texts,['暫停']);h.session.stop();
});
test('echo tail expires so a deliberate repetition is accepted; watchdog does not abort active coach speech',()=>{
 const h=harness();h.session.enable();const r=h.instances[0];h.session.speak('放鬆肩膀',{kind:'guidance'});const cue=h.utterances.at(-1);cue.onstart();
 h.run(12000);assert.equal(r.aborted,false);cue.onend();r.result('放鬆肩膀');assert.equal(h.texts.length,0);
 h.run(3000);r.result('放鬆肩膀');assert.deepEqual(h.texts,['放鬆肩膀']);h.session.stop();assert.equal(h.timers.size,0);
});

test('browser-aborted recognition reconnects without cancelling coach output or disabling listening',()=>{
 const h=harness();h.session.enable();h.session.speak('自然呼吸',{kind:'guidance'});const cue=h.utterances.at(-1);cue.onstart();
 h.instances[0].onerror({error:'aborted'});assert.equal(h.session.wanted,true);assert.equal(h.session.utterance,cue);h.run(150);assert.equal(h.instances.length,2);h.session.stop();
});

test('failed microphone startup cannot prevent the independently requested coach audio',()=>{
 const h=harness({Recognition:class{start(){throw new Error('not allowed');}abort(){}}});h.session.wanted=true;
 h.session.speak('歡迎',{kind:'welcome'});assert.equal(h.session.wanted,false);assert.equal(h.utterances.length,1);assert.equal(h.session.lastRecognitionError.code,'recognition-start-error');h.session.stop();assert.equal(h.timers.size,0);
});

test('orphan native queue is cancelled before speech without detaching the enabled microphone',()=>{
 const h=harness();h.session.enable();let resets=0;h.session.synthesis.pending=true;h.session.synthesis.speaking=false;
 h.session.synthesis.cancel=()=>{resets++;h.session.synthesis.pending=false;};h.session.synthesis.speak=u=>{assert.equal(h.session.synthesis.pending,false);h.utterances.push(u);};
 h.session.speak('你好',{kind:'welcome'});assert.equal(resets,1);assert.equal(h.instances[0].aborted,false);assert.equal(h.utterances.length,1);assert.equal(h.session.audioEvents.at(-2).event,'reset-orphan-queue');h.session.stop();
});
test('timeout diagnostics retain engine state, not spoken text; warming voices can safely fail',()=>{
 const h=harness();h.session.enable();h.session.speak('私人問題的回答');h.session.synthesis.pending=true;h.session.synthesis.paused=true;h.run(10000);
 assert.equal(h.session.lastAudioSnapshot.pending,true);assert.equal(h.session.lastAudioSnapshot.paused,true);assert.equal(h.session.lastAudioSnapshot.recognitionAttached,true);assert.equal(h.session.lastAudioSnapshot.voiceCount,1);assert.doesNotMatch(JSON.stringify(h.session.audioEvents),/私人/);
 h.session.synthesis.getVoices=()=>{throw new Error('voice list unavailable');};h.session.primeAudio();h.session.retryAudio();assert.equal(h.utterances.at(-1).voice,null);assert.equal(h.instances.length,1);h.session.stop();
});
test('new user input and manual stop discard failed speech; duplicate retries do not restart pending speech',()=>{
 const h=harness();h.session.enable();h.session.speak('舊回答');h.run(10000);h.session.retryAudio();const count=h.utterances.length;h.session.retryAudio();assert.equal(h.utterances.length,count);
 h.session.beginInput();h.session.cancelSpeech(undefined,{preserveInput:true});assert.equal(h.session.retryAudio(),false);h.session.stop();assert.equal(h.session.failedSpeech,null);assert.equal(h.timers.size,0);
});

test('one line that failed does not silence the next: a newer answer is said at once, the old one is not revived',()=>{
 const h=harness({onText:text=>'回答：'+text});h.session.enable();h.session.speak('舊回答');h.run(10000);
 h.instances[0].result('新問題');assert.equal(h.utterances.length,2);const u=h.utterances.at(-1);assert.equal(u.text,'回答：新問題');
 u.onstart();u.onend();h.run(1500);assert.equal(h.utterances.length,2);assert.equal(h.session.waitsForTap,false);h.session.stop();
});

test('uploaded no-activation case waits for one gesture without timing out, then emits real speech',async()=>{
 const {readFile}=await import('node:fs/promises');const evidence=JSON.parse(await readFile(new URL('./fixtures/activation-evidence.json',import.meta.url),'utf8'));
 let activation={...evidence.initialWelcome.userActivation};const states=[],h=harness({getActivation:()=>activation,onAudioState:s=>states.push(s)});h.session.enable();h.session.speak('測試招呼',{kind:'welcome'});
 assert.equal(h.utterances.length,0);assert.equal(h.session.audioNeedsGesture,true);assert.equal(h.session.lastAudioError,undefined);assert.equal(h.timers.size,0);assert.equal(states.at(-1).code,'activation-required');assert.equal(h.instances[0].aborted,false);
 activation={...evidence.manualRetry.userActivation};h.session.retryAudio();const utterance=h.utterances.at(-1);assert.equal(utterance.voice,null);utterance.onstart();assert.equal(h.session.speaking,true);assert.equal(h.session.audioNeedsGesture,false);h.session.stop();
});
test('microphone service errors keep welcome/reply/guidance speaking and retain their precise input error code',()=>{
 for(const kind of ['welcome','reply','guidance'])for(const code of ['network','audio-capture','not-allowed']){
  const h=harness();h.session.enable();const recognition=h.instances[0];h.session.speak('教練正在說話',{kind});const utterance=h.utterances.at(-1);utterance.onstart();const cancelled=h.cancelled;
  recognition.onerror({error:code});assert.equal(h.session.wanted,false);assert.equal(h.session.utterance,utterance);assert.equal(h.session.speaking,true);assert.equal(h.cancelled,cancelled);assert.equal(h.session.lastRecognitionError.code,code);assert.equal(h.states.at(-1).inputCode,code);
  utterance.onend();assert.equal(h.session.speaking,false);h.session.stop();
 }
});
test('re-enabling recognition during speech preserves utterance, mouth, and old callback guards',()=>{
 const h=harness();h.session.enable();h.session.speak('我是 Luna',{kind:'welcome'});const utterance=h.utterances[0];utterance.onstart();const old=h.instances[0],late=old.onresult;old.onerror({error:'network'});h.session.enable();
 assert.equal(h.session.utterance,utterance);assert.equal(h.session.speaking,true);assert.equal(h.instances.length,2);assert.ok(h.session.lastRecognitionError.recoveredAt);
 late({resultIndex:0,results:[Object.assign([{transcript:'暫停',confidence:.9}],{isFinal:true})]});assert.equal(h.texts.length,0);h.session.stop();
});
test('unknown activation capability preserves existing automatic speech instead of inventing a browser restriction',()=>{
 const h=harness({getActivation:()=>undefined});h.session.speak('招呼',{kind:'welcome'});assert.equal(h.utterances.length,1);assert.notEqual(h.session.audioNeedsGesture,true);h.session.stop();
});

test('unactivated spoken reply keeps the conversation paused until explicit playback ends',()=>{
 let ends=0;let activation={hasBeenActive:false,isActive:false};const h=harness({getActivation:()=>activation,onReplyEnd:()=>ends++});h.session.enable();h.instances[0].result('問題');assert.equal(h.utterances.length,0);assert.equal(h.session.inputActive,true);assert.equal(ends,0);
 activation={hasBeenActive:true,isActive:true};assert.equal(h.session.retryAudio(),true);h.utterances.at(-1).onstart();h.utterances.at(-1).onend();assert.equal(ends,1);h.session.stop();
});

test('microphone diagnostics distinguish requested listening from observed audio, speech and final results without content',()=>{
 const h=harness();h.session.enable();const r=h.instances[0];assert.equal(h.session.microphoneDiagnostics.observed.audioActive,null);
 r.onaudiostart();r.onsoundstart();r.onspeechstart();r.onnomatch();r.result('私人問題測試字串',.9,false);r.result('私人問題測試字串');
 const d=h.session.microphoneDiagnostics;assert.equal(d.observed.audioActive,true);assert.equal(d.counts.audioStarts,1);assert.equal(d.counts.soundStarts,1);assert.equal(d.counts.speechStarts,1);assert.equal(d.counts.resultEvents,2);assert.equal(d.counts.acceptedFinals,1);assert.equal(d.counts.manualInputs,0);assert.equal(d.counts.noMatches,1);assert.ok(d.lastNativeEventAt);assert.ok(d.lastEvents['audio-start']);assert.ok(d.lastEvents.result);assert.doesNotMatch(JSON.stringify(d),/私人問題測試字串|好，已處理/);
 r.onspeechend();r.onsoundend();r.onaudioend();assert.equal(h.session.microphoneDiagnostics.observed.audioActive,false);assert.equal(h.session.wanted,true);h.session.stop();
});
// The browser may cut her one line at its pauses: each piece comes back as finished words of its own, a choice among them.
test('issue 1966: a choice, or what she tells the person to say, heard as a piece of her own line is her voice; said when she has finished, or once more, it is the person\'s',()=>{
 let at=0;const offered=['還給他，欠的要還','不還，太危險了'],h=harness({offered:()=>offered,now:()=>at});h.session.enable();const r=h.instances[0];
 const say=line=>{h.session.speak(line,{kind:'reply'});h.utterances.at(-1).onstart();},hear=(text,{after=0,interim=true}={})=>{at+=after;if(interim){r.result(text.slice(0,2),.9,false);at+=600;}r.result(text);},done=()=>{at+=2000;h.utterances.at(-1).onend();};
 // The choices, read out and heard back in pieces.
 say('可以選：還給他，欠的要還。或是：不還，太危險了。');for(const piece of ['可以選','還給他欠的要還','或是'])hear(piece);done();hear('不還太危險了',{after:-200});assert.deepEqual(h.texts,[],'every piece is hers');
 hear('不還太危險了',{after:700});assert.deepEqual(h.texts,['不還太危險了']);h.texts.length=0;
 // The same line, and the person speaks: after her; into her line, once more.
 say('可以選：還給他，欠的要還。或是：不還，太危險了。');done();hear('還給他欠的要還',{after:600});assert.deepEqual(h.texts,['還給他欠的要還']);h.texts.length=0;
 say('可以選：還給他，欠的要還。或是：不還，太危險了。');hear('太危險了');hear('不還太危險了');assert.deepEqual(h.texts,[]);hear('不還太危險了');assert.deepEqual(h.texts,['不還太危險了']);h.texts.length=0;
 // Where to go, the same; no interim words: how late finished words come counts.
 for(const [line,...words] of [['現在沒有在上課。可以說「去健身房」，或「回瑜伽館」。','去健身房','回瑜伽館'],['這一關做完了。可以說「再一次」「下一關」或「回地圖」。','再一次','下一關','回地圖'],['準備好可以說開始。','開始']]){
  say(line);for(const word of words)hear(word,{after:300,interim:false});done();assert.deepEqual(h.texts,[],line);hear(line.split('。')[0]);assert.deepEqual(h.texts,[]);
  say(line);done();hear(words.at(-1),{after:1200,interim:false});assert.deepEqual(h.texts,[],'as late as her last word comes back');hear(words[0],{after:900,interim:false});assert.deepEqual(h.texts,[words[0]]);h.texts.length=0;
 }
 // In the person's own words, begun once she has finished; begun while she still says it, the same words are hers.
 for(const [line,text] of [['可以選：還給他，欠的要還。或是：不還，太危險了。','我選還給他'],['想蓋什麼樣的房子？先說說看。','想蓋紅色的房子'],['現在沒有在上課。可以說「去健身房」，或「回瑜伽館」。','去健身房吧']]){
  say(line);hear(line.slice(0,9));assert.deepEqual(h.texts,[]);done();hear(text,{after:700});assert.deepEqual(h.texts,[text]);h.texts.length=0;
 }
 // 「暫停」 is never held back.
 say('現在是表演時間，可以說「暫停」「繼續」或「跳過」。');r.result('暫停');assert.deepEqual(h.texts,['暫停']);h.session.stop();
 assert.deepEqual(toldToSay('蘇格拉底問大家什麼是正義。'),[]);assert.deepEqual(toldToSay('好，我記下來了：「海邊的紅色燈塔」。要送出就說「送出」。'),['送出']);assert.deepEqual(toldToSay('要送就說「對」，不要就說「不要」。'),['對','不要']);
});
test('microphone history records detection during TTS and counts rejected echo independently of accepted input',()=>{
 const h=harness();h.session.enable();h.session.speak('教練口令獨特測試字串',{kind:'guidance'});h.utterances[0].onstart();const r=h.instances[0];r.onaudiostart();r.onspeechstart();r.result('教練口令獨特測試字串');
 const d=h.session.microphoneDiagnostics;assert.equal(d.counts.echoResults,1);assert.equal(d.counts.acceptedFinals,0);assert.ok(d.history.some(e=>e.type==='speech-start'&&e.whileSpeaking&&e.origin==='browser-event'&&e.outputKind==='guidance'));assert.doesNotMatch(JSON.stringify(d),/獨特測試字串/);h.session.stop();
});
test('microphone event ring is bounded and late native callbacks cannot revive stopped input',()=>{
 const h=harness();h.session.enable();const r=h.instances[0],late=r.onaudiostart;for(let i=0;i<40;i++){r.onsoundstart();r.onsoundend();}assert.equal(h.session.microphoneDiagnostics.history.length,24);assert.equal(h.session.microphoneDiagnostics.counts.soundStarts,40);
 h.session.stop();const count=h.session.microphoneDiagnostics.history.length,last=h.session.microphoneDiagnostics.lastNativeEventAt;late();assert.equal(h.session.microphoneDiagnostics.history.length,count);assert.equal(h.session.microphoneDiagnostics.lastNativeEventAt,last);assert.equal(h.session.microphoneDiagnostics.recognitionAttached,false);assert.equal(h.session.microphoneDiagnostics.observed.audioActive,null);assert.equal(r.onaudiostart,null);
});
test('manual controls cannot be mistaken for speech recognition and aborted error is not fabricated as an end event',()=>{
 const h=harness();h.session.enable();h.session.acceptText('繼續');const d=h.session.microphoneDiagnostics;assert.equal(d.counts.manualInputs,1);assert.equal(d.counts.resultEvents,0);
 h.instances[0].onerror({error:'aborted'});const after=h.session.microphoneDiagnostics;assert.ok(after.history.some(e=>e.type==='error'&&e.code==='aborted'));assert.equal(after.history.some(e=>e.type==='ended'),false);h.session.stop();
});
test('turn-boundary recovery accepts repeated questions across multiple native input sessions',()=>{
 const h=harness({refreshRecognitionAfterSpeech:true});h.session.enable();
 for(let i=0;i<3;i++){
  const r=h.instances.at(-1);r.result('今天怎麼練');const reply=h.utterances.at(-1);reply.onstart();
  assert.equal(r.aborted,false,'input stays attached throughout native output');const stale=r.onresult;
  reply.onend();assert.equal(r.aborted,true);assert.notEqual(h.session.recognition,r);assert.equal(h.session.wanted,true);
  stale({resultIndex:0,results:[Object.assign([{transcript:'舊事件',confidence:.9}],{isFinal:true})]});assert.equal(h.texts.length,i+1);
 }
 assert.deepEqual(h.texts,['今天怎麼練','今天怎麼練','今天怎麼練']);assert.equal(h.session.microphoneDiagnostics.counts.reconnects,3);assert.equal(h.session.microphoneDiagnostics.lastEvents.reconnect!=null,true);h.session.stop();
});
test('welcome rearms input, guidance does not rotate it, and user-disabled input stays disabled',()=>{
 const h=harness({refreshRecognitionAfterSpeech:true});h.session.enable();h.session.speak('歡迎',{kind:'welcome'});h.utterances.at(-1).onstart();const first=h.session.recognition;h.utterances.at(-1).onend();assert.equal(first.aborted,true);
 const second=h.session.recognition;h.session.speak('慢慢伸展',{kind:'guidance'});h.utterances.at(-1).onstart();h.utterances.at(-1).onend();assert.equal(h.session.recognition,second);assert.equal(second.aborted,false);
 h.session.speak('好的');h.utterances.at(-1).onstart();h.session.disableListening();const count=h.instances.length;h.utterances.at(-1).onend();assert.equal(h.instances.length,count);assert.equal(h.session.recognition,null);h.session.stop();
});
test('interruption never rotates the input connection and stopped late output cannot reopen it',()=>{
 const h=harness({refreshRecognitionAfterSpeech:true});h.session.enable();const r=h.session.recognition;h.session.speak('教練回答中');const output=h.utterances.at(-1);output.onstart();const lateEnd=output.onend;
 r.result('等一下',.9,false);assert.equal(h.session.recognition,r);assert.equal(r.aborted,false);lateEnd();assert.equal(h.session.microphoneDiagnostics.counts.reconnects,0);
 h.session.stop();lateEnd();assert.equal(h.session.recognition,null);assert.equal(h.instances.length,1);
});
test('reconnect failure stays visible and cancels automatic course resumption',()=>{
 let completed=0;const h=harness({refreshRecognitionAfterSpeech:true,onReplyEnd:()=>completed++});h.session.enable();h.instances[0].result('你好');h.utterances.at(-1).onstart();h.session.Recognition=class{start(){throw new Error('unavailable');}abort(){}};
 h.utterances.at(-1).onend();assert.equal(completed,0);assert.equal(h.states.at(-1).phase,'error');assert.equal(h.session.wanted,false);assert.equal(h.session.lastRecognitionError.code,'recognition-start-error');assert.equal(h.session.speaking,false);h.session.stop();
});

test('continuous noise (hums, one sound repeated) is dropped: it neither reaches the AI nor stops the coach', () => {
  for (const t of ['嗯嗯嗯', '啊啊啊啊', '的的的的', '嗯啊嗯啊嗯啊', '……', '嗯嗯啊對啊嗯', '哈哈哈']) assert.equal(isNoise(t), true, t);
  for (const t of ['好', '對', '暫停', '慢一點', '嗯，慢一點', '太快了我跟不上', 'ok']) assert.equal(isNoise(t), false, t);
  for (const t of ['等等等', '等等等等等等']) assert.equal(isNoise(t), false, `issue 2150: ${t} is to wait`);
  for (const t of ['停停停', '痛痛痛', '好痛好痛好痛', '救命救命救命', '不要不要不要', '喘喘喘']) assert.equal(isNoise(t), false, `issue 2381: ${t} has to stop the course`);
  for (const t of ['抽筋抽筋抽筋', '胸悶胸悶胸悶', '想吐想吐想吐', '好累好累好累', '受傷受傷受傷', '休息休息休息', '救我救我救我', '啊啊啊啊啊啊救我']) assert.equal(isNoise(t), false, `issue 2381: ${t} is a word, said again`);
  for (const t of ['對對對', '好好好', '是是是']) assert.equal(isNoise(t), false, `issue 2426: ${t} is an answer`);
  for (const t of ['的啊的啊的啊', '汪汪汪']) assert.equal(isNoise(t), true, t);
  const h = harness();
  h.session.acceptText('嗯嗯嗯嗯', { source: 'recognition' }); assert.equal(h.texts.length, 0);
  h.session.acceptText('慢一點', { source: 'recognition' }); assert.deepEqual(h.texts, ['慢一點']);
  // Typed text is the person's own choice: never dropped.
  h.session.acceptText('嗯嗯嗯嗯'); assert.equal(h.texts.length, 2);
});
test('noise and the coach\'s own voice heard a little wrong do not cut the coach off',()=>{
  for(const heard of ['嗯','汪汪汪','雙手慢慢向上身展','双手慢慢向上伸展']){
    const h=harness();h.session.enable();const r=h.instances[0];
    h.session.speak('雙手慢慢向上伸展，肩膀放鬆，保持呼吸。',{kind:'guidance'});const cue=h.utterances.at(-1);cue.onstart();
    r.result(heard,.9,false);r.result(heard);assert.equal(h.session.utterance,cue,heard);assert.equal(h.texts.length,0,heard);h.session.stop();
  }
});
test('a half-heard word that turns out to be noise: the cut sentence is said again',()=>{
  const h=harness();h.session.enable();const r=h.instances[0];
  h.session.speak('雙手慢慢向上伸展，肩膀放鬆。',{kind:'guidance'});h.utterances.at(-1).onstart();
  r.result('我',.9,false);assert.equal(h.session.utterance,null);
  r.result('嗯嗯嗯');assert.equal(h.texts.length,0);h.run(SPEECH_SETTLE_MS);assert.equal(h.utterances.at(-1).text,'雙手慢慢向上伸展，肩膀放鬆。');assert.equal(h.utterances.length,2);h.session.stop();
});

test('while the AI answers, talking again waits for that answer; a fixed command still cuts in',async()=>{
 const spoken=[],asked=[];const resolvers=[];
 const session=new VoiceSession({Recognition:class{start(){}abort(){}},onText:t=>{asked.push(t);return new Promise(r=>resolvers.push(r));},holdWhileThinking:t=>t!=='暫停',Utterance:class{constructor(text){this.text=text;}},synthesis:{cancel(){},speak:u=>spoken.push(u),getVoices:()=>[]}});
 session.acceptText('聽得到我聲音嗎');assert.equal(session.thinking,true);
 session.acceptText('聽得到嗎');assert.deepEqual(asked,['聽得到我聲音嗎'],'the repeat does not restart the AI');
 resolvers[0]('聽得到喔');await Promise.resolve();await Promise.resolve();assert.equal(spoken.at(-1).text,'聽得到喔');
 spoken.at(-1).onend?.();
 session.acceptText('今天天氣');session.acceptText('暫停');assert.deepEqual(asked,['聽得到我聲音嗎','今天天氣','暫停'],'a fixed command cuts in');
 session.stop();
});
test('issue 219: a failed line is tried again by itself once, with no button to tap',()=>{
 const h=harness();h.session.speak('換往後畫圈',{kind:'guidance'});h.utterances.at(-1).onerror({error:'synthesis-failed'});
 const n=h.utterances.length;h.run(1500);assert.equal(h.utterances.length,n+1);assert.equal(h.utterances.at(-1).text,'換往後畫圈');
 h.utterances.at(-1).onerror({error:'synthesis-failed'});h.run(1500);assert.equal(h.utterances.length,n+1,"only once by itself");h.session.stop();
});
test('issue 219: an old failed line is let go, but the first greeting waits for the first tap',()=>{
 const real=Date.now;try{
  const h=harness();h.session.speak('換往後畫圈',{kind:'guidance'});h.utterances.at(-1).onerror({error:'not-allowed'});
  const n=h.utterances.length;Date.now=()=>real()+21000;assert.equal(h.session.retryDropped(),false);assert.equal(h.utterances.length,n);h.session.stop();
  Date.now=real;const w=harness();w.session.speak('嗨，我是 Luna',{kind:'welcome'});w.utterances.at(-1).onerror({error:'not-allowed'});
  Date.now=()=>real()+60000;assert.equal(w.session.retryDropped(),true);assert.equal(w.utterances.at(-1).text,'嗨，我是 Luna');w.session.stop();
 }finally{Date.now=real;}
});

test('issue 420: the audio record says how long each sentence is and what kind, never its words', () => {
  const h = harness(); h.session.speak('歡迎來到瑜伽館，我們開始吧', { kind: 'welcome' });
  const sent = h.session.audioEvents.find(e => e.event === 'speak-request');
  assert.equal(sent.chars, 13); assert.equal(sent.kind, 'welcome');
  assert.ok(!JSON.stringify(h.session.audioEvents).includes('歡迎'));
});

test('the full test, 2026-12-14 (fourth run): after two sounds without words, a sound alone no longer pauses',()=>{
 const events=[],h=harness({onInputStart:()=>events.push('start'),onReplyEnd:()=>events.push('end'),onInputCancel:()=>events.push('cancel')});
 h.session.enable();
 for(let k=0;k<2;k++){
  const r=h.instances.at(-1);r.onspeechstart();assert.equal(events.at(-1),'start',`sound ${k+1} starts a conversation`);
  r.onend();assert.match(h.replies.at(-1),/聽清楚/);said(h.utterances.at(-1));assert.equal(events.at(-1),'end');
  for(const ms of [...new Set([...h.timers.values()].map(t=>t.ms))])h.run(ms);      // listening again
 }
 const r=h.instances.at(-1),before=events.length;r.onspeechstart();
 assert.equal(events.length,before,'a third sound alone starts nothing');
 r.result('現在做什麼',0,false);assert.equal(events.at(-1),'start','words still start one at once');
 h.session.stop();
});

test('the full test, 2026-12-14: the coach\'s own line heard back with sound-alike characters is her echo, not the person',()=>{
 const h=harness();h.session.enable();
 h.session.speak('吐氣，非常慢地前傾。',{kind:'guidance'});const u=h.utterances.at(-1);u.onstart();u.onend();
 for(const ms of [...new Set([...h.timers.values()].map(t=>t.ms))].filter(ms=>ms<3000))h.run(ms);   // 1.2 s later: still remembered
 h.instances.at(-1).result('吐氣非常慢的前妻',.85,true);
 assert.deepEqual(h.texts,[],'not taken as the person');
 h.instances.at(-1).result('我想休息一下',.9,true);
 assert.deepEqual(h.texts,['我想休息一下'],'the person is still heard');
 h.session.stop();
});

test('the full test, 2026-12-14: words half-heard while the coach talks do not pause; the line before is still her echo',()=>{
 const events=[],h=harness({onInputStart:()=>events.push('start')});h.session.enable();
 h.session.speak('膝蓋伸長，到舒服就好。',{kind:'guidance'});let u=h.utterances.at(-1);u.onstart();u.onend();
 h.session.speak('站直，雙腳一肩寬。',{kind:'guidance'});u=h.utterances.at(-1);u.onstart();
 h.instances.at(-1).result('正直',.9,false);assert.deepEqual(events,[],'a half-heard word while she talks does not pause');
 h.instances.at(-1).result('膝蓋伸長倒數服就好',.9,true);assert.deepEqual(h.texts,[],'the line before is still her echo');
 u.onend();h.session.stop();
});

test('the person, 2026-12-14: the microphone is read only while the camera sees the mouth moving',()=>{
 let open=false;const events=[],h=harness({mouthOpen:()=>open,onInputStart:()=>events.push('start')});h.session.enable();
 const r=h.instances.at(-1);
 r.onspeechstart();r.result('暫停',.9,false);r.result('暫停',.9,true);
 assert.deepEqual(events,[],'the mouth still: nothing starts');assert.deepEqual(h.texts,[],'and nothing is read');
 open=true;r.result('現在做什麼',.9,true);
 assert.deepEqual(h.texts,['現在做什麼'],'the mouth moving: heard');
 h.session.stop();
});
// A random walk, 2026-12-18: 「回瑜伽館」 said in the 瑜伽館 answered '' and the empty sentence was spoken: it never starts, start-timeout after 10 s.
test('an answer of no words is not spoken, and leaves no failure behind',()=>{
 const h=harness();for(const nothing of ['','   ',null]){h.session.speak(nothing,{kind:'reply'});assert.equal(h.utterances.length,0);}
 h.run(11000);assert.equal(h.session.lastAudioError||null,null);assert.equal(h.session.speaking,false);
 h.session.speak('好。',{kind:'reply'});assert.equal(h.utterances.length,1);
});

// #1482 「聲音斷斷續續」 (iPhone Safari): each line cut the one being said, was asked for at once, and ended 5–18 ms
// later with no start, silently; the app took it as said. Now a line that cuts one being said waits SPEECH_SETTLE_MS,
// and a line that ends without starting is asked for once more.
test('issue 1482: a line after a cut one waits a moment; a line that ends unsaid is said again once', () => {
  const h = harness(); h.session.speak('第一句口令', { kind: 'guidance' }); const first = h.utterances.at(-1); first.onstart();
  h.session.speak('第二句口令', { kind: 'reply' });  // a reply to the person still cuts in
  assert.equal(h.utterances.length, 1, 'not asked for at once after the cut'); assert.equal(h.session.audioEvents.at(-1).event, 'wait-after-stop');
  h.run(SPEECH_SETTLE_MS); const second = h.utterances.at(-1); assert.equal(second.text, '第二句口令');
  second.onend();  // iPhone: ended with no start
  assert.equal(h.session.audioEvents.at(-1).event, 'ended-unsaid'); assert.equal(h.utterances.length, 2);
  h.run(SPEECH_SETTLE_MS); const again = h.utterances.at(-1); assert.equal(h.utterances.length, 3); assert.equal(again.text, '第二句口令');
  again.onend();  // unsaid twice: taken as over, the lines after it are not held
  assert.equal(h.utterances.length, 3); assert.equal(h.session.speaking, false);
  h.session.speak('第三句口令', { kind: 'reply' }); assert.equal(h.utterances.at(-1).text, '第三句口令', 'nothing was being said: at once');
  h.session.stop();
});

// 「不應該有講不完，被下一句打斷」: a course line while another is being said waits for its end; with no end from the
// browser (iPhone), half again its known length later it is taken as over, without stopping it.
test('issue 1482: a course line waits for the one being said; a lost end is taken as come by its length', () => {
  const h = harness(); h.session.speak('第一句口令說完', { kind: 'guidance' }); const first = h.utterances.at(-1); first.onstart();
  const cancels = h.cancelled; h.session.speak('第二句', { kind: 'guidance' }); h.session.speak('第三句', { kind: 'guidance' });
  assert.equal(h.utterances.length, 1); assert.equal(h.cancelled, cancels, 'the line being said is not stopped');
  first.onend(); assert.equal(h.utterances.at(-1).text, '第三句', 'the newest waiting line is said when it ends');
  const third = h.utterances.at(-1); third.onstart(); h.session.speak('第四句', { kind: 'guidance' });
  const [ms] = [...h.timers.values()].map((t) => t.ms).filter((ms) => ms > 0 && ms <= speechMs('第三句') * 1.5 + 5);
  assert.ok(ms > 0, 'a timer for the lost end'); h.run(ms);
  assert.equal(h.utterances.at(-1).text, '第四句'); assert.equal(h.cancelled, cancels, 'still nothing stopped');
  assert.ok(h.session.audioEvents.some((e) => e.event === 'end-assumed'));
  h.session.stop();
});

// Her voice needs a moment to begin (iPhone, Android: 0.1 to 0.5 s). A correction asked for in that moment took the line's start from the sentence before it.
test('issue 1482: a lesson\'s line is heard to its end when a correction comes before her voice has begun it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const pass = ms => { for (let i = 0; i < ms; i += 50) t.mock.timers.tick(50); };
  for (const late of [300, 5000]) {
    const heard = []; let now = null;
    const synthesis = { getVoices: () => [], resume() {}, speak(u) { now = u; setTimeout(() => { if (now !== u) return; u.onstart?.(); setTimeout(() => { if (now !== u) return; now = null; heard.push(u.text); u.onend?.(); }, u.text.length * 230); }, late); }, cancel() { now = null; } };
    const s = new VoiceSession({ synthesis, Utterance: class { constructor(text) { this.text = text; } }, getActivation: () => ({ hasBeenActive: true }) });
    s.speak('雙手慢慢往上舉高，肩膀放鬆', { kind: 'guidance' }); pass(20000);
    s.speak('停在這裡，保持呼吸', { kind: 'guidance' }); pass(200); s.speak('左手肘再伸直一點', { kind: 'correction' }); pass(20000);
    assert.deepEqual(heard, ['雙手慢慢往上舉高，肩膀放鬆', '停在這裡，保持呼吸', '左手肘再伸直一點'], `her voice begins ${late} ms late`); s.stop();
  }
});

// The course's own words and the corrections share her voice: a cue due during a correction is said after it, or not at all once its time is over.
test('issue 1482: a course cue waits for a correction to end and none takes its place; too late to be true, it is let go', () => {
  const h = harness(), speak = (text, how) => h.session.speak(text, how), last = () => h.utterances.at(-1);
  speak('左膝再彎一點。', { kind: 'correction' }); last().onstart(); const cancels = h.cancelled;
  speak('慢慢回正。', { kind: 'guidance', within: 5000 }); speak('右肘伸直。', { kind: 'correction' });
  assert.equal(h.utterances.length, 1); assert.equal(h.cancelled, cancels); last().onend(); assert.equal(last().text, '慢慢回正。'); said(last());
  assert.equal(h.utterances.length, 2, 'the correction did not wait behind it');
  speak('左膝再彎一點。', { kind: 'correction' }); last().onstart(); speak('慢慢回正。', { kind: 'guidance', within: -1 }); last().onend();
  assert.equal(h.utterances.length, 3); assert.equal(h.session.audioEvents.at(-1).event, 'too-late'); h.session.stop();
});
test('issue 1482: the correction stopped, the cue that waited is said; the cues stopped, it is not', () => {
  for (const [stop, then] of [['correction', '慢慢回正。'], ['guidance', '左膝再彎一點。'], [undefined, '左膝再彎一點。']]) {
    const h = harness(); h.session.speak('左膝再彎一點。', { kind: 'correction' }); h.session.speak('慢慢回正。', { kind: 'guidance' });
    h.session.cancelSpeech(stop); h.utterances[0].onend?.(); assert.equal(h.utterances.at(-1).text, then, String(stop)); h.session.stop();
  }
});
test('issue 1482: a warning takes the place of the correction she is on; the cue that waited is said after it', () => {
  const h = harness(); h.session.speak('左膝再彎一點。', { kind: 'correction' }); h.session.speak('慢慢回正。', { kind: 'guidance' });
  h.session.speak('膝蓋對齊腳尖。', { kind: 'correction', over: true }); assert.equal(h.utterances.at(-1).text, '膝蓋對齊腳尖。'); said(h.utterances.at(-1));
  assert.equal(h.utterances.at(-1).text, '慢慢回正。'); h.session.stop();
});
test('issue 1482: a correction whose voice fails twice does not take the waiting cue with it', () => {
  const h = harness(); h.session.speak('左膝再彎一點。', { kind: 'correction' }); h.session.speak('慢慢回正。', { kind: 'guidance' });
  h.utterances[0].onerror({ error: 'network' }); assert.equal(h.utterances.length, 1); h.run(1500); assert.equal(h.utterances.at(-1).text, '左膝再彎一點。');
  h.utterances.at(-1).onerror({ error: 'network' }); assert.equal(h.utterances.at(-1).text, '慢慢回正。'); h.session.stop();
});

// Heard while the AI thinks: half a word is not yet anything, more talk waits, a command stops it.
test('issue 1842: half a word while the AI thinks leaves its answer on its way; so does more talk; 「暫停」 stops it', async () => {
  for (const [words, answers] of [[[['有', false], ['嗯嗯嗯', true]], true], [[['喂', false], ['喂你好嗎有聽到嗎', true]], true], [[['暫', false], ['暫停', true]], false]]) {
    let answer; const h = harness({ onText: text => (text === '暫停' ? '好，先停。' : new Promise(r => { answer = r; })), holdWhileThinking: text => text !== '暫停' }); h.session.enable();
    h.instances.at(-1).result('腰有點緊怎麼做比較好'); for (const [text, final] of words) h.instances.at(-1).result(text, .9, final);
    answer('側彎小一點。'); await new Promise(r => setImmediate(r)); assert.equal(h.utterances.some(u => u.text === '側彎小一點。'), answers, words.at(-1)[0]); h.session.stop();
  }
});
test('issue 1842: with no reading of the mouth to tell by, what is heard is looked at only while she thinks', () => {
  const h = harness({ mouthOpen: () => false, mouthUnseen: () => true, onText: text => { h.texts.push(text); return text === '暫停' ? '好。' : new Promise(() => {}); }, holdWhileThinking: () => false });
  h.session.enable(); h.instances.at(-1).result('腰有點緊'); assert.deepEqual(h.texts, [], 'not in the lesson'); h.session.acceptText('腰有點緊'); h.instances.at(-1).result('暫停');
  assert.deepEqual(h.texts, ['腰有點緊', '暫停']); h.instances.at(-1).result('繼續'); assert.deepEqual(h.texts, ['腰有點緊', '暫停'], 'nor while she speaks'); h.session.stop();
});
test('issue 2366: no mouth seen moving: while she thinks a word to stop counts, whole and not by half; no other word, and none when she does not think', () => {
  const stops = text => ['pause'].includes(classifyUtterance(text)), h = harness({ mouthOpen: () => false, mouthUnseen: () => false, stops, onText: text => { h.texts.push(text); return stops(text) ? '好。' : new Promise(() => {}); }, holdWhileThinking: () => false });
  h.session.enable(); h.instances.at(-1).result('暫停'); assert.deepEqual(h.texts, [], 'not in the lesson');
  for (const words of ['暫停', '停', '停下來', '等一下', '我不舒服', '膝蓋好痛', '頭暈']) {
    h.texts.length = 0; h.session.acceptText('腰有點緊'); assert.ok(h.session.thinking); h.instances.at(-1).result('慢一點'); h.instances.at(-1).result(words, .9, false); assert.deepEqual(h.texts, ['腰有點緊']);
    h.instances.at(-1).result(words); assert.deepEqual(h.texts, ['腰有點緊', words]); assert.equal(h.session.thinking, false);
  }
  h.session.stop();
});
test('issue 1445: a correction cut by what was only noise is not said again from here: it comes by itself while it is still true', () => {
  for (const [kind, times] of [['guidance', 2], ['correction', 1]]) {
    const h = harness(); h.session.enable(); h.session.speak('左膝再彎一點，慢慢來。', { kind }); h.utterances[0].onstart();
    h.instances[0].result('我', .9, false); h.instances[0].result('嗯嗯嗯'); h.run(SPEECH_SETTLE_MS); assert.equal(h.utterances.length, times, kind); h.session.stop();
  }
});

// Agent 2, phone-Chromium on 0.20.17: the recogniser ended itself 25-45 ms after each start, and was started again after 150 ms, for ever.
test('issue 1972: a recogniser that ends at once with nothing heard is asked less and less often; once it hears, at once again',()=>{
  let clock=0;const h=harness({now:()=>clock});h.session.enable();const waits=[];
  const end=()=>{const r=h.instances.at(-1);clock+=30;r.onerror({error:'aborted'});r.onend?.();const [id,t]=[...h.timers].at(-1);waits.push(t.ms);h.timers.delete(id);clock+=t.ms;t.fn();};
  for(let i=0;i<8;i++)end();assert.deepEqual(waits,[150,150,300,600,1200,2400,3000,3000],'the first two at once: one end is nothing');
  const n=h.instances.length;h.instances.at(-1).onsoundstart();end();assert.equal(waits.at(-1),150,'it hears again');assert.equal(h.instances.length,n+1);
  end();end();end();assert.equal(waits.at(-1),300);const slow=h.instances.at(-1);clock+=9000;slow.onend();assert.equal([...h.timers].at(-1)[1].ms,150,'one that listened for seconds is a quiet room, not a broken recogniser');
  h.session.stop();h.session.enable();assert.ok(h.session.wanted,'asked for by hand: at once');h.session.stop();
});

// Agent 2 on 0.20.19: in a lesson 264 of 330 waits were under 0.4 s again: every sentence of hers asked for the recogniser itself.
test('issue 1972: while she talks, sentence after sentence, a recogniser that ends at once is still asked at most every 3 s, and once when she has finished',()=>{
  let clock=0;const spoken=[],h=harness({now:()=>clock,synthesis:{getVoices:()=>[{lang:'zh-TW',localService:true,name:'test'}],speak:u=>spoken.push(u),cancel(){}}});
  const starts=[],due=new Map();let known=0;
  const pass=ms=>{for(const end=clock+ms;clock<end;clock+=10){
    for(const [id,t] of [...h.timers]){if(!due.has(id))due.set(id,clock+t.ms);if(clock>=due.get(id)&&h.timers.has(id)){h.timers.delete(id);t.fn();}}
    for(;known<h.instances.length;known++){starts.push(clock);h.instances[known].endsAt=clock+30;}
    const r=h.instances.at(-1);if(r&&r.endsAt!=null&&clock>=r.endsAt){r.endsAt=null;r.onerror?.({error:'aborted'});r.onend?.();}
  }};
  h.session.enable();pass(15000);let from=starts.length;
  for(let i=0;i<10;i++){h.session.speak('肩膀放鬆，保持自然呼吸。',{kind:'guidance'});pass(300);const u=spoken.at(-1);u.onstart?.();pass(2500);u.onend?.();pass(1200);}
  const lesson=starts.slice(from);assert.ok(lesson.length<=10*2+2,`${lesson.length} starts in 40 s of a lesson (0.20.19: 319)`);
  const quick=lesson.slice(1).filter((t,i)=>t-lesson[i]<400).length;assert.ok(quick<=2,`${quick} waits under 0.4 s`);
  assert.ok([...h.timers.values()].length<=4,'no timers piled up');h.session.stop();
});
test('issue 2641: her own words are on her lips (「頭暈就先停一下」) and the person says 「頭暈」: it is the person\'s; her line itself, and 「停在這裡」 of hers, are her echo still', async () => {
 const { hurts } = await import('../src/coach/talk/voice-intents.js'), h = harness({ cries: hurts }); h.session.enable(); const r = h.instances[0];
 const line = text => { h.session.speak(text, { kind: 'guidance' }); h.utterances.at(-1).onstart(); };
 line('頭暈就先停一下，停在這裡。'); r.result('頭暈就先停一下'); r.result('停在這裡'); assert.deepEqual(h.texts, []); r.result('頭暈', .9, false); assert.deepEqual(h.texts, [], 'half-heard: not yet'); r.result('頭暈'); assert.deepEqual(h.texts, ['頭暈']); h.session.stop();
});

test('issue 2860: somebody is heard, no word comes and the recogniser never ends it (Google on a Pixel 7, beside a song): after 6 s it is over, and all goes on',()=>{
  const events=[],h=harness({onInputStart:()=>events.push('start'),onReplyEnd:()=>events.push('end'),onInputCancel:()=>events.push('cancel')});h.session.enable();const r=h.instances[0];
  r.onspeechstart();assert.deepEqual(events,['start']);h.run(NO_WORDS_MS);assert.equal(r.aborted,true);assert.match(h.replies.at(-1),/聽清楚/);h.run(SPEECH_SETTLE_MS);said(h.utterances.at(-1));assert.equal(events.at(-1),'end');h.run(AGAIN);assert.ok(h.instances.length>1,'it listens again');
  // Words came: nothing is cut off, however long the sentence is.
  const next=h.instances.at(-1),replies=h.replies.length;next.onspeechstart();next.result('我想',.9,false);h.run(NO_WORDS_MS);assert.equal(next.aborted,false);assert.equal(h.replies.length,replies);h.session.stop();
});
