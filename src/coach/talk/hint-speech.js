// Corrections use local phrases first. One aggregate/one optional explanation;
// no FIFO, no per-frame LLM, no waiting for speech in the display pipeline.
// A correction she has begun is said to its end while the hold lasts and there is still something to put right: which joint is most
// off changes from one reading to the next, and one reading in which a wrist or a foot is not seen says nothing about
// the pose. It stops when the pose is right, the hold is over, the lesson pauses, the person walks out of the picture or speaks, and for a warning (what can hurt, coach/watch/pose-body.js), which goes before it.
import { speechMs, SPEECH_SETTLE_MS } from '../../devices/sound-out/speaker.js?v=0.20.127';
import { english, tr } from '../../devices/language/index.js?v=0.20.127';
export function hintSpeechPreferences(getStorage=()=>window.localStorage){
 // 7 s: 骨架對齊比對's own pace, the default (issue 1445, the person: 「7秒就7秒，不能擴充嗎？」); the others stay to choose.
 let storage,value={intervalMs:7000,cooldownMs:20000};
 const normalize=v=>({intervalMs:[7000,10000,15000,20000,30000].includes(Number(v.intervalMs))?Number(v.intervalMs):7000,cooldownMs:[20000,30000,60000].includes(Number(v.cooldownMs))?Number(v.cooldownMs):20000});
 try{storage=getStorage();value=normalize(JSON.parse(storage.getItem('yoga2.hint-speech.v1')||'{}'));}catch{}
 return {get value(){return {...value};},set(patch){value=normalize({...value,...patch});try{storage?.setItem('yoga2.hint-speech.v1',JSON.stringify(value));}catch{}return this.value;}};
}
export function validHintExplanation(text){
 const s=String(text||'').trim();
 if(english())return s.length<8||s.length>150||/[\n{}<>`0-9]|\b(?:diagnos|treat|pain|hurt|injur|perfect|correct pose|well done|squat|kneel|jump|lie down|twist|hold your breath|left|right|raise|lift|lower your|switch|step back|lean back)/i.test(s)?null:s;
 if(s.length<4||s.length>64||/[\n{}<>`0-9]|診斷|治療|疼痛|姿勢正確|你做得|下蹲|跪下|跳躍|後仰|躺下|扭轉|屏息|憋住|換邊|左|右|上舉|放下|往後|向後/.test(s))return null;
 return s;
}
const key=h=>h?`${h.context?.scope}:${h.context?.generation}:${h.id}`:null;
/** The AI explains a correction only where this device's own last answer took no longer than this. Slower, its words come when the pose has changed
 *  already, and the 3D is drawn 15 times a second all that time (devices/gpu/scheduler.js profile). The camera goes on being judged meanwhile
 *  (issue 2366), so that is no reason any more (issue 2659). OnePlus takes 1.5 to 4 s, a Pixel 7 6 to 10: neither explains, and the menu says so. */
