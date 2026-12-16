import { coursePoseTarget, jointAngle2D } from './pose-evaluation.js?v=0.17.115';
import { REQUIRED_POINTS } from './pose-rules.js?v=0.17.115';
import { bodyMetrics, bodyChecks } from './pose-body.js?v=0.17.115';
import { usableJoint } from './skeleton.js?v=0.17.115';

// Two 0–9 numbers for the learner and the AI:
//   inFrame: how far down the body the camera sees. Head and both shoulders (half body,
//            the usual phone selfie) is 5; then hips 6, knees 7, ankles 8, and 9 for every
//            joint the pose check needs (REQUIRED_POINTS: arms and feet too). Less than half:
//            1 to 4 by how many of nose and shoulders are seen.
//   match:   how close the learner's arms, elbows, torso and feet are to the coach's
//            pose at this moment of the course (image-plane angles, as pose-evaluation.js).
// match always has a number (the person, 2026-12-12: 「像教練的值不能是 - 要有值」) and compares only
// what is in the picture: what is not seen is 在鏡頭's business (「沒看到的部分算'在鏡頭', 這裡算的是
// 有在鏡頭的比對狀況」). Head and shoulders only: the shoulder line against the coach's lean. No person: 0.
const deg=180/Math.PI;
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const vec=(a,b,aspect)=>[(b.x-a.x)*aspect,b.y-a.y];
function angle(u,v){const l=Math.hypot(...u)*Math.hypot(...v);return l>1e-8?Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/l)))*deg:null;}
const part=(error,full)=>Math.max(0,1-error/full);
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
export function missingJoints(seen){return [...new Set(REQUIRED_POINTS.filter(i=>!seen(i)).map(i=>JOINT_NAMES[i]).filter(Boolean))];}
// world: the camera's 3D joints (worldLandmarks), for folds, squats, twists and lunges (pose-body.js).
export function poseScores(points,frame,aspect=1,world=null){
  if(!Array.isArray(points))return {inFrame:0,match:0,parts:{},missing:['全身'],worst:null};
  const seen=i=>usableJoint(points[i]);
  const inFrame=inFrameDigit(seen);
  if(!frame?.lesson||!Number.isFinite(frame.localTime))return {inFrame,match:0,parts:{},missing:inFrame<9?missingJoints(seen):[],worst:null};
  let target;try{target=coursePoseTarget(frame);}catch{return {inFrame,match:0,parts:{},missing:inFrame<9?missingJoints(seen):[],worst:null};}
  const parts={},advice={};
  const all=(...ids)=>ids.every(seen);
  for(const [code,,,,error,,,message] of bodyChecks(target.body,bodyMetrics(world))){parts[code]=part(error,60);advice[code]=message.split('，')[0];}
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
      parts.torso=part(Math.abs(lean-target.torsoLean),30);
      advice.torso=Math.abs(target.torsoLean)<5?'上身打直':Math.abs(lean)<Math.abs(target.torsoLean)?'上身再多傾一點':'上身少傾一點';
    }else{const [x,y]=vec(points[11],points[12],aspect);down=x>=0?[-y,x]:[y,-x];if(down[1]<0)down=[-down[0],-down[1]];}
    for(const [side,s,e] of [['left',11,13],['right',12,14]]){
      if(!arms||!seen(e))continue;
      const elevation=angle(down,vec(points[s],points[e],aspect)),want=target[side+'ArmElevation'];
      if(elevation===null)continue;
      // One arm overhead (alternate): higher than the coach is not a mistake.
      const oneUp=want>120&&target.symmetry>60;
      parts[side+'Arm']=part(oneUp?Math.max(0,want-elevation):Math.abs(elevation-want),60);
      advice[side+'Arm']=`${side==='left'?'左':'右'}手臂${elevation<want?'再舉高一點':'放低一點'}`;
    }
    if(hips&&target.feetWidth&&all(27,28)){
      const width=Math.abs(points[27].x-points[28].x)/Math.max(1e-6,Math.abs(points[11].x-points[12].x));
      parts.feet=part(Math.max(0,target.feetWidth-width),target.feetWidth);
      advice.feet='雙腳再張開一點';
    }
  }
  for(const [side,a,b,c] of [['left',11,13,15],['right',12,14,16]]){
    if(!arms||!all(a,b,c))continue;
    const elbow=jointAngle2D(points[a],points[b],points[c],aspect),want=target[side+'Elbow'];
    if(Number.isFinite(elbow)){parts[side+'Elbow']=part(want>=170?Math.max(0,180-elbow-15):Math.abs(elbow-want),60);advice[side+'Elbow']=`${side==='left'?'左':'右'}手肘${want>=170||elbow<want?'再伸直一點':'再彎一點'}`;}
  }
  // Only the shoulders in view (the phone held close): the shoulder line, tilted like the coach's lean.
  if(!Object.keys(parts).length&&all(11,12)){
    const rightSign=Math.sign(points[12].x-points[11].x)||1;
    const tilt=Math.atan2((points[11].y-points[12].y)*rightSign,Math.abs(points[12].x-points[11].x)*aspect)*deg;
    parts.shoulders=part(Math.abs(tilt-target.torsoLean),30);advice.shoulders=Math.abs(target.torsoLean)<5?'肩膀放平':'肩膀跟著教練傾斜';
  }
  const values=Object.values(parts);
  // The arms carry the course; without both upper arms there is no fair match number.
  // When the pose bends or turns, the 3D body measures carry it instead.
  const match=values.length?digit(values.reduce((s,v)=>s+v,0)/values.length):0;
  // Both sides about as far off the same way: one advice for both (雙手臂…).
  const both=key=>{const m=key.match(/^(left|right)(Arm|Elbow)$/);if(!m)return advice[key];const other=(m[1]==='left'?'right':'left')+m[2];
    return parts[other]!==undefined&&Math.abs(parts[other]-parts[key])<.1&&advice[other]?.slice(1)===advice[key].slice(1)?'雙'+advice[key].slice(1):advice[key];};
  const low=values.length&&match<=LOW_MATCH?Object.entries(parts).sort((a,b)=>a[1]-b[1])[0]:null;
  return {inFrame,match,parts:Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,Math.round(v*100)/100])),
    missing:inFrame<9?missingJoints(seen):[],worst:low?{part:low[0],advice:both(low[0])}:null};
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
    return {...this.shown};
  }
}
