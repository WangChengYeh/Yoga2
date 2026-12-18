import * as THREE from 'three';
import { all } from '../display/dom.js?v=0.18.108';
const corners=box=>{const out=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])out.push(new THREE.Vector3(x,y,z));return out;};
// A linear blend of non-negative normalized skin influences is inside the
// union's convex envelope. Cache influence-local boxes once, then transform
// only their corners per frame instead of re-skinning every mesh vertex.
export function createAvatarEnvelope(root){
 const entries=[],point=new THREE.Vector3(),delta=new THREE.Vector3();let vertices=0,fallbackMeshes=0;
 root.updateMatrixWorld(true);
 root.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry?.attributes.position)return;
  const g=mesh.geometry,pos=g.attributes.position,weights=g.attributes.skinWeight,indices=g.attributes.skinIndex,boxes=new Map();vertices+=pos.count;
  let valid=Boolean(mesh.isSkinnedMesh&&weights&&indices&&weights.itemSize===4&&indices.itemSize===4);
  if(valid)for(let i=0;i<pos.count;i++){
   let total=0;for(let j=0;j<4;j++){const w=weights.getComponent(i,j),bone=indices.getComponent(i,j);if(!Number.isFinite(w)||w<0||!mesh.skeleton.bones[bone]){valid=false;break;}total+=w;}if(!valid||Math.abs(total-1)>.00001){valid=false;break;}
  }
  if(!valid){fallbackMeshes++;entries.push({mesh,fallback:true,world:corners(new THREE.Box3(new THREE.Vector3(),new THREE.Vector3()))});return;}
  for(let i=0;i<pos.count;i++){
   point.fromBufferAttribute(pos,i);delta.set(0,0,0);
   // Covers all morph weights in [-1,1]; fall back to exact bounds outside it.
   for(const attr of g.morphAttributes.position||[]){const d=new THREE.Vector3().fromBufferAttribute(attr,i);if(!g.morphTargetsRelative)d.sub(point);delta.add(new THREE.Vector3(Math.abs(d.x),Math.abs(d.y),Math.abs(d.z)));}
   const lo=point.clone().sub(delta),hi=point.clone().add(delta);
   for(let j=0;j<4;j++)if(weights.getComponent(i,j)>0){const index=indices.getComponent(i,j);let box=boxes.get(index);if(!box){box=new THREE.Box3();boxes.set(index,box);}const transform=mesh.skeleton.boneInverses[index].clone().multiply(mesh.bindMatrix);for(const v of corners(new THREE.Box3(lo,hi)))box.expandByPoint(v.applyMatrix4(transform));}
  }
  for(const [index,box] of boxes)entries.push({mesh,bone:mesh.skeleton.bones[index],local:corners(box),world:corners(box),matrix:new THREE.Matrix4()});
 });
 const points=[],box=new THREE.Box3();
 return {update(){
  points.length=0;box.makeEmpty();root.updateWorldMatrix(true,true);
  const updated=new Set(),fallback=new Set();
  for(const e of entries){if(!e.mesh.visible||!root.visible)continue;if(!updated.has(e.mesh)){e.mesh.updateMatrixWorld(true);updated.add(e.mesh);}
   if(e.fallback||(e.mesh.morphTargetInfluences||[]).some(w=>!Number.isFinite(w)||Math.abs(w)>1)){
    if(fallback.has(e.mesh))continue;fallback.add(e.mesh);const exact=new THREE.Box3().setFromObject(e.mesh,true);if(exact.isEmpty())continue;const c=corners(exact);for(let i=0;i<8;i++){e.world[i].copy(c[i]);points.push(e.world[i]);box.expandByPoint(e.world[i]);}continue;
   }
   e.matrix.multiplyMatrices(e.mesh.matrixWorld,e.mesh.bindMatrixInverse).multiply(e.bone.matrixWorld);
   for(let i=0;i<8;i++){e.world[i].copy(e.local[i]).applyMatrix4(e.matrix);points.push(e.world[i]);box.expandByPoint(e.world[i]);}
  }
  return {points,box};
 },get diagnostics(){return {vertices,cachedBoxes:entries.length,fallbackMeshes,method:'skin-influence-envelope'};}};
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
 function refresh(){const v=viewport.getBoundingClientRect();if(v.width<=0||v.height<=0)return;size={width:v.width,height:v.height};const next=safeStageInsets(v,overlays.filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()));current=steadyInsets(current,next,since,now());if(!timer&&Object.values(since).some(v=>v!=null))timer=later(()=>{timer=null;refresh();},INSET_HOLD_MS+50);}
 const observer=Observer?new Observer(refresh):null;observer?.observe(viewport);overlays.forEach(e=>observer?.observe(e));document.addEventListener?.('scroll',refresh,{capture:true,passive:true});refresh();
 return {refresh,get value(){return {...current};},get size(){return {...size};},dispose(){observer?.disconnect();document.removeEventListener?.('scroll',refresh,true);}};
}
const WIDEST=.22;
/** A lesson's camera, 自動取景 or not, as stageCamera.laid() has it. A wall keeps it nearer: the lens is wider by as much, and it has come
 *  forward along the way it looks, so that all of her is where it was in the picture (it came towards her eyes, and her feet went under the bar). */
