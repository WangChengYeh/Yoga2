// Sample all lesson holds plus peak joint excursions, including transitions.
// All distances in mm. No angle excludes a triangle from these checks.
import { readFileSync } from 'node:fs';
import { Ray, Vector3 } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { bentCoach } from '../../../tests/helpers/bent-body.js';
import { ALL_LESSONS } from '../../../src/coach/lesson/course.js';

const shared=JSON.parse(readFileSync(new URL('./data/luna-906190/peak-times.json',import.meta.url),'utf8'));
const model = await loadCharacter(process.argv[2]), coach = bentCoach(model);
coach.stand();
let mesh;
model.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'Body') mesh = o; });
const {index, attributes: {position, skinWeight, skinIndex}} = mesh.geometry;
const points = Array.from({length:position.count}, () => new Vector3());
const parts = points.map((_,i) => {
  let j=0;
  for(let k=1;k<4;k++) if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,j)) j=k;
  return mesh.skeleton.bones[skinIndex.getComponent(i,j)].name.replace(/Hand.*/, 'Hand');
});
const faces = [], edges=new Map();
for(let i=0;i<index.count;i+=3){
  const ids=Array.from(index.array.slice(i,i+3)), f={ids,p:ids.map(j=>points[j]),normal:new Vector3(),part:parts[ids[0]],neighbors:[]};
  for(let j=0;j<3;j++){
    const a=ids[j], b=ids[(j+1)%3], k=Math.min(a,b)*points.length+Math.max(a,b);
    if(edges.has(k)) f.neighbors.push(edges.get(k));
    edges.set(k,f);
  }
  faces.push(f);
}
const ray=new Ray(), hit=new Vector3(), tmp=new Vector3();
// Strict edge crossings only. Tangencies, seams and coplanar contact are excluded.
function crosses(f,g){
  for(let j=0;j<3;j++){
    const a=f.p[j], b=f.p[(j+1)%3];
    const d=tmp.subVectors(a,g.p[0]).dot(g.normal), e=tmp.subVectors(b,g.p[0]).dot(g.normal);
    if (Math.min(d,e)>-.05 || Math.max(d,e)<.05) continue;
    ray.origin.copy(a);
    ray.direction.subVectors(b,a).normalize();
    if(ray.intersectTriangle(...g.p,false,hit) && hit.distanceTo(a)>.05 && hit.distanceTo(a)<a.distanceTo(b)-.05) return true;
  }
  return false;
}
function measure(rest=false){
  points.forEach((p,i)=>mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
  const grid=new Map(), regions=new Map();
  function region(key){
    if(!regions.has(key)) regions.set(key,{fold:0,compressed:0,stretched:0,crossings:0});
    return regions.get(key);
  }
  for(const f of faces){
    const [a,b,c]=f.p;
    f.normal.subVectors(b,a).cross(tmp.subVectors(c,a));
    const area=f.normal.length()/2;
    if(!Number.isFinite(area)) throw Error('Invalid skinned surface');
    if(rest) f.area=area;
    f.normal.normalize();
    const r=region(f.part);
    if(f.area>=1){
      if(area<.35*f.area) r.compressed++;
      if(area>2*f.area) r.stretched++;
      for(const g of f.neighbors) if(g.area>=1 && area>0) r.fold=Math.max(r.fold,f.normal.angleTo(g.normal)*180/Math.PI);
    }
    for(const k of ['x','y','z']){
      f[k]=Math.min(a[k],b[k],c[k]);
      f[k+'1']=Math.max(a[k],b[k],c[k]);
    }
    // Each pair is tested in its first shared cell only.
    for(let x=Math.floor(f.x/20);x<=Math.floor(f.x1/20);x++)
      for(let y=Math.floor(f.y/20);y<=Math.floor(f.y1/20);y++)
        for(let z=Math.floor(f.z/20);z<=Math.floor(f.z1/20);z++){
          const key=x*1e6+y*1000+z;
          if(!grid.has(key)) grid.set(key,[]);
          const cell=grid.get(key);
          for(const g of cell){
            if(f.x>g.x1||g.x>f.x1||f.y>g.y1||g.y>f.y1||f.z>g.z1||g.z>f.z1) continue;
            if(Math.max(f.x,g.x)<x*20||Math.max(f.y,g.y)<y*20||Math.max(f.z,g.z)<z*20) continue;
            if(f.ids.some(i=>g.ids.includes(i))) continue;
            if(crosses(f,g)||crosses(g,f)){
              r.crossings++;
              if(g.part!==f.part) region(g.part).crossings++;
            }
          }
          cell.push(f);
        }
  }
  return regions;
}
function angles(){
  const bend=(a,b,c)=>180-coach.joint(a).sub(coach.joint(b)).angleTo(coach.joint(c).sub(coach.joint(b)))*180/Math.PI;
  const out={spine:bend('Hips','Spine2','Neck'),neck:bend('Spine2','Neck','Head')};
  for(const s of ['Left','Right']){
    out[s+'Hip']=bend('Neck',s+'UpLeg',s+'Leg');
    out[s+'Knee']=bend(s+'UpLeg',s+'Leg',s+'Foot');
    out[s+'Ankle']=bend(s+'Leg',s+'Foot',s+'ToeBase');
    out[s+'Shoulder']=180-bend('Hips',s+'Arm',s+'ForeArm');
    out[s+'Elbow']=bend(s+'Arm',s+'ForeArm',s+'Hand');
    out[s+'Wrist']=bend(s+'ForeArm',s+'Hand',s+'HandMiddle1');
  }
  return out;
}
const base=measure(true), neutral=angles();
console.log(['pose','time_s','region','fold_deg','compressed','stretched','cross_pairs','standing_pairs',...Object.keys(neutral)].join(','));
for(const l of Object.values(ALL_LESSONS)){
  const times=new Set(l.holds.map(([a,b])=>(a+b)/2)), peaks={};
  for(let t=0;t<=l.duration;t+=.5){
    coach.hold(l.id,t);
    for(const [key,value] of Object.entries(angles())){
      const delta=Math.abs(value-neutral[key]);
      if(!peaks[key]||delta>peaks[key].delta) peaks[key]={delta,t};
    }
  }
  for(const {delta,t} of Object.values(peaks)) if(delta>=5) times.add(t);
  for(const t of shared[l.id] || []) times.add(t);
  for(const t of [...times].sort((a,b)=>a-b)){
    coach.hold(l.id,t);
    const degrees=Object.values(angles()).map(v=>v.toFixed(1));
    for(const [part,r] of measure()) console.log([l.id,t,part,r.fold.toFixed(1),r.compressed,r.stretched,r.crossings,base.get(part).crossings,...degrees].join(','));
  }
}
