import { motionAt, ALL_LESSONS } from '../lesson/course.js?v=0.20.121';
import { observePose, feedbackWindow, feedbackKey, REQUIRED_POINTS } from './pose-rules.js?v=0.20.121';
import { bodyTarget, bodyMetrics, floorBody, hiddenIn } from './pose-body.js?v=0.20.121';
import { CLOSE, isOff } from './pose-compare.js?v=0.20.121';

// Deterministic frontal image-plane comparison against the same course motion
// parameters that drive Luna. No rendered avatar, AI model or world-depth claims.
export const POSE_TTL_MS = 1500;
/** Two readings farther apart than this do not count together. The slowest camera that is still on time (devices/body-camera:
 *  a detection of 1.5 s, then a wait of 1.5 s) reads once in this long. */
export const READING_GAP_MAX = 3000;
/** How long (ms from its picture) a reading speaks for: until the next one has had time to come, at this phone's own pace. gap: the time
 *  between its readings; before two of them, the detection's own time and the rest after it (session.js). */
export const readingLife = (latency, gap = null) => Math.max(POSE_TTL_MS, latency + 1.5 * (gap ?? latency * 1.5 + 500));
const deg = 180 / Math.PI;
const round = n => Math.round(n * 10) / 10;
const midpoint = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const vector = (a,b,aspect) => [(b.x-a.x)*aspect,b.y-a.y];
function angle(u,v) {
  const length=Math.hypot(...u)*Math.hypot(...v);
  return length>1e-8 ? Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/length)))*deg : null;
}
export const jointAngle2D = (a,b,c,aspect=1) => angle(vector(b,a,aspect),vector(b,c,aspect));
// Feet apart, as ankle distance over shoulder distance in the image. Standing
// with feet together is about 0.6; the star-pose coach measures about 2.
export const STAR_FEET_MIN = 1.3;
// Luna bends along her whole spine (coach/lesson/rig.js: half of it in the lowest bone), so her shoulders stand over her
// hips at this much of the angle her chest leans: 16° of 28.6° in the side stretch. Who looks as she looks is right, and so is
// everyone between that and the whole angle (found by the closed loop, 2026-12-17: she herself was corrected all the time).
export const TRUNK_SHOWN = .56;
/** How far a trunk is from the target: 0 anywhere from what she shows to what she bends. */
export const trunkError = (lean, target) => { const [low, high] = [target.torsoLean, target.chestLean].sort((a, b) => a - b); return Math.max(low - lean, lean - high, 0); };
// An elbow is never more than straight or less than shut: 4.18 − .3 rad is the same bend as the short way round (issue 903: it was −42°).
const elbowOf = side => { const turn=Math.abs(side.forearm-side.arm)*deg%360; return Math.abs(180-turn); };
export function coursePoseTarget(frame) {
  const phase=feedbackWindow(frame),motion=motionAt(frame.lesson.id,frame.localTime),d=v=>round(v*deg);
  return {lesson:frame.lesson.id,phase,armElevation:d(motion.armAngle),
    leftArmElevation:d(motion.left.arm),rightArmElevation:d(motion.right.arm),
    leftElbow:round(elbowOf(motion.left)),rightElbow:round(elbowOf(motion.right)),
    elbow:180,torsoLean:d(motion.lean*TRUNK_SHOWN),chestLean:d(motion.lean),symmetry:round(Math.abs(motion.left.arm-motion.right.arm)*deg),
    feetWidth:motion.legSpread>0&&!(motion.knee>.2)?STAR_FEET_MIN:motion.lunge?.wide&&motion.lunge.stride>.1?STAR_FEET_MIN:null,
    body:bodyTarget(motion,ALL_LESSONS[frame.lesson.id]),coordinates:'frontal-image-2d',depthEvaluated:false};
}
/** What the pose asks of the whole body now and what the camera measures of it, for the comparison (pose-compare.js evaluate).
 *  Null for a floor lesson: filmed from the side, these measures (made from the front) say nothing. */
