import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { aiSkeleton, AI_EDGES, skeletonFresh, createSkeletonLayer, createAvatarCameraPointSource } from '../src/coach/watch/skeleton.js';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
const points=()=>Array.from({length:33},(_,i)=>({x:.25+(i%3)*.2,y:.1+(i%5)*.15,z:0,visibility:.99,presence:.99}));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
test('AI projection mirrors once and flips video Y into the skeleton plane, with a derived shoulder center',()=>{
  const p=points(),r=aiSkeleton([p]);assert.equal(r.edges.length,AI_EDGES.length);
  near(r.points[15][0],.5-p[15].x);near(r.points[15][1],.5-p[15].y);
  near(r.points[33][0],(.5-p[11].x+.5-p[12].x)/2);assert.equal(r.points[15][2],.012);
});
test('missing people, multiple people and dark frames never invent a skeleton',()=>{
  for(const poses of [[],[points(),points()],undefined])assert.equal(aiSkeleton(poses).edges.length,0);
  assert.equal(aiSkeleton([points()],{brightness:12}).edges.length,0);
});
test('each uncertain/out-of-frame joint independently removes its connected bones',()=>{
  for(const index of new Set(AI_EDGES.flat().filter(i=>i<33))) {
    for(const change of [{visibility:.1},{presence:.1},{x:NaN},{y:1.1}]){
      const p=points();Object.assign(p[index],change);const r=aiSkeleton([p]);
      assert.equal(r.points[index],null);assert.ok(r.edges.every(([a,b])=>a!==index&&b!==index));
    }
  }
});
test('hidden wrists do not suppress clear legs; shoulders must be visible before creating a neck',()=>{
  const p=points();p[15].visibility=0;const r=aiSkeleton([p]);
  assert.ok(r.edges.some(([a,b])=>a===25&&b===27));assert.ok(!r.edges.some(e=>e.includes(15)));
  p[11].visibility=0;const noNeck=aiSkeleton([p]);assert.equal(noNeck.points[33],null);assert.ok(!noNeck.edges.some(e=>e.includes(33)));
});
test('skeleton expires after 1500ms, and malformed or future timestamps cannot pass freshness',()=>{
  assert.equal(skeletonFresh(100,1600),true);assert.equal(skeletonFresh(100,1601),false);
  assert.equal(skeletonFresh(200,100),false);assert.equal(skeletonFresh(NaN,100),false);
});
test('instanced bone endpoints match predicted joints, including the mirrored/scaled/rotated scene parent',()=>{
  const parent=new THREE.Mesh();parent.position.set(1.2,.8,-.4);parent.scale.set(1.4,2.2,1);parent.rotation.y=.6;
  const layer=createSkeletonLayer({parent,radius:.0035});const pose={points:[[.3,.1,.012],[-.2,.4,.012]],edges:[[0,1]]};layer.update(pose);
  assert.equal(layer.bones.count,1);assert.equal(layer.joints.count,2);
  const matrix=new THREE.Matrix4();layer.bones.getMatrixAt(0,matrix);parent.updateMatrixWorld(true);
  const start=new THREE.Vector3(0,-.5,0).applyMatrix4(matrix).applyMatrix4(parent.matrixWorld);
  const end=new THREE.Vector3(0,.5,0).applyMatrix4(matrix).applyMatrix4(parent.matrixWorld);
  const expectedStart=new THREE.Vector3(...pose.points[0]).applyMatrix4(parent.matrixWorld),expectedEnd=new THREE.Vector3(...pose.points[1]).applyMatrix4(parent.matrixWorld);
  assert.ok(start.distanceTo(expectedStart)<1e-6);assert.ok(end.distanceTo(expectedEnd)<1e-6);
  assert.equal(layer.bones.material.depthTest,false);layer.dispose();
});
test('zero-length bones and missing points are skipped; clearing and disposal release all owned resources',()=>{
  const parent=new THREE.Group(),layer=createSkeletonLayer({parent});
  layer.update({points:[[0,0,0],[0,0,0],null],edges:[[0,1],[1,2]]});assert.equal(layer.bones.count,0);
  layer.update({points:[[0,0,0],[1,1,0]],edges:[[0,1]]});assert.equal(layer.group.visible,true);
  layer.clear();assert.equal(layer.group.visible,false);assert.equal(layer.bones.count,0);
  let released=0;for(const r of [layer.bones.geometry,layer.joints.geometry,layer.bones.material])r.addEventListener('dispose',()=>released++);
  layer.dispose();layer.dispose();assert.equal(released,3);assert.equal(parent.children.length,0);
});
test('real Luna rig gives the 17 camera points and follows standing/reach/side/open animations in the same parent space',async()=>{
  const model=await loadCharacter(),stage=new THREE.Group();stage.add(model);const pose=prepareStandingCoach(model),source=createAvatarCameraPointSource(model,stage);
  pose(0);let r=source();assert.equal(r.edges.length,AI_EDGES.length);assert.equal(r.points.filter(Boolean).length,new Set(AI_EDGES.flat()).size);
  const feet=[r.points[27].slice(),r.points[28].slice()];
  for(const [movement,time] of [['reach',8],['side',10],['side',22],['open',10]]){
    pose(time,movement);r=source();assert.ok(r.points.filter(Boolean).flat().every(Number.isFinite));
    for(let i=0;i<3;i++)for(const [n,foot] of [[27,feet[0]],[28,feet[1]]])assert.ok(Math.abs(r.points[n][i]-foot[i])<.001,`${movement}: a foot moved`);
    if(movement==='reach'){assert.ok(r.points[15][1]>r.points[0][1]);assert.ok(r.points[16][1]>r.points[0][1]);}
  }
  pose(8,'reach');const before=source().points.map(p=>p&&p.slice());stage.position.set(-1,0,.5);stage.updateMatrixWorld(true);const after=source();
  for(let i=0;i<before.length;i++)if(before[i])for(let k=0;k<3;k++)near(before[i][k],after.points[i][k]);
});
test('an unsupported rig returns only available points rather than origin placeholders',()=>{
  const model=new THREE.Group(),hips=new THREE.Bone();hips.name='Hips';model.add(hips);
  const r=createAvatarCameraPointSource(model,model)();assert.equal(r.edges.length,0);assert.equal(r.points.filter(Boolean).length,0);
});

