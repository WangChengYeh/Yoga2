// Isolate one joint in the raw GLB. All descendant influences undergo the
// same rotation, so each rest point P becomes P + (R-I) w(P-pivot).
// Pure rigid triangles preserve their area and are omitted.
import { Vector3, Matrix4, Quaternion } from 'three';
import { writeFileSync } from 'node:fs';
import { rig } from './rig.mjs';
const {bones,meshes}=await rig();
const [out,part,total]=process.argv.slice(2);
const rad=Math.PI/180;
function patch(bone) {
  const inside=new Set();
  bone.traverse(o=>inside.add(o));
  const pivot=bone.getWorldPosition(new Vector3()), list=[];
  let area=0;
  for(const mesh of meshes){
    const {position:p,skinIndex:k,skinWeight:w}=mesh.geometry.attributes;
    const I=mesh.geometry.index.array, links=mesh.skeleton.bones;
    const weights=new Float64Array(p.count);
    for(let i=0;i<p.count;i++){
      for(let j=0;j<4;j++) if(inside.has(links[k.getComponent(i,j)]))weights[i]+=w.getComponent(i,j);
      if(!Number.isFinite(weights[i])||weights[i]>1.00001||weights[i]<0)throw Error('Bad influence');
    }
    const point=i=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.bindMatrix).sub(pivot);
    for(let t=0;t<I.length;t+=3){
      const i=I[t],j=I[t+1],l=I[t+2];
      if(Math.min(weights[i],weights[j],weights[l])>=.999999 || Math.max(weights[i],weights[j],weights[l])<=.000001)continue;
      const a=point(i),b=point(j),c=point(l),u=b.clone().sub(a),v=c.clone().sub(a);
      const size=u.clone().cross(v).length();
      if(size<1e-12)continue;
      const x=b.multiplyScalar(weights[j]).sub(a.multiplyScalar(weights[i]));
      const y=c.multiplyScalar(weights[l]).sub(a);
      list.push(...u.toArray(),...v.toArray(),...x.toArray(),...y.toArray(),size);
      area+=size;
    }
  }
  if(!area && bone.name!=='Hips')throw Error('Empty '+bone.name);
  return {e:Float64Array.from(list),area};
}

function stress({e,area},M){
  const a=M[0]-1,b=M[4],c=M[8],d=M[1],f=M[5]-1,g=M[9],h=M[2],l=M[6],m=M[10]-1;
  let crushed=0,stretched=0;
  for(let i=0;i<e.length;i+=13){
    const x=e[i+6],y=e[i+7],z=e[i+8],r=e[i+9],s=e[i+10],t=e[i+11];
    const X=e[i]+a*x+b*y+c*z,Y=e[i+1]+d*x+f*y+g*z,Z=e[i+2]+h*x+l*y+m*z;
    const U=e[i+3]+a*r+b*s+c*t,V=e[i+4]+d*r+f*s+g*t,W=e[i+5]+h*r+l*s+m*t;
    const A=Y*W-Z*V,B=Z*U-X*W,C=X*V-Y*U;
    const norm=A*A+B*B+C*C,S=e[i+12];
    if(!Number.isFinite(norm))throw Error('Nonfinite stress');
    if(norm<.35*.35*S*S)crushed+=S;
    if(norm>4*S*S)stretched+=S;
  }
  return [Math.round(1e6*crushed/area),Math.round(1e6*stretched/area)];
}

for(const [j,bone] of bones.entries()){
  if(j%Number(total)!==Number(part))continue;
  const q=bone.getWorldQuaternion(new Quaternion()), surface=patch(bone), matrix=new Matrix4();
  // Root rotation is rigid: check its determinant in every direction.
  const bins=[],axes=Array.from({length:360},(_,i)=>new Vector3(Math.cos(i*rad),0,Math.sin(i*rad)).applyQuaternion(q).normalize());
  for(let bend=0;bend<=180;bend++){
    const row=[0,0,0,0,0];
    for(let i=0;i<360;i++){
      matrix.makeRotationAxis(axes[i],bend*rad);
      row[4]++;
      if(!surface.area){
        if(!(Math.abs(matrix.determinant()-1)<1e-10))throw Error('Root rotation');
        continue;
      }
      const pair=stress(surface,matrix.elements);
      for(let k=0;k<2;k++)if(pair[k]>row[k]){row[k]=pair[k];row[k+2]=i;}
    }
    bins.push(row);
  }
  writeFileSync(out+'/joint-'+bone.name+'.json',JSON.stringify({faces:surface.e.length/13,bins}));
  console.log(bone.name,surface.e.length/13);
}
