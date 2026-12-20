import * as THREE from 'three';

// AI joints are projected onto a mirrored 3D plane facing the camera.
// This is an image-aligned observation, not a precise 3D body reconstruction.
export const AI_EDGES=[[0,33],[11,33],[12,33],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[29,31],[27,31],[24,26],[26,28],[28,30],[30,32],[28,32]];
export const usableJoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&Number.isFinite(p.visibility)&&p.visibility>=.65&&(p.presence===undefined||Number.isFinite(p.presence)&&p.presence>=.6);
export function aiSkeleton(poses,{brightness=null}={}) {
  const points=Array(34).fill(null);
  if(poses?.length!==1||Number.isFinite(brightness)&&brightness<32)return {points,edges:[]};
  const used=new Set(AI_EDGES.flat());
  for(const i of used){const p=poses[0]?.[i];if(usableJoint(p))points[i]=[.5-p.x,.5-p.y,.012];}
  // Point 33 (neck base) sits above the shoulder line, so neck and shoulders draw as an arc, not a T
  // (issue 285). Display only: no score or AI context reads it.
  if(points[11]&&points[12]){const m=points[11].map((v,i)=>(v+points[12][i])/2),d=Math.hypot(points[11][0]-points[12][0],points[11][1]-points[12][1]);m[1]+=NECK_RISE*d;points[33]=m;}
  const edges=AI_EDGES.filter(([a,b])=>points[a]&&points[b]);
  return {points,edges};
}
const NECK_RISE=.12;
export function skeletonFresh(capturedAt,now){return Number.isFinite(capturedAt)&&Number.isFinite(now)&&now>=capturedAt&&now-capturedAt<=1500;}

// Two instanced draw calls per skeleton: thick bones plus joint markers.
// Cylinders remain readable on mobile GPUs whose native line width is 1px.
export function createSkeletonLayer({parent,color=0x087c71,radius=.008,worldRadius=false,name='Yoga2Skeleton'}) {
  const group=new THREE.Group();group.name=name;parent.add(group);
  const material=new THREE.MeshBasicMaterial({color,depthTest:false,depthWrite:false,toneMapped:false,transparent:true,opacity:.95});
  const bones=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,6),material,128);
  const joints=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),material,128);
  bones.count=joints.count=0;bones.frustumCulled=joints.frustumCulled=false;
  bones.renderOrder=joints.renderOrder=20;group.add(bones,joints);
  bones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);joints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),direction=new THREE.Vector3(),mid=new THREE.Vector3(),scale=new THREE.Vector3(),rotation=new THREE.Quaternion(),matrix=new THREE.Matrix4(),up=new THREE.Vector3(0,1,0);
  const world=new THREE.Matrix4(),inverse=new THREE.Matrix4();
  let disposed=false;
  return {
    group,bones,joints,
    update({points,edges}) {
      if(disposed)return;
      if(worldRadius){group.updateWorldMatrix(true,false);world.copy(group.matrixWorld);inverse.copy(world).invert();}
      let count=0;const visible=new Set();
      for(const [i,j] of edges){
        if(count>=128||!points[i]||!points[j])continue;
        a.fromArray(points[i]);b.fromArray(points[j]);
        if(worldRadius){a.applyMatrix4(world);b.applyMatrix4(world);}
        direction.subVectors(b,a);
        const length=direction.length();if(!Number.isFinite(length)||length<1e-6)continue;
        rotation.setFromUnitVectors(up,direction.divideScalar(length));mid.addVectors(a,b).multiplyScalar(.5);scale.set(radius,length,radius);
        matrix.compose(mid,rotation,scale);if(worldRadius)matrix.premultiply(inverse);bones.setMatrixAt(count++,matrix);visible.add(i);visible.add(j);
      }
      bones.count=count;count=0;rotation.identity();scale.setScalar(radius*1.8);
      for(const i of visible){if(count>=128)break;a.fromArray(points[i]);if(worldRadius)a.applyMatrix4(world);matrix.compose(a,rotation,scale);if(worldRadius)matrix.premultiply(inverse);joints.setMatrixAt(count++,matrix);}
      joints.count=count;bones.instanceMatrix.needsUpdate=true;joints.instanceMatrix.needsUpdate=true;group.visible=bones.count>0;
    },
    clear(){bones.count=joints.count=0;group.visible=false;},
    dispose(){if(disposed)return;disposed=true;parent.remove(group);bones.geometry.dispose();joints.geometry.dispose();material.dispose();bones.dispose();joints.dispose();},
  };
}

