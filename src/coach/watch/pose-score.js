import { coursePoseTarget, jointAngle2D, trunkError, hiddenNow } from './pose-evaluation.js?v=0.20.116';
import { atEdge } from './framing-hint.js?v=0.20.116';
import { REQUIRED_POINTS, sidePoints } from './pose-rules.js?v=0.20.116';
import { bodyMetrics, bodyChecks } from './pose-body.js?v=0.20.116';
import { usableJoint, seenHidden } from './seen.js?v=0.20.116';

// Two 0–9 numbers for the learner and the AI:
//   inFrame: how far down the body the camera sees. Head and both shoulders (half body,
//            the usual phone selfie) is 5; then hips 6, knees 7, ankles 8, and 9 for every
//            joint the pose check needs (REQUIRED_POINTS: arms and feet too). Less than half:
//            1 to 4 by how many of nose and shoulders are seen.
//   match:   how much of the coach's pose at this moment the learner does (arms, elbows, torso, feet; knees, fold and
//            turn by pose-body.js): standing still while she moves is near 0, half way about half, like her 9.
// match always has a number (the person, 2026-12-12: 「像教練的值不能是 - 要有值」) and compares only
// what is in the picture: what is not seen is 在鏡頭's business (「沒看到的部分算'在鏡頭', 這裡算的是
// 有在鏡頭的比對狀況」). Head and shoulders only: the shoulder line against the coach's lean. No person: 0.
const deg=180/Math.PI;
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const vec=(a,b,aspect)=>[(b.x-a.x)*aspect,b.y-a.y];
function angle(u,v){const l=Math.hypot(...u)*Math.hypot(...v);return l>1e-8?Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/l)))*deg:null;}
// One part: how far off (error) beside how far the coach is from standing there (asked), in degrees. Standing still is 0
// where she moves, and a little off (a person, and the camera) is still right.
// Every part used to count the same: the straight elbows and the upright back nobody has to do anything for gave a person
// who only stood there 5 to 8 (issue 903). Now a part counts by how much is asked of it, or by how wrong it is.
const FREE=8,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function part(error,asked,{full=clamp(asked,45,120),still=60}={}){
  const zero=asked>15?full:still,free=Math.min(FREE,zero*.25);
  return {score:clamp(1-(error-free)/(zero-free),0,1),weight:.1+Math.min(1,Math.max(asked,error-free,0)/zero)};
}
// The mean, pulled down by the part least like the coach: one arm left hanging is not nearly right.
const LEAST=.25;
// The part the person is to fix first (issue 1445, from the 骨架對齊比對 page: one worst joint, circled, its degrees):
// its name, the landmarks it is drawn round (the person's own left = MediaPipe 11), and the coach's and the person's numbers.
export const PART_NAMES=Object.freeze({leftArm:'左手臂',rightArm:'右手臂',leftElbow:'左手肘',rightElbow:'右手肘',torso:'上身',feet:'雙腳',shoulders:'肩膀',
  'fold-more':'前彎','squat-deeper':'下蹲','left-knee-bend':'左膝','right-knee-bend':'右膝','twist-direction':'扭轉'});
const BODY_JOINTS={hips:[23,24],knees:[25,26],leftKnee:[25],rightKnee:[26],shoulders:[11,12]};
/** The part least like the coach (lowest score, below 1), with where it is and by how much: null when every part is right. */
export function focusOf(parts,detail={},advice={}){
  const low=Object.entries(parts).filter(([,p])=>p.score<1).sort((a,b)=>a[1].score-b[1].score)[0];
  if(!low)return null;
  const [part,p]=low,d=detail[part]||{},r=v=>Number.isFinite(v)?Math.round(v):null;
  return {part,name:PART_NAMES[part]||part,advice:advice[part]??null,score:Math.round(p.score*100)/100,joints:d.joints||[],want:r(d.want),you:r(d.you),off:r(d.off),unit:d.unit||'°'};
}
export function together(parts){
  const list=Object.values(parts);if(!list.length)return 0;
  const weight=list.reduce((s,p)=>s+p.weight,0),mean=list.reduce((s,p)=>s+p.score*p.weight,0)/weight;
  const least=Math.min(...list.map(p=>1-(1-p.score)*Math.min(1,p.weight)));
  return mean*(1-LEAST)+least*LEAST;
}
export const digit=v=>Math.max(0,Math.min(9,Math.round(v*9)));
// The steps below half body: nose, left shoulder, right shoulder.
export function inFrameDigit(seen){
  const top=[0,11,12].filter(seen).length;
  if(top<3)return top===0?0:top+1;
  if(REQUIRED_POINTS.every(seen))return 9;
  let level=5;
  for(const pair of [[23,24],[25,26],[27,28]]){if(pair.every(seen))level++;else break;}
  return Math.min(level,8);
}

