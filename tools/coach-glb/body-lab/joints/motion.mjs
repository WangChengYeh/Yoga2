// Skin only vertices of deformable triangles. The palette is the same as
// Three.SkinnedMesh.applyBoneTransform; verify it against Three at startup.
import { Matrix4, Vector3 } from 'three';
import { rig, player, clips, frames } from './rig.mjs';
import { writeFileSync } from 'node:fs';

const {model,bones,meshes} = await rig();
const initial = bones.map(b=>b.quaternion.clone());
const rest = meshes.map(m=>m.geometry.attributes.position.clone());
const draw = player(model);
const regions = bones.map(b=>b.name);
const stride = 5;
function surface(mesh,bind) {
  const {position,skinWeight:w,skinIndex:k}=mesh.geometry.attributes;
  const {bones:links,boneInverses}=mesh.skeleton;
  const owner = links.map(b=>regions.indexOf(b.name.replace(/(Half|Slim)$/,'')));
  const I = mesh.geometry.index.array, p=position.array;
  const matrices = links.map(()=>new Matrix4()), palette=new Float64Array(16*links.length);
  const vertices=new Set(), list=[], a=new Vector3(), b=new Vector3(), c=new Vector3();
  const group=new Int32Array(position.count), rigid=new Int32Array(position.count);
  for(let i=0;i<position.count;i++){
    let best=-1;
    for(let j=0;j<4;j++) if(w.getComponent(i,j)>best){
      best=w.getComponent(i,j); group[i]=k.getComponent(i,j);
    }
    // Clavicles share their skin with the trunk; never the largest weight.
    for(let j=0;j<4;j++) if(w.getComponent(i,j)>.15 && links[k.getComponent(i,j)].name.endsWith('Shoulder')) group[i]=k.getComponent(i,j);
    rigid[i]=best>=.999999 ? group[i] : -1;
  }
  for(let f=0;f<I.length;f+=3){
    const i=I[f], j=I[f+1], l=I[f+2];
    if(mesh.material.name==='Head' && rigid[i]>=0 && rigid[i]===rigid[j] && rigid[j]===rigid[l]) continue;
    a.fromBufferAttribute(bind,i); b.fromBufferAttribute(bind,j).sub(a); c.fromBufferAttribute(bind,l).sub(a);
    const norm=b.cross(c), size=norm.lengthSq();
    if(!Number.isFinite(size)) throw Error('Nonfinite rest face');
    if(size<1e-24) continue;
    const link=group[j]===group[l]?group[j]:group[i], region=owner[link];
    if(region<0) throw Error('Unmapped '+links[link].name);
    list.push(i*3,j*3,l*3,1/size,region*stride,link*16,norm.x,norm.y,norm.z);
    vertices.add(i);vertices.add(j);vertices.add(l);
  }
  const ids=Int32Array.from(vertices), faces=Float64Array.from(list), pos=new Float64Array(p.length);
  const morphs=(mesh.geometry.morphAttributes.position||[]).map(attr=>{
    const at=[];
    for(const i of ids)for(let d=i*3;d<i*3+3;d++)if(attr.array[d]!==0)at.push(d);
    return {at:Int32Array.from(at),values:attr.array};
  });
  const shaped=p.slice();
  if(morphs.length&&!mesh.geometry.morphTargetsRelative)throw Error('Need relative shapes');
  let verified=false;
  return counts=>{
    for(let j=0;j<links.length;j++) matrices[j].multiplyMatrices(links[j].matrixWorld,boneInverses[j]).multiply(mesh.bindMatrix).toArray(palette,j*16);
    shaped.set(p);
    for(let j=0;j<morphs.length;j++){
      const gain=mesh.morphTargetInfluences[j];if(!gain)continue;
      const {at,values}=morphs[j];
      for(let l=0;l<at.length;l++)shaped[at[l]]+=gain*values[at[l]];
    }
    for(let q=0;q<ids.length;q++){
      const i=ids[q], h=i*3,x=shaped[h],y=shaped[h+1],z=shaped[h+2];
      let X=0,Y=0,Z=0;
      for(let l=i*4;l<i*4+4;l++){
        const weight=w.array[l]; if(!weight)continue;
        const d=k.array[l]*16;
        X+=weight*(palette[d]*x+palette[d+4]*y+palette[d+8]*z+palette[d+12]);
        Y+=weight*(palette[d+1]*x+palette[d+5]*y+palette[d+9]*z+palette[d+13]);
        Z+=weight*(palette[d+2]*x+palette[d+6]*y+palette[d+10]*z+palette[d+14]);
      }
      a.set(X,Y,Z).applyMatrix4(mesh.bindMatrixInverse).toArray(pos,h);
      if(!verified && !(mesh.getVertexPosition(i,a).distanceTo(b.fromArray(pos,h))<1e-6)) throw Error('Palette mismatch '+mesh.name+' '+i);
    }
    for(let j=0;j<links.length;j++)matrices[j].premultiply(mesh.bindMatrixInverse).toArray(palette,j*16);
    verified=true;
    for(let f=0;f<faces.length;f+=9){
      const i=faces[f],j=faces[f+1],l=faces[f+2],r=faces[f+4];
      const x=pos[j]-pos[i],y=pos[j+1]-pos[i+1],z=pos[j+2]-pos[i+2];
      const u=pos[l]-pos[i],v=pos[l+1]-pos[i+1],w=pos[l+2]-pos[i+2];
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
      const ratio=(nx*nx+ny*ny+nz*nz)*faces[f+3];
      if(!Number.isFinite(ratio)||ratio===0)throw Error('Invalid area '+mesh.name+' '+i/3);
      const area=Math.sqrt(ratio), weight=1/Math.sqrt(faces[f+3])*500000;
      const d=faces[f+5],X=faces[f+6],Y=faces[f+7],Z=faces[f+8];
      const dot=nx*(palette[d]*X+palette[d+4]*Y+palette[d+8]*Z)+ny*(palette[d+1]*X+palette[d+5]*Y+palette[d+9]*Z)+nz*(palette[d+2]*X+palette[d+6]*Y+palette[d+10]*Z);
      counts[r]+=weight;
      if(area<.35)counts[r+1]+=weight;
      if(area>2)counts[r+2]+=weight;
      if(dot<0)counts[r+3]+=weight;
      if(area>counts[r+4] && weight>=1)counts[r+4]=area;
    }
  };
}
const measure=meshes.map((m,i)=>surface(m,rest[i]));
const [out,part,total]=process.argv.slice(2),counts=new Float64Array(bones.length*stride);
for(const [n,clip] of clips.entries()){
  if(n%Number(total)!==Number(part))continue;
  let sampled=0;
  const stats=regions.map(()=>({angle:0,peaks:[0,0,0,0],at:[0,0,0,0]}));
  for(let i=0;i<frames(clip);i++){
    draw(clip,i);counts.fill(0);
    for(const scan of measure) scan(counts);
    sampled++;
    for(let j=0;j<bones.length;j++){
      const s=stats[j],r=j*stride;
      const angle=initial[j].angleTo(bones[j].quaternion)*180/Math.PI;
      if(!Number.isFinite(angle)||!(counts[r]>0))throw Error('Missing '+regions[j]);
      s.angle=Math.max(s.angle,Math.round(angle*100));
      for(let h=0;h<4;h++){
        const score=Math.round(h===3?counts[r+4]*1000:counts[r+h+1]/counts[r]*1000000);
        if(score>s.peaks[h]){s.peaks[h]=score;s.at[h]=i;}
      }
    }
  }
  writeFileSync(out+'/'+clip.id+'.json',JSON.stringify({frames:sampled,regions:Object.fromEntries(regions.map((name,j)=>[name,stats[j]]))}));
  console.log(clip.id,frames(clip));
}