/** The joints her pose hides at this moment: they need not be seen as clearly as the others. */
export const hiddenNow=(frame,target=coursePoseTarget(frame))=>hiddenIn(ALL_LESSONS[frame.lesson.id].side?floorBody(ALL_LESSONS[frame.lesson.id])?.target:target.body);
/** Her pose now has the front knee bent out to the side and the face with it (戰士二式): createFacing, seen.js. */
export const facesSideways=frame=>{const lunge=frame?.lesson&&motionAt(frame.lesson.id,frame.localTime).lunge;return Boolean(lunge?.wide&&lunge.stride>.1);};
export function bodyNow(data,frame,{aspect=1,standing=null}={}) {
  const points=data?.landmarks?.[0];if(!points||!frame?.lesson||!Number.isFinite(frame.localTime)||!ALL_LESSONS[frame.lesson.id])return null;
  if(ALL_LESSONS[frame.lesson.id].side)return floorBody(ALL_LESSONS[frame.lesson.id]);
  const target=coursePoseTarget(frame).body;return {mended:Boolean(data.mended),target,metrics:bodyMetrics(data.worldLandmarks?.[0],{points,aspect,standing,target})};
}
const unknown = (code,message,now) => ({schema:1,source:'original-mediapipe',status:'unknown',code,message,kind:'setup',valid:false,confidence:0,capturedAt:null,evaluatedAt:now,expiresAt:null,target:null,metrics:null,hints:[]});
export function evaluatePose(data,frame,{now,playing=false,aspect=1,activeCodes=new Set(),standing=null,compared=null,life=POSE_TTL_MS}={}) {
  if(!Number.isFinite(now)||!Number.isFinite(data?.capturedAt)||data.capturedAt>now||now-data.capturedAt>POSE_TTL_MS)
    return unknown('stale','相機關節資料已過期，等待新的觀察。',now);
  if(!Number.isFinite(aspect)||aspect<=0)return unknown('invalid-aspect','相機尺寸尚未就緒，暫停動作判斷。',now);
  if(!frame?.lesson||!Number.isFinite(frame.localTime)||!ALL_LESSONS[frame.lesson.id])
    return unknown('invalid-target','課程目標尚未就緒。',now);
  // Shared conservative framing/person/confidence gates; do not depend on its
  // old movement heuristics. All required joints must be visible, even for arms.
  const target=coursePoseTarget(frame);
  const hidden=hiddenNow(frame,target),gate=observePose(data.landmarks,frame,{playing:false,practising:playing,hidden,aspect,brightness:data.brightness,bent:target.body.fold!==null||target.body.knee!==null,folded:target.body.fold!==null,wide:Boolean(target.body.apart||target.body.feetApart||target.body.frontKnee),turned:target.body.twist!==null});
  if(!gate.valid)return {...unknown(gate.code,gate.message,now),capturedAt:data.capturedAt};
  const points=data.landmarks[0],shoulder=midpoint(points[11],points[12]),hip=midpoint(points[23],points[24]);
  const down=vector(shoulder,hip,aspect),rightSign=Math.sign(points[12].x-points[11].x);
  const metrics={
    leftArmElevation:angle(down,vector(points[11],points[13],aspect)),
    rightArmElevation:angle(down,vector(points[12],points[14],aspect)),
    leftElbow:jointAngle2D(points[11],points[13],points[15],aspect),
    rightElbow:jointAngle2D(points[12],points[14],points[16],aspect),
    leftKnee:jointAngle2D(points[23],points[25],points[27],aspect),
    rightKnee:jointAngle2D(points[24],points[26],points[28],aspect),
    torsoLean:Math.atan2((shoulder.x-hip.x)*aspect*rightSign,hip.y-shoulder.y)*deg,
    feetWidth:Math.abs(points[27].x-points[28].x)/Math.max(1e-6,Math.abs(points[11].x-points[12].x)),
  };
  if(Object.values(metrics).some(v=>v===null||!Number.isFinite(v)))return unknown('degenerate','部分骨段無法量測，暫停動作判斷。',now);
  metrics.armAsymmetry=Math.abs(metrics.leftArmElevation-metrics.rightArmElevation);
  const confidence=Math.min(...REQUIRED_POINTS.filter(i=>!hidden.has(i)).map(i=>Math.min(points[i].visibility,points[i].presence??1)));
  const body=bodyMetrics(data.worldLandmarks?.[0],{points,aspect,standing,target:target.body});
  if(body)for(const [k,v] of Object.entries(body))if(Number.isFinite(v))metrics[k]=v;
  const base={schema:1,source:'original-mediapipe',inputMirrored:Boolean(data.mirrored),confidence:Math.min(1,confidence),capturedAt:data.capturedAt,evaluatedAt:now,
    expiresAt:data.capturedAt+life,target,metrics:Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,round(v)])),hints:[]};
  if(!playing||frame.complete)return {...base,status:'paused',code:'positioned',message:gate.message,kind:'info',valid:false};
  if(target.phase.endsWith('transition'))return {...base,status:'transition',code:'transition',message:'動作銜接中，停留時再比較。',kind:'info',valid:false};
  // 骨架對齊比對 (pose-compare.js, issue 1445; the person: 「也換成它的」): the one correction is the joint most off against the
  // coach's own skeleton now, said by its cue; a warning (a knee caving in, a foot on the knee) goes before it; nothing more than CLOSE off is matched. No coach skeleton, nothing to compare.
  if(!compared?.rows)return {...base,...unknown('no-coach','等待教練骨架，暫停動作判斷。',now),capturedAt:data.capturedAt};
  if(compared.rows.length&&!compared.rows.some(r=>r.diff!=null)&&!compared.worst)return {...base,...unknown('degenerate','部分骨段無法量測，暫停動作判斷。',now),capturedAt:data.capturedAt};
  const worst=compared.worst,off=isOff(worst),degrees=v=>v==null?null:round(v);
  const hints=off?[{code:`joint-${worst.j.key}`,joint:worst.j.key,severity:'correction',warning:Boolean(worst.warning),confidence,measured:worst.j.share||worst.cur<0?null:degrees(worst.cur),target:worst.j.share||worst.cur<0?null:degrees(worst.tgt),error:round(worst.diff),tolerance:CLOSE,
    ttlMs:Math.max(0,base.expiresAt-now),expiresAt:base.expiresAt,message:`${worst.j.cue}。`,say:`${worst.say||worst.j.cue}。`,limb:/[左右]/.test(worst.say||worst.j.cue)?null:target.body.frontKnee?.side??target.body.tree??null /* 「前膝…」 on the second side is the other knee */}]:[];
  return {...base,score:round(compared.score),status:off?'correction':'matched',valid:true,code:off?hints[0].code:`${frame.lesson.id}-matched`,kind:off?'hint':'observed',
    message:off?hints[0].message:'很接近教練示範，保持呼吸與穩定。',hints};
}