// For the AI when a number is low: which needed joints the camera does not see (inFrame below 9),
// and the part least like the coach with what to change (match 6 or lower). The person's own left and right.
const JOINT_NAMES={0:'頭',11:'左肩',12:'右肩',13:'左手肘',14:'右手肘',15:'左手腕',16:'右手腕',23:'左髖',24:'右髖',25:'左膝',26:'右膝',27:'左腳踝',28:'右腳踝',31:'左腳尖',32:'右腳尖'};
export const LOW_MATCH=6;
// Standing: the arms hang about 11° out, the ankles are 0.8 of the shoulders apart.
const HANGING=11,TOGETHER=.8;
export function missingJoints(seen){return [...new Set(REQUIRED_POINTS.filter(i=>!seen(i)).map(i=>JOINT_NAMES[i]).filter(Boolean))];}
// world: the camera's 3D joints (worldLandmarks), for folds, squats, twists and lunges (pose-body.js).
// standing: how this person looks standing to this phone (Standing, pose-body.js).
export function poseScores(points,frame,aspect=1,world=null,standing=null){
  if(!Array.isArray(points))return {inFrame:0,match:0,parts:{},missing:['全身'],worst:null};
  const seen=i=>usableJoint(points[i]);
  let hidden=null;try{hidden=hiddenNow(frame);}catch{/* no lesson: nothing is hidden */}
  const near=frame?.lesson?.side?sidePoints(points):null; // on the floor the body hides the far arm and leg: the near ones count for them (pose-rules.js)
  const counts=i=>{const at=near&&i>10&&!near.includes(i)?(i%2?i+1:i-1):i;return hidden?.has(at)?seenHidden(points[at]):seen(at);},whole=inFrameDigit(counts),cut=whole===9?(near||REQUIRED_POINTS).filter(i=>atEdge(points[i])):[]; // 在鏡頭: as the pose check counts (one rule): what lies at the picture's edge is not in it
  const inFrame=cut.length?8:whole,lacks=()=>cut.length?missingJoints(i=>!cut.includes(i)):inFrame<9?missingJoints(counts):[];
  if(!frame?.lesson||!Number.isFinite(frame.localTime))return {inFrame,match:0,parts:{},missing:lacks(),worst:null};
  let target;try{target=coursePoseTarget(frame);}catch{return {inFrame,match:0,parts:{},missing:lacks(),worst:null};}
  const parts={},advice={},detail={};
  const all=(...ids)=>ids.every(seen);
  const ASKED={'fold-more':()=>target.body.fold,'squat-deeper':()=>180-target.body.knee,'twist-direction':()=>Math.abs(target.body.twist)};
  for(const [code,where,you,want,error,,,message] of bodyChecks(target.body,bodyMetrics(world,{points,aspect,standing,target:target.body}))){const asked=ASKED[code]?.()??180-want;parts[code]=part(error,asked,{full:asked});advice[code]=message.split('，')[0];detail[code]={joints:BODY_JOINTS[where]||[],want,you,off:error};}
  const arms=target.body.armsInPicture;
  const hips=all(23,24);
  if(all(11,12)){
    // Down the body: shoulders to hips. Half body (the phone held close, 在鏡頭 5, no hips in view):
    // square to the shoulder line, pointing down the picture, so the arms still get a number.
    let down;
    if(hips&&target.body.fold===null&&target.body.knee===null){
      const shoulder=mid(points[11],points[12]),hip=mid(points[23],points[24]);down=vec(shoulder,hip,aspect);
      const rightSign=Math.sign(points[12].x-points[11].x)||1;
      const lean=Math.atan2((shoulder.x-hip.x)*aspect*rightSign,hip.y-shoulder.y)*deg;
      detail.torso={joints:[11,12,23,24],want:target.torsoLean,you:lean,off:trunkError(lean,target)};
      parts.torso=part(trunkError(lean,target),Math.abs(target.torsoLean),{full:Math.max(16,Math.abs(target.torsoLean)),still:30});
      advice.torso=Math.abs(target.torsoLean)<5?'上身打直':Math.abs(lean)<Math.abs(target.torsoLean)?'上身再多傾一點':'上身少傾一點';
    }else{const [x,y]=vec(points[11],points[12],aspect);down=x>=0?[-y,x]:[y,-x];if(down[1]<0)down=[-down[0],-down[1]];}
    for(const [side,s,e] of [['left',11,13],['right',12,14]]){
      if(!arms||!seen(e))continue;
      const elevation=angle(down,vec(points[s],points[e],aspect)),want=target[side+'ArmElevation'];
      if(elevation===null)continue;
      // One arm overhead (alternate): higher than the coach is not a mistake.
      const oneUp=want>120&&target.symmetry>60;
      detail[side+'Arm']={joints:[s,e],want,you:elevation,off:oneUp?Math.max(0,want-elevation):Math.abs(elevation-want)};
      parts[side+'Arm']=part(oneUp?Math.max(0,want-elevation):Math.abs(elevation-want),Math.max(0,want-HANGING));
      advice[side+'Arm']=`${side==='left'?'左':'右'}手臂${elevation<want?'再舉高一點':'放低一點'}`;
    }
    if(hips&&target.feetWidth&&all(27,28)){
      const width=Math.abs(points[27].x-points[28].x)/Math.max(1e-6,Math.abs(points[11].x-points[12].x));
      detail.feet={joints:[27,28],want:target.feetWidth*100,you:width*100,off:Math.max(0,target.feetWidth-width)*100,unit:'%'};
      parts.feet=part(Math.max(0,target.feetWidth-width)/Math.max(.1,target.feetWidth-TOGETHER)*60,60,{full:60});
      advice.feet='雙腳再張開一點';
    }
  }
  for(const [side,a,b,c] of [['left',11,13,15],['right',12,14,16]]){
    if(!arms||!all(a,b,c))continue;
    const elbow=jointAngle2D(points[a],points[b],points[c],aspect),want=target[side+'Elbow'];
    if(Number.isFinite(elbow)){detail[side+'Elbow']={joints:[b],want,you:elbow,off:want>=170?Math.max(0,180-elbow-15):Math.abs(elbow-want)};parts[side+'Elbow']=part(want>=170?Math.max(0,180-elbow-15):Math.abs(elbow-want),180-want);advice[side+'Elbow']=`${side==='left'?'左':'右'}手肘${want>=170||elbow<want?'再伸直一點':'再彎一點'}`;}
  }
  // Only the shoulders in view (the phone held close): the shoulder line, tilted like the coach's lean.
  if(!Object.keys(parts).length&&all(11,12)){
    const rightSign=Math.sign(points[12].x-points[11].x)||1;
    const tilt=Math.atan2((points[11].y-points[12].y)*rightSign,Math.abs(points[12].x-points[11].x)*aspect)*deg;
    detail.shoulders={joints:[11,12],want:target.chestLean,you:tilt,off:Math.abs(tilt-target.chestLean)};parts.shoulders=part(Math.abs(tilt-target.chestLean),Math.abs(target.chestLean),{full:30,still:30});advice.shoulders=Math.abs(target.torsoLean)<5?'肩膀放平':'肩膀跟著教練傾斜';
  }
  const round=v=>Math.round(v*100)/100;
  // The arms carry the course; without both upper arms there is no fair match number.
  // When the pose bends or turns, the 3D body measures carry it instead.
  const match=digit(together(parts));
  // Both sides about as far off the same way: one advice for both (雙手臂…).
  const both=key=>{const m=key.match(/^(left|right)(Arm|Elbow)$/);if(!m)return advice[key];const other=(m[1]==='left'?'right':'left')+m[2];
    return parts[other]!==undefined&&Math.abs(parts[other].score-parts[key].score)<.1&&advice[other]?.slice(1)===advice[key].slice(1)?'雙'+advice[key].slice(1):advice[key];};
  const focus=focusOf(parts,detail,{...advice,...Object.fromEntries(Object.keys(advice).map(k=>[k,both(k)]))});
  const low=match<=LOW_MATCH&&focus?[focus.part]:null;
  return {inFrame,match,parts:Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,round(v.score)])),
    missing:lacks(),worst:low?{part:low[0],advice:both(low[0])}:null,focus};
}

