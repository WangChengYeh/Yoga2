import * as THREE from 'three';
import { all } from '../display/dom.js?v=0.20.105';
import { HIGHEST } from './round-eyes.js?v=0.20.105';
const ROOM=9; // how fast she goes over to a new room beside the words (1/s): there in about .3 s
const TOP=HIGHEST*Math.PI/180; // as high or low as anywhere (round-eyes.js)
const corners=box=>{const out=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])out.push(new THREE.Vector3(x,y,z));return out;};
// A linear blend of non-negative normalized skin influences is inside the
// union's convex envelope. Cache influence-local boxes once, then transform
// only their corners per frame instead of re-skinning every mesh vertex.
// A skin whose weights do not all add up to 1 (every coach's body, after rig.js moved some) cannot use those boxes, and was measured
// point by point at every frame: 6-25 ms on a phone (#2173). Its outermost points are picked once instead: of the points held mostly
// by the same two bones, the furthest one each way. Only they are skinned per frame. SPARE around them holds
// every point left out (0.65 cm at the most in the whole course, the three coaches), and a mouth or eyelid that moves.
const SPARE=.008;
const WAYS=(()=>{const out=[];for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)for(let z=-2;z<=2;z++)if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))===2){const l=Math.hypot(x,y,z);out.push(x/l,y/l,z/l);}return out;})();
function outermost(pos,weights,indices){
 const groups=new Map(),n=WAYS.length/3;
 for(let i=0;i<pos.count;i++){
  let a=0,b=-1;for(let j=1;j<4;j++)if(weights.getComponent(i,j)>weights.getComponent(i,a))a=j;
  for(let j=0;j<4;j++)if(j!==a&&weights.getComponent(i,j)>.1&&(b<0||weights.getComponent(i,j)>weights.getComponent(i,b)))b=j;
  const key=indices.getComponent(i,a)*1000+(b<0?999:indices.getComponent(i,b));
  let g=groups.get(key);if(!g)groups.set(key,g={far:new Float32Array(n).fill(-Infinity),at:new Int32Array(n)});
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  for(let k=0;k<n;k++){const d=x*WAYS[k*3]+y*WAYS[k*3+1]+z*WAYS[k*3+2];if(d>g.far[k]){g.far[k]=d;g.at[k]=i;}}
 }
 return [...new Set([...groups.values()].flatMap(g=>[...g.at]))];
}
// Those points skinned as three.js does it (weights as they are), with each bone's matrix worked out once a frame, not once a point.
function skinned(mesh){
 const {position:pos,skinWeight:weights,skinIndex:indices}=mesh.geometry.attributes,at=outermost(pos,weights,indices),slots=new Map(),use=[];
 at.forEach((i,n)=>{for(let j=0;j<4;j++){const w=weights.getComponent(i,j);if(!w)continue;const bone=indices.getComponent(i,j);if(!slots.has(bone))slots.set(bone,slots.size);use.push(n,slots.get(bone),w);}});
 const bones=[...slots.keys()],mats=bones.map(()=>new THREE.Matrix4()),pts=at.map(i=>new THREE.Vector3().fromBufferAttribute(pos,i)),out=new Float32Array(at.length*3),base=new THREE.Matrix4();
 return {count:at.length,measure(box){
  base.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse);
  bones.forEach((b,k)=>mats[k].multiplyMatrices(base,mesh.skeleton.bones[b].matrixWorld).multiply(mesh.skeleton.boneInverses[b]).multiply(mesh.bindMatrix));
  out.fill(0);
  for(let u=0;u<use.length;u+=3){const o=use[u]*3,m=mats[use[u+1]].elements,w=use[u+2],{x,y,z}=pts[use[u]];out[o]+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);out[o+1]+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);out[o+2]+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);}
  box.makeEmpty();for(let o=0;o<out.length;o+=3){const a=box.min,b=box.max,x=out[o],y=out[o+1],z=out[o+2];if(x<a.x)a.x=x;if(x>b.x)b.x=x;if(y<a.y)a.y=y;if(y>b.y)b.y=y;if(z<a.z)a.z=z;if(z>b.z)b.z=z;}
  return box.isEmpty()?box:box.expandByScalar(SPARE*mesh.matrixWorld.getMaxScaleOnAxis());
 }};
}
export function createAvatarEnvelope(root){
 const entries=[],point=new THREE.Vector3(),delta=new THREE.Vector3();let vertices=0,fallbackMeshes=0;
 root.updateMatrixWorld(true);
 root.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry?.attributes.position)return;
  const g=mesh.geometry,pos=g.attributes.position,weights=g.attributes.skinWeight,indices=g.attributes.skinIndex,boxes=new Map();vertices+=pos.count;let uneven=false;
  let valid=Boolean(mesh.isSkinnedMesh&&weights&&indices&&weights.itemSize===4&&indices.itemSize===4);
  if(valid)for(let i=0;i<pos.count;i++){
   let total=0;for(let j=0;j<4;j++){const w=weights.getComponent(i,j),bone=indices.getComponent(i,j);if(!Number.isFinite(w)||w<0||!mesh.skeleton.bones[bone]){valid=false;break;}total+=w;}if(!valid)break;if(Math.abs(total-1)>.00001)uneven=true;
  }
  if(!valid){fallbackMeshes++;entries.push({mesh,fallback:true,world:corners(new THREE.Box3(new THREE.Vector3(),new THREE.Vector3()))});return;}
  if(uneven){entries.push({mesh,some:skinned(mesh),world:corners(new THREE.Box3(new THREE.Vector3(),new THREE.Vector3()))});return;}
  for(let i=0;i<pos.count;i++){
   point.fromBufferAttribute(pos,i);delta.set(0,0,0);
   // Covers all morph weights in [-1,1]; fall back to exact bounds outside it.
   for(const attr of g.morphAttributes.position||[]){const d=new THREE.Vector3().fromBufferAttribute(attr,i);if(!g.morphTargetsRelative)d.sub(point);delta.add(new THREE.Vector3(Math.abs(d.x),Math.abs(d.y),Math.abs(d.z)));}
   const lo=point.clone().sub(delta),hi=point.clone().add(delta);
   for(let j=0;j<4;j++)if(weights.getComponent(i,j)>0){const index=indices.getComponent(i,j);let box=boxes.get(index);if(!box){box=new THREE.Box3();boxes.set(index,box);}const transform=mesh.skeleton.boneInverses[index].clone().multiply(mesh.bindMatrix);for(const v of corners(new THREE.Box3(lo,hi)))box.expandByPoint(v.applyMatrix4(transform));}
  }
  for(const [index,box] of boxes)entries.push({mesh,bone:mesh.skeleton.bones[index],local:corners(box),world:corners(box),matrix:new THREE.Matrix4()});
 });
 const points=[],box=new THREE.Box3(),exact=new THREE.Box3();
 const put=(e,b)=>{if(b.isEmpty())return;const c=corners(b);for(let i=0;i<8;i++){e.world[i].copy(c[i]);points.push(e.world[i]);box.expandByPoint(e.world[i]);}};
 return {update(){
  points.length=0;box.makeEmpty();root.updateWorldMatrix(true,true);
  const updated=new Set(),fallback=new Set();
  for(const e of entries){if(!e.mesh.visible||!root.visible)continue;if(!updated.has(e.mesh)){e.mesh.updateMatrixWorld(true);updated.add(e.mesh);}
   if(e.fallback||(e.mesh.morphTargetInfluences||[]).some(w=>!Number.isFinite(w)||Math.abs(w)>1)){
    if(fallback.has(e.mesh))continue;fallback.add(e.mesh);put(e,new THREE.Box3().setFromObject(e.mesh,true));continue;
   }
   if(e.some){put(e,e.some.measure(exact));continue;}
   e.matrix.multiplyMatrices(e.mesh.matrixWorld,e.mesh.bindMatrixInverse).multiply(e.bone.matrixWorld);
   for(let i=0;i<8;i++){e.world[i].copy(e.local[i]).applyMatrix4(e.matrix);points.push(e.world[i]);box.expandByPoint(e.world[i]);}
  }
  return {points,box};
 },get diagnostics(){return {vertices,cachedBoxes:entries.length,outermost:entries.reduce((n,e)=>n+(e.some?.count||0),0),fallbackMeshes,method:'skin-influence-envelope'};}};
}

