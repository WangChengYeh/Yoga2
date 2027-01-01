import { english, heard as heardIn, sourceText, tr } from '../../devices/language/index.js?v=0.21.29';
import { frontOf } from '../../devices/display/front.js?v=0.21.29';
import { CALL_WAITS } from '../../devices/platform/sound-session.js?v=0.21.29';
import { coachIs } from '../model/coaches.js?v=0.21.29';
import { contextPreference, contextLabel, DEFAULT_CONTEXT_WINDOW } from '../../devices/ai/context-settings.js?v=0.21.29';
import { APP_VERSION } from '../../release.js?v=0.21.29';
import { HintSpeechRouter, hintSpeechPreferences } from './hint-speech.js?v=0.21.29';
import { LocalCoachAI, clearWebFailures } from './local-ai.js?v=0.21.29';
import { CourseNarrator, freeUntil } from '../lesson/guidance.js?v=0.21.29';
import { courseFrame, COURSES, LESSONS } from '../lesson/course.js?v=0.21.29';
import { holdLeft } from '../watch/pose-rules.js?v=0.21.29';
import { VoiceSession } from './voice-session.js?v=0.21.29';
import { createLines } from './lines.js?v=0.21.29';
import { respondToUtterance, classifyUtterance, requestOf, hurts, alarming, carefulSays, wellAgain, backAgain, RESTED, HURT_SAYS, UNWELL_SAYS, DANGER_SAYS, UNWELL_YES, UNWELL_NO, howTheyAre, asWritten } from './voice-intents.js?v=0.21.29';
import { medical, leavesMedicine, ours, remark, ASK_A_DOCTOR, ONLY_YOGA, NOTED } from './only-yoga.js?v=0.21.29';
import { classifyControl, runControl, isYes, reportPending, reportWaits, reportsFault, dropReport, phraseOfCommand, aiPickFor, LEVEL_DONE } from './voice-controls.js?v=0.21.29';
import { parseMovement, parseLevelPhrase, parseShowPhrase, describeTool, LEVEL_TOOLS } from './coach-tools.js?v=0.21.29';
import { createMouthMotion } from '../watch/mouth.js?v=0.21.29';
import { el, all } from '../../devices/display/dom.js?v=0.21.29';
import { copyText } from '../../devices/display/copy-text.js?v=0.21.29';
import { inApp } from '../../devices/platform/index.js?v=0.21.29';
/** Answered by the lesson's own words, with an AI too: going on after a stop, and whom it may hurt (「要注意什麼」, issue 2779; its 「動作要領」 are the AI's to tell). */
const ownWords = (intent, text) => intent === 'resume' || intent === 'caution' || (intent === 'tips' && /注意/.test(text));
// The model's own size, as the download it asks for says (#1571: it said 約 2 GB; the files are 0.5, 2.6, 3.2 and 3.5 GB).
export const downloadSize = bytes => (bytes > 0 ? `約 ${(bytes / 1e9).toFixed(1)} GB` : '檔案很大');

