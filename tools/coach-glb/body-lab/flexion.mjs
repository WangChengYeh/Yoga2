// Run from Yoga2 root with node tools/coach-glb/body-lab/flexion.mjs MODEL.glb
import { readFileSync } from 'node:fs';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { bentCoach, holds, hinge } from '../../../tests/helpers/bent-body.js';

// Resolve the projected contour in the plane of this leg, even when turned away
// from the viewer. x along femur towards hip, y towards the folded shin, mm.
function profile({ring,bend}) {
  const a=(180-bend)*Math.PI/360, c=Math.cos(a), s=Math.sin(a);
  const line=ring.map(([u,v])=>[-u*c+v*s,-u*s-v*c]);
  const samples=[];
  for(let x=170;x>=15;x--){
    let y=Infinity;
    for(let i=0;i<line.length;i++){
      const [p,q]=line[i], [r,t]=line[(i+1)%line.length];
      if((p>x)===(r>x)) continue;
      const h=q+(t-q)*(x-p)/(r-p);
      if(h>0) y=Math.min(h,y);
    }
    // Stop at contact or a missing edge. Never bridge a hidden crease.
    if(!Number.isFinite(y)||y>x*Math.tan(a)||y>130||y<15||Math.abs(y-samples.at(-1))>4) break;
    samples.push(y);
  }
  if(samples.length<40) return {status:'review-contact',span:samples.length};
  let peak=0,drop=0;
  for(const h of samples){peak=Math.max(h,peak);drop=Math.max(drop,peak-h);}
  return {status:samples.length<90?'review-partial':'measured',span:samples.length,drop:+drop.toFixed(2)};
}
// --check compares only matching holds to the trial model. Unresolved
// contact returns 2 so the caller cannot treat unmeasurable as passing.
const check=process.argv.includes('--check');
const expected=new Map();
if(check){
  const csv=readFileSync(new URL('./data/luna-906190/flexion-trial.csv',import.meta.url),'utf8');
  for(const row of csv.trim().split(/\r?\n/).slice(1)){
    const fields=row.split(',');
    expected.set(fields.slice(0,3).join(','),fields);
  }
}
let problems=0,review=0;
const coach=bentCoach(await loadCharacter(process.argv[2]));
coach.stand();
console.log('pose,time_s,leg,bend_deg,status,visible_samples,drop_mm');
for(const {id,t} of holds()){
  coach.hold(id,t);
  for(const side of ['Left','Right']){
    const names=['UpLeg','Leg','Foot','Toe'].map(n=>side+n);
    const h=hinge(coach,names,...names.slice(0,3),[30,180]);
    if(h.bend<30) continue;
    const result=h.ring?.length && h.bend<179.9 ? profile(h) : {status:'review-plane',span:0};
    if(check){
      const key=[id,t,side].join(','), ref=expected.get(key);
      expected.delete(key);
      if(!ref || Math.abs(Number(ref[3])-h.bend)>1 || result.status!=='measured' || ref[4]!=='measured'){
        console.error('REVIEW',key,result.status);
        review++;
      }else if(result.drop>Number(ref[6])+2){
        console.error('REGRESSION',key,ref[6],'->',result.drop);
        problems++;
      }
    }
    console.log([id,t,side,h.bend.toFixed(2),result.status,result.span,result.drop??''].join(','));
  }
}

if(check){
  for(const key of expected.keys()) console.error('MISSING',key);
  process.exitCode=problems || expected.size ? 1 : review ? 2 : 0;
}