// Require independent samples, not render frames. No old correction/praise is
// shown during a changed candidate, unknown sample, pause, transition or expiry.
export class PoseEvaluationEngine {
  constructor(){this.gap=null;/* the time between this phone's readings: kept from pose to pose */this.reset();}
  reset(){this.key=null;this.lastCapture=-Infinity;this.lastSample=-Infinity;this.candidate=null;this.count=0;this.since=0;this.confirmed=[];this.latest=null;this.raw=null;}
  update(data,frame,options={}) {
    const {now,playing=false}=options,key=frame?.lesson?feedbackKey(frame,playing):'invalid-target';
    const since=now-this.lastSample;if(since>0&&since<=READING_GAP_MAX)this.gap=since;
    if(this.key!==key||since<0||since>READING_GAP_MAX){this.reset();this.key=key;}
    if(Number.isFinite(data?.capturedAt)&&data.capturedAt<=this.lastCapture){
      this.reset();this.key=key;return this.latest=unknown('duplicate','等待新的相機關節資料。',now);
    }
    this.lastCapture=data?.capturedAt;this.lastSample=now;
    const raw=evaluatePose(data,frame,{...options,life:readingLife(now-data?.capturedAt,this.gap),activeCodes:new Set(this.confirmed)});this.raw=raw;
    if(!raw.valid){this.candidate=null;this.count=0;this.confirmed=[];return this.latest=raw;}
    const signature=raw.hints.map(h=>h.code).join('|')||raw.code;
    if(signature!==this.candidate){this.candidate=signature;this.count=1;this.since=now;}else this.count++;
    if(this.count>=3&&now-this.since>=450){this.confirmed=raw.hints.map(h=>h.code);return this.latest=raw;}
    return this.latest={...raw,status:'stabilizing',code:'stabilizing',kind:'info',valid:false,message:'正在確認動作，畫面穩定後再提供觀察。',hints:[]};
  }
  snapshot(now){
    if(!this.latest||!Number.isFinite(now)||now<this.latest.capturedAt||now>=this.latest.expiresAt)
      return unknown('unavailable-or-stale','等待新的相機關節資料。',now);
    const copy=structuredClone(this.latest);copy.hints=copy.hints.map(h=>({...h,ttlMs:Math.max(0,h.expiresAt-now)}));return copy;
  }
}