// The Mac app sets window.__yoga2AIControl; a browser can use ?voice=ai.
export function aiControlMode(source=globalThis){
  if(source.__yoga2AIControl===true)return true;
  try{return new URLSearchParams(source.location?.search||'').get('voice')==='ai';}catch{return false;}
}
// A command slower than this marks a slow device: fixed phrases then answer first (the reply limit itself is 30 s).
const SLOW_COMMAND_MS=8000;
// Said when the AI found no command and its answer did not come in time (it used to say just 「好。」).
// Sentences that never go to the AI, also when the AI controls the app (issues 376, 391).
// The voice AI test (2026-12-14) found the web AI doing the wrong thing with sentences these rules already know:
// 「速度正常就好」 and 「這速度我有點吃不消」 made her faster, 「教練先不要講話」 left the 瑜伽館. A sentence the rules
// read as a speed, a step through the lesson, a course, silence or help is now done by the rules, never the AI.
const FIXED_OPS = new Set(['view', 'speed', 'lesson', 'course', 'help', 'say']);
/** The whole sentence is one of the commands the app itself names (「你會什麼」 reads them out): the rules do it, with or without an AI. */
const isCommand=text=>classifyUtterance(text,{exact:true})!=='unknown'||Boolean(classifyControl(text,Date.now(),{exact:true}));
export function isFixedPhrase(text){
  if(['slow','normal','pause','resume','next'].includes(classifyUtterance(text)))return true;
  const c=classifyControl(text);
  return Boolean(c&&(FIXED_OPS.has(c.op)||(c.op==='click'&&c.id==='voice-stop')));
}
// 「下一個」, 「開始」 and 「繼續」 are short and often said: in the town and in a room there is no lesson to step through or go on with, and she said 「好，…」 and nothing moved.
const PRESS_SAYS='按畫面中間下方的麥克風，就可以說話。';
const GO_ON='好，我們繼續。',SHOW_SAYS='現在是表演時間，可以說「暫停」「繼續」或「跳過」。',PICK_SAYS='輪到你選。可以說畫面上的選項，或說「跳過」。',NO_LESSON='現在沒有在上課。可以說「去健身房」，或「回瑜伽館」。',ofLesson=text=>!reportPending()&&(['lesson','restart'].includes(classifyControl(text)?.op)||['next','resume','repeat','current','remaining','count','breath','how'].includes(classifyUtterance(text)));
const ofSpeed=text=>!reportPending()&&(classifyControl(text)?.op==='speed'||['slow','normal'].includes(classifyUtterance(text)));
/** Too much said for one command; an English sentence takes more letters. */
const tooLong=(text,most)=>String(text).length>(english()?most*2.5:most);
export const AI_TOO_SLOW='我想得太久，沒來得及回答，請再說一次。';
export function setupVoicePanel({ press=null /* devices/mic/tap.js: where the person presses to talk */, outside=()=>null /* () → the AI outside that talks with the person through her, or null: { listens, hears(words,waits), heard(words,by) } (flow/remote-talk.js) */, sung=()=>'' /* the words of the song that plays, just now */, onTalk=()=>{} /* (who, words): the person's as heard, hers as she begins them (issue 2297, flow/remote-diary.js) */, onVoiceUnseen=()=>{} /* a voice, and no mouth seen moving */, micLent=()=>false /* the person wants to be heard and a call has the microphone (devices/platform/sound-session.js) */, onListenOff=()=>{} /* said 「停止聆聽」: the person's wish is turned off where the buttons turn it (flow/default-media.js) */, onCamera=null /* 「打開相機」: the person's wish, on or off (flow/default-media.js) */, onMove=()=>{} /* told to move or to go on: the menu, which stops everything, closes (issue 861) */, aiMayLoad=()=>true /* is there room for the browser's model? (app.js asks the graphics card's ledger) */, aiWanted=()=>true /* is it yoga time? (flow/ai-for-yoga.js, issue 1189) */, hearing={started(){},ended(){}} /* rule 3 (devices/mic/rules.js): input stops output */, mic={Recognition:null,supported:false} /* the microphone device (app.js gives it); none given, she cannot hear */, speech={synthesis:null,Utterance:null,supported:false} /* her voice: the sound-out device's (app.js gives it); none given, she is silent */, soundWanted=()=>true, getState, dispatch, getPose, getHint=()=>null,getBudget=()=>({optionalLLM:true,cooldownScale:1}),publishHint=()=>false, getContext=()=>null, scheduler=null, onGPUCompletion=()=>{}, responseDeadlineMs=30000, conversationResumeMs=12000, conversationStuckMs=90000, mouthOpen=()=>true, mouthSeen=()=>true, mouthUnseen=()=>false, onMemoryEvent=()=>{}, failureLog=null, createAI=options=>new LocalCoachAI(options), onMediaState=()=>{},onRuntime=()=>{}, play=null }) {
  const $=(id)=>el(document, id);
  const preference=contextPreference();for(const option of $('ai-context-window').options||[])if(Number(option.value)===DEFAULT_CONTEXT_WINDOW)option.textContent+=' · 預設';$('ai-context-window').value=String(preference.value);
  $('ai-context-status').textContent=`已選擇 ${contextLabel(preference.value)}，等待載入。`;
  const Recognition=mic.Recognition; // the microphone device's recogniser (app.js gives it)
  const aiControl=aiControlMode();let slowAI=false;
  let aiSuggestion=null,speaking=false, mouth, speechStart=0,answering=false,narrator,conversation=null,managedPlayback=false,hintSpeech,voicePhase='off',audioBlocked=false;
  const guidanceToggle=$('guidance-toggle'),guidanceStatus=$('guidance-status');
  const aiStatus=$('local-ai-status');
  let welcomeAttempted=false,welcomeDelivered=false,welcomeCompleted=false,welcomeEngaged=false,welcomePreparing=false,welcomeSerial=0,welcomeTextReady='';
  const welcomeText=()=>`嗨，${coachIs()}。今天想先聊聊，還是一起伸展？不用急，我會陪你慢慢來。`;
  const ai=createAI({mayLoad:aiMayLoad,scheduler,onGPUCompletion,responseDeadlineMs,onMemoryEvent,failureLog,onState:({phase,message})=>{
    onRuntime('ai',{selected:preference.value,loading:ai.diagnostics?.context?.loading,active:ai.diagnostics?.context?.active,phase,code:phase==='error'?ai.diagnostics?.failure?.code:'none',source:ai.diagnostics?.stage||phase});
    const context=ai.diagnostics?.context,mode=contextLabel(preference.value);
    $('ai-context-status').textContent=context?.active?`已啟用 ${contextLabel(context.active)}`:`已選擇 ${mode} · ${phase==='error'?'載入失敗':phase==='off'?'尚未啟用':'準備中'}`;
    aiStatus.textContent=message;$('local-ai-retry').hidden=!['off','error'].includes(phase);
    const needsOK=phase==='error'&&ai.diagnostics?.failure?.code==='MODEL_NEEDS_OK';
    $('local-ai-file-pick').hidden=(Boolean(ai.native)&&typeof ai.native.pickFile!=='function')||!['off','error'].includes(phase); // #1661: an app picks with its own picker
    $('local-ai-retry').textContent=needsOK?`允許下載 AI 模型（${downloadSize(ai.diagnostics?.downloadBytes)}）`:'重試 AI 教練';$('local-ai-retry').dataset.allow=needsOK?'1':'';
    $('local-ai-details').hidden=phase!=='error';
    // Where the AI cannot run at all (an iPhone's web page, issue 775): only the reason, no button that does nothing.
    const never=phase==='error'&&ai.diagnostics?.failure?.code==='IOS_USE_APP';
    if(never)$('local-ai-retry').hidden=$('local-ai-file-pick').hidden=$('local-ai-details').hidden=true;
    $('local-ai-options')?.classList?.toggle('ai-never',never);
    $('local-ai-redownload').hidden=phase!=='error'||!['model','repair'].includes(ai.diagnostics?.failure?.stage);
    if(phase==='error')$('local-ai-diagnostic').textContent=JSON.stringify(ai.diagnostics,null,2);
    if(phase==='ready')queueMicrotask(()=>welcome());
    onMediaState();
  }});
  // The person's own press tries again what failed here before: not tried by itself any more (issue 251), a file they chose was kept
  // (0.5 GB) and then refused as 「之前…載入失敗」, and 「重新下載模型」 did nothing but say so.
  const tryAgain=()=>{clearWebFailures();ai.native?.forget?.();};
  // 「從本機檔案載入模型」: a model file already on this device, used instead of the download.
  // #1661: in an app the file is picked by the app (native.js pickFile), never read into the page.
  $('local-ai-file-pick').addEventListener('click',event=>{if(!ai.native)return;event.preventDefault();tryAgain();cancelWelcome();hintSpeech?.invalidate();enableAI({contextWindow:preference.value,pickFile:true});});
  $('local-ai-file').addEventListener('change',()=>{const file=$('local-ai-file').files?.[0];$('local-ai-file').value='';if(!file)return;tryAgain();cancelWelcome();hintSpeech?.invalidate();enableAI({contextWindow:preference.value,modelFile:file});});
  $('local-ai-redownload').addEventListener('click',()=>{tryAgain();hintSpeech?.invalidate();session.cancelSpeech();enableAI({reset:true,contextWindow:preference.value});});
  $('local-ai-copy').addEventListener('click',async()=>{
    const text=JSON.stringify(ai.diagnostics,null,2);$('local-ai-diagnostic').textContent=text;
    if(await copyText(text))$('local-ai-copy-status').textContent='診斷已複製，可貼回對話。';
    else{$('local-ai-details').open=true;$('local-ai-copy-status').textContent='瀏覽器不允許自動複製，請長按下方診斷文字複製。';}
  });
  function conversationDispatch(action){managedPlayback=true;try{dispatch(action);}finally{managedPlayback=false;}}
  // A lesson the conversation paused never stays paused for ever (the full test, 2026-12-14: the 沙灘排球 lesson
  // was paused by a conversation three times and the third never came back; the answer that fails to play, or a
  // sound that turns out to be nothing, cancels the conversation, and cancelling forgot the paused lesson).
  // Cancelled: the lesson goes on after conversationResumeMs, unless the person talks again or works the course
  // themselves (a failed answer can still be replayed with a tap meanwhile, issue 219). A conversation that has
  // not ended after conversationStuckMs ends.
  // owed: a conversation paused the lesson and it has not been given back yet. A second conversation that starts
  // before then (another sound) takes the debt over: it found the lesson paused and used to think it had not been
  // playing, so the lesson never came back (the full test's third run, 2026-12-14).
  let resumeTimer=null,stuckTimer=null,owed=false,lineSaid=''; // lineSaid: the last of her own lines
  // What she says on her own, one line after the other (lines.js).
  let answers=0; // how many answers she has given: the same words twice are two
  const lines=createLines({comes:()=>play?.lineComes?.(),speak:text=>{lineSaid=text;$('voice-reply').textContent=text;session.speak(text,{kind:'reply'});},busy:()=>session.speaking?'speaking':Boolean(session.utterance||session.speechKind||session.retrying),current:()=>session.sentence,cut:()=>session.cutSentence,stop:()=>session.cancelSpeech('reply'),hidden:()=>document.hidden});
  const clearResume=()=>{clearTimeout(resumeTimer);resumeTimer=null;};
  function resumeLesson(by){owed=false;clearTimeout(stuckTimer);stuckTimer=null;if(!conversation&&!document.hidden&&getState().ready&&!getState().playing)conversationDispatch({type:'play',by});}
  function beginConversation(){
    welcomeEngaged=true;cancelWelcome();clearResume();
    hintSpeech?.invalidate();if(conversation)return;
    if(getState().playing)owed=true;
    conversation={resume:owed,pose:getPose(),at:performance.now()};narrator?.suspend();$('voice-status').textContent='教練已暫停，正在聽你說話。';
    if(getState().playing)conversationDispatch({type:'pause',by:'voice-conversation'});
    hearing.started(); // rule 3: everything else that sounds or moves stands still until she has answered
    // Counted from the lesson's first pause, not from each conversation: one sound after another used to start
    // the count again, and the lesson never came back (the full test's fourth run).
    if(owed&&!stuckTimer)stuckTimer=setTimeout(()=>{stuckTimer=null;if(!owed)return;onRuntime('voice-conversation',{phase:'stuck'});conversation=null;hearing.ended();session.cancelInput();resumeLesson('voice-stuck');},conversationStuckMs);
  }
  /** The lesson as the app's own AI is told of it: standing still only while she listens and answers, it is going on, not 「暫停中」 (issue 2657). */
  const lessonNow=()=>conversation?.resume?{...getState(),playing:true}:getState();
  let goesOnInFront=null; // what waits for the page to be in front again
  let next=[]; // the microphone on: what was said while she thought of the last answer comes after it, as one
  function finishConversation(){
    if(next.length){const words=next.splice(0).join(english()?'. ':'。');setTimeout(()=>session.acceptText(words),0);return void(conversation=null);} // not over: it goes straight on
    const resume=conversation?.resume;conversation=null;hearing.ended();clearTimeout(stuckTimer);stuckTimer=null;clearResume();owed=false;
    if(!resume||!getState().ready||getState().playing)return;
    if(!document.hidden)return conversationDispatch({type:'play',by:'voice-ended'});
    // She finished while the page was behind another (issue 2852: 「start」, 「Okay, from the first pose again.」, and it never began): it goes on as the person is back, unless something was done meanwhile.
    const was=acted;goesOnInFront=()=>{goesOnInFront=null;if(acted===was&&!conversation&&getState().ready&&!getState().playing)conversationDispatch({type:'play',by:'voice-ended'});};
  }
  function cancelConversation(){
    next=[];
    const resume=conversation?.resume;conversation=null;hearing.ended();clearResume();owed=Boolean(resume);if(!owed){clearTimeout(stuckTimer);stuckTimer=null;}
    if(resume)resumeTimer=setTimeout(()=>{resumeTimer=null;resumeLesson('voice-cancelled');},conversationResumeMs);
  }
  // In English what somebody says is put in the app's own words, by where she is (devices/language); `person` is what they really said: shown, and told to the AI.
  let person=null;const seen=text=>(english()&&person!=null?person:text);
  const hear=words=>asWritten(heardIn(words,{names:[...(play?.levels?.()||[]).map(l=>l.name).filter(Boolean),...COURSES.map(c=>c.name),...LESSONS.map(l=>l.name)],choices:play?.offered?.()||[],wish:Boolean(play?.wish?.()),pending:reportPending()}));
  let unwellUntil=0 /* she has asked 「你不舒服嗎？」: what is said till then is the answer */;let statusSaid='',on=false;const showStatus=()=>{const lent=!on&&micLent(),words=lent?CALL_WAITS:!on&&press?.place&&press.state==='off'&&voicePhase==='off'?PRESS_SAYS:statusSaid;if(words&&$('voice-status').textContent!==words)$('voice-status').textContent=words;$('voice-toggle').textContent=on||lent?'關閉聆聽':'開啟聆聽';$('voice-toggle').setAttribute('aria-pressed',on||lent) /* a press turns the wish over: 「開啟聆聽」 in a call turned it off for good */;};
  let deafTo=''; /* why the app's language is not heard here (issue 2871): it is not tried again on this page */
  let micDenied=false; // set by onState below, which may run while the session is made
  const session=new VoiceSession({
    onFailure:(module,code,data)=>failureLog?.record(module,code,data),
    // While the AI answers, only a fixed command (暫停, 慢一點, 下一個動作…) cuts in; other talk waits.
    mouthOpen,mouthSeen,mouthUnseen,pressed:()=>Boolean(press?.listening),oneByOne:()=>Boolean(press?.place),offered:()=>play?.offered?.()||[],
    stops:heard=>classifyUtterance(asked(heard))==='pause'||alarming(hear(heard)) /* 「有人倒了」 too, while the AI thinks (issue 2641) */,cries:heard=>hurts(hear(heard)),
    soundsPause:()=>!outside()?.listens /* an AI outside is talked with, in a show and a song too: only words stop everything, no sound alone */,sung,
    holdWhileThinking:heard=>{const text=asked(heard),held=!goes(text)&&!classifyControl(text)&&!alarming(text)&&['unknown','hello'].includes(classifyUtterance(text));if(held){if(press?.listening)next.push(String(heard));else outside()?.heard(seen(text),'held');}return held;}, // 「回地圖」「去健身房」 too: whoever leaves does not wait for an answer
    Recognition,refreshRecognitionAfterSpeech:true,Utterance:speech.Utterance,synthesis:speech.synthesis,soundSettles:()=>speech.settles||0,
    // Android speaks through the app's own TextToSpeech (tts-shim.js), which needs no tap on the page:
    // waiting for one left the coach silent after the app was opened again.
    ...(window.__yoga2Tts?{getActivation:()=>({isActive:true,hasBeenActive:true})}:{}),
    audioEnabled:kind=>soundWanted()&&(['guidance','correction'].includes(kind)?guidanceToggle.checked:$('voice-output').checked),
    onAudioState:({blocked,message,needsGesture=false,code})=>{
      onRuntime('speech',{phase:needsGesture?'awaiting-gesture':blocked?'error':'started',code:code||'none'});
      audioBlocked=blocked;$('voice-audio-status').hidden=!blocked;$('voice-audio-status').textContent=message;
      $('audio-details').hidden=!blocked||needsGesture;if(blocked&&!needsGesture)$('audio-diagnostic').textContent=JSON.stringify(audioDiagnostic(),null,2);onMediaState();
    },
    onMicrophoneEvent:event=>{if(event.type==='result')press?.words();if(event.type==='mouth-still')onVoiceUnseen();if(['error','audio-start','audio-end','speech-start','reconnect'].includes(event.type))onRuntime('microphone',{phase:event.type,code:event.code||'none',source:event.outputKind||'none'});},
    onSpeechEnd:kind=>{if(kind==='correction')hintSpeech?.speechEnded();if(kind==='welcome'){welcomeCompleted=true;welcomeTextReady='';onMediaState();}},
    onInterrupt:()=>{ai.cancelReply?.();},
    onInputStart:beginConversation,
    onReplyEnd:finishConversation,
    onInputCancel:cancelConversation,
    onText:(words)=>{press?.said();const heard=hear(words);person=String(words);hintSpeech?.allowAgain?.();if(reportPending()&&!reportWaits(heard))dropReport();const text=asked(heard);
      $('voice-transcript').textContent=seen(text);$('voice-transcript').dataset.source='';onTalk('person',seen(text));
      answering=true;let by=null;handed=false;nobody=false;
      try{
        const how=performance.now()<unwellUntil?howTheyAre(text):null;if(how||classifyUtterance(text)!=='unknown')unwellUntil=0; // the answer to 「你不舒服嗎？」
        if(how==='yes')return UNWELL_YES;if(how==='no'){const shows=play?.showing?.()==='show'?go.level({name:'show_resume',arguments:{}}):null;if(shows!=null)return UNWELL_NO+shows;const waits=!getState().playing&&!hereSays()&&!play?.showing?.()&&getState().time>0;return waits?UNWELL_NO+runRules('繼續').reply:UNWELL_NO;}
        if(!reportPending()&&!play?.wish?.()/* 「蓋一間醫院」 */&&!hurts(text)&&(leavesMedicine(words)||medical(words)&&!acts(text)&&!partly(words)))return ASK_A_DOCTOR; /* the app's own */ // fixed, never the small model's words (issue 2872)
        // 娛樂模式 first: entering or leaving it, and moving the coach (fixed phrases, then the AI's tools).
        const reply=playText(text)??handleText(text);by=nobody?'nobody':typeof reply?.then==='function'?'ai':'app';return reply;
      }finally{answering=false;if(!handed)outside()?.heard(seen(text),by??'app');}
    },
    // #1662: only the coach's answers go to voice-reply (the hint line's 「教練：…」, 回報這句); the course's own lines (guidance,
    // correction) one after another covered the pose hints there, and 回報這句 could report a scripted line. They show in the guidance status.
    onReply:(text,kind)=>{if(text===UNWELL_SAYS)unwellUntil=performance.now()+30000;if(kind==='guidance'||kind==='correction'){guidanceStatus.textContent=`${guidanceSource==='AI'?'AI 教練 · ':''}${text}`;return;}$('voice-reply').textContent=text;answers++;},
    onSpeechError:kind=>{if(kind==='correction')hintSpeech?.speechEnded(true);if(kind==='guidance'){guidanceStatus.textContent='這句沒有聲音，文字先留著；會自己再試一次，點畫面任何地方也會重播。';} /* the cue was asked for: the speaker tries it once more, and the next one comes in its time */},
    onState:({phase,message,active,inputCode})=>{
      // Refused microphone (issue 219: the wish turns off); a new start clears it.
      if(inputCode==='not-allowed'||inputCode==='service-not-allowed')micDenied=true;else if(phase==='starting'||phase==='listening')micDenied=false;
      if(inputCode==='language-not-supported'&&!deafTo){deafTo=message;queueMicrotask(()=>{$('voice-reply').textContent=message;answers++;lines.say(message,{keep:30000});});} // once: before, the button led to the phone's settings, where nothing was wrong
      if(phase!==voicePhase||inputCode)onRuntime('voice',{phase,code:inputCode||'none'});voicePhase=phase;
      if(inputCode){$('voice-input-error').hidden=false;$('voice-input-error').textContent=`語音輸入暫停 [${inputCode}]`; /* why stands in the line under it: it was there twice (issue 2852) */}else if(phase==='listening')$('voice-input-error').hidden=true;
      statusSaid=message;on=Boolean(active);showStatus();
      $('voice-card').dataset.phase=phase;onMediaState();
    },
    onSpeaking:(value)=>{play?.speech?.(value);if(value&&session.speechKind==='correction')hintSpeech?.speechStarted();if(value&&session.speechKind==='welcome')welcomeDelivered=true;speaking=value;speechStart=performance.now()/1000;if(value)onTalk('coach',session.utterance?.text);if(!value)mouth?.setAmount(0,false);},
  });
  let handed=false,nobody=false; // what was said went to the AI outside; or nobody here could answer it
  // A command the AI finds comes seconds after it was asked for. It is done only when nothing happened meanwhile: no newer sentence, no
  // press on the lesson, the same place. Otherwise the person has moved on, and it is let go without a word.
  let acted=0;const place=()=>play?[play.active?.(),play.inLevel?.(),play.showing?.()].join():'';
  function question(){
    const turn=session.turn,epoch=session.epoch,was=acted,at=place(),same=()=>session.turn===turn&&session.epoch===epoch;
    return {waits:()=>same()&&session.thinking,stands:()=>same()&&acted===was&&place()===at,drop(){if(same()&&session.thinking){session.cancelSpeech('reply',{preserveInput:true});session.finishInput('acted');}return null;}};
  }
  speech.spokenBy?.(()=>{if(session.utterance)session.cancelSpeech();}); // 「聲音：關」 in the middle of a sentence (issue 835)
  function suggest(text,phrase){aiSuggestion={phrase,until:performance.now()+15000};$('voice-transcript').textContent=`${seen(text)} → ${phrase}？`;return `你是要「${phrase}」嗎？說「對」就照做。`;}
  /** Something she is told to do, whatever reason is given with it: 「可以停一下嗎？我要吃藥」 (issue 2886). */
  function acts(text){return goes(text)||isCommand(text)||isFixedPhrase(text)||alarming(text)||Boolean(classifyControl(text))||['pause','resume','slow','normal','repeat'].includes(classifyUtterance(text))||Boolean(play?.showing?.()&&parseShowPhrase(text));}
  /** One part of what was said is to stop, or slower: the rest is only why. Not 「可以繼續嗎」 after what they have: that is a doctor's. */
  const partly=words=>{const parts=String(words).split(/[，。！？,.!?；;]/).filter(x=>x.trim());return parts.length>1&&parts.some(x=>['pause','slow'].includes(classifyUtterance(asked(x))));};
  /** The one door to the AI's own words: only for what is hers to talk of (only-yoga.js). Rules, since the small model does not keep to it. */
  const fits=text=>classifyUtterance(text)!=='unknown'||ours(seen(text),[...(play?.levels?.()||[]).map(l=>l.name),...COURSES.map(c=>c.name),...LESSONS.map(l=>l.name)].flatMap(n=>english()?[n,tr(n)]:[n]));
  const askHer=text=>fits(text)?ai.ask(seen(text),lessonNow(),currentContext(),currentContext):Promise.resolve(beside(text));
  /** What is not hers: how the person or the room is (「房間好冷」) gets a word, anything else none. */
  const beside=text=>remark(seen(text))&&!backAgain(text)?NOTED:ONLY_YOGA;
  function handleText(text){
        // A yes to the AI's "你是要「…」嗎？" within 15 s runs that command.
        const suggested=aiSuggestion&&performance.now()<aiSuggestion.until?aiSuggestion.phrase:null;aiSuggestion=null;
        if(suggested&&isYes(text)){const confirmed=runPhrase(suggested);if(confirmed.done){$('voice-transcript').textContent=`${seen(text)} → ${suggested}`;onRuntime('voice-ai-command',{phase:'confirmed',code:suggested});return confirmed.reply;}}
        // The Full Class waits between two courses (「等一下」), where the one before is over: 「好」 and 「沒事了」 are 「繼續」 there too.
        if(!reportPending()&&backAgain(text)&&play?.tourWait?.(false)){ruleShown(text,{said:'繼續'});return GO_ON;}
        // An AI outside that waits for the person's words is in the place of the app's own AI (flow/remote-talk.js): the fixed words first, as ever, the rest is its to answer.
        if(outside()?.listens){
          const ruled=runRules(text);if(ruled.done){ruleShown(text,ruled);return ruled.reply;}
          handed=true;const mine=question();
          return outside().hears(seen(text),mine.waits).then(words=>{
            if(words)return words;if(!mine.waits())return null;
            mine.drop();if(owed&&!conversation){clearResume();resumeLesson('voice-ended');}return null; // no answer came: it all goes on, the lesson too, at once
          });
        }
        // AI control (the Mac app, or ?voice=ai): every sentence goes to the AI, no fixed rules.
        // If the AI cannot run here (no WebGPU), the fixed phrases below keep voice working.
        if(aiControl&&ai.phase!=='error'){
          if(!ai.ready||typeof ai.command!=='function'){
            // Until the AI is ready (or while it recovers), the fixed phrases still work.
            const ruled=runRules(text);if(ruled.done){ruleShown(text,ruled);return ruled.reply;}
            startAI();nobody=!ruled.intent||ruled.intent==='unknown';return ruled.intent&&ruled.intent!=='unknown'?ruled.reply:hereSays()||(aiWanted()?'AI 還在準備，好了就可以用說的操作。':'我在這裡。可以說「開始」「暫停」，或「去健身房」到別的地方，也可以問我動作要領；完整對話暫時還沒準備好。' /* an AI outside is chosen: this one is not coming */); // the rules' own answer (「怎麼呼吸」); in the town, a show or a room no AI is coming (flow/ai-for-yoga.js): what can be said there
          }
          // A device where the AI answers slower than the reply limit (Pixel 4: 25–38 s) hears the fixed phrases
          // first, at once; the AI then takes only the sentences they do not know.
          if(slowAI){const ruled=runRules(text);if(ruled.done){ruleShown(text,ruled);return ruled.reply;}}
          // 回報問題 and the line after it are never the AI's (Android app test, issue 380: the AI answered
          // 「回報問題」 with the lesson's tips and never asked what happened).
          if(reportPending()||/^(?:report|report-ask|report-send|report-cancel)$/.test(classifyControl(text)?.op||'')){const ruled=runRules(text);if(ruled.done)return ruled.reply;}
          // Slow down, pause, go on, and a view are fixed phrases in the app too (Android app test, issue 391: on the
          // map the AI took 「我累了想休息一下」 for 進入瑜伽館 and 「太快了我跟不上」 for 停下來).
          // So is every command said whole: the AI's list has no 「關閉聆聽」, 「關閉受力點」 or 「還剩多久」, and 「重來」 was a question to it.
          if(isFixedPhrase(text)||isCommand(text)||alarming(text)||ownWords(respondToUtterance(text,{state:getState()}).intent,text)/* 「不痛了」「好」 to a lesson that stands still; 「高血壓可以做嗎」「要注意什麼」: the lesson's own words, not the model's */){const ruled=runRules(text);if(ruled.done){ruleShown(text,ruled);return ruled.reply;}}
          const asked=performance.now(),mine=question();
          return ai.command(seen(text)).then(phrase=>{
            if(!mine.stands())return mine.drop();
            if(performance.now()-asked>SLOW_COMMAND_MS&&!slowAI){slowAI=true;onRuntime('voice-ai-command',{phase:'slow-device',code:String(Math.round(performance.now()-asked))});}
            const how=phrase?aiPickFor(seen(text),phrase):'answer';if(phrase&&how!=='run')onRuntime('voice-ai-command',{phase:how==='ask'?'suggested':'not-run',code:phrase});
            if(how==='ask')return suggest(text,phrase);
            const run=how==='run'?runPhrase(phrase):null;
            if(run?.done){$('voice-transcript').textContent=`${seen(text)} → ${phrase}`;$('voice-transcript').dataset.source='ai';onRuntime('voice-ai-command',{phase:'run',code:phrase});return run.reply;}
            return askHer(text).then(reply=>reply||run?.reply||AI_TOO_SLOW);
          });
        }
        const ruled=runRules(text);
        if(ruled.done){ruleShown(text,ruled);return ruled.reply;} // the web page too shows 「→ 慢一點」 (issue 376)
        if(!ai.ready||typeof ai.ask!=='function'){
          if(ruled.intent==='unknown'){nobody=true;return !fits(text)?beside(text):hereSays()||(['off','error'].includes(ai.phase)?'我在這裡。可以說「開始」「暫停」，或「去健身房」到別的地方，也可以問我動作要領；完整對話暫時還沒準備好。':'我還在準備，先慢慢來。你可以先問「現在做什麼」或「動作要領」，準備好時再說「開始」。');}
          return ruled.reply;
        }
        const ask=()=>askHer(text).then(reply=>reply||ruled.reply);
        if(ruled.intent!=='unknown'||typeof ai.command!=='function'||tooLong(text,40)||isYes(text))return ask();
        // The AI may map free speech to one app command. The phone-sized model is
        // often wrong, so it asks first; a yes runs the command through the same rules.
        const mine=question();
        return ai.command(seen(text)).then(phrase=>{
          if(!mine.stands())return mine.drop();
          if(!phrase||aiPickFor(seen(text),phrase)==='answer')return ask(); // a question, not a wish (issue 2469), as in the apps
          onRuntime('voice-ai-command',{phase:'suggested',code:phrase});return suggest(text,phrase);
        });
  }
  // 娛樂模式 (coach-tools.js): only there can the coach be moved; the course AI is unchanged.
  // What she is told to do in the town, all of it through here (issue 861: 「好，走去第 2 關」 and she stood still behind the open menu).
  const told=what=>(...args)=>{onMove();return play[what](...args);},go={setMode:told('setMode'),level:told('level'),run:told('run')};
  // What can be said where she is now, for words nobody understood and for 「你會什麼」; null where there is a lesson: the hall, a level's lesson.
  const showSays=()=>play.offered?.()?.length?PICK_SAYS:SHOW_SAYS;
  const hereSays=()=>{
    if(!play?.active?.())return null;const on=play.showing?.();
    return on==='show'?showSays():on==='result'?LEVEL_DONE:on?'我在這裡。可以說畫面上的選項，或說「回地圖」。':play.inLevel?.()?null:'我在這裡。可以說「去健身房」到別的地方，叫我「轉身」「跳舞」，或說「回瑜伽館」。';
  };
  // 「可以暫停一下嗎」「能不能回地圖」「我要回瑜伽館」: where what is left without the polite words is, whole, something she can be told, it is that, in every place.
  const TO_TOWN=/^(?:離開|离开|出去|走出)(?:瑜伽館|瑜伽馆)$/,TO_HALL=/^(?:進入|进入|回|回去|回到|進|进|去|到)(?:瑜伽館|瑜伽馆)$/;
  function asked(words){const text=hear(words);
    if(reportWaits(text))return text;const plain=requestOf(text);if(!plain||plain===String(text)||hurts(plain))return text;
    return isCommand(plain)||RESTED.test(plain)||goes(plain)&&classifyUtterance(text)!=='pause'/* 「我要離開一下」 */||play&&(play.showing?.()==='show'?parseShowPhrase(plain):play.active?.()&&!play.inLevel?.()&&parseMovement(plain))?plain:text;
  }
  /** Words that take her somewhere: out to the town, back to the hall, to a level. */
  function goes(text){const said=String(text).replace(/[\s，。！？]/g,'');return Boolean(play&&(TO_TOWN.test(said)||TO_HALL.test(said)||parseLevelPhrase(said,play.levels?.()||[])));}
  function playText(text){
    if(!play||!reportPending()&&reportsFault(text)/* 「回報問題，太快了」: a report in every place, no pause and no speed */)return null;
    const said=String(text).replace(/[\s，。！？]/g,''),shown=(what,source)=>{$('voice-transcript').textContent=`${seen(text)} → ${what}`;$('voice-transcript').dataset.source=source;};
    if(/^(?:打開|开启|開啟|打开|進入|进入|開|开)?(?:娛樂模式|娱乐模式)$|^(?:帶我|带我|我們|我们|我|要|想)*(?:離開|离开|出去|走出)(?:瑜伽館|瑜伽馆)(?:吧|了|啦)?$/.test(said)){shown('離開瑜伽館','rule');return go.setMode(true);}
    if(/^(?:關閉|关闭|關掉|关掉|離開|离开|退出)(?:娛樂模式|娱乐模式)$|^回到練習$|^回到练习$|^(?:進入|进入|回|回去|回到|進|进|去|到|走去|帶我去|带我去|帶我回|带我回)(?:瑜伽館|瑜伽馆)$/.test(said)){shown('進入瑜伽館','rule');return go.setMode(false);}
    // The levels: 「第二關」「下一關」「回地圖」…; null when it does not apply here (then the other rules).
    // 「離開」 alone in the 瑜伽館: out of its door, the same as 「離開瑜伽館」 (in a level it is 回地圖, below).
    if(!play.active()&&!play.inLevel?.()&&/^(?:離開|离开|出去|走出去|出門|出门|我要離開|我要出去)(?:吧|了|啦)?$/.test(said)){shown('離開瑜伽館','rule');return go.setMode(true);}
    const level=parseLevelPhrase(said,play.levels?.()||[]);
    if(level&&play.level){const done=go.level(level);if(done!=null){shown(describeTool(level),'rule');onRuntime('voice-play',{phase:'rule',code:level.name});return done;}}
    // The page after a level's lesson: there is no lesson to go on with there. From the start is the level once more; its other words are told what can be said.
    if(play.showing?.()==='result'&&(classifyUtterance(text)==='resume'||backAgain(text))&&play.tourWait?.(false)){shown('繼續','rule');return GO_ON;} // the Tour waited here
    if(play.showing?.()==='result'&&ofLesson(text)){
      const again={name:'again_level',arguments:{}},afresh=classifyControl(text)?.op==='restart'||classifyUtterance(text)==='repeat',done=afresh&&play.level?go.level(again):null;
      if(done!=null){shown(describeTool(again),'rule');onRuntime('voice-play',{phase:'rule',code:again.name});return done;}
      return LEVEL_DONE;
    }
    if(play.level&&!play.showing?.()&&play.inLevel?.()&&parseShowPhrase(text)?.name==='show_skip'){const late=go.level({name:'show_skip',arguments:{}});if(late!=null)return late;} // the show's, just over (show-said.js)
    if(!play.active())return null;
    // In a level's show or lesson, nothing heard moves her: the AI took a sound in the room for 「走路」 and walked
    // her out of 第 2 關's lesson (Android app full test, 2026-12-14). The level phrases above still work
    // (回地圖, 下一關); everything else is the lesson's (暫停, 慢一點…).
    if(play.inLevel?.()){
      // While the show plays, its own buttons can be said; the lesson's words would work the lesson behind it.
      const on=play.showing?.();if(!on)return null;
      const picked={name:'show_choose',arguments:{said:text,known:!['unknown','remaining','count','how'].includes(classifyUtterance(text,{exact:true}))/* a room may answer these */||Boolean(classifyControl(text,Date.now(),{exact:true}))}},chosen=play.level?go.level(picked):null;
      if(chosen!=null){shown(describeTool(picked),'rule');onRuntime('voice-play',{phase:'rule',code:picked.name});return chosen;}
      // Every way of saying stop stops the show, as it stops a lesson; pain or dizziness (「我頭暈」「膝蓋好痛」) too, and then she says what to do.
      const stop=on==='show'&&!reportsFault(text)&&classifyUtterance(text)==='pause',ill=stop&&carefulSays(text);
      const asked=parseShowPhrase(text)||(stop?{name:'show_pause',arguments:{}}:on==='show'&&!reportPending()&&wellAgain(text)?{name:'show_resume',arguments:{}}:on==='show'&&!reportPending()&&(backAgain(text)||classifyUtterance(text)==='resume')?{name:'show_back',arguments:{}}:null),done=asked&&play.level?go.level(asked):null;
      if(done!=null){shown(describeTool(asked),'rule');onRuntime('voice-play',{phase:'rule',code:asked.name});return ill||done;}
      if(ill)return ill;
      return on==='show'&&(isFixedPhrase(text)||ofLesson(text))&&!/看/.test(said)&&classifyControl(text)?.id!=='voice-stop'&&classifyControl(text)?.op!=='say'?showSays():RESTED.test(said)?hereSays():ofLesson(text)||on!=='show'&&ofSpeed(text)?NO_LESSON:null;
    }
    const steps=parseMovement(text);
    if(steps){shown(steps.map(describeTool).join('；'),'rule');onRuntime('voice-play',{phase:'rule',code:steps.map(s=>s.name).join('+')});return go.run(steps,text);}
    const chats=!outside()?.listens&&ai.ready&&typeof ai.tools==='function'&&ai.phase!=='error'&&!tooLong(text,60),talk=RESTED.test(said); // 「好了」 with no lesson waiting is talk
    if(talk&&!chats)return hereSays();
    if(!talk&&(ofLesson(text)||ofSpeed(text)))return NO_LESSON; // a speed too: nothing changed there, and the next lesson ran at 1.5 times
    // Slow down / pause / go on / a view are fixed phrases on the map too (Android web test, issue 406: with the AI
    // on, the map sent them to the AI's movement tools, slow, and 「太快了我跟不上」 once became 「向南走 1 公尺」).
    // So is what is on the screen (「回報問題」 and the line after it, 「打開相機」, 「截圖」): the one on the Mac has no such command, and said it could not.
    if(!talk&&(isFixedPhrase(text)||reportPending()||classifyUtterance(text)==='unknown'&&classifyControl(text)))return null;
    if(chats)return townChat(text,shown);
    return null;
  }
  function townChat(text,shown){
      const mine=question();return ai.tools(seen(text)).then(found=>{
        if(!mine.stands())return mine.drop();
        // Not a movement: in 娛樂模式 the coach only chats (a course command here would surprise).
        if(!found?.length)return askHer(text).then(reply=>reply||'我在這裡。可以叫我走路、轉身、跳舞，或說「回瑜伽館」。');
        if(found.some(s=>s.name==='back_to_practice')){shown('進入瑜伽館','ai');return go.setMode(false);}
        const lv=found.find(s=>LEVEL_TOOLS.includes(s.name));
        if(lv&&play.level){const done=go.level(lv);if(done!=null){shown(describeTool(lv),'ai');return done;}}
        shown(found.map(describeTool).join('；'),'ai');onRuntime('voice-play',{phase:'ai',code:found.map(s=>s.name).join('+')});
        return go.run(found,text);
      });
  }
  // A phrase the AI picked: 娛樂模式 first (entering it), then the fixed phrases.
  // A fixed phrase that ran shows what it did, the same as an AI command (Android web test, 2026-12-13: on a
  // slow AI the rules take 「太快了我跟不上」 and the screen showed no 「→ 慢一點」).
  const RULE_SAID={slow:'慢一點',normal:'一倍速',pause:'暫停',resume:'繼續',repeat:'重來'};
  function ruleShown(text,ruled){const what=ruled.said||RULE_SAID[ruled.intent];if(what){$('voice-transcript').textContent=`${seen(text)} → ${what}`;$('voice-transcript').dataset.source='rule';}}
  function runPhrase(phrase){const played=playText(phrase);return played!=null?{done:true,reply:played}:runRules(phrase);}
  // Fixed phrases and on-screen controls. done=false: the AI coach should answer.
  function runRules(text){
    const response=!reportPending()&&reportsFault(text)?{intent:'unknown',reply:'',action:null}:respondToUtterance(text,{state:getState(),pose:conversation?.pose||getPose(),now:conversation?.pose?conversation.at:performance.now()}); // how she looked when the person began to ask, and how old that was then
    if(response.intent==='pause'&&conversation)conversation.resume=false;
    const waits=response.intent==='pause'&&play?.tourWait?.(true); // between two courses of the Tour or Yoga: she waits there
    // Where no lesson is on, 「開始」 and 「繼續」 have nothing to begin: a greeting and a rest end with what can be said there.
    const over=courseFrame(getState().time).complete&&'想再練一次，就說「再一次」。',door=play?.active?.()&&play.inLevel?.()&&!play.showing?.()&&!getState().playing&&'我們正要進門，進去以後再跟我說一次。' /* a level's door: nothing there waits yet */,there=hereSays()||(response.intent==='pause'&&(door||over));
    if(there&&(response.intent==='hello'||response.intent==='pause'&&!waits))return {done:true,intent:response.intent,reply:[HURT_SAYS,UNWELL_SAYS,DANGER_SAYS].includes(response.reply)?response.reply:(response.intent==='hello'?'嗨，':'好，不急。')+there};
    // 「我這樣做對嗎」 where no lesson is on (the town, a show, a room): nothing looks at the pose there, and she asked the person to step into the picture.
    if(there&&response.intent==='pose'&&play.showing?.()!=='result'&&!/看.{0,2}到/.test(text))return {done:true,intent:'pose',reply:`上課的時候我才看你的姿勢。${there}`};
    if(there&&response.intent==='caution')return {done:false,intent:'unknown',reply:there}; // no lesson here to ask about
    if(response.intent==='resume'&&play?.tourWait?.(false))return {done:true,reply:GO_ON,intent:'resume'};
    if(there&&response.intent==='resume'&&response.action)return {done:true,reply:there}; // 「好」「沒事了」 in the town, a show or a room: the hall's lesson is not to run there
    // Anything on screen used while practising can also be said (voice-controls.js).
    // After 「發生什麼事？」 the next sentence is the report's line, whatever it is about (issue 297).
    const command=response.intent==='unknown'||reportPending()?classifyControl(text):null;
    if(command){
      if(command.op==='help'&&hereSays())return {done:true,reply:`${hereSays()}也可以說「打開相機」「截圖」「回報問題」。`};
      if(['restart','lesson','course','view'].includes(command.op))onMove();
      if(command.op==='restart'&&conversation)conversation.resume=true;
      return {done:true,reply:runControl(command,{document,getState,dispatch:action=>{conversationDispatch(action);if(action.type==='restart')conversationDispatch({type:'pause',by:'voice-restart'});},
        camera:onCamera,soundOn:()=>soundWanted()!==false,inLevel:()=>Boolean(play?.inLevel?.()),listenOff:()=>{welcomeEngaged=true;session.disableListening();onListenOff();}})||'好。',said:phraseOfCommand(command)};
    }
    // A word of harm that nobody understood, in a lesson: she waits and asks, before any AI, and the lesson does not go on by itself.
    if(response.intent==='unknown'&&!there&&!play?.showing?.()&&(getState().playing||conversation?.resume)&&alarming(text)){if(conversation)conversation.resume=false;conversationDispatch({type:'pause',by:'voice-intent'});return {done:true,intent:'pause',reply:UNWELL_SAYS};}
    if(response.action){
      if(['play','repeat','restart'].includes(response.action.type)){
        onMove();
        if(conversation)conversation.resume=true;
        if(response.action.type!=='play'){conversationDispatch(response.action);conversationDispatch({type:'pause',by:'voice-ai'});}
      }else conversationDispatch(response.action);
    }
    return {done:!['unknown','how','tips','breath','hello','pose'].includes(response.intent)||ownWords(response.intent,text),intent:response.intent,reply:response.reply};
  }
  function audioDiagnostic(){return {version:APP_VERSION,userAgent:window.navigator?.userAgent||globalThis.navigator?.userAgent||'unavailable',lastAudioError:session.lastAudioError||null,lastRecognitionError:session.lastRecognitionError||null,microphone:session.microphoneDiagnostics,blocked:audioBlocked,needsGesture:Boolean(session.audioNeedsGesture),engine:session.lastAudioSnapshot||null,events:session.audioEvents||[]};}
  $('audio-copy').addEventListener('click',async()=>{
    const text=JSON.stringify(audioDiagnostic(),null,2);$('audio-diagnostic').textContent=text;
    if(await copyText(text))$('audio-copy-status').textContent='聲音診斷已複製，可貼回對話。';
    else{$('audio-details').open=true;$('audio-copy-status').textContent='請長按診斷文字複製。';}
  });
  let guidanceSource='基本口令',hushed=false,showQuiet=false /* 「安靜」 in a show: the rest of it is on the screen only */;
  const speechPreference=hintSpeechPreferences();
  const speechAllowed=()=>guidanceToggle.checked&&!conversation&&!answering&&!hushed&&!document.hidden&&!session.waitsForTap&&session.speechKind!=='reply'&&session.speechKind!=='welcome'&&!welcomePreparing&&(!welcomeTextReady||welcomeCompleted||welcomeEngaged);
  hintSpeech=new HintSpeechRouter({getHint,ai,getState,getMove:()=>{const f=courseFrame(getState().time);return `${f.index}:${f.lesson.id}`;},getContext:currentContext,publish:publishHint,getPolicy:()=>({...speechPreference.value,cooldownMs:speechPreference.value.cooldownMs*(getBudget().cooldownScale||1)}),enabled:()=>guidanceToggle.checked&&getState().playing&&!document.hidden,canSpeak:over=>speechAllowed()&&((over&&session.speechKind==='correction')||(!session.sentence&&!session.queuedKind)) /* a correction begins when she has nothing to say: the course's own words go first */,timeLeft:()=>{const s=getState();return Math.min(holdLeft(courseFrame(s.time)),freeUntil(s.time)-s.time)*1000/(s.speed||1);},canExplain:()=>getBudget().optionalLLM!==false&&speechAllowed()&&!session.inputActive,speak:(text,{over})=>{session.speak(text,{kind:'correction',over});return Boolean(session.utterance&&session.speechKind==='correction')||session.queuedKind==='correction';},cancelSpeech:()=>{session.cancelSpeech('correction');if(session.failedSpeech?.kind==='correction')session.failedSpeech=null;}});
  hintSpeech.start();
  narrator=new CourseNarrator({speak:(text,options)=>{guidanceSource='基本口令';return session.speak(text,options);},cancel:()=>session.cancelSpeech('guidance'),canSpeak:speechAllowed,enabled:guidanceToggle.checked});
  for(const [id,key] of [['hint-speech-interval','intervalMs'],['hint-llm-cooldown','cooldownMs']]){const input=$(id);if(!input)continue;input.value=String(speechPreference.value[key]/1000);input.addEventListener('change',()=>{const policy=speechPreference.set({[key]:Number(input.value)*1000});input.value=String(policy[key]/1000);});}
  if(!speech.supported){guidanceToggle.checked=false;guidanceToggle.disabled=true;narrator.setEnabled(false);guidanceStatus.textContent='此瀏覽器不支援聲音帶練，仍可觀看示範。';}
  function currentContext(){return {...(getContext()||{}),interaction:{listening:session.wanted,recognitionAttached:Boolean(session.recognition),speaking:session.speaking,outputKind:session.speechKind||null,conversationPaused:Boolean(conversation),resumeAfterReply:Boolean(conversation?.resume)}};}
  // Every load asks the one rule (flow/ai-for-yoga.js, issue 1189): away from yoga it waits, and loads on the way back.
  let heldAI=null;
  // The app's own file picker belongs to the press: kept for later it opened by itself at the next yoga hall.
  function enableAI(options){if(!aiWanted()){heldAI={...(heldAI||{}),...options};if(options.pickFile){delete heldAI.pickFile;aiStatus.textContent='AI 只在練瑜伽時開。回到瑜伽館，再按一次「從本機檔案載入模型」。';}return;}heldAI=null;void ai.enable(options);}
  function startAI(){if(['off','error'].includes(ai.phase)){cancelWelcome();if(!welcomeCompleted&&!welcomeEngaged)welcomeAttempted=false;hintSpeech?.invalidate();enableAI({...(heldAI||{}),contextWindow:preference.value});}}
  $('ai-context-window').addEventListener('change',()=>{
    const next=Number($('ai-context-window').value);if(next===preference.value)return;
    preference.set(next);ai.selectContextWindow?.(preference.value);$('ai-context-window').value=String(preference.value);
    onRuntime('ai-context',{phase:'selected',selected:preference.value,active:ai.diagnostics?.context?.active});
    if(getState().playing)conversationDispatch({type:'pause',by:'ai-context'});
    conversation=null;hearing.ended();cancelWelcome();narrator.suspend();session.cancelSpeech();hintSpeech?.invalidate();
    if(document.hidden){ai.disable();return;}
    enableAI({contextWindow:preference.value});
  });
  // The model download starts only from this click (「允許下載 AI 模型」), never by itself.
  $('local-ai-retry').addEventListener('click',()=>{if($('local-ai-retry').dataset.allow==='1'){cancelWelcome();hintSpeech?.invalidate();enableAI({contextWindow:preference.value,allowDownload:true});}else{tryAgain();startAI();}});
  function cancelWelcome(){
    ++welcomeSerial;const preparing=welcomePreparing;welcomePreparing=false;welcomeTextReady='';
    if(preparing)ai.cancelReply?.();
    if(!welcomeCompleted&&!welcomeEngaged)welcomeAttempted=false;
    onMediaState();
  }
  function welcomeEligible(){return !document.hidden&&!welcomeCompleted&&!welcomeEngaged&&!getState().playing&&!conversation&&!session.inputActive&&$('voice-output').checked&&(!session.speechKind||session.speechKind==='welcome');}
  function welcome({gesture=false}={}){
    if(!welcomeEligible())return false;
    if(session.speechKind==='welcome'&&speaking)return true;
    if(welcomeTextReady){
      if(session.speechKind==='welcome'){
        if(!gesture)return true;
        session.cancelSpeech('welcome');
      }
      session.speak(welcomeTextReady,{kind:'welcome',retry:gesture});return true;
    }
    if(welcomePreparing)return false;
    if(!ai.ready||welcomeAttempted)return false;
    welcomeAttempted=true;welcomePreparing=true;const serial=++welcomeSerial;
    // Download/activation must finish before an AI-generated greeting is requested.
    Promise.resolve().then(()=>{
      if(serial!==welcomeSerial||!welcomeEligible())return null;
      return ai.greet?.(getState(),currentContext(),currentContext)||Promise.resolve(welcomeText());
    }).then(text=>{
      if(serial!==welcomeSerial)return;
      welcomePreparing=false;
      if(!welcomeEligible()||!ai.ready){onMediaState();return;}
      welcomeTextReady=String(text||welcomeText()).trim().slice(0,160);
      session.speak(welcomeTextReady,{kind:'welcome'});onMediaState();
    }).catch(()=>{if(serial===welcomeSerial){welcomePreparing=false;onMediaState();}});
    onMediaState();return false;
  }
  function activateAudio(){if(session.retryAudio())return;if(!welcome({gesture:true}))session.primeAudio();}
  guidanceToggle.addEventListener('change',()=>{if(guidanceToggle.checked)showQuiet=false;/* 「安靜」 in a show, taken back: the rest of the show is told again */hintSpeech.invalidate();narrator.setEnabled(guidanceToggle.checked,getState());if(!guidanceToggle.checked)guidanceStatus.textContent='帶練語音已關閉。';});
  if(!Recognition){$('voice-toggle').disabled=true;$('voice-status').textContent='此瀏覽器不支援語音辨識，仍可使用按鈕或輸入問題。';}
  $('voice-stop').addEventListener('click',()=>{guidanceToggle.checked=false;narrator.setEnabled(false);hintSpeech.invalidate();lines.clear({stop:true});showQuiet=play?.showing?.()==='show';press?.drop?.();session.stop();guidanceStatus.textContent='帶練語音已關閉。';welcomeEngaged=true;ai.cancelReply?.();});
  $('voice-output').addEventListener('change',()=>{if(!$('voice-output').checked){session.cancelSpeech('reply');session.cancelSpeech('welcome');}else{showQuiet=false;activateAudio();}onMediaState();});
  for(const button of all(document, '[data-voice-text]'))button.addEventListener('click',()=>session.acceptText(button.dataset.voiceText));
  $('voice-form').addEventListener('submit',(event)=>{event.preventDefault();const text=$('voice-input').value.trim();if(text&&session.acceptText(text)!==false)$('voice-input').value='';/* not taken while the AI thinks: it stays to be sent again */});
  // In the apps, listening that was on comes back after switching away and back (the web page asks again).
  let listenOnReturn=false,linesHeld=false;
  const quiet=()=>{cancelWelcome();narrator.suspend();session.stop();hintSpeech.stop();};
  frontOf(document,window).on({
    away(){linesHeld=lines.hold();/* before she is cut: the line is said again on the way back */listenOnReturn=Boolean(inApp()&&session.wanted&&!press?.place/* there it is the button, or the mouth in sight (flow/default-media.js) */);quiet();/* Downloading or loading goes on in the background (issue 213); a ready model is released. */if(ai.phase!=='loading')ai.disable();else ai.left?.();},
    back(){goesOnInFront?.();if(linesHeld)lines.go();linesHeld=false;hintSpeech.start();ai.back?.();startAI();if(listenOnReturn&&!session.wanted)session.enable();listenOnReturn=false;},
    gone(){quiet();ai.disable();},
  });
  return {
    // The coach says something on her own (娛樂模式 after a finished session); shown and spoken like a reply.
    say(text){if(!text||hushed)return;$('voice-reply').textContent=text;session.speak(text,{kind:'reply'});},
    /** A show's lines in turn: each waits for the one before to end (they cut each other: 看房's first four lines, each
     *  4.5–5.5 s long and 4.4–5.9 s apart, and 夜市格鬥's 「第一回合」 under 「開打！」; the sound check on the phone,
     *  2026-12-14). A line that has waited 6 s is dropped, so they never fall far behind the show;
     *  keep: longer, for a story that is told (nothing runs on without it).
     *  Returns the line, for whoever writes the same words on the screen (issue 778): state 'waiting' (not heard yet),
     *  'speaking', or 'over' (said, dropped, or not to be heard at all: voice off). */
    sayInTurn(text,how){return showQuiet?{state:'over',drop(){}}:lines.say(text,how);},
    /** Says it once the line she is saying now has ended (at most 12 s): the end of a lesson used to cut 「完成了，放鬆肩膀，
     *  休息一下」 with 「這一節做完了…」 said in the same moment (the sound check on the phone, 2026-12-14). */
    sayAfter(text){lines.say(text,{keep:12000});},
    /** Something the person should know now (the phone is too hot): on the line under her at once, also with her voice off; said when it is its turn. → drop() */
    notice(text,{stands=false /* an AI's: what goes on stands for it */}={}){if(!text)return;$('voice-reply').textContent=text;answers++;const line=lines.say(text,{keep:30000,stands});return {/** No longer true: not said any more, and not shown. */drop(){line.drop();if(sourceText($('voice-reply'))===text)$('voice-reply').textContent='';}};},
    refreshHints(){hintSpeech.tick();},
    setResponseDeadline:ms=>ai.setResponseDeadline?.(ms),
    // Any tap: a line that could not play (iPhone drops speech outside a tap) plays now, inside the tap.
    prepareAudio(){if(!session.retryDropped())session.primeAudio();},
    primeAudio:activateAudio,
    welcome,
    enableAI:startAI,
    enableListening(){if(!session.wanted)session.enable();},
    disableListening(){if(!session.wanted)return;if(press?.answering)session.rest();else session.disableListening();}, // the sentence is over and being answered: only the microphone is shut
    /** The button: what she says is cut, and everything stands still to hear the person. */ listenNow(){session.interruptForInput();},
    /** The button was turned off: a sentence half said is over soon. */ hurry(){session.listener.hurry?.();},
    /** Nothing was said: it all goes on, and what she was saying is said again. */ heardNothing(){session.resumeAfterNothing();},
    /** Whether the camera cannot be had (flow/default-media.js): then nothing said is heard, and the words say so. */
    get mediaStatus(){return {phase:deafTo?'unsupported':voicePhase,deafTo,active:session.wanted&&voicePhase!=='starting',asking:session.wanted&&!session.micOpened /* on its way, or the system's question is on the screen: nothing was heard through it yet */,wanted:session.wanted,denied:micDenied,outputBlocked:audioBlocked,needsGesture:Boolean(session.audioNeedsGesture),activationWelcome:session.failedSpeech?.kind==='welcome',welcomePending:welcomeEligible()&&Boolean(ai.ready||welcomePreparing||welcomeTextReady),welcoming:session.speechKind==='welcome'&&speaking,welcomePreparing,audioRetry:Boolean(session.failedSpeech)&&session.audioEnabled(session.failedSpeech.kind)&&(!session.inputActive||session.audioNeedsGesture)};},
    playbackChanged(action){
      // Out to the town: the lesson is left, also when a conversation had stopped it and it was to go on after the answer
      // (it came back in the town). What she is saying about it goes on.
      const left=action.by==='play-mode'||action.by==='level-leave';
      if(!managedPlayback&&!answering&&action.type!=='tick'&&action.by!=='pause')acted++;
      if(left){if(conversation)conversation.resume=false;clearResume();clearTimeout(stuckTimer);stuckTimer=null;owed=false;}
      // The slider moved while she answers (「好，再做一次」): the lesson she had stopped goes on from there. It is no pause, and it stood still till somebody pressed 繼續.
      const goesOn=action.type==='seek'&&!action.pause&&!managedPlayback&&!answering&&(conversation?conversation.resume:owed);
      // Not the person's: the pause stopping the lesson and giving it back (pause-parts.js).
      if(!managedPlayback&&!answering&&action.by!=='pause'&&!(left&&!narrator.running)&&['pause','toggle','play','seek','restart','repeat'].includes(action.type)){
        if(getState().playing){welcomeEngaged=true;cancelWelcome();}
        // Her voice first: the pause that ends with the conversation may begin a line that waited.
        session.cancelSpeech();session.cancelInput();conversation=null;hearing.ended();session.failedSpeech=null;
        clearResume();clearTimeout(stuckTimer);stuckTimer=null;owed=false;   // the person works the course: no lesson comes back by itself
        onMediaState();
      }
      narrator.update(getState(),action);if(goesOn&&!document.hidden&&getState().ready&&!getState().playing)conversationDispatch({type:'play',by:'voice-ended'});hintSpeech.tick(); // a cue due now goes before a correction; one that waits is said when the correction's hold is over
    },
    // Everything is paused (pause.js): she stops talking at once and says nothing new until it ends. Listening stays.
    // A lesson her cut answer had stopped goes on when the pause ends (pause-parts.js), not 12 s later behind the menu.
    hush(){if(hushed)return;hushed=true;cancelWelcome();narrator.suspend();session.cancelSpeech();hintSpeech?.stop();if(owed&&!conversation){clearResume();resumeLesson('voice-cancelled');}},
    unhush(){if(!hushed)return;hushed=false;hintSpeech?.start();},
    // Her own lines (lines.js) wait under every pause, the person talking too: they are not an answer.
    holdLines(){lines.hold();},
    goLines(){lines.go();},
    /** Whom her lines were for is gone (a show left, skipped or over): nothing of them is said any more, nor stays on the hint line. An answer goes on. */
    linesOver(){showQuiet=false;lines.clear({stop:true,others:true});if(lines.standing!=='said'&&lineSaid&&sourceText($('voice-reply'))===lineSaid)$('voice-reply').textContent='';lineSaid='';},
    get hushed(){return hushed;},
    // A show begins: her lesson talk (cues, hints, a greeting) stops; she keeps listening (rule 1) and can still be told things.
    // others: an AI's line is not of what is over or begins; it goes on, and the show stands for it (flow/her-line.js).
    quiet({others=false}={}){showQuiet=false;lines.clear({others});cancelWelcome();narrator.suspend();hintSpeech?.stop();if(!others||lines.standing!=='said')session.cancelSpeech();},
    unquiet(){hintSpeech?.start();},
    silence(){press?.drop?.();lines.clear();conversation=null;hearing.ended();cancelWelcome();narrator.suspend();hintSpeech.stop();session.stop(false);clearResume();clearTimeout(stuckTimer);stuckTimer=null;owed=false;onMediaState();},
    requestMemory:()=>ai.requestMemory?.(),
    stopAI(message){cancelWelcome();hintSpeech?.invalidate();ai.disable(message);},
    startAI(){startAI();},
    get memoryStatus(){return ai.memoryStatus||null;},
    get contextState(){return {selected:preference.value,loading:ai.diagnostics?.context?.loading??null,active:ai.diagnostics?.context?.active??null,status:ai.diagnostics?.context?.status||ai.phase};},
    get answers(){return answers;},
    /** The app's own AI, for an AI that is connected (issue 2297): off, loading, ready, thinking or error, in the app's own words too; and its talk so far. */
    get localAI(){return {phase:ai.phase,ready:Boolean(ai.ready),says:aiStatus.textContent,talk:(ai.history||[]).map(m=>({who:m.role==='user'?'person':'coach',text:m.content}))};},
    get diagnostics(){return {welcomeDelivered,welcomeCompleted,welcomePreparing,welcomeEngaged,conversationPaused:Boolean(conversation),resumeAfterReply:Boolean(conversation?.resume),localAI:ai.phase,contextPreference:{selected:preference.value,persistent:preference.persistent},localAIDiagnostics:ai.diagnostics||null,lastAudioError:session.lastAudioError||null,lastRecognitionError:session.lastRecognitionError||null,microphone:session.microphoneDiagnostics,audioNeedsGesture:Boolean(session.audioNeedsGesture),audioBlocked,audioEngine:session.lastAudioSnapshot||null,audioEvents:session.audioEvents||[],audioRetryAvailable:Boolean(session.failedSpeech),guidanceSource,guidanceEnabled:guidanceToggle.checked,hintSpeech:hintSpeech.diagnostics,lastCue:narrator.lastKey,speaking,kind:session.speechKind||null,listening:session.wanted,recognitionAttached:Boolean(session.recognition),bargeInMode:'transcript-echo-filter',status:$('voice-status').textContent,guidanceStatus:guidanceStatus.textContent};},
    attachModel(model){mouth=createMouthMotion(model);},
    /** Whether the coach is saying something now (the levels wait for her sentence before the screen changes, issue 420). */
    get speaking(){return Boolean(speaking);},
    /** Lines of hers that wait to be said; and whether what she says is heard at all (issue 2271: another AI asks before it speaks). */
    /** The same as words, for an AI that is let in: the sentence she is on, those that wait, and whether the lesson's cues are said (flow/remote-speech.js). */
    get speech(){return {saying:speaking?session.utterance?.text??session.sentence??lineSaid??'':null,waiting:[session.queuedText,...lines.texts].filter(Boolean),guiding:Boolean(guidanceToggle.checked)};},
    /** An AI's line waits its turn, is asked for (no sound yet) or being said: what goes on stands for it (flow/her-line.js). */
    get lineFor(){return lines.standing;},
    get linesWaiting(){return lines.waiting>0||Boolean(session.queuedKind);},get audible(){return Boolean($('voice-output').checked)&&soundWanted();},
    update(now){mouth?.setSpeech(speaking,now/1000-speechStart,session.utterance?.text,now/1000);}, // speaking: her lips open for the line (#1549)
    get mouth(){return mouth?{supported:mouth.supported,amount:mouth.amount}:null;},
  };
}