export function standBefore(stageCamera,out,eyes){
 lensFor(stageCamera,out.cut);if(!(out.cut<1))return stageCamera.stand(out);
 const {pos,target}=out.whole,ahead=target.map((v,i)=>v-pos[i]),long=Math.hypot(...ahead),way=ahead.map(v=>v/long),step=way.reduce((sum,w,i)=>sum+w*(eyes[i]-pos[i]),0)*(1-out.cut),move=v=>v.map((n,i)=>n+way[i]*step);
 stageCamera.stand({...out,pos:move(pos),target:move(target)});
}
// cut = how much of the way it stands, 1 without a wall.
function lensFor(stageCamera,cut){const k=Math.max(WIDEST,cut);if(Math.abs((stageCamera.camera.zoom??1)-k)>1e-3){stageCamera.magnify=k;stageCamera.project();}}
// The lesson's own shot: in front of her, her whole body as large as the picture allows between the bars (getInsets), from
// whichever side the person looks (issue 305). The person's change is laid over it as everywhere (round-eyes.js).
// getEyes: where hers are. getFarthest: a wall of the place she is in.
export function createAutoFraming({stageCamera,getPoints,getSize,getInsets=()=>({left:0,right:0,top:0,bottom:0}),fill=.92,getEyes=()=>null,getFarthest=(eyes,position,wanted)=>wanted}){
 const {camera}=stageCamera,box=new THREE.Box3(),size3=new THREE.Vector3(),middle=new THREE.Vector3(),eyes=new THREE.Vector3(),want=new THREE.Vector3(),back=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),offset=new THREE.Vector3(),front=new THREE.Vector3(),way=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
 let initialized=false,last=null,frames=0,fitted=null,lastRequired=null,lastCount=0,out=null,zoomed=1;
 const relative=()=>{const o=camera.position.clone().sub(stageCamera.target),flat=Math.hypot(o.x,o.z),deg=r=>Math.round(r*180/Math.PI);return {horizontalDeg:deg(Math.atan2(o.x,o.z)),heightDeg:deg(Math.atan2(o.y,flat)),distance:+o.length().toFixed(2),fov:camera.fov,y:+camera.position.y.toFixed(2),flat:+flat.toFixed(2)};}; // fov, y, flat: how far below her face the lens is (issue 457)
 // A wall is nearer than the distance she needs: the camera stays before it and the lens is wider, so she is as large as was asked.
 const lens=k=>lensFor(stageCamera,k);
 // So far from her eyes, that way, that the camera is d from her middle.
 const fromEyes=(way,d)=>{offset.subVectors(eyes,middle);const b=offset.dot(way);return Math.max(.1,-b+Math.sqrt(Math.max(0,b*b-offset.lengthSq()+d*d)));};
 return {reset(){initialized=false;last=null;lens(1);},update(now){
  const points=getPoints().filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)),size=getSize();if(!points.length||!(size.width>0&&size.height>0))return false;
  if(camera.aspect!==size.width/size.height){stageCamera.aspect=size.width/size.height;stageCamera.project();}
  box.makeEmpty();points.forEach(p=>box.expandByPoint(p));const dt=last===null?0:Math.max(0,Math.min(.1,(now-last)/1000)),follow=initialized?1-Math.exp(-dt*4):1;last=now;
  middle.lerp(box.getCenter(want),follow);const e=getEyes();if(e)want.set(e.x,e.y,e.z);else want.y=box.max.y-(box.max.y-box.min.y)*.08;eyes.lerp(want,follow);
  // Shift the optical center into the actual asymmetric safe rectangle. Reserving
  // the larger inset on both sides unnecessarily made standing avatars tiny.
  const insets=getInsets(),left=insets.left||0,rightInset=insets.right||0,top=insets.top||0,bottom=insets.bottom||0,tanY=Math.tan(camera.fov*Math.PI/360),tanX=tanY*camera.aspect;
  stageCamera.shift((rightInset-left)/2,(bottom-top)/2,size);
  const fx=Math.max(.08,fill*(1-(left+rightInset)/size.width)),fy=Math.max(.08,fill*(1-(top+bottom)/size.height));
  // All of her, seen from where the person looks now: the way from her eyes to the camera there (way), and from her middle (back).
  const {turnDeg,upDeg}=stageCamera.person.value,at=[eyes.x,eyes.y,eyes.z],fit=()=>{right.crossVectors(UP,back).normalize();up.crossVectors(back,right).normalize();let d=camera.near*2;for(const p of points){offset.subVectors(p,middle);const z=offset.dot(back);d=Math.max(d,z+Math.abs(offset.dot(right))/(tanX*fx),z+Math.abs(offset.dot(up))/(tanY*fy),z+camera.near*2);}return d;};
  const tilt=Math.max(-1.5,Math.min(1.5,upDeg*Math.PI/180)),side=turnDeg*Math.PI/180;back.set(Math.cos(tilt)*Math.sin(side),Math.sin(tilt),Math.cos(tilt)*Math.cos(side));
  let required=0;for(let i=0;i<6;i++){required=fit();front.set(middle.x,middle.y,middle.z+required).sub(eyes).normalize();const el=Math.max(-1.5,Math.min(1.5,Math.asin(front.y)+tilt)),az=Math.atan2(front.x,front.z)+side;way.set(Math.cos(el)*Math.sin(az),Math.sin(el),Math.cos(el)*Math.cos(az));back.copy(way).multiplyScalar(fromEyes(way,required)).add(eyes).sub(middle).normalize();}
  fitted=!initialized||required>fitted?required:fitted+(required-fitted)*(1-Math.exp(-dt*3));const far=fromEyes(way,fitted);
  out=stageCamera.laid({pos:at.map((v,i)=>v+front.getComponent(i)*far),target:middle.toArray(),aim:middle.toArray()},at,{wall:(from,pos,{r})=>getFarthest(want.fromArray(from),offset.fromArray(pos),r)});zoomed=out.r/out.cut/far;
  standBefore(stageCamera,out,at);const deep=out.r+box.getSize(size3).length()+2;if(deep>camera.far){stageCamera.far=deep;stageCamera.project();}camera.updateMatrixWorld(true);initialized=true;frames++;lastRequired=required;lastCount=points.length;
  return true;
 },get diagnostics(){return {enabled:true,frames,distance:out&&out.r,requiredDistance:lastRequired,points:lastCount,fill,expansion:'immediate',contraction:'exponential',bounds:'current-avatar-skin-envelope',personZoom:+(1/zoomed).toFixed(2),camera:relative()};}};
}
