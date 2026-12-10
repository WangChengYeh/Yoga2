import { coursePoseTarget, jointAngle2D } from './pose-evaluation.js?v=0.14.2';
import { REQUIRED_POINTS } from './pose-rules.js?v=0.14.2';
import { usableJoint } from './skeleton.js?v=0.14.2';

// Two 0–9 numbers for the learner and the AI:
//   inFrame: how far down the body the camera sees. Head and both shoulders (half body,
//            the usual phone selfie) is 5; then hips 6, knees 7, ankles 8, and 9 for every
//            joint the pose check needs (REQUIRED_POINTS: arms and feet too). Less than half:
//            1 to 4 by how many of nose and shoulders are seen.
//   match:   how close the learner's arms, elbows, torso and feet are to the coach's
//            pose at this moment of the course (image-plane angles, as pose-evaluation.js).
// match is null when the joints a measure needs are not seen.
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

export function poseScores(points,frame,aspect=1){
  if(!Array.isArray(points))return {inFrame:0,match:null,parts:{}};
  const seen=i=>usableJoint(points[i]);
  const inFrame=inFrameDigit(seen);
  if(!frame?.lesson||!Number.isFinite(frame.localTime))return {inFrame,match:null,parts:{}};
  let target;try{target=coursePoseTarget(frame);}catch{return {inFrame,match:null,parts:{}};}
  const parts={};
  const all=(...ids)=>ids.every(seen);
  if(all(11,12,23,24)){
    const shoulder=mid(points[11],points[12]),hip=mid(points[23],points[24]),down=vec(shoulder,hip,aspect);
    const rightSign=Math.sign(points[12].x-points[11].x)||1;
    const lean=Math.atan2((shoulder.x-hip.x)*aspect*rightSign,hip.y-shoulder.y)*deg;
    parts.torso=part(Math.abs(lean-target.torsoLean),30);
    for(const [side,s,e] of [['left',11,13],['right',12,14]]){
      if(!seen(e))continue;
      const elevation=angle(down,vec(points[s],points[e],aspect)),want=target[side+'ArmElevation'];
      if(elevation===null)continue;
      // One arm overhead (alternate): higher than the coach is not a mistake.
      const oneUp=want>120&&target.symmetry>60;
      parts[side+'Arm']=part(oneUp?Math.max(0,want-elevation):Math.abs(elevation-want),60);
    }
    if(target.feetWidth&&all(27,28)){
      const width=Math.abs(points[27].x-points[28].x)/Math.max(1e-6,Math.abs(points[11].x-points[12].x));
      parts.feet=part(Math.max(0,target.feetWidth-width),target.feetWidth);
    }
  }
  for(const [side,a,b,c] of [['left',11,13,15],['right',12,14,16]]){
    if(!all(a,b,c))continue;
    const elbow=jointAngle2D(points[a],points[b],points[c],aspect),want=target[side+'Elbow'];
    if(Number.isFinite(elbow))parts[side+'Elbow']=part(want>=170?Math.max(0,180-elbow-15):Math.abs(elbow-want),60);
  }
  const values=Object.values(parts);
  // The arms carry the course; without both upper arms there is no fair match number.
  const match=parts.leftArm!==undefined&&parts.rightArm!==undefined?digit(values.reduce((s,v)=>s+v,0)/values.length):null;
  return {inFrame,match,parts:Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,Math.round(v*100)/100]))};
}

// Holds the last numbers steady for the eye: a number changes only after it has
// been the same for `hold` samples in a row (about a third of a second at 10 FPS).
export class ScoreDisplay{
  constructor(hold=3){this.hold=hold;this.reset();}
  reset(){this.shown={inFrame:null,match:null};this.pending={inFrame:null,match:null};this.count={inFrame:0,match:0};}
  update(scores){
    for(const key of ['inFrame','match']){
      const value=scores?.[key]??null;
      if(value===this.shown[key]){this.count[key]=0;continue;}
      if(value===this.pending[key])this.count[key]++;else{this.pending[key]=value;this.count[key]=1;}
      if(this.count[key]>=this.hold||this.shown[key]===null){this.shown[key]=value;this.count[key]=0;}
    }
    return {...this.shown};
  }
}