test('AI bones and round joints keep coach-sized thickness across camera crop sizes',()=>{
  for(const [width,height] of [[.4,.6],[1.4,2.2],[3,4]]){
    const parent=new THREE.Mesh();parent.scale.set(width,height,1);parent.rotation.y=.5;
    const layer=createSkeletonLayer({parent,radius:.008,worldRadius:true});
    layer.update({points:[[.1,.1,.012],[-.2,.4,.012]],edges:[[0,1]]});parent.updateMatrixWorld(true);
    const instance=new THREE.Matrix4(),world=new THREE.Matrix4();
    layer.bones.getMatrixAt(0,instance);world.multiplyMatrices(layer.group.matrixWorld,instance);
    const scale=new THREE.Vector3();world.decompose(new THREE.Vector3(),new THREE.Quaternion(),scale);
    near(scale.x,.008);near(scale.z,.008);
    layer.joints.getMatrixAt(0,instance);world.multiplyMatrices(layer.group.matrixWorld,instance);
    world.decompose(new THREE.Vector3(),new THREE.Quaternion(),scale);
    for(const value of scale)near(value,.008*1.8);
    layer.dispose();
  }
});
test('LLM coach snapshot uses the actual Luna rig while its skeleton overlay is absent',async()=>{
 const {coachContext}=await import('../src/coach/talk/coach-context.js');const model=await loadCharacter(),stage=new THREE.Group();stage.add(model);const pose=prepareStandingCoach(model),source=createAvatarCameraPointSource(model,stage),{HUMAN_JOINT_ORDER}=await import('../src/coach/talk/coach-context.js');
 const snapshot=time=>{pose(time,'reach');stage.updateWorldMatrix(true,true);return coachContext(source(),{now:100,names:HUMAN_JOINT_ORDER,lesson:'reach',time,ready:true});};
 const standing=snapshot(0),raised=snapshot(7);assert.equal(raised.joints.length,33);assert.deepEqual(raised.order,HUMAN_JOINT_ORDER);assert.equal(raised.order[15],'leftWrist');assert.notDeepEqual(standing.joints[15],raised.joints[15]);assert.ok(raised.joints[15][1]>raised.joints[0][1]);assert.ok(raised.edges.every(e=>e.every(v=>v<33)));assert.equal(stage.children.length,1,'no skeleton render layer is needed');
});
test('the avatar is drawn with the camera skeleton: the same 17 points and lines, following its pose',async()=>{
  const model=await loadCharacter(),stage=new THREE.Group();stage.add(model);const pose=prepareStandingCoach(model);pose(0);
  const source=createAvatarCameraPointSource(model,stage),camera=aiSkeleton([points()]);
  let r=source();const drawn=r=>r.points.map((p,i)=>p?i:null).filter(i=>i!==null);
  assert.deepEqual(drawn(r),drawn(camera));assert.deepEqual(r.edges,AI_EDGES);
  near(r.points[33][0],(r.points[11][0]+r.points[12][0])/2);
  assert.ok(r.points[33][1]>Math.max(r.points[11][1],r.points[12][1])+.02,'issue 285: neck base above the shoulders, an arc not a T');
  const joint=name=>{let b;model.traverse(o=>{if(o.isBone&&o.name===name)b=o;});return stage.worldToLocal(b.getWorldPosition(new THREE.Vector3()));};
  assert.ok(r.points[11][1]>joint('LeftArm').y+.03&&r.points[12][1]>joint('RightArm').y+.03,'issue 285: shoulders on the shoulder top, not at the arm joint');
  assert.ok(r.points[0][1]>r.points[33][1],'nose above the shoulders');
  for(const [heel,ankle,toe] of [[29,27,31],[30,28,32]])assert.ok(r.points[heel][1]<r.points[ankle][1]&&Math.abs(r.points[heel][1]-r.points[toe][1])<.05,'heel on the floor under the ankle');
  const nose=r.points[0].slice();pose(8,'reach');r=source();
  assert.ok(r.points[15][1]>r.points[0][1]&&r.points[16][1]>r.points[0][1],'raised wrists above the nose');assert.ok(r.points.flat().filter(v=>v!==null).every(Number.isFinite));
  assert.ok(Math.hypot(...r.points[0].map((v,k)=>v-nose[k]))<.5,'nose stays on the head');
  assert.ok(r.points[11][1]<r.points[0][1]&&r.points[12][1]<r.points[0][1]&&r.points[11][1]>joint('LeftArm').y+.03&&r.points[12][1]>joint('RightArm').y+.03,'arms up: shoulders stay above the arm joints, below the nose');
});
