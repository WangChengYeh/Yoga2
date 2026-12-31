function trace(model,T,at){
 let m;model.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Body')m=o});
 const g=m.geometry,{position:p,skinIndex:si,skinWeight:sw}=g.attributes;
 const cloud=[],keys=[];
 for(let i=0;i<p.count;i++){
  const a=m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld);
  cloud.push([a.x*1000,a.y*1000]);
  let k=0;
  for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,k))k=j;
  keys.push(m.skeleton.bones[si.getComponent(i,k)].name);
 }
 const values={};
 for(const side of ['Right','Left']){
  const right=side==='Right';
  for(const [part,start,end,rx] of [['leg','UpLeg','Leg',/^(UpLeg|Leg)/],['arm','Arm','ForeArm',/^(Arm|ForeArm)/],['calf','Leg','Foot',/^(UpLeg|Leg|Foot)/]]){
   const a=at(side+start).multiplyScalar(1000),b=at(side+end).multiplyScalar(1000);
   const len=Math.hypot(b.x-a.x,b.y-a.y),dx=part==='arm'?(b.x-a.x)/len:0,dy=part==='arm'?(b.y-a.y)/len:-1;
   const l=part==='arm'?len:a.y-b.y;
   const vals=cloud.map(([x,y],i)=>keys[i].startsWith(side)&&rx.test(keys[i].slice(side.length))?[(dx*(x-a.x)+dy*(y-a.y))/l*100,((x-a.x)*dy-(y-a.y)*dx)*(right?1:-1)]:null);
   const edge=Array(101).fill(-Infinity);
   const index=g.index.array;
   for(let j=0;j<index.length;j+=3)for(let h=0;h<3;h++){
    const v=vals[index[j+h]],w=vals[index[j+(h+1)%3]];
    if(!v||!w||v[0]>=w[0])continue;
    for(let n=Math.max(0,Math.ceil(v[0]));n<=Math.min(100,w[0]);n++)
     edge[n]=Math.max(edge[n],v[1]+(w[1]-v[1])*(n-v[0])/(w[0]-v[0]));
   }
   values[side+part]=[a.x,a.y,l,edge];
  }
 }
 return values;
}
