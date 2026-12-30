import { kneeShape } from './c5.mjs';
// Use an isolated C5 instance loaded with Yoga2 loadCoachModel, before rig preparation.
export const DEFAULT_PHOTO='P01';
export const POSES=Object.freeze([
 ['P01','02 號轉身扶腰'],['P02','垂手側點步'],['P03','雙手扶腰'],['P04','單手扶腰側點步'],['P05','斜肩扶腰'],['P06','併腿扶腰'],
 ['P07','側身回望'],['P08','展披肩交叉步'],['P09','側身回眸'],['P10','高低手扶腰'],
 ['Y01','樹式','y1-tree',12],['Y02','戰士二式','y1-warrior-2',19.5],['Y03','三角式','y1-triangle',19.5],['Y04','山式','y1-mountain',0]
].map(([id,label,lesson,time])=>Object.freeze({id,label,lesson,time,baselineApproved:id===DEFAULT_PHOTO})));
const prepared=new WeakSet();
export function createPhotoStudio(model,{THREE,prepareStandingCoach,coachMotionAt}){
 if(prepared.has(model))throw Error('Use one photo studio per model');
 let mesh;
 model.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Body')mesh=o});
 const p=mesh?.geometry.attributes.position;
 if(!p||p.count!==18606||Math.abs(p.getY(1544)-.775886774)>1e-6||mesh.geometry.userData.halfJoints)throw Error('Load an unprepared Luna C5');
 prepared.add(model);
 const at=n=>model.getObjectByName(n).getWorldPosition(new THREE.Vector3());
 const pose=prepareStandingCoach(model),knees=kneeShape(model);
 const orig=p.array.slice(),rest=[];
 model.traverse(o=>rest.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone(),o.morphTargetInfluences?.slice()]));
 function reset(){
   knees.reset();
   p.array.set(orig);p.needsUpdate=true;
   for(const [o,v,q,s,m] of rest){o.position.copy(v);o.quaternion.copy(q);o.scale.copy(s);if(m)m.forEach((f,i)=>o.morphTargetInfluences[i]=f)}
   model.updateMatrixWorld(true);
 }
 const bone=n=>model.getObjectByName(n);
 const rot=(n,axis,deg)=>{
   const b=bone(n),q=b.parent.getWorldQuaternion(new THREE.Quaternion());
   b.quaternion.premultiply(q.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis,deg*Math.PI/180)).multiply(q));
   model.updateMatrixWorld(true);
 };
 const aim=(n,end,dir)=>{
   const b=bone(n),v=at(end).sub(at(n)).normalize(),q=b.parent.getWorldQuaternion(new THREE.Quaternion());
   b.quaternion.premultiply(q.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(v,new THREE.Vector3(...dir).normalize())).multiply(q));
   model.updateMatrixWorld(true);
 };
 const z=new THREE.Vector3(0,0,1),y=new THREE.Vector3(0,1,0);
 const initial=[];model.traverse(o=>{if(o.isBone)initial.push([o,o.quaternion.clone()])});

 const neutral={};initial.forEach(([o])=>neutral[o.name]=o.getWorldQuaternion(new THREE.Quaternion()));