// The avatar drawn with the camera's own 17 points and AI_EDGES, so both
// skeletons on the practice screen have the same points and lines. Points come
// from bone positions; nose and heels have no bone and are fixed offsets taken
// in the standing pose, carried in the Head/Foot bone so they follow it.
// Index 11 is the avatar's own LeftArm (anatomical side, like MediaPipe).
// Shoulders (11, 12) are not the arm joints: the camera's shoulder point is on the shoulder top, so
// they are the arm joint lifted SHOULDER_RISE × shoulder width along the chest's up direction, so
// they stay on the shoulder top when the arm rises or the body bends (issue 285: the joint centres
// drew the shoulder line at armpit height).
const SHOULDER_RISE=.12;
const CAMERA_POINTS=[[13,'LeftForeArm'],[14,'RightForeArm'],[15,'LeftHand'],[16,'RightHand'],[23,'LeftUpLeg'],[24,'RightUpLeg'],[25,'LeftLeg'],[26,'RightLeg'],[27,'LeftFoot'],[28,'RightFoot'],[31,'LeftToeBase'],[32,'RightToeBase']];
export function createAvatarCameraPointSource(model,parent,{boneMap={}}={}) {
  const all=[];model.traverse(o=>{if(o.isBone)all.push(o);});
  const find=name=>{const value=boneMap[name]??name;return typeof value==='string'?all.find(b=>b.name===value)||all.find(b=>b.name.endsWith(value)):all.includes(value)?value:null;};
  const world=name=>find(name)?.getWorldPosition(new THREE.Vector3());
  model.updateWorldMatrix(true,true);
  const left=world('LeftArm'),right=world('RightArm'),up=new THREE.Vector3(0,1,0),extra=[];
  const forward=left&&right?new THREE.Vector3().crossVectors(left.clone().sub(right),up).normalize():null,width=left&&right?left.distanceTo(right):0;
  const chest=find('Spine2')||find('Spine1')||find('Spine'),lift=[];
  if(chest&&width>1e-6){const q=chest.getWorldQuaternion(new THREE.Quaternion()).invert();
    for(const [i,arm] of [[11,'LeftArm'],[12,'RightArm']]){const bone=find(arm);if(bone)lift.push([i,bone,up.clone().multiplyScalar(SHOULDER_RISE*width).applyQuaternion(q)]);}}
  // The neck base (33) is the two shoulder points' middle, lifted NECK_RISE × shoulder width along the chest's up
  // direction, in every pose, as on the camera's skeleton (aiSkeleton). It was a point fixed on the Neck bone, and
  // when she raised her arms her shoulder joints rose up to 12.6 cm while the neck stayed: the shoulders drew above
  // the neck, the arc upside down (issue 285: 「肩膀位置不對，整個脖子肩膀的弧型不對」, the full test, 2026-12-14).
  const neckRise=chest&&width>1e-6?up.clone().multiplyScalar(NECK_RISE*width).applyQuaternion(chest.getWorldQuaternion(new THREE.Quaternion()).invert()):null;
  const head=find('Head');
  if(head&&forward&&width>1e-6){const nose=head.getWorldPosition(new THREE.Vector3()).addScaledVector(up,.26*width).addScaledVector(forward,.3*width);extra.push([0,head,head.worldToLocal(nose)]);}
  for(const [i,foot,toe] of [[29,'LeftFoot','LeftToeBase'],[30,'RightFoot','RightToeBase']]){
    const bone=find(foot),ankle=world(foot),tip=world(toe);if(!bone||!ankle||!tip||!forward)continue;
    const length=Math.hypot(tip.x-ankle.x,tip.z-ankle.z),heel=new THREE.Vector3(ankle.x,tip.y,ankle.z).addScaledVector(forward,-.25*length);
    extra.push([i,bone,bone.worldToLocal(heel)]);
  }
  const bones=CAMERA_POINTS.map(([i,name])=>[i,find(name)]).filter(([,b])=>b),point=new THREE.Vector3(),rise=new THREE.Vector3(),turn=new THREE.Quaternion();
  const source=()=>{
    const points=Array(34).fill(null);
    for(const [i,bone] of bones){bone.getWorldPosition(point);parent.worldToLocal(point);points[i]=[point.x,point.y,point.z];}
    for(const [i,bone,offset] of lift){bone.getWorldPosition(point);rise.copy(offset).applyQuaternion(chest.getWorldQuaternion(turn));point.add(rise);parent.worldToLocal(point);points[i]=[point.x,point.y,point.z];}
    for(const [i,bone,local] of extra){bone.updateWorldMatrix(true,false);point.copy(local);bone.localToWorld(point);parent.worldToLocal(point);points[i]=[point.x,point.y,point.z];}
    if(points[11]&&points[12]&&neckRise){rise.copy(neckRise).applyQuaternion(chest.getWorldQuaternion(turn));const base=new THREE.Vector3(...points[11]).add(new THREE.Vector3(...points[12])).multiplyScalar(.5);parent.updateWorldMatrix(true,false);const r=rise.clone().transformDirection(new THREE.Matrix4().copy(parent.matrixWorld).invert()).multiplyScalar(rise.length()/Math.max(1e-9,parent.getWorldScale(new THREE.Vector3()).x));points[33]=[base.x+r.x,base.y+r.y,base.z+r.z];}
    if(points[11]&&points[12]&&!points[33]){const m=points[11].map((v,k)=>(v+points[12][k])/2);m[1]+=NECK_RISE*Math.hypot(points[11][0]-points[12][0],points[11][1]-points[12][1]);points[33]=m;}
    return {points,edges:AI_EDGES.filter(([a,b])=>points[a]&&points[b])};
  };
  // The index fingers (19, 20) in the same frame, for 骨架對齊比對's wrist angles (issue 1445); not drawn (the 17 points stay).
  const fingers=[[19,find('LeftHandIndex1')],[20,find('RightHandIndex1')]].filter(([,b])=>b);
  source.fingers=()=>Object.fromEntries(fingers.map(([i,b])=>{b.getWorldPosition(point);parent.worldToLocal(point);return [i,[point.x,point.y,point.z]];}));
  // The arm joints in the same frame, for the full test's issue 285 check (shoulders above them).
  source.armJoints=()=>Object.fromEntries([['left','LeftArm'],['right','RightArm']].map(([k,n])=>{const b=find(n);if(!b)return [k,null];b.getWorldPosition(point);parent.worldToLocal(point);return [k,[point.x,point.y,point.z]];}));
  return source;
}