export const EXPLAIN_WITHIN_MS=1000;
/** Not seen for this long, and in more than one reading: she is no longer in front of the camera. */
export const UNSEEN_MS=1200;
const REPEAT_MAX=2,REPEAT_GAP_MS=30000,REPEAT_RESET_MS=20000;
export class HintSpeechRouter{
 constructor({getHint,enabled=()=>true,canSpeak=()=>true,canExplain=()=>true,timeLeft=()=>Infinity /* ms there is for a correction now: the hold lasts, and no course cue is kept waiting past its time */,speak,cancelSpeech=()=>{},ai,publish=()=>false,getState,getContext=()=>null,getMove=()=>null /* the movement that is on */,getPolicy=()=>({intervalMs:15000,cooldownMs:20000}),now=()=>performance.now(),setTimer=(f,ms)=>setTimeout(f,ms),clearTimer=id=>clearTimeout(id)}){
  Object.assign(this,{getHint,enabled,canSpeak,canExplain,timeLeft,speak,cancelSpeech,ai,publish,getState,getContext,getMove,getPolicy,now,setTimer,clearTimer});this.aggregate=null;this.flight=null;this.output=null;this.unseen=null;this.pendingSpeech=null;this.lastSpeech=-Infinity;this.said=new Map();this.lastLLM=-Infinity;this.timer=null;this.serial=0;
  this.counts={generated:0,merged:0,dropped:0,llmTriggered:0,llmSkipped:0,ttsSubmitted:0,ttsPlayed:0,ttsDropped:0,lastLLMLatencyMs:null,lastSpeechLatencyMs:null};
 }
 start(){if(this.timer!==null)return;const run=()=>{this.timer=null;this.tick();this.start();};this.timer=this.setTimer(run,250);this.timer?.unref?.();}
 stop(){this.clearTimer(this.timer);this.timer=null;this.invalidate();}
 invalidate(){this.forget();this.cut();this.cancelSpeech();}
 /** What was gathered about the hint, and the explanation asked for; the sentence she is on goes on. */
 forget(){this.serial++;if(this.flight&&!this.flight.cancelled){this.flight.cancelled=true;this.ai?.cancelGuidance?.();}this.aggregate=null;this.pendingSpeech=null;}
 /** The sentence she is on is over before its end: it was not said, and may be said again without waiting REPEAT_GAP_MS. A voice that failed is no such sentence. */
 cut(){const o=this.output;if(!o)return;this.output=null;this.counts.ttsDropped++;if(o.failed)return;const said=this.said.get(o.code);if(!said)return;if(o.before)Object.assign(said,{count:o.before.count,last:o.before.last});else this.said.delete(o.code);}
 current(k){const h=this.getHint();return this.enabled()&&h?.kind==='hint'&&h.expiresAt>this.now()&&key(h)===k?h:null;}
 tick(){
  const now=this.now(),h=this.getHint(),k=key(h),live=Boolean(this.enabled()&&h&&h.expiresAt>now),hint=live&&h.kind==='hint';
  this.unseen=live&&h.kind==='setup'?this.unseen||{at:now,reading:h.timestamp}:null;
  const missed=this.unseen&&(now-this.unseen.at<UNSEEN_MS||h.timestamp===this.unseen.reading);
  if(live&&h.kind==='observed'&&h.code!=='compare-done')for(const r of this.said.values())r.right=true; // put right
  if(this.output&&!(live&&h.context?.scope===this.output.scope&&(hint||h.code==='stabilizing'||missed))){this.cut();this.cancelSpeech();}
  if(!hint){if(this.aggregate||this.flight)this.forget();return;}
  if(this.aggregate?.key!==k){this.forget();this.aggregate={key:k,id:h.id,scope:h.context?.scope,since:now,last:now,count:0,errorMin:Infinity,errorMax:-Infinity,localSpoken:false,explained:false};}
  const a=this.aggregate;
  // Count source observations, not 4-Hz polling/render callbacks.
  if(a.timestamp!==h.timestamp){a.timestamp=h.timestamp;a.count++;a.last=now;this.counts.generated++;if(a.count>1)this.counts.merged++;const error=h.values?.error;if(Number.isFinite(error)){a.errorMin=Math.min(a.errorMin,error);a.errorMax=Math.max(a.errorMax,error);}}
  const policy=this.getPolicy();
  // The same correction is said once, then once more after 30 s if nothing changed, then not
  // again until the pose changes (the correction is gone for 20 s) or the person speaks to the coach.
  // One correction is one sentence: the hand too low, then too high, are two; 「上半身往左一點」 is the same from either hip.
  // Put right, and back in another hold: it is told anew. So it is in another movement: 「上半身往左轉」 at the end of 左右扭轉, and in the whole first hold of 進階左右扭轉 only written.
  const move=this.getMove();for(const [c,r] of this.said)if(now-r.seen>REPEAT_RESET_MS||r.right&&r.scope!==h.context?.scope||r.move!==move)this.said.delete(c);
  const code=(h.say||h.code||h.id)+(h.limb||'') /* the same words for the other leg are another correction */;if(a.timestamp!==a.codeAt){a.codeAt=a.timestamp;a.same=code===a.code?a.same+1:1;a.code=code;}const said=this.said.get(code);if(said)said.seen=now;
  const allowed=!said||(said.count<REPEAT_MAX&&now-said.last>=REPEAT_GAP_MS);
  // A warning does not wait for the interval, and is said in place of a correction she is on (over). A correction begins only when there is time to end it.
  const warning=Boolean(h.warning),over=warning&&Boolean(this.output)&&!this.output.warning;
  if(allowed&&(warning||now-this.lastSpeech>=policy.intervalMs)&&this.canSpeak(over)){
   const pending=this.pendingSpeech?.key===k?this.pendingSpeech:null;
   const message=pending?.text||h.say||h.message;
   if((pending||!a.localSpoken||a.same>=3) /* the same joint, another sentence: once it holds */&&(warning||this.timeLeft()>=speechMs(tr(message))+SPEECH_SETTLE_MS)){
    this.cut(); // still here though she is free: its end never came
    this.output={code,scope:h.context?.scope,warning,before:said?{...said}:null,started:false};
    if(this.speak(message,{over})!==false){this.lastSpeech=now;this.said.set(code,{count:(said?.count||0)+1,last:now,seen:now,scope:h.context?.scope,move});this.counts.ttsSubmitted++;this.counts.lastSpeechLatencyMs=Math.max(0,now-h.timestamp);a.localSpoken=true;this.pendingSpeech=null;}
    else {this.output=null;this.counts.ttsDropped++;}
   }
  }
  if(!a.localSpoken||a.explained||a.count<3||now-a.since<3000||this.flight||!this.canExplain())return;
  if(!this.ai?.ready||this.ai.pending||typeof this.ai.explainHint!=='function'||!(this.ai.answerMs!=null&&this.ai.answerMs<=EXPLAIN_WITHIN_MS)||now-this.lastLLM<policy.cooldownMs){this.counts.llmSkipped++;return;}
  a.explained=true;this.lastLLM=now;this.counts.llmTriggered++;
  const flight={key:k,serial:this.serial,started:now};this.flight=flight;
  const stats={samples:a.count,durationMs:now-a.since,errorMin:Number.isFinite(a.errorMin)?a.errorMin:null,errorMax:Number.isFinite(a.errorMax)?a.errorMax:null};
  let request;try{request=this.ai.explainHint(h,stats,this.getState(),this.getContext(),this.getContext);}catch{this.flight=null;this.counts.dropped++;return;}
  Promise.resolve(request).then(text=>{
   if(this.flight!==flight||this.serial!==flight.serial||!this.current(k)){this.counts.dropped++;return;}
   this.counts.lastLLMLatencyMs=this.now()-flight.started;const sentence=validHintExplanation(text);if(!sentence){this.counts.dropped++;return;}
   const current=this.current(k);if(!current){this.counts.dropped++;return;}
   // Same semantic token, but use a fresh observation's expiry; never extend an
   // old capture TTL. A changed/corrected pose invalidates the entire request.
   if(this.publish({id:`explanation:${h.id}`,code:h.code,source:'llm',priority:5,message:sentence,kind:'info',expiresAt:current.expiresAt},current.context))this.pendingSpeech={key:k,text:sentence};
  },()=>{this.counts.dropped++;}).finally(()=>{if(this.flight===flight)this.flight=null;});
 }
 // The person spoke to the coach: corrections may be said again.
 allowAgain(){this.said.clear();}
 speechStarted(){if(this.output&&!this.output.started){this.output.started=true;this.counts.ttsPlayed++;}}
 // A voice that failed is tried once more by the speaker: until then the sentence is kept, to be stopped with the hold.
 speechEnded(error=false){if(error){this.counts.ttsDropped++;if(this.output)this.output.failed=true;return;}this.output=null;}
 get diagnostics(){return {...this.counts,pendingLLM:Boolean(this.flight),pendingSpeech:Boolean(this.pendingSpeech),queueSize:0,aggregate:this.aggregate?{id:this.aggregate.id,scope:this.aggregate.scope,samples:this.aggregate.count,durationMs:this.now()-this.aggregate.since,errorMin:Number.isFinite(this.aggregate.errorMin)?this.aggregate.errorMin:null,errorMax:Number.isFinite(this.aggregate.errorMax)?this.aggregate.errorMax:null}:null,policy:this.getPolicy()};}
}