function brace(side,[w,target]){
 const parent=bone('Spine').getWorldQuaternion(new THREE.Quaternion());
 const wrist=at('Spine').add(new THREE.Vector3(...w).multiplyScalar(.001).applyQuaternion(parent));
 const A=side+'Arm',B=side+'ForeArm',C=side+'Hand';
 const q=parent.clone().multiply(new THREE.Quaternion(...target)).multiply(parent.clone().invert()).multiply(bone(C).getWorldQuaternion(new THREE.Quaternion()));
 const a=at(A),b=at(B),c=at(C),u=wrist.clone().sub(a),d=u.length(),l=a.distanceTo(b),m=b.distanceTo(c);
 if(d>=l+m||d<=Math.abs(l-m))throw RangeError('Arm cannot reach waist');
 u.normalize();
 const offset=(d*d+l*l-m*m)/(2*d);
 const pole=b.clone().sub(a);pole.addScaledVector(u,-pole.dot(u)).normalize();
 const elbow=a.clone().addScaledVector(u,offset).addScaledVector(pole,Math.sqrt(l*l-offset*offset));
 aim(A,B,elbow.sub(a).toArray());
 aim(B,C,wrist.sub(at(B)).toArray());
 bone(C).quaternion.copy(bone(C).parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
 model.updateMatrixWorld(true);
}

 const contacts={"P01": {"Left": [[167.19214470520703, -20.540602604820396, 69.93631875074162], [-0.18490924362434066, -0.12603589747364896, 0.02532072544956092, 0.9743112362243362]]}, "P03": {"Right": [[-198.45258436695573, -26.02239425864158, 51.095712552445946], [-0.4402712658430848, 0.10257006790195715, 0.012744437138144488, 0.8918958307815704]], "Left": [[160.9644039348425, -24.851202414508183, 60.96835514563066], [-0.1852266008376301, -0.04633881328805885, 0.1431550526786798, 0.971107847572944]]}, "P04": {"Right": [[-173.83019902030208, -4.410178855604307, 40.823607413583176], [-0.3146761699410568, -0.021422266407864776, 0.18799180487349781, 0.9301500286908465]]}, "P05": {"Left": [[141.74822028101588, -15.829907050126955, 54.22272170311726], [0.11708020943737316, -0.07279881352488003, 0.39237352389703734, 0.9094149630680659]]}, "P06": {"Right": [[-193.34491891187776, -27.751991189649537, 43.18206502794635], [-0.4487749763924955, 0.042300326296593575, -0.010700182222361644, 0.8925789651675224]], "Left": [[175.45513874729286, -42.30471852123412, 54.659695429921456], [-0.19989049339557277, -0.08556518977231316, 0.20039755252534486, 0.9552817437233658]]}, "P07": {"Right": [[-176.26380709879808, -8.81129444049418, 43.29964076574231], [0.6827304362631983, 0.5423688528366367, -0.06118405900838387, -0.4857691733691965]]}, "P09": {"Right": [[-191.41511403536558, -38.40286032537988, 45.14401750397642], [0.8416847005478387, 0.3569244947928138, -0.07509222182613916, -0.39816193703291586]], "Left": [[182.39609394760524, -43.882347480243695, 56.9258287684465], [0.12522070237197258, -0.21160147127550177, -0.04056826006571731, 0.9684517589052917]]}, "P10": {"Right": [[-172.19960489985502, -4.46845823055578, 44.61615793444933], [-0.32959986836425764, -0.07153512116247338, 0.16807843586251667, 0.9262808929328858]], "Left": [[192.87887259393403, -46.62341036429955, 60.58167785090196], [-0.5105058010703942, -0.07063629739143552, -0.12941130723241842, 0.847140516162874]]}};
 function stand(id,locked){
 const primary=id==='P01';
 const [lean,roll,stance,arms,turn]={
  P01:[-2.4,-1,[[-.344,-.194,.10],[.032,0,-.11]],['low','hip'],-55],
  P02:[-2,6,[[-.34,-.39,.13],[-.01,-.04,-.06]],['low','low'],5],
  P03:[-3,4,[[-.30,-.36,.09],[.08,-.03,-.06]],['hip','hip'],0],
  P04:[3,-6,[[.065,.09,-.06],[.40,.48,.075]],['hip','low'],12],
  P05:[-3,6,[[-.28,-.32,.08],[.0,-.06,-.06]],['low','hip'],-12],
  P06:[0,0,[[.107,.056,.12],[-.105,-.058,-.10]],['hip','hip'],0],
  P07:[1,-1,[[.01,.07,-.08],[-.13,.14,.14]],['hip','drape'],-58],
  P08:[-1,1,[[.27,.44,-.235],[-.32,-.48,.31]],['fan','low'],-8],
  P09:[0,-3,[[-.39,-.25,.18],[.025,-.045,-.07]],['hip','hip'],-68],
  P10:[3,-8,[[.04,.03,-.08],[.36,.46,.18]],['hip','hip'],6]
 }[id];
 rot('Hips',z,lean);rot('Spine',z,roll-lean);rot('Neck',z,-roll*.7);
 if(turn){rot('Hips',y,turn);rot('Neck',y,-turn*.84);rot('Neck',z,primary?-12:0)}
   for(const [i,S] of ['Right','Left'].entries()){
    const sign=i?1:-1, [dx,shin,dz]=stance[i];

    const feet={P02:[-22,2],P03:[-18,3],P04:[3,23],P05:[-7,2],P06:[-5,-3],P07:[-43,-18],P08:[-11,-18],P09:[-48,-26],P10:[0,19]}[id];
    const thigh=S+'UpLeg',shinName=S+'Leg',foot=S+'Foot';
    // Rebuild each rotation from the neutral frame to keep the knee and toes tracking.
    for (const [part,end,angle,dir] of [
      [thigh,shinName,primary?(i?-24:-50):turn*.28+feet[i]*.60,[dx,-1,dz+.06]],
      [shinName,foot,primary?(i?-23:-52):turn*.28+feet[i]*.60,[shin,-1,dz-.06]],
      [foot,S+'ToeBase',primary?(i?-18:-60):feet[i],null]
    ]){
      const B=bone(part);
      const saved=initial.find(([o])=>o===B)[1];
      B.quaternion.copy(saved);
      model.updateMatrixWorld(true);
      const q=B.parent.getWorldQuaternion(new THREE.Quaternion());
      const base=neutral[part];
      const yaw=new THREE.Quaternion().setFromAxisAngle(y,angle*Math.PI/180);
      B.quaternion.copy(q.invert().multiply(yaw).multiply(base));
      model.updateMatrixWorld(true);
      const pitch=(primary?(i?36:37):17+Math.max(0,Math.min(20,(bone(foot).getWorldPosition(new THREE.Vector3()).y-.091)*460)))*Math.PI/180;
      const t=angle*Math.PI/180;
      aim(part,end,dir || [Math.sin(t),-Math.tan(pitch),Math.cos(t)]);
    }

    const dirs={
      fan:[[-.41,-1,.1],[-1,-.23,.33],[-1,-.3,.2]],
      hip:[[sign*.88,-1,-.15],[-sign*1.06,-.81,.93],[-sign*.72,-.45,.70]],
      high:[[sign*.32,1,.17],[-sign*.54,1,.16],[-sign*.75,1,.14]],
      v:[[sign*.84,1,.04],[sign*.47,1,.16],[sign*.24,1,.15]],
      drape:[[sign*.17,-1,-.04],[-sign*.08,-1,.42],[-sign*.25,-1,.26]],
      low:[[sign*.14,-1,-.06],[sign*.02,-1,.20],[sign*.04,-1,.12]],
      wave:[[sign*1,-.39,.1],[sign*.22,1,.45],[sign*.06,1,.18]],
      open:[[sign,-.48,.04],[sign,-.26,.13],[sign,-.35,.05]]
    }[arms[i]];
    if(id==='P07'&&!i||id==='P09'&&!i){dirs[0]=[-.21,-1,-.29];dirs[1]=[.56,-1,.92];dirs[2]=[1,-.26,.5]}
    if(id==='P09'&&i){dirs[0]=[.59,-1,-.27];dirs[1]=[-.75,-1,.88];dirs[2]=[-1,-.18,.17]}
    if(id==='P10'&&i){dirs[0]=[.76,-1,-.1];dirs[1]=[-.96,-1,.79];}
    if(id==='P05'&&!i){dirs[0]=[-.32,-1,.06];dirs[1]=[-.38,-1,.16];}
    if(id==='P04'&&i){dirs[0]=[.23,-1,.02];dirs[1]=[.23,-1,.17];}
    if(id==='P02'&&!i){dirs[0]=[-.21,-1,0];dirs[1]=[-.10,-1,.1];}
    if(id==='P07'&&i){dirs[0]=[.38,-1,-.12];dirs[1]=[-.14,-1,.4];}
    if(id==='P08'&&i){dirs[1]=[.35,-1,.10];dirs[2]=[.38,-1,.13];}
    if(id==='P06'){dirs[0]=[sign*.84,-1,-.12];dirs[1]=[-sign*.86,-1,.73];}
    if(id==='P03'&&!i)dirs[1]=[.91,-1,.82];
    if(id==='P08'&&!i)dirs[0]=[-.38,-1,.03];
    if(id==='P08'&&i)dirs[0]=[.43,-1,.09];
    if(primary){
    if(i){dirs[0]=[.70,-1,-.14];dirs[1]=[-1,-.75,.5];dirs[2]=[-1,-.5,-.05]}else{dirs[0]=[.03,-1,-.35];dirs[1]=[-.35,-1,.2];dirs[2]=[-.3,-1,.05]}

    }
    aim(S+'Arm',S+'ForeArm',dirs[0]);aim(S+'ForeArm',S+'Hand',dirs[1]);aim(S+'Hand',S+'HandMiddle1',dirs[2]);
   }
   if(!locked)for(const [side,value] of Object.entries(contacts[id]||{}))brace(side,value);
   model.traverse(o=>{if(o.userData.half){let h=o.userData.half;o.quaternion.fromArray(h.rest).slerp(bone(h.of).quaternion,h.share)}});
   model.updateMatrixWorld(true);

   if(primary)settleRight(model,at,THREE);else {fair(model,mesh,THREE);blendLeg(model,mesh,at,THREE,id);}
   if(!locked)refineThigh(mesh,at,THREE,id);
 }
 function apply(id=DEFAULT_PHOTO,{locked=false}={}){
   const entry=POSES.find(o=>o.id===id);
   if(!entry)throw RangeError('Unknown Luna photo pose '+id);
   reset();
   if(entry.lesson){
     pose(entry.time,entry.lesson,coachMotionAt(entry.lesson,entry.time));
     knees.apply(entry.lesson);
   }else stand(id,locked);
   model.updateMatrixWorld(true);
   const box=new THREE.Box3().setFromObject(model,true),size=box.getSize(new THREE.Vector3());
   const center=box.getCenter(new THREE.Vector3());
   const ppm=id===DEFAULT_PHOTO?920:Math.floor(Math.min(1580/size.y,980/size.x));
   if(id===DEFAULT_PHOTO)center.set(-.1,.88,0);
   return {...entry,center,ppm,width:1100,height:1760,yaw:0};
 }
 return {apply,reset};
}
// TW02 right leg only. Distances are relative to the posed hip and knee.
function settleRight(model,at,THREE){
 const hip=at('RightUpLeg'),knee=at('RightLeg'),L=hip.y-knee.y;
 const offsets=[[.20,0],[.25,0],[.33,7],[.42,9],[.51,0],[.60,-10],[.68,-16],[.78,-17],[.85,-19],[.91,-16],[.96,-8],[1,-4],[1.06,0]];
 const smooth=t=>(t=Math.min(1,Math.max(0,t)),t*t*(3-2*t));
 let mesh;model.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Body')mesh=o});
 const {position:p,normal:n}=mesh.geometry.attributes;
 const point=i=>mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
 const v=new THREE.Vector3();
 for(let i=0;i<p.count;i++){
  if(p.getX(i)>=0||p.getY(i)<.36||p.getY(i)>.78)continue;
  const a=point(i),f=(hip.y-a.y)/L;
  if(f<=offsets[0][0]||f>=1.06)continue;
  const j=offsets.findIndex(r=>r[0]>=f),[lo,d]=offsets[j-1],[hi,e]=offsets[j];
  const delta=THREE.MathUtils.lerp(d,e,(f-lo)/(hi-lo));
  const lateral=(hip.x*(1-f)+knee.x*f-a.x)/L;
  const mm=delta*smooth((lateral+.21)/.34);
  if(!mm)continue;
  // Invert the actual skinned linear map to apply the shift to the mesh.
  const mat=new THREE.Matrix3();
  v.fromBufferAttribute(p,i);
  for(let k=0;k<3;k++){
   p.setComponent(i,k,v.getComponent(k)+.001);
   const col=point(i).sub(a).multiplyScalar(1000);
   col.toArray(mat.elements,3*k);
   p.setComponent(i,k,v.getComponent(k));
  }
  v.add(new THREE.Vector3(mm*.001,0,0).applyMatrix3(mat.invert())).toArray(p.array,i*3);
 }
 p.needsUpdate=true;
}
// Fair the posed surface in world space. Join duplicate UV seam vertices
// before smoothing and use the same offsets for every copy.
function fair(model,mesh,T){
 const g=mesh.geometry,p=g.attributes.position,ix=g.index.array;
 const V=T.Vector3,idx=[],ids=new Map(),points=[],edges=[],w=[];
 const step=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
 for(let i=0;i<p.count;i++){
  const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
  const key=[x*Math.sign(p.getX(i)),y,z].map(a=>Math.round(a*1e5)).join('/');
  if(!ids.has(key)){
   ids.set(key,points.length);
   points.push(mesh.getVertexPosition(i,new V()).applyMatrix4(mesh.matrixWorld));
   edges.push(new Set());
   w.push(y<1?step((y-.46)/.09)*step((.98-y)/.13)*step((x-.025)/.05):
     .7*step((x-.08)/.11)*step((.65-x)/.11)*step((y-1.08)/.12));
  }
  idx.push(ids.get(key));
 }
 for(let j=0;j<ix.length;j+=3)for(let h=0;h<3;h++){
  const a=idx[ix[j+h]],b=idx[ix[j+(h+1)%3]];
  edges[a].add(b);edges[b].add(a);
 }
 const smooth=points.map(a=>a.clone());
 const tmp=new V();
 // Diffuse the difference between a narrow and wide smoothing kernel.
 const avg=(arr,i)=>{
  tmp.set(0,0,0);let total=0;
  for(const j of edges[i]){
   const k=1/Math.max(.003,points[i].distanceTo(points[j]));
   tmp.addScaledVector(arr[j],k);total+=k;
  }
  return total?tmp.divideScalar(total):arr[i];
 };
 let s=smooth;
 for(let j=0;j<12;j++)s=s.map((a,i)=>w[i]?a.clone().lerp(avg(s,i),.54):a);
 const delta=s.map((a,i)=>a.clone().sub(points[i]));
 for(let j=0;j<17;j++){
  const a=delta.map((v,i)=>w[i]?v.clone().lerp(avg(delta,i),.58):v);
  for(let i=0;i<a.length;i++)delta[i]=a[i];
 }
 const base=new V(),mat=new T.Matrix3();
 for(let i=0;i<p.count;i++){
  const k=idx[i];if(!w[k])continue;
  const shift=s[k].clone().sub(points[k]).addScaledVector(delta[k],-.93).multiplyScalar(w[k]).clampLength(0,.006);
  base.fromBufferAttribute(p,i);
  for(let h=0;h<3;h++){
   p.setComponent(i,h,base.getComponent(h)+.001);
   mesh.getVertexPosition(i,tmp).applyMatrix4(mesh.matrixWorld).sub(points[k]).multiplyScalar(1000).toArray(mat.elements,h*3);
   p.setComponent(i,h,base.getComponent(h));
  }
  base.add(shift.applyMatrix3(mat.invert())).toArray(p.array,i*3);
 }
 p.needsUpdate=true;
}
function blendLeg(model,mesh,at,T,id){
 const p=mesh.geometry.attributes.position,v=new T.Vector3(),mat=new T.Matrix3();
 const point=i=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);
 const step=t=>(t=Math.min(1,Math.max(0,t)),t*t*(3-2*t));
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1;
  const a=at(side+'UpLeg'),b=at(side+'Leg'),L=a.y-b.y;
  const pts=[],X=Array(111).fill(-Infinity);
  for(let i=0;i<p.count;i++){
   if(p.getX(i)*sign<=.018||p.getY(i)<.365||p.getY(i)>.855)continue;
   const pt=point(i),t=100*(a.y-pt.y)/L;
   if(t<0||t>114)continue;
   pts.push([i,pt,t]);
   const u=1000*sign*(pt.x-a.x);
   for(let j=Math.max(0,Math.floor(t)-7);j<=Math.min(110,Math.ceil(t)+7);j++)
    X[j]=Math.max(X[j],u-.42*(t-j)**2);
  }
  const offset=X.map((x,j)=>{
   if(j<15||j>101||!Number.isFinite(x))return 0;
   let total=0,n=0;
   const rad=(side==='Right'&&(id==='P07'||id==='P09'))?23:15;
   for(let d=1;d<=Math.min(rad,j-4,110-j);d++){
    const w=1-(d/rad)**2;
    if(Number.isFinite(X[j-d]+X[j+d])){total+=w*((X[j-d]+X[j+d])/2-x);n+=w}
   }
   return step((j-15)/15)*step((101-j)/13)*Math.max(-10,Math.min(10,total/Math.max(n,1)*1.28));
  });
  for(const [i,pt,t] of pts){
   if(t<=15||t>=101)continue;
   const u=1000*sign*(pt.x-a.x),m=Math.floor(t);
   const dd=T.MathUtils.lerp(offset[m],offset[m+1],t-m)*step(1-(X[m]-u)/110);
   // Broad offsets in mm along the visible side of the matched thigh.
   // Blend through the strand instead of pinching a single cross section.
   const c={
    P02:[1,-4.6,.52,.19],P03:[-1,7.1,.67,.19],P04:[-1,-2,.53,.19],
    P05:[1,-6.2,.54,.2],P06:[1,-1.6,.55,.17],
    P09:[-1,8.5,.66,.19],P10:[-1,4.5,.60,.17]
   }[id];
   let extra=0;
   if(c&&c[0]===sign){
    extra=c[1]*Math.exp(-(((t/100-c[2])/c[3])**2));
    if(id==='P09')extra-=6*Math.exp(-(((t-35)/14)**2));
    extra*=step((t-15)/14)*step((101-t)/14)*step(1-(X[m]-u)/125);
   }
   if(!dd&&!extra)continue;
   v.fromBufferAttribute(p,i);
   for(let j=0;j<3;j++){
    p.setComponent(i,j,v.getComponent(j)+.001);
    point(i).sub(pt).multiplyScalar(1000).toArray(mat.elements,3*j);
    p.setComponent(i,j,v.getComponent(j));
   }
   v.add(new T.Vector3(sign*.001*(dd+extra),0,0).applyMatrix3(mat.invert())).toArray(p.array,i*3);
  }
 }
 p.needsUpdate=true;
}
// Smooth the inside and outside of each thigh separately, including the
// knee transition. The other leg is never used as an outline substitute.
function refineThigh(mesh,at,T,id){
 const {index,attributes:{position:p,skinIndex:si,skinWeight:sw}}=mesh.geometry;
 const V=T.Vector3,world=i=>mesh.getVertexPosition(i,new V()).applyMatrix4(mesh.matrixWorld);
 const smooth=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x));
 const groups=Array.from({length:p.count},(_,i)=>{
  let k=0;for(let c=1;c<4;c++)if(sw.getComponent(i,c)>sw.getComponent(i,k))k=c;
  return mesh.skeleton.bones[si.getComponent(i,k)].name;
 });
 for(const s of ['Right','Left']){
  const a=at(s+'UpLeg'),b=at(s+'Leg'),len=a.y-b.y;
  const list=groups.map((g,i)=>{
   if(!g.startsWith(s+'UpLeg')&&!g.startsWith(s+'Leg'))return null;
   const pt=world(i);
   return [pt,(a.y-pt.y)/len*100,pt.x*1000];
  });
  const low=Array(139).fill(Infinity),high=low.map(x=>-x);
  const ix=index.array;
  for(let j=0;j<ix.length;j+=3)for(let h=0;h<3;h++){
   const v=list[ix[j+h]],w=list[ix[j+(h+1)%3]];
   if(!v||!w||v[1]>=w[1])continue;
   for(let k=Math.max(0,Math.ceil(v[1]));k<=Math.min(138,w[1]);k++){
    let x=v[2]+(k-v[1])*(w[2]-v[2])/(w[1]-v[1]);
    low[k]=Math.min(low[k],x);high[k]=Math.max(high[k],x);
   }
  }
  const shift=values=>values.map((x,j)=>{
   if(j<17||j>120||!Number.isFinite(x))return 0;
   let sum=0,total=0;
   for(let d=1;d<=Math.min(17,j-6);d++){
    const w=Math.exp(-.5*(d/9)**2);
    if(Number.isFinite(values[j-d]+values[j+d])){sum+=w*((values[j-d]+values[j+d])*.5-x);total+=w}
   }
   return smooth((j-17)/15)*smooth((120-j)/15)*Math.max(-6,Math.min(6,sum/Math.max(total,1)*1.26));
  });
  const A=shift(low),B=shift(high);
  // Side view: keep the near knee from pulling the thigh inwards.
  if(id==='P07'&&s==='Left')for(let j=20;j<115;j++)
   B[j]=1.3*Math.exp(-(((j-78)/21)**2))*smooth((115-j)/16);

  list.forEach((row,i)=>{
   if(!row)return;
   const [pt,t,x]=row;
   if(t<18||t>=120)return;
   const j=Math.floor(t),mix=arr=>T.MathUtils.lerp(arr[j],arr[j+1],t-j);
   const l=mix(low),r=mix(high);
   if(!Number.isFinite(l+r)||r-l<40)return;
   const move=T.MathUtils.lerp(mix(A),mix(B),smooth((x-l)/(r-l)));
   const v=new V().fromBufferAttribute(p,i),mat=new T.Matrix3();
   for(let h=0;h<3;h++){
    p.setComponent(i,h,v.getComponent(h)+.001);
    world(i).sub(pt).multiplyScalar(1000).toArray(mat.elements,h*3);
    p.setComponent(i,h,v.getComponent(h));
   }
   v.add(new V(move*.001,0,0).applyMatrix3(mat.invert())).toArray(p.array,i*3);
  });
 }
 p.needsUpdate=true;
}
