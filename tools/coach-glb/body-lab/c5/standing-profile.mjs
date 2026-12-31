// GLB export constraint. Use stand.mjs's reach frame, not the raw T pose.
// Intersect skinned triangle edges, avoiding a bias from uneven vertex density.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../../../../src/coach/lesson/course.js';

const refs = JSON.parse(readFileSync(new URL('./taper-sources.json', import.meta.url)));
const round = x => Math.round(x * 100) / 100;
const stations = Array.from({length: 89}, (_, i) => 520 + 5*i);
const sides = ['Left', 'Right'];

async function sample(file) {
  const model = await loadCharacter(file);
  prepareStandingCoach(model)(0, 'reach', ALL_LESSONS.reach.motion(0));
  model.updateMatrixWorld(true);
  let body;
  model.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'Body') body = o; });
  const points = Array.from({length: body.geometry.attributes.position.count}, (_, i) =>
    body.getVertexPosition(i, new Vector3()).applyMatrix4(body.matrixWorld).multiplyScalar(1000));
  // Hanging hands overlap the upper thigh in projection.
  const {skinWeight,skinIndex}=body.geometry.attributes;
  const lower=points.map((_,i)=>{
    let best=0;
    for(let j=1;j<4;j++) if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,best)) best=j;
    return /^(Hips|Spine[0-9]*|(Left|Right)(Up)?Leg(Half)?)$/.test(
      body.skeleton.bones[skinIndex.getComponent(i,best)].name);
  });
  const idx = body.geometry.index.array;
  const legs = {};
  for (const side of sides) {
    const joint = name => model.getObjectByName(side+name).getWorldPosition(new Vector3()).y*1000;
    const hip = joint('UpLeg'), knee = joint('Leg');
    const levels = refs.stationPct.map(t => hip + (knee-hip)*t/100);
    const profile = {};
    for (const h of [...stations, ...levels]) {
      let rear=-Infinity, front=-Infinity, outer=-Infinity, inner=Infinity, diagonal=-Infinity;
      for (let j=0; j<idx.length; j++) {
        const k=j%3===2 ? j-2 : j+1;
        if(!lower[idx[j]] || !lower[idx[k]]) continue;
        const a=points[idx[j]], b=points[idx[k]];
        if ((a.y<h)===(b.y<h)) continue;
        const t=(h-a.y)/(b.y-a.y);
        const x=(a.x+t*(b.x-a.x))*(side==='Left'?1:-1), z=a.z+t*(b.z-a.z);
        if (x<0) continue;
        outer=Math.max(outer,x);
        inner=Math.min(inner,x);
        diagonal=Math.max(diagonal,(x+(side==='Left'?z:-z))*Math.SQRT1_2);
        if (x<=155) {
          rear=Math.max(rear,-z);
          front=Math.max(front,z);
        }
      }
      const row={rear,front,outer,diagonal,width:outer-inner};
      assert.ok(Object.values(row).every(Number.isFinite) && row.width>0, side+' section missing at '+h);
      profile[h]=row;
    }
    const taper=levels.map(h=>round(100*profile[h].width/profile[levels[0]].width));
    const photoDifferences={};
    for (const s of Object.values(refs.samples)) {
      if (s.leg===side) photoDifferences[s.id]=taper.map((w,i)=>round(w-s.mid100[i]));
    }
    legs[side]={profile,taper,photoDifferences};
  }
  return legs;
}

// Tolerances in mm are local design limits for this candidate. Photo deltas
// are reported separately: frontal snapshots cannot set sagittal depth.
function metrics(p) {
  const max=(lo,hi,fn)=>Math.max(...stations.filter(h=>h>=lo&&h<=hi).map(fn));
  const bend=(key,lo,hi)=>max(lo,hi,h=>Math.abs(p[h][key]-(p[h-20][key]+p[h+20][key])/2));
  return {
    seatDip:max(790,865,h=>p[h].rear-p[h+20].rear),
    seatKink:bend('rear',775,890),
    thighRise:max(565,680,h=>p[h+80].front-p[h].front),
    thighKink:bend('front',565,750),
    thighReverse:max(560,725,h=>p[h].front-p[h+20].front),
    diagonalKink:bend('diagonal',560,890),
    outerKink:bend('outer',560,890),
    taperReverse:max(575,730,h=>p[h].width-p[h+20].width),
  };
}
assert.equal(process.argv.length,5,'standing-profile.mjs release.glb original-C5.glb candidate.glb');
const [live,old,next]=await Promise.all(process.argv.slice(2).map(sample));
const report={};
const errors=[];
for (const side of sides) {
  const [a,b,c]=[live,old,next].map(v=>v[side].profile);
  const [base,prior,current]=[a,b,c].map(metrics);
  const delta=(key,ref,lo,hi)=>Math.max(...stations.filter(h=>h>=lo&&h<=hi)
    .map(h=>Math.abs(c[h][key]-ref[h][key])));
  const limits={seatDip:2,seatKink:base.seatKink+2,thighRise:base.thighRise+3,
    thighKink:base.thighKink+2,thighReverse:base.thighReverse+2,
    diagonalKink:base.diagonalKink+3,outerKink:prior.outerKink+1,taperReverse:prior.taperReverse+1,
    seatOffset:5,thighOffset:5,frontBackOffset:1};
  current.seatOffset=delta('rear',a,760,900);
  current.thighOffset=delta('front',a,560,760);
  current.frontBackOffset=delta('outer',b,520,960);
  for (const [id,limit] of Object.entries(limits)) {
    if (!(current[id]<=limit)) errors.push(side+' '+id+' '+round(current[id])+' > '+round(limit));
  }
  report[side]={base,prior,current,limits,taper:next[side].taper,photoDifferences:next[side].photoDifferences,
    rows:stations.map(h=>[h,...[a,b,c].flatMap(v=>Object.values(v[h]).map(round))])};
}
console.log(JSON.stringify({errors,columns:'height_mm then release, C5, candidate each [rear,front,outer,diagonal,width] in mm',report},null,2));
if (errors.length) { console.error(errors.join('\n')); process.exitCode=1; }