export function safeStageInsets(viewport,overlays,padding=8){
 const result={left:0,right:0,top:0,bottom:0};
 for(const rect of overlays){
  const x0=Math.max(viewport.left,rect.left),x1=Math.min(viewport.right,rect.right),y0=Math.max(viewport.top,rect.top),y1=Math.min(viewport.bottom,rect.bottom);
  if(x1<=x0||y1<=y0)continue;
  const options=[['left',x1-viewport.left,viewport.width],['right',viewport.right-x0,viewport.width],['top',y1-viewport.top,viewport.height],['bottom',viewport.bottom-y0,viewport.height]];
  options.sort((a,b)=>a[1]/a[2]-b[1]/b[2]);const [side,size]=options[0];result[side]=Math.max(result[side],size+padding);
 }
 return result;
}
// An inset that grows is taken at once (nothing may cover her); one that shrinks is taken only after it
// has stayed smaller for holdMs. The hint box changes height with every hint, several times a second
// when the person is half in the picture, and the framing followed each one: she moved on the screen
// together with the panel (issue 566 「螢幕跟menu 同時在動」).
export const INSET_HOLD_MS=4000;
export function steadyInsets(current,next,since,now,holdMs=INSET_HOLD_MS){
 const out={...current};
 for(const side of ['left','right','top','bottom']){
  if(next[side]>=current[side]){out[side]=next[side];since[side]=null;}
  else if(since[side]==null)since[side]=now;
  else if(now-since[side]>=holdMs){out[side]=next[side];since[side]=null;}
 }
 return out;
}
export function observeStageInsets({document,viewport,Observer=globalThis.ResizeObserver,now=()=>performance.now(),later=(f,ms)=>setTimeout(f,ms)}){
 const overlays=[...all(document, '.studio-actions,.studio-top > .pill,.stage-playback,.stage-hint,.view-tools,.skeleton-controls,.coach-hello,.avatar-preview-banner')];let current={left:0,right:0,top:0,bottom:0},size={width:0,height:0},timer=null;const since={left:null,right:null,top:null,bottom:null};
 /** anew: another picture begins: its own margins at once, not held steady from the one before. */
 function refresh(anew=false){const v=viewport.getBoundingClientRect();if(v.width<=0||v.height<=0)return;const other=anew===true||size.width!==v.width||size.height!==v.height;size={width:v.width,height:v.height};const next=safeStageInsets(v,overlays.filter(e=>e.getClientRects().length&&!e.closest?.('#practice-settings-content') /* in the open ⋯ menu it is not on the stage: after 「側面」 she stood small in the middle of an upright phone */).map(e=>e.getBoundingClientRect()));if(other){current={...next};for(const side in since)since[side]=null;} /* another picture (the camera comes on): its own margins at once */ else current=steadyInsets(current,next,since,now());if(!timer&&Object.values(since).some(v=>v!=null))timer=later(()=>{timer=null;refresh();},INSET_HOLD_MS+50);}
 const observer=Observer?new Observer(refresh):null;observer?.observe(viewport);overlays.forEach(e=>observer?.observe(e));document.addEventListener?.('scroll',refresh,{capture:true,passive:true});refresh();
 return {refresh,get value(){return {...current};},get size(){return {...size};},dispose(){observer?.disconnect();document.removeEventListener?.('scroll',refresh,true);}};
}
// The lesson's own shot: in front of her, her whole body as large as the picture allows between the bars (getInsets), from
// whichever side the person looks (issue 305). The person's change is laid over it as everywhere (round-eyes.js).
// getEyes: where hers are. Walls stop it as everywhere (stageCamera.walls).
const AHEAD=1.06,AWAY=14,NEARER=3; // how much farther than her size asks, and how fast it goes there (per second)
/** How long before she needs it the camera begins to give her room (seconds), and how fast (per second): up from a fold and then her arms out was two moves with a stop between (issue 2604). */
export const LEAD=3;const EARLY=2,LATER=1.06; // LATER: her middle, that the picture follows, is a little behind her then: what she will need comes out that much short. Not while she holds still
export function createAutoFraming({stageCamera,getPoints,getSize,getInsets=()=>({left:0,right:0,top:0,bottom:0}),fill=.92,getEyes=()=>null,getSoon=()=>null /* (now) → where all of her will be in LEAD seconds of this lesson, points; null: not known, she stands still or waits */}){
 const {camera}=stageCamera,box=new THREE.Box3(),size3=new THREE.Vector3(),middle=new THREE.Vector3(),eyes=new THREE.Vector3(),want=new THREE.Vector3(),back=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),offset=new THREE.Vector3(),front=new THREE.Vector3(),way=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
 let initialized=false,last=null,frames=0,fitted=null,speed=0,lastRequired=null,lastCount=0,out=null,zoomed=1,room=null,coming=[] /* [{until, needs}]: how far she will need, each until she is there */;
 const relative=()=>{const o=camera.position.clone().sub(stageCamera.target),flat=Math.hypot(o.x,o.z),deg=r=>Math.round(r*180/Math.PI);return {horizontalDeg:deg(Math.atan2(o.x,o.z)),heightDeg:deg(Math.atan2(o.y,flat)),distance:+o.length().toFixed(2),fov:camera.fov,y:+camera.position.y.toFixed(2),flat:+flat.toFixed(2)};}; // fov, y, flat: how far below her face the lens is (issue 457)
 // A wall is nearer than the distance she needs: the camera stays before it and the lens is wider, so she is as large as was asked.
 const lens=k=>{stageCamera.magnify=k;stageCamera.project();};
 // So far from her eyes, that way, that the camera is d from her middle.
 const fromEyes=(way,d)=>{offset.subVectors(eyes,middle);const b=offset.dot(way);return Math.max(.1,-b+Math.sqrt(Math.max(0,b*b-offset.lengthSq()+d*d)));};
 return {reset(){initialized=false;last=null;coming=[];lens(1);},update(now){
  const soon=getSoon(now);
  const points=getPoints().filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)),size=getSize();if(!points.length||!(size.width>0&&size.height>0))return false;
  if(camera.aspect!==size.width/size.height){stageCamera.aspect=size.width/size.height;stageCamera.project();}
  box.makeEmpty();points.forEach(p=>box.expandByPoint(p));const dt=last===null?0:Math.max(0,Math.min(.1,(now-last)/1000)),follow=initialized?1-Math.exp(-dt*4):1;last=now;
  middle.lerp(box.getCenter(want),follow);const e=getEyes();if(e)want.set(e.x,e.y,e.z);else want.y=box.max.y-(box.max.y-box.min.y)*.08;eyes.lerp(want,follow);
  // Shift the optical center into the actual asymmetric safe rectangle. Reserving
  // the larger inset on both sides unnecessarily made standing avatars tiny.
  // The words beside her get a line more or less: she goes over to her new place, not in one frame (a phone on its side: 15 px and 7 % at once). Another size of picture: at once.
  const asked=getInsets(),same=room&&initialized&&room.w===size.width&&room.h===size.height,over=same?1-Math.exp(-dt*ROOM):1,to=side=>{const now=same?room[side]:0,next=asked[side]||0;return Math.abs(next-now)<.5?next:now+(next-now)*over;};
  room={w:size.width,h:size.height,left:to('left'),right:to('right'),top:to('top'),bottom:to('bottom')};const insets=room,left=insets.left||0,rightInset=insets.right||0,top=insets.top||0,bottom=insets.bottom||0,tanY=Math.tan(camera.fov*Math.PI/360),tanX=tanY*camera.aspect;
  stageCamera.shift((rightInset-left)/2,(bottom-top)/2,size);
  const fx=Math.max(.08,fill*(1-(left+rightInset)/size.width)),fy=Math.max(.08,fill*(1-(top+bottom)/size.height));
  // All of her, seen from where the person looks now: the way from her eyes to the camera there (way), and from her middle (back).
  const {turnDeg,upDeg}=stageCamera.person.value,at=[eyes.x,eyes.y,eyes.z],fit=(of=points,mid=middle)=>{right.crossVectors(UP,back).normalize();up.crossVectors(back,right).normalize();let d=camera.near*2;for(const p of of){offset.subVectors(p,mid);const z=offset.dot(back);d=Math.max(d,z+Math.abs(offset.dot(right))/(tanX*fx),z+Math.abs(offset.dot(up))/(tanY*fy),z+camera.near*2);}return d;};
  const tilt=Math.max(-TOP,Math.min(TOP,upDeg*Math.PI/180)),side=turnDeg*Math.PI/180;back.set(Math.cos(tilt)*Math.sin(side),Math.sin(tilt),Math.cos(tilt)*Math.cos(side));
  let required=0;for(let i=0;i<6;i++){required=fit();front.set(middle.x,middle.y,middle.z+required).sub(eyes).normalize();const el=Math.max(-TOP,Math.min(TOP,Math.asin(front.y)+tilt)),az=Math.atan2(front.x,front.z)+side;way.set(Math.cos(el)*Math.sin(az),Math.sin(el),Math.cos(el)*Math.cos(az));back.copy(way).multiplyScalar(fromEyes(way,required)).add(eyes).sub(middle).normalize();}
  // Her body needs more room all at once (up from a fold, arms out): the camera sets off and stops softly, a little ahead (AHEAD), and in between she may reach into the margin that fill leaves, never past it.
  // What she will need in LEAD seconds is begun on now, so it is one slow move back, and the camera does not come near just before it.
  if(!soon)coming=[];else if(soon.length){const b=new THREE.Box3();soon.forEach(p=>b.expandByPoint(p));coming.push({until:now+LEAD*1000,needs:fit(soon,b.getCenter(new THREE.Vector3()))});}coming=coming.filter(c=>c.until>now);
  if(!same){fitted=required*AHEAD;speed=0;}else{const here=required*AHEAD,goal=Math.max(here,...coming.map(c=>c.needs*AHEAD*Math.min(LATER,1+Math.max(0,c.needs/required-1)*.5))),n=Math.max(1,Math.ceil(dt*120)),h=dt/n;for(let i=0;i<n;i++){const w=(coming.length?required*1.02:here)>fitted?AWAY:goal>fitted?EARLY:NEARER;speed+=(w*w*(goal-fitted)-2*w*speed)*h;fitted+=speed*h;}fitted=Math.max(fitted,required*(1+fill)/2);}const far=fromEyes(way,fitted);
  out=stageCamera.laid({pos:at.map((v,i)=>v+front.getComponent(i)*far),target:middle.toArray(),aim:middle.toArray()},at);zoomed=out.r/out.cut/far;
  stageCamera.stand(out);const deep=out.r+box.getSize(size3).length()+2;if(deep>camera.far){stageCamera.far=deep;stageCamera.project();}camera.updateMatrixWorld(true);initialized=true;frames++;lastRequired=required;lastCount=points.length;
  return true;
 },get diagnostics(){return {enabled:true,frames,distance:out&&out.r,requiredDistance:lastRequired,points:lastCount,fill,expansion:'soft, inside the margin',contraction:'soft',bounds:'current-avatar-skin-envelope',personZoom:+(1/zoomed).toFixed(2),camera:relative()};}};
}