/** One more look at how this person looks standing, if the lesson has her standing now (never on the mat, seen from the side). */
export function learnStanding(standing,points,frame,aspect=1){
  if(frame?.lesson?.side)return;
  let target;try{target=coursePoseTarget(frame).body;}catch{return;}
  standing.see(points,aspect,target);
}

// Holds the last numbers steady for the eye without lagging behind her (issue 220: the numbers
// were seconds behind). A jump of 2 or more shows at once; a change of 1 (two neighbouring digits
// the pose sits between) shows after `hold` samples in a row near it. Before, every change waited
// for the exact same number `hold` times in a row: while she moved it never came, and the number
// stayed frozen until she stood still (3 samples = 1 s at the default 3 FPS, more when busy).
export class ScoreDisplay{
  constructor(hold=2){this.hold=hold;this.reset();}
  reset(){this.shown={inFrame:null,match:null};this.count={inFrame:0,match:0};}
  update(scores){
    for(const key of ['inFrame','match']){
      const value=scores?.[key]??null,shown=this.shown[key];
      if(value===shown){this.count[key]=0;continue;}
      if(shown===null||value===null||Math.abs(value-shown)>=2){this.shown[key]=value;this.count[key]=0;continue;}
      if(++this.count[key]>=this.hold){this.shown[key]=value;this.count[key]=0;}
    }
    return {...this.shown,...(scores?.wrong?{wrong:true}:{})}; // the pose is wrong: an X at once, gone at once (pose-compare.js)
  }
}
