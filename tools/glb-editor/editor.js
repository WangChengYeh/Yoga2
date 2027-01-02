import {blendPhoto} from './photo-feather.js';
import {coverTexels,seamTexels} from './paint-seams.js';
import {faceTexels} from './face-selection.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],id=s=>document.getElementById(s),on=(s,f)=>id(s).onclick=f;
import {TransformControls} from 'three/addons/controls/TransformControls.js';
const icons={
 region:'M3 7V3h4m4 0h2m4 0h4v4m0 4v2m0 4v4h-4m-4 0h-2m-4 0H3v-4m0-4v-2',
 lasso:'M6 16C-2 11 4 3 12 3c12 0 13 12 2 14l-4 .5M7 15c-4 0-4 4 0 4s4-4 0-4Zm1 4c0 3 4 3 6 1',
 undo:'M9 4 3 10l6 6M3 10h12a6 6 0 0 1 6 6v3',redo:'M15 4l6 6-6 6m6-6H9a6 6 0 0 0-6 6v3',
 pointer:'m4 3 17 9-8 1-3 8Z',move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
 bin:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
 folder:'M3 6v-1a1 1 0 011-1h6l2 3h8a1 1 0 011 1v2M3 6v13h16l3-9H6l-3 9',
 lock:'M5 10h14v11H5ZM8 10V7a4 4 0 018 0v3M12 14v3',
 help:'M22 12a10 10 0 11-20 0 10 10 0 1120 0M9 9a3 3 0 116 0c0 2-3 2-3 5M12 17h.01',
 panel:'M3 4h18v16H3ZM14 4v16',camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 11-8 0 4 4 0 118 0',
 target:'M20 12a8 8 0 11-16 0 8 8 0 1116 0M2 12h5m10 0h5M12 2v5m0 10v5',
 fit:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M8 8h8v8H8Z',spin:'M4 9c4-6 19-3 17 4-2 6-14 6-18 1m0-5h5M3 9V4M12 2v20',
 wire:'M12 2 2 8v9l10 5 10-5V8L12 2v11M2 8l10 5 10-5M12 13v9M2 17 12 2 22 17Z',
 grid:'M3 3h18v18H3ZM9 3v18m6 0V3M3 9h18M3 15h18',full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 play:'M7 4v16l12-8Z',pause:'M8 5v14m8 0V5',close:'M6 6l12 12M18 6 6 18',
 layers:'m12 3 10 5-10 5L2 8 12 3ZM2 12l10 5 10-5M2 16l10 5 10-5',
 settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7Zm6 10h4v4h-4Z',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
 eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 11-6 0 3 3 0 116 0',
 off:'M2 3l20 18M9 5q7-1 13 7l-3 3M5 8l-3 4q5 8 13 6',
 cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10'
};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[n]+'"/></svg>';
$$('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)));
let timer;
function notice(msg,ms=3400){clearTimeout(timer);id('toast').textContent=msg;id('toast').hidden=false;if(ms)timer=setTimeout(()=>id('toast').hidden=true,ms)}
on('help',()=>id('guide').showModal());on('done',()=>id('guide').close());
const stage=id('stage'),canvas=id('view'),aside=$('aside'),cam=new T.PerspectiveCamera(36,1,.001,100),scene=new T.Scene();
let renderer,controls,root,items=[],sel=-1,mixer,clips=[],action,playing=false,helper,bones,grid,filename,stamp,loadID=0,scale=1,boxMode=false;
const targets={front:[0,0,1],back:[0,0,-1],side:[1,0,0],top:[0,1,.0001],iso:[.8,.52,1]};
const vec=(...a)=>new T.Vector3(...a),isOn=n=>id(n).classList.contains('on'),flag=(n,x)=>{id(n).classList.toggle('on',!!x);id(n).setAttribute('aria-pressed',String(!!x))};
const fill=new T.HemisphereLight(0xfffaff,0xb2c7d4,1.48),key=new T.DirectionalLight(0xfff5e8,1.52),rim=new T.DirectionalLight(0xc0deff,1.05);
key.position.set(3,5,5);rim.position.set(-3,2,-4);scene.add(fill,key,rim);
const resize=()=>{if(!renderer)return;const preset=document.querySelector("[data-v].on")?.dataset.v;const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight);renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();if(root&&preset)view(preset);dirty=true};
let dirty=true;
new ResizeObserver(resize).observe(stage);
function init(){
 if(renderer)return;
 try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,stencil:true,preserveDrawingBuffer:true})}catch{throw Error('無法啟用 WebGL 2。請用支援硬體加速的 Chrome 或 Safari 開啟。')}
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));setupEditor();controls=new OrbitControls(cam,canvas);
 controls.enableDamping=false;controls.autoRotateSpeed=1.25;controls.zoomToCursor=false;
 controls.addEventListener('change',()=>{dirty=true;$$('[data-v]').forEach(b=>b.classList.remove('on'))});
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment();scene.environment=pm.fromScene(room,.04).texture;room.dispose();pm.dispose();
 controls.addEventListener('start',keepOutside);controls.addEventListener('end',()=>{controls.minDistance=scale*.0002});
 resize();requestAnimationFrame(frame);
}
const axis=id('axis').getContext('2d');
function drawAxis(){
 axis.clearRect(0,0,180,180);const q=cam.quaternion.clone().invert();
 [vec(1,0,0),vec(0,1,0),vec(0,0,1)].map((a,i)=>[a.applyQuaternion(q),i]).sort((a,b)=>a[0].z-b[0].z).forEach(([a,i])=>{
  const x=90+55*a.x,y=90-55*a.y;axis.strokeStyle=axis.fillStyle=['#ff978f','#8af2c2','#84b3ff'][i];axis.lineWidth=3;axis.beginPath();axis.moveTo(90,90);axis.lineTo(x,y);axis.stroke();axis.beginPath();axis.arc(x,y,15,0,Math.PI*2);axis.fill();axis.fillStyle='#102125';axis.font='bold 18px sans-serif';axis.textAlign='center';axis.fillText('XYZ'[i],x,y+6);
 });
}
let last=0;
function frame(time){
 const dt=Math.max(0,Math.min(.05,(time-last)/1000));last=time;requestAnimationFrame(frame);if(!root)return;
 if(playing&&action){mixer.update(dt);id('scrub').value=action.time/action.getClip().duration*1000;dirty=true}
 if(!regionMode&&!gizmo.dragging&&controls.update(dt))dirty=true;
 if(dirty){refreshMarks();renderer.render(scene,cam);drawAxis();dirty=false}
}
function bounds(o){
 o.updateWorldMatrix(true,true);
 const box=new T.Box3();
 if(o===root&&items.length){for(const v of items)if(!v.deleted&&v.o.visible)box.union(bounds(v.o));if(box.isEmpty())box.setFromObject(o,true)}
 else if(o===root||!o.geometry||o.isInstancedMesh)box.setFromObject(o,true);
 else{
  const p=vec(),g=o.geometry,idx=g.index,count=idx?.count||g.attributes.position.count;
  for(let j=0;j<count;j++){const i=idx?idx.getX(j):j;if(o.getVertexPosition)o.getVertexPosition(i,p);else p.fromBufferAttribute(g.attributes.position,i);box.expandByPoint(p.applyMatrix4(o.matrixWorld))}
 }
 return box;
}
function fit(o=root,direction=cam.position.clone().sub(controls.target)){
 if(!o)return;
 const box=bounds(o),c=box.getCenter(vec()),size=box.getSize(vec());
 const dir=direction.normalize();if(!dir.length())dir.z=1;
 const right=vec().crossVectors(cam.up,dir).normalize(),up=vec().crossVectors(dir,right).normalize();
 const half=v=>.5*(Math.abs(v.x)*size.x+Math.abs(v.y)*size.y+Math.abs(v.z)*size.z);
 const vertical=Math.max(.38,1-2*(id('anim').hidden?76:104)/stage.clientHeight);
 const distance=Math.max(scale*.001,Math.max(half(up)/vertical,half(right)*1.13/cam.aspect)/Math.tan(cam.fov*Math.PI/360)+half(dir));
 controls.target.copy(c);cam.position.copy(c).addScaledVector(dir,distance);cam.lookAt(c);
 controls.update();dirty=true;
}
// Zoomed all the way in, the camera stops just before the surface in the middle of the picture, not inside the body, where nothing more would change.
// Only for the gesture: 「聚焦」 and a saved view go as near as they like. Looking the surface up goes through every face, so a turning wheel asks for it
// a few times a second, not at every step.
let surface=0,lookedAt=-Infinity;
function keepOutside(){
 if(!root)return;
 const far=cam.position.distanceTo(controls.target),now=performance.now();
 if(now-lookedAt>250){
  lookedAt=now;ray.setFromCamera(new T.Vector2(0,0),cam);
  const hit=ray.intersectObjects(items.filter(v=>!v.deleted&&visibleObject(v.o)).map(v=>v.o),false)[0];
  surface=hit?far-hit.distance+scale*.015:0;
 }
 controls.minDistance=Math.min(far,Math.max(scale*.0002,surface));
}
function view(n){fit(root,vec(...targets[n]));$$('[data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===n))}
// Render a separate wire mesh over the original textured surface.
const wireOverlays=new Map(),wireMaterials=new Map();
function clearWireOverlay(){
 for(const overlay of wireOverlays.values()){overlay.removeFromParent();overlay.material.dispose()}
 wireOverlays.clear();
 for(const [mat,state] of wireMaterials){
  mat.polygonOffset=state.enabled;mat.polygonOffsetFactor=state.factor;mat.polygonOffsetUnits=state.units;
 }
 wireMaterials.clear();
}
function syncWireOverlay(){
 const enabled=isOn('wire');
 id('wireControls').hidden=!enabled;
 if(!enabled){if(wireOverlays.size)clearWireOverlay();return}
 const opacity=+id('wireOpacity').value/100;
 id('wireValue').textContent=Math.round(opacity*100)+'%';
 for(const {o} of items){
  if(!o.isMesh)continue;
  for(const mat of [o.material].flat()){
   if(!mat||wireMaterials.has(mat))continue;
   wireMaterials.set(mat,{enabled:mat.polygonOffset,factor:mat.polygonOffsetFactor,units:mat.polygonOffsetUnits});
   mat.polygonOffset=true;mat.polygonOffsetFactor=1;mat.polygonOffsetUnits=1;
  }
  let overlay=wireOverlays.get(o);
  if(!overlay){
   const mat=new T.MeshBasicMaterial({color:0x42f5b9,wireframe:true,transparent:true,opacity,
    depthWrite:false,depthTest:true,toneMapped:false,side:T.DoubleSide,
    // Each pixel once: where the mesh is dense (a face on a phone) many lines meet in one pixel, and together they would hide the surface.
    stencilWrite:true,stencilRef:1,stencilFunc:T.NotEqualStencilFunc,stencilZPass:T.ReplaceStencilOp});
   if(o.isSkinnedMesh){
    overlay=new T.SkinnedMesh(o.geometry,mat);overlay.bindMode=o.bindMode;overlay.bind(o.skeleton,o.bindMatrix);
   }else if(o.isInstancedMesh){
    overlay=new T.InstancedMesh(o.geometry,mat,o.count);overlay.instanceMatrix=o.instanceMatrix;
   }else overlay=new T.Mesh(o.geometry,mat);
   overlay.morphTargetInfluences=o.morphTargetInfluences;
   overlay.raycast=()=>{};overlay.renderOrder=10;overlay.frustumCulled=false;
   o.add(overlay);wireOverlays.set(o,overlay);
  }
  overlay.material.opacity=opacity;
 }
}
id('wireOpacity').oninput=()=>{syncWireOverlay();dirty=true};
function style(){
 if(regionMode)flag('spin',false);
 const bg=id('bg').value;scene.background=new T.Color({dark:0x202932,light:0xcfd4db,white:0xffffff,green:0xe7eee8}[bg]);
 const k=id('light').value/100;fill.intensity=1.48*k;key.intensity=1.52*k;rim.intensity=1.05*k;scene.environmentIntensity=.26*k;
 cam.fov=+id('fov').value;cam.updateProjectionMatrix();controls.autoRotate=isOn('spin');
 if(grid)grid.visible=isOn('grid');if(bones)bones.visible=id('bones').checked;
 syncWireOverlay();
 dirty=true;
}
function panel(show){aside.hidden=!show;flag('panel',show);resize()}
on('panel',()=>panel(aside.hidden));on('close',()=>panel(false));
function tab(obj){id('objects').hidden=!obj;id('settings').hidden=obj;flag('objtab',obj);flag('settab',!obj)}
on('objtab',()=>tab(true));on('settab',()=>tab(false));
function sync(){
 const active=items[sel],visible=items.filter(v=>!v.deleted&&v.o.visible).length;
 for(const [i,{row,o,label,eye}]of items.entries()){
  row.classList.toggle('sel',i===sel);row.classList.toggle('changed',!!items[i].delta.lengthSq());row.classList.toggle('off',!o.visible);
  eye.innerHTML=icon(o.visible?'eye':'off');eye.title=(o.visible?'隱藏 ':'顯示 ')+label;eye.setAttribute('aria-label',eye.title);
 }
 id('count').textContent='顯示 '+visible+' / '+items.filter(v=>!v.deleted).length+' 個物件';
 id('selected').textContent=active?.label||'尚未選取物件';
 id('details').textContent=active?'材質 '+active.mat+' · '+active.tri.toLocaleString()+' 個三角形':'點選模型或清單中的物件';
 for(const n of ['solo','focus','box','zoom'])id(n).disabled=!active;
 id('solo').textContent=visible===1&&active?.o.visible?'全部顯示':'單獨檢視';
 flag('box',boxMode);if(helper){scene.remove(helper);helper.dispose();helper=null}
 if(active?.o.visible&&boxMode){helper=new T.Box3Helper(bounds(active.o),0x48d6ad);helper.material.depthTest=false;helper.renderOrder=9;scene.add(helper)}
 editorSync();dirty=true;
}
function select(i,scroll=false){if(gizmo.dragging)return;if(regionMode)endRegion();if(i>=0&&items[i].deleted)i=-1;sel=i;sync();if(scroll&&i>=0)items[i].row.scrollIntoView({block:'nearest'})}
function focus(){if(sel<0)return;const o=items[sel].o;o.visible=true;sync();fit(o)}
function showAll(){items.forEach(v=>v.o.visible=!v.deleted);sync()}
function build(){
 id('q').value='';const list=id('list');list.replaceChildren();
 items.forEach((v,i)=>{
  const row=v.row=document.createElement('div'),label=document.createElement('button'),span=document.createElement('span'),eye=v.eye=document.createElement('button');
  row.className='row';span.className='cut';span.textContent=v.label;label.title=v.label+' · '+v.mat;
  label.innerHTML=icon('cube');label.append(span);label.onclick=()=>select(i);label.ondblclick=focus;
  eye.onclick=()=>{v.o.visible=!v.o.visible;sync()};row.append(label,eye);list.append(row);
 });sync();
}
id('q').oninput=()=>{const key=id('q').value.trim().toLowerCase();for(const item of items)item.row.hidden=item.deleted||!(item.label+' '+item.mat+' '+item.o.name).toLowerCase().includes(key)};
on('solo',()=>{if(sel<0)return;const all=items[sel].o.visible&&items.filter(i=>!i.deleted&&i.o.visible).length===1;items.forEach(({o},i)=>o.visible=!items[i].deleted&&(all||i===sel));sync();if(all)fit();else focus()});
on('all',()=>{showAll();fit()});on('box',()=>{boxMode=!boxMode;sync()});on('zoom',focus);on('focus',focus);on('home',()=>view('front'));
$$('[data-v]').forEach(b=>b.onclick=()=>view(b.dataset.v));
for(const n of ['spin','wire','grid'])on(n,()=>{if(n==='spin'&&regionMode)endRegion();flag(n,!isOn(n));style()}); // turning ends the marking, as playing does
for(const n of ['bg','light','fov','bones'])id(n).oninput=style;
on('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('瀏覽器不支援全螢幕，請使用系統的全螢幕功能。')}});
const ray=new T.Raycaster();let down;
canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]});
canvas.addEventListener('click',e=>{
 if(trial||blockClick||!root||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;
 const r=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),cam);
 const hit=ray.intersectObjects(items.map(v=>v.o).filter(o=>o.visible),false)[0];
 select(hit?items.findIndex(v=>v.o===hit.object):-1,true);
});
canvas.ondblclick=()=>{if(!trial&&!blockClick&&root)sel>=0?focus():fit()};
function play(v){if(v&&regionMode)endRegion();if(v&&moving)setMode(false);playing=v;id('play').innerHTML=icon(v?'pause':'play');id('play').title=v?'暫停':'播放'}
function clip(i){if(!clips.length)return;mixer.stopAllAction();action=mixer.clipAction(clips[i]).reset().play();id('clip').value=i;id('scrub').value=0;mixer.update(0);dirty=true}
on('play',()=>play(!playing));id('clip').onchange=()=>clip(+id('clip').value);
id('scrub').oninput=()=>{setMode(false);play(false);action.time=Math.min(.999999,id('scrub').value/1000)*action.getClip().duration;mixer.update(0);dirty=true};
function reset(){
 endRegion();clearMarks();
 moving=false;play(false);clip(0);
 id('bg').value='dark';id('fov').value=36;id('light').value=100;id('alpha').checked=false;id('bones').checked=false;boxMode=false;
 for(const b of ['grid','wire','spin'])flag(b,false);
 controls.enabled=true;controls.reset();sel=-1;showAll();style();view('front');
}
on('reset',()=>{reset();notice('已還原預設檢視')});
function dispose(model){
 if(!model)return;
 const tex=new Set(),mat=new Set(),geos=new Set(),rig=new Set();
 model.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.skeleton)rig.add(o.skeleton);for(const m of [o.material].flat())if(m){mat.add(m);for(const v of Object.values(m))if(v?.isTexture)tex.add(v)}});
 for(const v of [...tex,...mat,...geos,...rig]){v.dispose();v.image?.close?.()}
}
const pretty=n=>n.toLocaleString('en-US');
async function load(file){
 if(!file||trial||writing)return;if(root&&(unsaved()||inApp&&kept&&savedKey!=='')&&!confirm("目前有尚未另存的修改。要放棄修改並開啟其他模型嗎？"))return;
 const token=++loadID;
 notice('正在讀取 '+file.name+'…',0);
 try{
  if(!/\.glb$/i.test(file.name))throw Error('請選擇副檔名為 .glb 的模型。');
  const bytes=await file.arrayBuffer(),dv=new DataView(bytes);
  if(bytes.byteLength<28||dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||dv.getUint32(8,true)!==bytes.byteLength)throw Error('檔案不完整或不是 GLB 2.0。');
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,dv.getUint32(12,true))));
  if([...(json.buffers||[]),...(json.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('此模型需要外部資源，請改用內嵌貼圖的 GLB。');
  if(json.extensionsRequired?.some(x=>/draco|basisu/i.test(x)))throw Error('此版本不支援 Draco 或 KTX2 壓縮，請選用標準 GLB。');
  init();
  const manager=new T.LoadingManager();manager.setURLModifier(u=>{if(!/^(blob:|data:)/i.test(u))throw Error('已阻擋外部資源');return u});
  const gltf=await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'');
  const model=gltf.scene;if(token!==loadID){dispose(model);return}
  model.updateMatrixWorld(true);const rows=[],joints=new Set(),mats=new Set(),lights=[];
  let total=0;
  model.traverse(o=>{
   if(o.isLight)lights.push(o);if(o.isBone)joints.add(o);
   if(!o.isMesh&&!o.isPoints&&!o.isLine)return;
   const mat=[o.material].flat().map(m=>{mats.add(m);return m.name||'未命名'}).join(' / ');
   let label=(!o.name||/^(base|mesh|Object|primitive)(_|\d|$)/i.test(o.name))&&mat!=='未命名'?mat:o.name||'物件 '+(rows.length+1);
   const tri=o.isMesh?Math.floor((o.geometry.index?.count||o.geometry.attributes.position.count)/3)*(o.isInstancedMesh?o.count:1):0;total+=tri;rows.push(makeItem(gltf,json,o,label,mat,tri));
  });lights.forEach(o=>o.removeFromParent());
  const box=bounds(model),size=box.getSize(vec()),len=size.length(),center=box.getCenter(vec());
  if(!rows.length||!Number.isFinite(len)||len<=0){dispose(model);throw Error('找不到可檢視的網格。')}
  clearSelectionOverlay();clearWireOverlay();
  if(root){scene.remove(root,grid);if(bones){scene.remove(bones);bones.dispose()}mixer?.stopAllAction();dispose(root);dispose(grid)}
  newDocument(bytes,json);kept=false;root=model;scene.add(root);scale=len;filename=file.name;stamp=[file.size,rows.length,total,joints.size,...rows.map(r=>r.label)].join('|');
  const counts=new Map(),seen=new Map();for(const v of rows)counts.set(v.label,(counts.get(v.label)||0)+1);
  for(const v of rows)if(counts.get(v.label)>1){const n=(seen.get(v.label)||0)+1;seen.set(v.label,n);v.label+=" · "+n}
  items=rows;sel=-1;boxMode=false;savedKey=signature();identifyCloth(bytes,json,token);
  controls.minDistance=len*.0002;controls.maxDistance=len*80;cam.near=len*.00003;cam.far=len*200;
  grid=new T.GridHelper(len*3,36,0x81999e,0x74838b);grid.material.transparent=true;grid.material.opacity=.34;grid.position.set(center.x,box.min.y-len*.001,center.z);scene.add(grid);
  bones=joints.size?new T.SkeletonHelper(root):null;
  if(bones){bones.material.depthTest=false;bones.renderOrder=11;scene.add(bones)}
  id('bones').disabled=!bones;
  clips=gltf.animations.filter(c=>c.duration>0);mixer=new T.AnimationMixer(root);action=null;
  id('clip').replaceChildren(...clips.map((c,i)=>new Option(c.name||'動畫 '+(i+1),i)));id('anim').hidden=!clips.length;
  document.body.classList.remove('empty');panel(innerWidth>860);tab(true);build();reset();
  id('file').textContent=file.name;id('file').title=file.name;document.title=file.name+' · GLB Editor';
  id('status').textContent=file.name+'　'+(file.size/1e6).toFixed(2)+' MB';$('.emptyhint').textContent=pretty(total)+' 個三角形';
  id('stats').innerHTML=[['物件',rows.length],['三角形',total],['材質',mats.size],['骨骼',joints.size],['動畫',clips.length],['大小',(file.size/1e6).toFixed(2)+' MB']].map(([s,n])=>'<div><small>'+s+'</small>'+pretty(n)+'</div>').join('');
  clearTimeout(timer);id('toast').hidden=true;
 }catch(err){if(token===loadID){console.error(err);notice(err.message?.match(/[\u4e00-\u9fff]/)?err.message:'無法開啟模型。請確認檔案為完整、內嵌資源的 GLB 2.0。',6000)}}
}
$$('.open').forEach(btn=>btn.onclick=()=>id('choose').click());
id('choose').onchange=e=>{load(e.target.files[0]);e.target.value=''};
for(const name of ['dragover','dragenter'])window.addEventListener(name,e=>{e.preventDefault();document.body.classList.add('drag')});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')});
window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');load(e.dataTransfer.files[0])});
function download(blob,ext){if(!blob)return notice('匯出失敗');if(saver)return saver(blob,ext);const a=document.createElement('a');a.download=filename.replace(/\.glb$/i,'')+ext;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)}
on('png',()=>{
 const bg=scene.background,hide=[grid,helper,bones,gizmo.getHelper()].filter(Boolean),states=hide.map(o=>o.visible);
 try{gizmo.getHelper().visible=false;if(id('alpha').checked){scene.background=null;hide.forEach(o=>o.visible=false)}
 renderer.render(scene,cam);canvas.toBlob(blob=>download(blob,'.png'),'image/png')}
 finally{scene.background=bg;hide.forEach((o,i)=>o.visible=states[i]);dirty=true}
});
on('save',()=>{
 const s={version:1,stamp,position:cam.position.toArray(),target:controls.target.toArray(),visible:items.map(x=>x.o.visible),sel,boxMode,light:+id('light').value,fov:cam.fov,bg:id('bg').value,grid:isOn('grid'),wire:isOn('wire'),bones:id('bones').checked,clip:+id('clip').value,progress:+id('scrub').value};
 download(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),'.view.json');
});
on('restore',()=>id('config').click());
id('config').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const s=JSON.parse(await f.text());
  if(s.stamp!==stamp||s.version!==1)return notice('請先開啟與設定檔相符的 GLB。');
  if(![s.position,s.target].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||!Array.isArray(s.visible)||s.visible.length!==items.length||!Number.isInteger(s.sel)||s.sel<-1||s.sel>=items.length||!['dark','light','green','white'].includes(s.bg)||![s.fov,s.light].every(Number.isFinite))throw Error();
  play(false);flag('spin',false);controls.reset();controls.target.fromArray(s.target);cam.position.fromArray(s.position);controls.update();
  items.forEach(({o},i)=>o.visible=!items[i].deleted&&!!s.visible[i]);sel=items[s.sel]?.deleted?-1:s.sel;boxMode=!!s.boxMode;
  for(const n of ['bg','light','fov'])id(n).value=s[n];for(const n of ['wire','grid'])flag(n,!!s[n]);id('bones').checked=!!s.bones;
  if(action&&Number.isInteger(s.clip)&&clips[s.clip]){clip(s.clip);id('scrub').value=s.progress;id('scrub').oninput()}
  style();sync();notice('已載入檢視設定');
 }catch{notice('無法讀取這份檢視設定。')}
};
window.addEventListener('keydown',e=>{
 if(trial){if(e.key==='Escape')cancelTrial();if(e.metaKey||e.ctrlKey)e.preventDefault();return}
 if(id('guide').open||e.altKey)return;
 if(root&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
  if(fields.includes(e.target))e.target.blur();
  editKey(e);return
 }
 if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
 if(root&&editKey(e))return;
 if(e.metaKey||e.ctrlKey)return;
 const k=e.key.toLowerCase();
 if(k==='?')id('help').click();if(k==='o')id('choose').click();if(!root)return;
 const cmd={r:'home',f:'focus',w:'wire',g:'grid'}[k];if(cmd)id(cmd).click();if(k==='escape')select(-1)
});

// The view never becomes the source of an export. Retain the document's original
// skeleton, animations, materials, images and metadata, and edit per primitive.
let original,source,historyLog=[],cursor=0,savedKey='',moving=false,blockClick=false,gizmo,drag=null;
const pivot=new T.Object3D(),fields=['dX','dY','dZ'].map(id);
const modified=v=>v.deleted||v.delta.lengthSq()>0;
const signature=()=>fabricVersion+"|"+JSON.stringify(items.map(v=>v.deleted?null:v.delta.toArray()));
const unsaved=()=>savedKey!==''&&signature()!==savedKey;
function makeItem(gltf,json,o,label,mat,tri){
 const assoc=gltf.parser.associations,ref=assoc.get(o)||{};
 let parent=o;
 while(parent&&assoc.get(parent)?.nodes==null)parent=parent.parent;
 const ni=assoc.get(parent)?.nodes,mi=json.nodes?.[ni]?.mesh;
 const mesh=json.meshes?.[mi],pi=ref.primitives??(mesh?.primitives.length===1?0:-1);
 const writable=!!mesh?.primitives[pi]&&ref.meshes===mi;
 const linear=new T.Matrix3().setFromMatrix4(o.matrixWorld);
 const movable=writable&&!o.isInstancedMesh&&Math.abs(linear.determinant())>1e-16;
 return {o,label,mat,tri,ni,mi,pi,writable,movable,inverse:linear.invert(),delta:vec(),deleted:false};
}
function newDocument(bytes,json){
 freeCloth();
 endRegion();clearMarks();
 gizmo.detach();drag=null;blockClick=false;original=bytes;source=json;historyLog=[];cursor=0;savedKey='';moving=false;
}
function setupEditor(){
 gizmo=new TransformControls(cam,canvas);
 gizmo.setMode('translate');gizmo.setSpace('world');gizmo.setSize(.82);
 scene.add(pivot,gizmo.getHelper());
 canvas.addEventListener('pointerdown',()=>{blockClick=false},true);
 gizmo.addEventListener('change',()=>{dirty=true});
 gizmo.addEventListener('dragging-changed',e=>{controls.enabled=!e.value});
 gizmo.addEventListener('mouseDown',()=>{
  if(sel<0)return;
  blockClick=true;play(false);flag('spin',false);controls.autoRotate=false;
  drag={i:sel,start:pivot.position.clone(),before:snapshot(items[sel])};
 });
 gizmo.addEventListener('objectChange',()=>{
  if(!drag)return;
  const v=items[drag.i],d=drag.before.d.clone().add(pivot.position).sub(drag.start);
  translate(v,d);showCoords(v);if(helper)helper.box.copy(bounds(v.o));dirty=true;
 });
 gizmo.addEventListener('mouseUp',()=>{
  if(!drag)return;
  const {i,before}=drag;drag=null;record(i,before);
  requestAnimationFrame(()=>{if(root&&!drag)sync()});
 });
 canvas.addEventListener('pointercancel',()=>{if(drag){gizmo.reset();gizmo.pointerUp(null)}});
}
function snapshot(v){return {d:v.delta.clone(),deleted:v.deleted,visible:v.o.visible}}
function showCoords(v){fields.forEach((el,i)=>el.value=v?Number(v.delta.getComponent(i).toFixed(7)):0)}
function setMode(mode){
 if(gizmo.dragging)return;
 if(mode&&sel<0)notice('先點教練身上的一個部位，或在「物件」選一個。');
 endRegion();moving=mode;
 if(mode){play(false);flag('spin',false);controls.autoRotate=false}
 sync();
}
function editorSync(){
 if(!root)return;
 const v=items[sel],ok=v&&!v.deleted,live=items.filter(v=>!v.deleted);
 id('q').oninput();
 id('properties').hidden=!ok;
 const canMove=ok&&v.movable&&v.o.visible;
 for(const f of fields)f.disabled=!canMove;
 showCoords(v);
 id('zero').disabled=!canMove||!v.delta.lengthSq();
 id('delete').disabled=id('del2').disabled=!ok||!v.writable||live.length===1;
 id('delete').title=id('del2').title=live.length===1?'至少保留一個物件':'刪除選取的物件 (Delete)';
 id('move2').disabled=!canMove;
 flag('move',moving);flag('move2',moving);flag('pick',!moving&&!regionMode);
 id('undo').disabled=!cursor;id('redo').disabled=cursor===historyLog.length;
 if(regionMode){id('delete').disabled=id('del2').disabled=true}
 if(!drag){
  gizmo.detach();
  if(moving&&canMove){pivot.position.copy(bounds(v.o).getCenter(vec()));pivot.updateMatrixWorld(true);gizmo.attach(pivot)}
 }
 const count=items.filter(modified).length+(fabricVersion?1:0);
 id('changes').hidden=!count&&!unsaved();
 id('changes').textContent=(unsaved()?'尚未另存':'已匯出')+' · '+count;
 const stats=id('stats').querySelectorAll('div');
 if(stats.length){stats[0].lastChild.textContent=live.length;stats[1].lastChild.textContent=pretty(live.reduce((n,v)=>n+v.tri,0))}
 $('.emptyhint').textContent=pretty(live.reduce((n,v)=>n+v.tri,0))+' 個三角形';
 if(v&&!v.writable)id('details').textContent='此物件僅供檢視，無法定位原始網格。';
 else if(v&&!v.movable)id('details').textContent='此物件是實例群組或含零縮放，只支援刪除。';
}
function translate(v,d){
 if(!v.movable||v.delta.equals(d))return;
 if(d.length()<1e-10)d.set(0,0,0);
 const o=v.o;
 if(!v.base){
  const old=o.geometry,p=old.attributes.position;
  v.base=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){v.base[3*i]=p.getX(i);v.base[3*i+1]=p.getY(i);v.base[3*i+2]=p.getZ(i)}
  o.geometry=old.clone();
  o.geometry.setAttribute('position',new T.BufferAttribute(v.base.slice(),3).setUsage(T.DynamicDrawUsage));
  if(!items.some(item=>item.o.geometry===old))old.dispose();
 }
 const diff=d.clone().applyMatrix3(v.inverse);
 const g=o.geometry,p=g.attributes.position;
 for(let i=0;i<p.count;i++)p.setXYZ(i,v.base[3*i]+diff.x,v.base[3*i+1]+diff.y,v.base[3*i+2]+diff.z);
 p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
 if(o.isSkinnedMesh){o.boundingBox=null;o.boundingSphere=null}
 v.delta.copy(d);dirty=true;
}
function record(i,before){
 const after=snapshot(items[i]);
 if(after.d.equals(before.d)&&after.deleted===before.deleted)return;
 historyLog.splice(cursor);historyLog.push({i,before,after});cursor++;
 if(historyLog.length>250){historyLog.shift();cursor--}
}
function shiftHistory(back){
 if(trial)return;
 if(regionMode)endRegion();
 if(drag||!(back?cursor>0:cursor<historyLog.length))return;
 const op=historyLog[back?--cursor:cursor++],state=back?op.before:op.after,v=items[op.i];
 if(op.fabric){paintRecord(op,!back);clearMarks();sync();notice(back?"已復原填補":"已重做填補");return}
 play(false);translate(v,state.d.clone());v.deleted=state.deleted;
 v.o.visible=state.visible&&!state.deleted;
 sel=v.deleted?-1:op.i;
 sync();if(sel>=0)v.row.scrollIntoView({block:'nearest'});
 notice((back?'已復原':'已重做')+' · '+v.label,1300);
}
function numeric(d){
 if(sel<0||drag||!items[sel].movable)return;
 const v=items[sel],before=snapshot(v);
 if(!d.toArray().every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)){notice('請輸入有效的位移數值。');showCoords(v);return}
 play(false);translate(v,d);record(sel,before);sync();
}
fields.forEach(el=>{
 el.onchange=()=>numeric(vec(...fields.map(e=>e.valueAsNumber)));
 el.onkeydown=e=>{if(e.key==='Enter')el.blur();if(e.key==='Escape'){showCoords(items[sel]);el.blur()}};
});
function removeSelected(){
 if(regionMode)return;
 if(sel<0||drag||id('delete').disabled)return;
 const v=items[sel],before=snapshot(v);play(false);
 v.deleted=true;v.o.visible=false;record(sel,before);sel=-1;
 if(!items.some(x=>!x.deleted&&x.o.visible)){showAll();fit()}else sync();
 notice('已刪除 '+v.label+'，可按復原',2100);
}
on('move',()=>setMode(true));on('pick',()=>setMode(false));on('move2',()=>setMode(!moving));
on('zero',()=>numeric(vec()));on('delete',removeSelected);on('del2',removeSelected);
on('undo',()=>shiftHistory(true));on('redo',()=>shiftHistory(false));
function editKey(e){
 const k=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
 if(cmd&&k==='s'){e.preventDefault();if(!e.repeat)id('export').click();return true}
 if(cmd&&k==='z'&&!e.shiftKey&&regionMode==='grow'&&undoSelection()){e.preventDefault();return true}
 if(cmd&&(k==='z'||k==='y')){e.preventDefault();shiftHistory(k==='z'&&!e.shiftKey);return true}
 if(cmd)return false;
 if(k==='b'||k==='l'){e.preventDefault();startRegion(k==='l'?'free':'rect');return true}
 if(k==='escape'&&(regionMode||marks.length||clothSelection.size)){if(stroke)cancelStroke();else{endRegion();clearMarks();sync()}return true}
 if(k==='delete'||k==='backspace'){e.preventDefault();if(!e.repeat)removeSelected();return true}
 if(k==='escape'&&drag){gizmo.reset();return true}
 if(k==='m'||k==='v'){setMode(k==='m');return true}
 return false;
}
window.addEventListener('beforeunload',e=>{if(!inApp&&unsaved()){e.preventDefault();e.returnValue=''}});
function writeGLB(png=null,mime='image/png'){
 if(!png&&!items.some(modified))return new Blob([original],{type:'model/gltf-binary'});
 const doc=JSON.parse(JSON.stringify(source)),data=new DataView(original);
 const u32=(...nums)=>new Uint32Array(nums);
 const chunks=[],extra=[];let cursor=12,len=0;
 while(cursor+8<=original.byteLength){
  const n=data.getUint32(cursor,true),type=data.getUint32(cursor+4,true);
  if(cursor+8+n>original.byteLength)throw Error('GLB 區塊資料不完整。');
  if(type===0x004e4942){chunks.push(new Uint8Array(original,cursor+8,n));len=n}
  else if(type!==0x4e4f534a)extra.push(new Uint8Array(original,cursor,8+n));
  cursor+=n+8;
 }
 if(!len||!doc.buffers?.[0]||doc.buffers[0].uri)throw Error('另存編輯需要具有內嵌二進位區塊的標準 GLB。');
 function writePosition(v,prim){
  const arr=v.o.geometry.attributes.position.array,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<arr.length;i++){
   if(!Number.isFinite(arr[i]))throw Error('位移超出可儲存的範圍。');
   const k=i%3;min[k]=Math.min(min[k],arr[i]);max[k]=Math.max(max[k],arr[i]);
  }
  const bufferView=doc.bufferViews.push({buffer:0,byteOffset:len,byteLength:arr.byteLength,target:34962})-1;
  chunks.push(arr);len+=arr.byteLength;
  const accessor={bufferView,componentType:5126,type:'VEC3',count:arr.length/3,min,max};
  prim.attributes.POSITION=doc.accessors.push(accessor)-1;
 }
 const byNode=new Map();
 for(const v of items.filter(modified)){
  if(!v.writable)throw Error('無法取得原始物件資料。');
  if(!byNode.has(v.ni))byNode.set(v.ni,new Map());
  byNode.get(v.ni).set(v.pi,v);
 }
 const removed=new Set();
 for(const [ni,edits] of byNode){
  const node=doc.nodes[ni],copy=JSON.parse(JSON.stringify(doc.meshes[node.mesh]));
  copy.primitives=copy.primitives.filter((p,i)=>{
   const v=edits.get(i);if(!v)return true;if(v.deleted)return false;
   if(v.delta.lengthSq())writePosition(v,p);return true;
  });
  if(copy.primitives.length)node.mesh=doc.meshes.push(copy)-1;
  else{
   removed.add(ni);delete node.mesh;delete node.skin;delete node.weights;
   if(node.extensions?.EXT_mesh_gpu_instancing){delete node.extensions.EXT_mesh_gpu_instancing;if(!Object.keys(node.extensions).length)delete node.extensions}
   if(!node.children?.length&&node.camera==null&&!node.extensions&&!doc.skins?.some(s=>s.joints.includes(ni)))delete node.name;
  }
 }
 // Empty hierarchy nodes may still carry children, bone bindings or animation tracks.
 const used=new Set(doc.nodes.map(n=>n.mesh).filter(m=>m!=null)),remap=new Map(),meshes=[];
 doc.meshes.forEach((mesh,i)=>{if(used.has(i)){remap.set(i,meshes.length);meshes.push(mesh)}});
 doc.meshes=meshes;for(const n of doc.nodes)if(n.mesh!=null)n.mesh=remap.get(n.mesh);
 if(doc.animations){
  for(const a of doc.animations)a.channels=a.channels.filter(ch=>!(removed.has(ch.target.node)&&ch.target.path==='weights'));
  doc.animations=doc.animations.filter(a=>a.channels.length);if(!doc.animations.length)delete doc.animations;
 }
 if(png&&cloth.blank){
  const block=new Uint8Array(Math.ceil(png.length/4)*4);block.set(png);
  const bufferView=doc.bufferViews.push({buffer:0,byteOffset:len,byteLength:png.length})-1;
  chunks.push(block);len+=block.length;
  doc.images=doc.images||[];doc.textures=doc.textures||[];
  const imageIndex=doc.images.push({mimeType:mime,bufferView})-1;
  const textureIndex=doc.textures.push({source:imageIndex})-1;
  const paint=doc.materials[cloth.materialIndex??0].pbrMetallicRoughness ||= {};
  paint.baseColorFactor=[1,1,1,1];paint.baseColorTexture={index:textureIndex};
 }else if(png){
  const im=doc.images[cloth.imageIndex??0],bv=doc.bufferViews[im.bufferView],begin=bv.byteOffset||0,end=begin+Math.ceil(bv.byteLength/4)*4;
  const block=new Uint8Array(Math.ceil(png.byteLength/4)*4);block.set(png);
  const input=chunks[0],change=block.byteLength-(end-begin);
  if(doc.bufferViews.some(v=>v!==bv&&(v.byteOffset||0)<end&&(v.byteOffset||0)+v.byteLength>begin))throw Error('貼圖與其他資料重疊，無法安全寫入。');
  for(const v of doc.bufferViews)if((v.byteOffset||0)>=end)v.byteOffset+=change;
  chunks.splice(0,1,input.subarray(0,begin),block,input.subarray(end));len+=change;
  im.mimeType=mime;bv.byteLength=png.byteLength;
  
 }
 doc.buffers[0].byteLength=len;
 const json=new TextEncoder().encode(JSON.stringify(doc)),pad=new Uint8Array((-json.length)&3).fill(32),n=json.length+pad.length;
 const total=28+n+len+extra.reduce((s,b)=>s+b.byteLength,0);
 if(total>0xffffffff)throw Error('輸出超過 GLB 大小上限。');
 return new Blob([u32(0x46546c67,2,total,n,0x4e4f534a),json,pad,u32(len,0x004e4942),...chunks,...extra],{type:'model/gltf-binary'});
}
// small: a picture that came as a JPEG goes back as one. Luna's body alone is 3960 x 3960: as a PNG the model may be over the app's 30 MB.
async function buildGLB(small=false){
 const stamp=signature(),doc=original;let png=null,mime='image/png';
 if(fabricVersion){
  if(small&&!cloth.blank&&source.images[cloth.imageIndex]?.mimeType==='image/jpeg')mime='image/jpeg';
  notice(small?'正在寫入貼圖…':'正在寫入無損貼圖…',0);const f=await new Promise(r=>cloth.cv.toBlob(r,mime,.95));png=new Uint8Array(await f.arrayBuffer());
 }
 if(stamp!==signature()||doc!==original)throw Error('模型已變動，請重新另存。');
 return writeGLB(png,mime);
}
async function exportModel(outputName,validate=false){
 if(!root||drag||trial||writing)throw Error('模型尚未準備好');writing=true;id('export').disabled=true;
 try{
  const blob=await buildGLB();
  let validation=null;
  if(validate&&!inApp){ // the app's page has no validator: 「穿上」 checks the coach itself
   notice('正在驗證 GLB 與 UV 資料…',0);
   const gltfValidator=await import('gltf-validator'); // only when asked: the app's page has no copy of it
   const report=await gltfValidator.validateBytes(new Uint8Array(await blob.arrayBuffer()),{maxIssues:100000,writeTimestamp:false});
   validation={errors:report.issues.numErrors,warnings:report.issues.numWarnings};
   if(report.issues.truncated||validation.errors)throw Error('GLB 驗證失敗：'+validation.errors+' 個錯誤');
  }
  if(outputName){
   if(!/^[^/\\]+\.glb$/i.test(outputName))throw Error('輸出名稱必須是 GLB 檔名');
   const a=document.createElement('a');a.download=outputName;a.href=URL.createObjectURL(blob);a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  }else download(blob,'-edited.glb');
  savedKey=signature();editorSync();
  notice('已建立 GLB 副本 · '+(blob.size/1e6).toFixed(2)+' MB'+(validation?' · 驗證零錯誤':''));
  return validation;
 }finally{writing=false;id('export').disabled=false}
}
on('export',()=>exportModel().catch(err=>{console.error(err);notice('另存失敗，'+err.message,6000)}));

// A read-only triangle selection, drawn separately from the model and its materials.
let regionMode='',stroke=null,marks=[],markDirty=false;
const trace=id('trace'),ink=trace.getContext('2d'),selectedFaces=new Map();
// Keep model zoom available while the selection canvas is above the view.
trace.addEventListener('wheel',e=>{
 e.preventDefault();
 canvas.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,
  clientX:e.clientX,clientY:e.clientY,deltaX:e.deltaX,deltaY:e.deltaY,deltaZ:e.deltaZ,
  deltaMode:e.deltaMode,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey}));
},{passive:false});

function coord(e){
 const b=trace.getBoundingClientRect();return [Math.max(0,Math.min(b.width-1,e.clientX-b.left)),Math.max(0,Math.min(b.height-1,e.clientY-b.top))];
}
function cancelStroke(){stroke=null;ink.clearRect(0,0,trace.width,trace.height)}
// The selection is stored in texture coordinates. Draw those exact texels on
// the surface so point growth remains visible even without a selected face.
let selectionOverlay=null,selectionTexture=null,selectionOwner=null;
function clearSelectionOverlay(){
 if(selectionOverlay){selectionOverlay.removeFromParent();selectionOverlay.material.dispose()}
 selectionTexture?.dispose();selectionOverlay=selectionTexture=selectionOwner=null;
}
function syncSelectionOverlay(change=null){
 id('selectionDisplay').hidden=!clothSelection.size;
 if(!cloth||!clothSelection.size){clearSelectionOverlay();return}
 const owner=cloth.torso.o;
 let fresh=false;
 if(selectionOwner!==owner||selectionTexture?.image.width!==width){
  clearSelectionOverlay();
  const pixels=new Uint8Array(width*width*4);
  selectionTexture=new T.DataTexture(pixels,width,width,T.RGBAFormat);
  selectionTexture.colorSpace=T.SRGBColorSpace;
  selectionTexture.minFilter=T.LinearFilter;selectionTexture.magFilter=T.LinearFilter;
  selectionTexture.generateMipmaps=false;selectionTexture.flipY=false;
  selectionTexture.userData.uploaded=false;selectionTexture.onUpdate=()=>{if(selectionTexture){selectionTexture.userData.uploaded=true;selectionTexture.userData.fullPending=false}};fresh=true;
  const mat=new T.MeshBasicMaterial({map:selectionTexture,transparent:true,depthWrite:false,
   side:T.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  if(owner.isSkinnedMesh){
   selectionOverlay=new T.SkinnedMesh(owner.geometry,mat);
   selectionOverlay.bindMode=owner.bindMode;selectionOverlay.bind(owner.skeleton,owner.bindMatrix);
  }else selectionOverlay=new T.Mesh(owner.geometry,mat);
  selectionOverlay.morphTargetInfluences=owner.morphTargetInfluences;
  selectionOverlay.raycast=()=>{};selectionOverlay.renderOrder=11;selectionOverlay.frustumCulled=false;
  owner.add(selectionOverlay);selectionOwner=owner;
 }
 const pixels=selectionTexture.image.data,outline=id('outlineToggle').checked;
 const alpha=Math.round(+id('outlineOpacity').value*2.55),line=+id('outlineWidth').value;
 const partial=change&&!fresh&&selectionTexture.userData.uploaded&&!selectionTexture.userData.fullPending;
 let affected=clothSelection;
 if(partial){
  affected=new Set();
  for(const p of [...change.added,...change.removed]){
   affected.add(p);
   const x=p%width;
   if(x>=line)affected.add(p-line);
   if(x<width-line)affected.add(p+line);
   if(p>=line*width)affected.add(p-line*width);
   if(p+line*width<width*width)affected.add(p+line*width);
  }
 }else{
  pixels.fill(0);selectionTexture.clearUpdateRanges();selectionTexture.userData.fullPending=true;
 }
 const rows=new Map();
 for(const p of affected){
  const x=p%width,k=p*4;
  if(!clothSelection.has(p)){
   if(!partial)continue;
   pixels[k]=pixels[k+1]=pixels[k+2]=pixels[k+3]=0;
  }else{
   const edge=outline&&(!clothSelection.has(p-line)||!clothSelection.has(p+line)||
    !clothSelection.has(p-line*width)||!clothSelection.has(p+line*width)||x<line||x>=width-line);
   pixels[k]=edge?112:51;pixels[k+1]=edge?255:237;pixels[k+2]=edge?168:181;
   pixels[k+3]=edge?255:alpha;
  }
  if(partial){
   const y=Math.floor(p/width),range=rows.get(y);
   if(range){range[0]=Math.min(range[0],x);range[1]=Math.max(range[1],x)}
   else rows.set(y,[x,x]);
  }
 }
 if(partial)for(const [y,[left,right]] of rows)selectionTexture.addUpdateRange((y*width+left)*4,(right-left+1)*4);
 selectionTexture.needsUpdate=true;dirty=true;
}
for(const key of ['outlineToggle','outlineOpacity','outlineWidth'])id(key).oninput=()=>syncSelectionOverlay();
function updateRegionUI(change=null){
 fabricUI();syncSelectionOverlay(change);
 let n=0;for(const ids of selectedFaces.values())n+=ids.size;
 id('result').textContent=n?pretty(n)+' 個面 · '+selectedFaces.size+' 個物件':'在模型上拖曳選取';
 id('clearR').disabled=!!trial||(!n&&!clothSelection.size);
 for(const item of items)item.row?.classList.toggle('inRegion',selectedFaces.has(item));
 id('drawing').hidden=!regionMode;id('finish').hidden=!regionMode;
 id('regionbar').hidden=!regionMode&&!n&&!clothSelection.size;
 id('lassoSettings').hidden=!['free','grow'].includes(regionMode);id('growControls').hidden=regionMode!=='grow';flag('grow',regionMode==='grow');flag('region',regionMode);flag('rect',regionMode==='rect');flag('free',regionMode==='free');
}
function startRegion(type){
 if(!selectedFaces.size)id('combine').value='replace';
 if(!root||drag||trial)return;
 play(false);flag('spin',false);controls.autoRotate=false;
 moving=false;gizmo.detach();sel=-1;regionMode=type;
 cancelStroke();trace.hidden=false;sync();updateRegionUI();
 if(innerWidth<=860&&!aside.hidden)panel(false);
}
function endRegion(){
 cancelStroke();trace.hidden=true;regionMode='';updateRegionUI();
 if(root)flag('pick',!moving);dirty=true;
}
function clearMarks(){
 clothSelection.clear();
 for(const m of marks){scene.remove(m.mesh);m.mesh.geometry.dispose();m.mesh.material.dispose()}
 marks=[];selectedFaces.clear();updateRegionUI();dirty=true;
}
on('region',()=>regionMode?endRegion():startRegion('rect'));
on('grow',()=>startRegion('grow'));on('circle',()=>startRegion('circle'));on('rect',()=>startRegion('rect'));on('free',()=>startRegion('free'));
on('finish',endRegion);on('clearR',()=>{clearMarks();id('combine').value='replace'});
function drawStroke(){
 const {pts,op}=stroke,first=pts[0],last=pts.at(-1),path=new Path2D();
 if(regionMode==='circle'){path.arc(first[0],first[1],Math.max(.01,Math.hypot(last[0]-first[0],last[1]-first[1])),0,Math.PI*2)}
 else if(regionMode==='rect')path.rect(first[0],first[1],last[0]-first[0],last[1]-first[1]);
 else{path.moveTo(...first);for(const p of pts.slice(1))path.lineTo(...p);path.closePath()}
 ink.clearRect(0,0,trace.width,trace.height);ink.fillStyle=op==='subtract'?'#ff8a7d30':'#79f4cb30';
 ink.fill(path);ink.strokeStyle='#071b23';ink.lineWidth=3;ink.setLineDash([]);ink.stroke(path);
 ink.strokeStyle=op==='subtract'?'#ff9b8a':'#acffe9';ink.lineWidth=1.8;ink.setLineDash([6,3]);ink.stroke(path);
 return path;
}
trace.onpointerdown=e=>{
 if(!regionMode||stroke||e.button!==0)return;
 e.preventDefault();trace.setPointerCapture(e.pointerId);
 trace.width=trace.clientWidth;trace.height=trace.clientHeight;
 stroke={id:e.pointerId,op:e.altKey?'subtract':e.shiftKey?'add':id('combine').value,pts:[coord(e)]};
};
trace.onpointermove=e=>{
 if(stroke?.id!==e.pointerId)return;
 const p=coord(e),prev=stroke.pts.at(-1);
 if(Math.hypot(p[0]-prev[0],p[1]-prev[1])<1)return;
 stroke.pts.push(p);drawStroke();
};
trace.onpointercancel=cancelStroke;
// Two fingers while a part is chosen move and zoom the picture, as they do without, and choose nothing. A first finger waits till it moves or is lifted
// before it chooses: a second may still come. From then on both are the camera's till the last one is lifted; a third is left out.
const fingers=new Map();let twoFingers=false,held=null,letGo=false;
const again=(at,type,e)=>at.dispatchEvent(new PointerEvent(type,e));
function toCamera(type,e){
 again(canvas,type,e);
 // OrbitControls takes the finger for its own canvas. Every later event of it must still come here, or it would be counted as down for ever.
 if(type==='pointerdown')trace.setPointerCapture(e.pointerId);
}
function choose(){const e=held;held=null;letGo=true;try{again(trace,'pointerdown',e)}finally{letGo=false}}
function forgetFingers(){
 for(const e of fingers.values())if(twoFingers)toCamera('pointercancel',e);
 if(fingers.size)cancelStroke();
 fingers.clear();twoFingers=false;held=null;
}
trace.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'||letGo)return;
 if(e.isPrimary)forgetFingers(); // the first finger on the glass: one whose end never came is not there any more
 e.preventDefault();e.stopImmediatePropagation();
 if(fingers.size===2)return;
 fingers.set(e.pointerId,e);
 if(twoFingers){toCamera('pointerdown',e);return}
 if(fingers.size===1){held=e;trace.setPointerCapture(e.pointerId);return}
 held=null;cancelStroke();twoFingers=true;for(const f of fingers.values())toCamera('pointerdown',f);
},true);
for(const type of ['pointermove','pointerup','pointercancel'])trace.addEventListener(type,e=>{
 if(e.pointerType!=='touch')return;
 const mine=fingers.has(e.pointerId);
 if(!mine||twoFingers)e.stopImmediatePropagation();
 if(!mine)return;
 if(twoFingers)toCamera(type,e);
 else if(held&&(type==='pointerup'||type==='pointermove'&&Math.hypot(e.clientX-held.clientX,e.clientY-held.clientY)>6))choose();
 if(type==='pointermove'){fingers.set(e.pointerId,e);return}
 held=null;fingers.delete(e.pointerId);if(!fingers.size)twoFingers=false;
},true);
trace.onpointerup=e=>{
 if(stroke?.id!==e.pointerId)return;
 const p=coord(e);stroke.pts.push(p);
 const {pts,op}=stroke;
 const radius=Math.hypot(pts.at(-1)[0]-pts[0][0],pts.at(-1)[1]-pts[0][1]);
 const boundsPts=regionMode==='circle'?[[pts[0][0]-radius,pts[0][1]-radius],[pts[0][0]+radius,pts[0][1]+radius]]:pts;
 const xs=boundsPts.map(p=>p[0]),ys=boundsPts.map(p=>p[1]),x=Math.max(0,Math.floor(Math.min(...xs))),y=Math.max(0,Math.floor(Math.min(...ys)));
 const w=Math.min(trace.width,Math.ceil(Math.max(...xs)))-x,h=Math.min(trace.height,Math.ceil(Math.max(...ys)))-y;
 try{
  if(w<3||h<3){notice('請拖曳一個較大的範圍');return}
  const path=drawStroke();ink.clearRect(0,0,trace.width,trace.height);ink.fillStyle='#fff';ink.fill(path);
  const mask=ink.getImageData(x,y,w,h).data;
  const hit=visibleTriangles(x,y,w,h,mask);const textile=clothHits(hit,x,y,w,h,mask,op);
  const next=op==='replace'?new Map():new Map([...selectedFaces].map(([v,s])=>[v,new Set(s)]));
  for(const [item,faces] of hit){
   const s=next.get(item)||new Set();
   for(const f of faces)op==='subtract'?s.delete(f):s.add(f);
   if(s.size)next.set(item,s);else next.delete(item);
  }
  clearMarks();clothSelection=textile;
  for(const [item,faces] of next){selectedFaces.set(item,faces);markFaces(item,faces)}
  if(!hit.size)notice('未選到可見的三角面',1700);
  updateRegionUI();dirty=true;
 }catch(error){notice(error.message);console.error(error)}
 finally{cancelStroke()}
};
new ResizeObserver(cancelStroke).observe(trace);
function visibleObject(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true}
const point=vec();
function worldVertices(o){
 const out=new Float32Array(o.geometry.attributes.position.count*3);
 for(let i=0;i<out.length/3;i++)o.getVertexPosition(i,point).applyMatrix4(o.matrixWorld).toArray(out,i*3);
 return out;
}
function visibleTriangles(x,y,w,h,mask){
 // Offscreen ID pass. The depth buffer excludes occluded faces, even for rigged meshes.
 const list=items.filter(v=>!v.deleted&&v.o.isMesh&&visibleObject(v.o));
 if(list.some(v=>v.o.isInstancedMesh))throw Error('實例群組暫不支援表面選區');
 const count=list.reduce((s,v)=>s+v.tri,0);
 if(count>2500000)throw Error('請先隱藏部分物件，再進行選區檢查');
 // Drawn larger than it is seen: on a phone's small picture many faces are under a pixel, and each one missed was a hole in the part chosen.
 const k=Math.max(1,Math.min(4,Math.round(2400/Math.max(trace.width,trace.height))));
 const pass=new T.Scene(),ranges=[],target=new T.WebGLRenderTarget(trace.width*k,trace.height*k,{depthBuffer:true});
 const prev=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
 const pix=new Uint8Array(w*h*k*k*4);let seq=1;
 try{
  root.updateMatrixWorld(true);
  for(const v of list){
   const o=v.o,g=o.geometry,index=g.index,world=worldVertices(o),n=v.tri*3;
   const pos=new Float32Array(n*3),col=new Uint8Array(n*3),start=seq;
   for(let i=0;i<n;i++){
    const j=(index?index.getX(i):i)*3;
    pos[3*i]=world[j];pos[3*i+1]=world[j+1];pos[3*i+2]=world[j+2];
    col[3*i]=seq&255;col[3*i+1]=(seq>>8)&255;col[3*i+2]=(seq>>16)&255;
    if(i%3===2)seq++;
   }
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('color',new T.BufferAttribute(col,3,true));
   const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,blending:T.NoBlending});
   const m=new T.Mesh(geo,mat);m.frustumCulled=false;pass.add(m);ranges.push({v,start,end:seq});
  }
  renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.render(pass,cam);
  renderer.readRenderTargetPixels(target,x*k,(trace.height-y-h)*k,w*k,h*k,pix);
 }finally{
  renderer.setRenderTarget(prev);renderer.setClearColor(clear,alpha);target.dispose();dispose(pass);dirty=true;
 }
 const ids=new Set(),result=new Map();
 for(let row=0;row<h*k;row++)for(let c=0;c<w*k;c++){
  if(mask[4*(Math.floor(row/k)*w+Math.floor(c/k))+3]<128)continue;
  const i=4*((h*k-1-row)*w*k+c),val=pix[i]+(pix[i+1]<<8)+(pix[i+2]<<16);
  if(val>0&&val<seq)ids.add(val);
 }
 let j=0;
 for(const val of [...ids].sort((a,b)=>a-b)){
  while(ranges[j].end<=val)j++;
  const {v,start}=ranges[j];if(!result.has(v))result.set(v,new Set());result.get(v).add(val-start);
 }
 return result;
}
function markFaces(v,faces){
 const o=v.o,geometry=new T.BufferGeometry(),index=o.geometry.index,indices=[];
 for(const face of faces)for(let k=0;k<3;k++)indices.push(index?index.getX(face*3+k):face*3+k);
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(indices.length*3),3));
 const mat=new T.MeshBasicMaterial({color:0x33edb5,transparent:true,opacity:.56,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 mat.forceSinglePass=true;
 const mesh=new T.Mesh(geometry,mat);mesh.renderOrder=5;mesh.frustumCulled=false;
 scene.add(mesh);marks.push({v,mesh,indices,offset:vec(Infinity,0,0)});markDirty=true;
}
function refreshMarks(){
 if(selectionOverlay)selectionOverlay.visible=!trial&&visibleObject(selectionOwner);
 if(!marks.length)return;
 root.updateMatrixWorld(true);
 for(const {v,mesh,indices,offset}of marks){
  mesh.visible=!trial&&!v.deleted&&visibleObject(v.o)&&!(v===cloth?.torso&&clothSelection.size);
  if(!mesh.visible||(!markDirty&&!playing&&!action&&offset.equals(v.delta)))continue;
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<indices.length;i++)v.o.getVertexPosition(indices[i],point).applyMatrix4(v.o.matrixWorld).toArray(p.array,i*3);
  p.needsUpdate=true;offset.copy(v.delta);
 }
 markDirty=false;
}

id('sensitivity').oninput=()=>{id('sensitivityValue').textContent=id('sensitivity').value+'%'};


let cloth=null,clothSelection=new Set(),fabricVersion=0,fabricSerial=0,trial=null,writing=false;
let textureLimit=4096,width=3960, projection=new Map(), paintCandidates=[], selectionHistory=[];
function freeCloth(){
 clearSelectionOverlay();
 if(cloth?.cv){cloth.cv.width=1;cloth.cv.height=1}
 width=3960;selectionHistory=[];paintCandidates=[];projection.clear();cloth=null;clothSelection.clear();fabricVersion=fabricSerial=0;
}
async function identifyCloth(buf,doc,token){
 try{
  // Discover editable UV meshes from their actual material bindings.
  const candidates=[];
  for(const v of items){
   if(!v.writable||!v.o.isMesh||v.o.isInstancedMesh||!v.o.geometry.attributes.uv||Array.isArray(v.o.material))continue;
   const prim=doc.meshes[v.mi]?.primitives[v.pi],mi=prim?.material,material=doc.materials?.[mi];
   if(!material)continue;
   const base=material.pbrMetallicRoughness?.baseColorTexture;
   const tex=base&&doc.textures?.[base.index],imageIndex=tex?.source,img=doc.images?.[imageIndex];
   const mat=v.o.material,blank=!base&&!mat.map,size=mat.map?.image?.width;
   if(blank||(img&&img.bufferView!=null&&size&&mat.map.image.height))
    candidates.push({torso:v,materialIndex:mi,imageIndex,blank,size:Math.min(textureLimit,Math.max(size||0,mat.map?.image.height||0))});
  }
  paintCandidates=candidates;
  const select=id('paintTarget');
  select.replaceChildren(...candidates.map((c,i)=>new Option(c.torso.label+' · '+c.torso.mat,i)));
  id('targetLabel').hidden=!candidates.length;
  function activate(i){
   if(fabricVersion||trial)return;
   const c=candidates[i];if(!c)return;
   if(cloth?.cv)freeCloth();
   width=c.blank?2048:c.size;
   cloth={...c,id:'generic',map:new Uint8Array(width*width).fill(3)};
   clearMarks();fabricUI();
  }
  select.onchange=()=>{const c=candidates[+select.value];if(inApp&&fabricVersion&&c)void nextMaterial(c.materialIndex,c.torso.label);else activate(+select.value)};
  if(candidates.length){activate(0);return}
  id('targetLabel').hidden=true;
  cloth=null;fabricUI();
 }catch(e){console.warn('無法確認服裝貼圖',e)}
}
function fabricUI(){
 id('paintTarget').disabled=!!fabricVersion&&!inApp||!!trial;
 const blue=cloth?.id==='generic'||cloth?.id==='blue',n=clothSelection.size,has=selectedFaces.size>0;
 const button=id('preview');button.hidden=!!trial;button.disabled=!n;id('smooth').hidden=!!trial;id('smooth').disabled=!n;id('uniform').hidden=!!trial;id('uniform').disabled=!n;id('photoOpen').disabled=!cloth;
 id('inspect').hidden=!trial;id('swatches').hidden=!cloth;
 const prompt=!cloth?'找不到具有 UV 與可寫入材質的網格。':
  '請圈選模型表面';
 id('fabricLabel').textContent=trial?'填補預覽 · 外圍取樣 '+pretty(trial.samples)+' 點':
  n?'可填補 '+pretty(n)+' 個像素':(has&&cloth?'選區內沒有可填補的像素。':'')+prompt;
 button.title=n?'取樣選區外圍 4 像素並預覽':prompt;
}
function clothHits(hit,x,y,w,h,mask,op){
 const set=op==='replace'?new Set():new Set(clothSelection);
 const hits=[];
 if(op==='replace')projection.clear();
 if(!cloth||!hit.has(cloth.torso))return set;
 const {o}=cloth.torso,g=o.geometry,uv=g.attributes.uv,idx=g.index;
 const matrix=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(o.matrixWorld);
 if(op!=='subtract')cloth.seenFrom=matrix.clone();
 const pos=new T.Vector3(),verts=new Map();
 function vertex(i){
  if(!verts.has(i)){
   const a=new T.Vector4().set(...o.getVertexPosition(i,pos).toArray(),1).applyMatrix4(matrix);
   verts.set(i,[uv.getX(i)*width-.5,uv.getY(i)*width-.5,a.x,a.y,a.w]);
  }
  return verts.get(i)
 }
 for(const face of hit.get(cloth.torso)){
  const [A,B,C]=[0,1,2].map(k=>vertex(idx?idx.getX(3*face+k):3*face+k));
  const [ax,ay]=A,[bx,by]=B,[cx,cy]=C,den=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(Math.abs(den)<1e-6)continue;
  const loX=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),hiX=Math.min(width-1,Math.floor(Math.max(ax,bx,cx))),loY=Math.max(0,Math.ceil(Math.min(ay,by,cy))),hiY=Math.min(width-1,Math.floor(Math.max(ay,by,cy)));
  for(let t=loY;t<=hiY;t++)for(let s=loX;s<=hiX;s++){
   const address=t*width+s;if(!cloth.map[address])continue;
   const b=((s-ax)*(cy-ay)-(t-ay)*(cx-ax))/den,c=((t-ay)*(bx-ax)-(s-ax)*(by-ay))/den,a=1-b-c;
   if(Math.min(a,b,c)<-1e-6)continue;
   const W=a*A[4]+b*B[4]+c*C[4];if(W<=0)continue;
   const i=Math.floor((1+(a*A[2]+b*B[2]+c*C[2])/W)*.5*trace.width)-x;
   const j=Math.floor((1-(a*A[3]+b*B[3]+c*C[3])/W)*.5*trace.height)-y;
   if(i<0||i>=w||j<0||j>=h||mask[4*(j*w+i)+3]<128)continue;
   if(op==='subtract'){set.delete(address);projection.delete(address)}else{
    set.add(address);projection.set(address,[i+x,j+y]);if(regionMode==='free')hits.push(address);
   }
  }
 }
 if(regionMode==='free'&&hits.length&&stroke){
  loadTextile();
  const [sx,sy]=stroke.pts[0];
  let seed=hits[0],dist=Infinity;
  for(const p of hits){
   const [px,py]=projection.get(p),d=(px-sx)**2+(py-sy)**2;
   if(d<dist){dist=d;seed=p}
  }
  const ref=cloth.rgba[seed],limit=180*(1-(+id('sensitivity').value-1)/99)+3;
  for(const p of hits){
   const v=cloth.rgba[p],d=Math.hypot((v&255)-(ref&255),(v>>>8&255)-(ref>>>8&255),(v>>>16&255)-(ref>>>16&255));
   if(d>limit){set.delete(p);projection.delete(p)}
  }
 }
 return set;
}
function loadTextile(){
 if(cloth.cv)return;
 const cv=document.createElement('canvas');cv.width=cv.height=width;
 const ctx=cv.getContext('2d',{willReadFrequently:true}),base=cloth.torso.o.material.map;
 if(!base){
  const mat=cloth.torso.o.material;
  ctx.fillStyle='#'+mat.color.getHexString();ctx.fillRect(0,0,width,width);
  const tex=new T.CanvasTexture(cv);tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;
  mat.map=tex;mat.color.set(0xffffff);mat.needsUpdate=true;
 }else ctx.drawImage(base.image,0,0,width,width);
 const image=ctx.getImageData(0,0,width,width);
 const channels=[];
 for(const v of items)for(const mat of [v.o.material].flat()){
  for(const key of ['map','emissiveMap']){
   const tex=mat?.[key];if(tex&&tex.image===(base?.image||cv))channels.push(tex);
  }
 }
 Object.assign(cloth,{cv,ctx,image,rgba:new Uint32Array(image.data.buffer),channels:[...new Set(channels)]});
}
function flushTextile(region){
 const {cv,ctx,image,channels}=cloth;
 ctx.putImageData(image,0,0,...region);
 // The card keeps the size a texture first had: a picture of another size would fill only a corner of it.
 for(const tex of channels){if(tex.image!==cv&&(tex.image?.width!==cv.width||tex.image?.height!==cv.height))tex.dispose();tex.image=cv;tex.needsUpdate=true}
 dirty=true;
}
function sampleFabric(tint){
 const {map,rgba}=cloth;
 if(clothSelection.size>4000000)throw Error('填色選區上限為 400 萬像素，請分段處理。');
 const loc=Uint32Array.from(clothSelection),fabric=map[loc[0]];
 if(!fabric||loc.some(p=>map[p]!==fabric))throw Error('每次請只圈選一種布料。');
 let left=width,right=0,top=width,bottom=0;
 const band=new Set();
 for(const p of loc){
  const i=p%width,j=(p/width)|0;
  left=Math.min(left,i);right=Math.max(right,i);top=Math.min(top,j);bottom=Math.max(bottom,j);
  if(clothSelection.has(p-1)&&clothSelection.has(p+1)&&clothSelection.has(p-width)&&clothSelection.has(p+width))continue;
  for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){
   if(x*x+y*y>16||i+x<0||i+x>=width)continue;
   const q=p+x+y*width;if(map[q]===fabric&&!clothSelection.has(q))band.add(q);
  }
 }
 const hist=Array.from({length:3},()=>new Uint32Array(256));let n=0;
 for(const k of band){
  const v=rgba[k],r=v&255,g=v>>>8&255,b=v>>>16&255;
  if(fabric!==3&&r>b&&r>g&&g>b&&r-b>18)continue;
  hist[0][r]++;hist[1][g]++;hist[2][b]++;n++;
 }
 if(n<10&&!tint)throw Error('外圍取樣點不足，請縮小選區。');
 const rgb=n<10?tint.slice(1).match(/../g).map(v=>parseInt(v,16)):hist.map(h=>{let s=0;for(let i=0;i<256;i++){s+=h[i];if(s>=n/2)return i}});
 return {fabric:true,samples:n,loc,before:Uint32Array.from(loc,p=>rgba[p]),after:new Uint32Array(loc.length),region:[left,top,right-left+1,bottom-top+1],rgb,prev:fabricVersion};
}
// The room between the pieces of the picture, next to what is painted: it takes that color too (paint-seams.js).
function seamsOf(record){
 if(record.seams)return record.seams;
 if(!cloth.covered){
  const own=cloth.torso.o.material.map?.image;
  for(const {o} of items){
   const uv=o.geometry?.attributes.uv;if(!uv||![o.material].flat().some(m=>m?.map&&m.map.image===own))continue;
   const idx=o.geometry.index,n=idx?.count||uv.count,corners=new Float32Array(n*2);
   for(let i=0;i<n;i++){const k=idx?idx.getX(i):i;corners[2*i]=uv.getX(k);corners[2*i+1]=uv.getY(k)}
   cloth.covered=coverTexels(corners,width,cloth.covered);
  }
 }
 const found=seamTexels(record.loc,cloth.covered,width);
 return record.seams={...found,before:Uint32Array.from(found.at,p=>cloth.rgba[p])};
}
function paintSeams(record,colors){
 const {at,from,before,region}=seamsOf(record);
 for(let i=0;i<at.length;i++)cloth.rgba[at[i]]=colors?colors[from[i]]:before[i];
 flushTextile(region);
}
function showTrial(original=false){
 if(!trial)return;
 seamsOf(trial); // the room as it is before the paint
 const {loc,before,after,rgb}=trial,strength=+id('power').value/100;
 const photoColors=trial.smoothColors||projectColors(trial);
 id('amount').textContent=id('power').value+'%';
 for(let i=0;i<loc.length;i++){
  const p=before[i];let q=p&0xff000000;
  for(let k=0;k<3;k++){const a=p>>>(8*k)&255;q|=Math.round(a+strength*((photoColors?.[4*i+k]??rgb[k])-a))<<(8*k)}
  after[i]=q;cloth.rgba[loc[i]]=original?p:q;
 }
 id('same').hidden=!!trial.photo||!!trial.smoothColors||!after.every((q,i)=>before[i]===q);
 id('same').textContent='外圍色與選區相同。';
 paintSeams(trial,original?null:after);id('compare').textContent=original?'看修色':'看原色';id('compare').classList.toggle('on',original);
}
function reviewing(yes){
 document.body.classList.toggle('review',yes);
 for(const b of $$('header button,#clearR,#finish,#drawing button,#combine,#objects button,#settings button'))b.disabled=yes;
 for(const m of marks)m.mesh.visible=!yes;
 if(yes){id('compare').classList.remove('on');id('compare').textContent='看原色'}
 else{sync();id('bones').disabled=!bones}
 fabricUI();dirty=true;
}
on('preview',()=>beginPaint());
on('uniform',()=>beginPaint());
function beginPaint(tint){
 if(!clothSelection.size||trial||writing)return;
 try{
  loadTextile();const next=sampleFabric(tint);endRegion();play(false);sel=-1;sync();
  trial=next;reviewing(true);
  trial.ring=trial.rgb;chooseColor(tint);
 }catch(e){notice(e.message,4500)}
}
function chooseColor(tint){
 if(!trial)return;
 trial.rgb=tint?tint.slice(1).match(/../g).map(v=>parseInt(v,16)):trial.ring;
 const hex='#'+trial.rgb.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 id('sample').textContent=hex;id('chip').style.background=hex;
 for(const b of $$('#swatches button'))b.classList.toggle('on',(b.dataset.tint||null)===tint);
 showTrial();
}
on('ring',()=>chooseColor(null));
for(const b of $$('[data-tint]')){
 b.style.background=b.dataset.tint;
 b.onclick=()=>{if(trial)chooseColor(b.dataset.tint)};
}
id('anyColor').oninput=e=>{if(trial){trial.photo=false;id('projectControls').hidden=true;chooseColor(e.target.value.toUpperCase())}};
function paintRecord(r,forward){
 const values=forward?r.after:r.before;
 for(let i=0;i<r.loc.length;i++)cloth.rgba[r.loc[i]]=values[i];
 paintSeams(r,forward?values:null);fabricVersion=forward?r.next:r.prev;
}
function cancelTrial(){
 if(!trial)return;id('projectControls').hidden=true;paintRecord(trial,false);trial=null;reviewing(false);
}
on('compare',()=>showTrial(!isOn('compare')));
id('power').oninput=()=>showTrial();
on('cancelFix',cancelTrial);
on('apply',()=>{
 if(!trial)return;
 showTrial();
 trial.next=++fabricSerial;fabricVersion=trial.next;
 historyLog.splice(cursor);historyLog.push(trial);cursor++;
 if(historyLog.length>250){historyLog.shift();cursor--}
 id('projectControls').hidden=true;trial=null;reviewing(false);notice(inApp?'填好了。按「穿上」就看得到。':'填補完成，按右上角「另存 GLB」儲存副本。');
});
const photo=id('photoCanvas'),photoCtx=photo.getContext('2d',{willReadFrequently:true});
on('photoOpen',()=>id('photoFile').click());
async function importPhoto(f){
 if(!f)throw Error('缺少照片');
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error();
  const bmp=await createImageBitmap(f),scale=Math.min(1,1600/Math.max(bmp.width,bmp.height));
  photo.width=Math.max(1,Math.round(bmp.width*scale));photo.height=Math.max(1,Math.round(bmp.height*scale));
  photoCtx.drawImage(bmp,0,0,photo.width,photo.height);bmp.close();
  id('photoBox').hidden=false;id('photoOpen').textContent='更換照片';
  id('photoHint').textContent='點照片取色，或按照片貼到選區。';
 }catch{throw Error('照片無法讀取，請使用 JPG、PNG 或 WebP。')}
}
id('photoFile').onchange=e=>{
 const f=e.target.files[0];e.target.value='';
 if(f)importPhoto(f).catch(err=>notice(err.message));
};
photo.onclick=e=>{
 if(!cloth||!clothSelection.size){notice('請先在模型上圈選可填補區域');return}
 const rect=photo.getBoundingClientRect(),x=Math.floor((e.clientX-rect.left)*photo.width/rect.width),y=Math.floor((e.clientY-rect.top)*photo.height/rect.height);
 const [r,g,b,a]=photoCtx.getImageData(x,y,1,1).data;
 if(a<32){notice('請點選不透明的顏色');return}
 const hex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 const raw=hex([r,g,b]);
 let tint=raw;
 id('photoHint').textContent='照片取色 '+raw;
 if(!trial)beginPaint(tint);else {trial.photo=false;chooseColor(tint);}
 if(trial){id('fabricLabel').textContent='照片取色 · 填補預覽';id('regionbar').scrollTop=id('regionbar').scrollHeight}
};

// Where each texel lies as she was seen when the part was chosen, finer than the screen's points. 點選擴張 keeps no places of its own: by the model's picture a photo came out
// turned, and cut at every seam.
const viewNow=o=>new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(o.matrixWorld);
function placesSeen(loc){
 const wanted=new Map();for(let i=0;i<loc.length;i++)wanted.set(loc[i],i);
 const {o}=cloth.torso,g=o.geometry,uv=g.attributes.uv,idx=g.index,count=idx?idx.count:uv.count,pos=new T.Vector3(),seen=new Map(),places=new Float32Array(loc.length*2),matrix=cloth.seenFrom||viewNow(o);
 const vertex=i=>{if(!seen.has(i)){const a=new T.Vector4().set(...o.getVertexPosition(i,pos).toArray(),1).applyMatrix4(matrix);seen.set(i,[uv.getX(i)*width-.5,uv.getY(i)*width-.5,a.x,a.y,a.w])}return seen.get(i)};
 const corner=i=>{const k=idx?idx.getX(i):i;return [uv.getX(k)*width-.5,uv.getY(k)*width-.5]};
 for(let f=0;f+2<count&&wanted.size;f+=3){
  const [[ax,ay],[bx,by],[cx,cy]]=[corner(f),corner(f+1),corner(f+2)],den=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(!(Math.abs(den)>=1e-6))continue;
  const right=Math.min(width-1,Math.floor(Math.max(ax,bx,cx))),bottom=Math.min(width-1,Math.floor(Math.max(ay,by,cy)));let v=null;
  for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)));y<=bottom;y++)for(let x=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));x<=right;x++){
   const i=wanted.get(y*width+x);if(i===undefined)continue;
   const q=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/den,r=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/den,p=1-q-r;if(Math.min(p,q,r)<-1e-6)continue;
   v??=[0,1,2].map(k=>vertex(idx?idx.getX(f+k):f+k));const w=p*v[0][4]+q*v[1][4]+r*v[2][4];if(w<=0)continue;
   places[2*i]=(1+(p*v[0][2]+q*v[1][2]+r*v[2][2])/w)*.5*trace.width;places[2*i+1]=(1-(p*v[0][3]+q*v[1][3]+r*v[2][3])/w)*.5*trace.height;wanted.delete(y*width+x);
  }
 }
 // A texel just off its face, as a small face's are: where the one next to it is.
 const left=[...wanted],off=new Set(wanted.keys()),index=left.length&&new Map(Array.from(loc,(p,i)=>[p,i]));
 for(const [p,i] of left){
  let from=-1;for(let reach=1;reach<4&&from<0;reach++)for(let y=-reach;y<=reach&&from<0;y++)for(let x=-reach;x<=reach&&from<0;x++){const q=p+y*width+x;if(index.has(q)&&!off.has(q))from=index.get(q)}
  if(from<0)return null;places[2*i]=places[2*from];places[2*i+1]=places[2*from+1];
 }
 return places;
}
function projectColors(record){
 if(!record.photo)return null;
 const {loc}=record;
 if(!record.xy){
  record.xy=new Float32Array(loc.length*2);
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  const now=record.flat?null:placesSeen(loc),useUV=!now&&loc.some(p=>!projection.has(p));
  for(let i=0;i<loc.length;i++){
   const p=now?[now[2*i],now[2*i+1]]:useUV?[loc[i]%width,Math.floor(loc[i]/width)]:projection.get(loc[i]);
   l=Math.min(l,p[0]);r=Math.max(r,p[0]);t=Math.min(t,p[1]);b=Math.max(b,p[1]);
   record.xy[2*i]=p[0];record.xy[2*i+1]=p[1];
  }
  record.bounds=[l,t,Math.max(1,r-l),Math.max(1,b-t)];
 }
 const [l,t,w,h]=record.bounds,scale=+id('pScale').value/100,
 angle=+id('pAngle').value*Math.PI/180,dx=+id('pX').value/100,dy=+id('pY').value/100;
 const c=Math.cos(angle),s=Math.sin(angle),src=photoCtx.getImageData(0,0,photo.width,photo.height).data;
 const seen=new Uint8ClampedArray(loc.length*4); // the photo on each texel
 for(let i=0;i<loc.length;i++){
  const x=record.xy[2*i]-l-w*(.5+dx),y=record.xy[2*i+1]-t-h*(.5+dy);
  const imageScale=Math.max(w/photo.width,h/photo.height)*scale;
  const pu=(c*x+s*y)/(imageScale*photo.width)+.5,pv=(-s*x+c*y)/(imageScale*photo.height)+.5;
  const u=Math.max(0,Math.min(photo.width-1,pu*(photo.width-1)));
  const v=Math.max(0,Math.min(photo.height-1,pv*(photo.height-1)));
  const x0=Math.floor(u),y0=Math.floor(v),x1=Math.min(x0+1,photo.width-1),y1=Math.min(y0+1,photo.height-1),fx=u-x0,fy=v-y0;
  const sample=k=>
   (1-fy)*((1-fx)*src[4*(y0*photo.width+x0)+k]+fx*src[4*(y0*photo.width+x1)+k])+
   fy*((1-fx)*src[4*(y1*photo.width+x0)+k]+fx*src[4*(y1*photo.width+x1)+k]);
  if(pu<0||pu>1||pv<0||pv>1)continue;
  for(let k=0;k<4;k++)seen[4*i+k]=sample(k);
 }
 const {colors,feather}=blendPhoto({xy:record.xy,before:record.before,photo:seen,feather:record.suits?null:+id('pFeather').value,match:+id('pMatch').value/100});
 if(record.suits){record.suits=false;id('pFeather').value=feather} // the first look at it: an edge that suits the size of the part
 id('pFeatherValue').textContent=id('pFeather').value+' px';id('pMatchValue').textContent=id('pMatch').value+'%';
 return colors;
}
on('project',()=>{
 if(!clothSelection.size&&!trial){notice('請先圈選模型表面');return}
 if(!trial)beginPaint('#808080');
 if(!trial)return;
 if(!trial.photo)trial.suits=true;
 trial.photo=true;id('projectControls').hidden=false;showTrial();
});
for(const key of ['pScale','pAngle','pX','pY','pFeather','pMatch'])id(key).oninput=()=>showTrial();

on('smooth',()=>{
 if(!cloth||!clothSelection.size||trial||writing)return;
 try{
  loadTextile();
  if(clothSelection.size>750000)throw Error('請分段均勻顏色。');
  // Preview a four-texel halo while retaining the original selection.
  const area=new Set(clothSelection);
  let frontier=[...clothSelection];
  for(let step=0;step<4;step++){
   const next=[];
   for(const p of frontier){
    const x=p%width,type=cloth.map[p];
    for(const q of [x>0?p-1:-1,x<width-1?p+1:-1,p-width,p+width]){
     if(q<0||q>=width*width||cloth.map[q]!==type||area.has(q))continue;
     area.add(q);next.push(q);
    }
   }
   frontier=next;
   if(area.size>1000000)throw Error('選區周圍過大，請分段處理。');
  }
  const loc=Uint32Array.from(area),before=Uint32Array.from(loc,p=>cloth.rgba[p]);
  const smoothColors=new Uint8ClampedArray(loc.length*4);
  const offsets=[];
  for(let dy=-8;dy<=8;dy+=2)for(let dx=-8;dx<=8;dx+=2){
   const d=dx*dx+dy*dy;if(d<=64)offsets.push([dx,dy,Math.exp(-d/32)]);
  }
  let l=width,r=0,t=width,b=0;
  for(let i=0;i<loc.length;i++){
   const p=loc[i],x=p%width,y=Math.floor(p/width),type=cloth.map[p];
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
   let R=0,G=0,B=0,W=0;
   for(const [dx,dy,w] of offsets){
    const xx=x+dx,yy=y+dy;if(xx<0||xx>=width||yy<0||yy>=width)continue;
    const q=yy*width+xx;if(cloth.map[q]!==type)continue;
    const v=cloth.rgba[q];R+=(v&255)*w;G+=(v>>>8&255)*w;B+=(v>>>16&255)*w;W+=w;
   }
   smoothColors[4*i]=R/W;smoothColors[4*i+1]=G/W;smoothColors[4*i+2]=B/W;
  }
  endRegion();play(false);sel=-1;sync();
  trial={fabric:true,loc,before,after:new Uint32Array(loc.length),region:[l,t,r-l+1,b-t+1],smoothColors,rgb:[0,0,0],prev:fabricVersion,samples:loc.length};
  reviewing(true);id('fabricLabel').textContent='選區及周圍 4 像素均勻預覽';id('sample').textContent='局部平滑';showTrial();
 }catch(e){notice(e.message,4500)}
});

// Resolve the visible mesh at the start of a stroke.
trace.addEventListener('pointerdown',e=>{
 if(!regionMode||trial||writing||!paintCandidates.length||e.button!==0)return;
 const r=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),cam);
 const hit=ray.intersectObjects(items.filter(v=>!v.deleted&&visibleObject(v.o)).map(v=>v.o),false)[0];
 if(!hit)return;
 const i=paintCandidates.findIndex(c=>c.torso.o===hit.object);
 if(i<0||i===+id('paintTarget').value)return;
 if(fabricVersion&&inApp){e.preventDefault();e.stopImmediatePropagation();void nextMaterial(paintCandidates[i].materialIndex);return}
 if(fabricVersion){notice('目前已有填色。請先另存 GLB，再開啟副本編輯其他材質。');return}
 id('paintTarget').value=String(i);id('paintTarget').dispatchEvent(new Event('change'));
},true);

// Grow a connected UV region from the visible point under the pointer.
trace.addEventListener('pointerdown',e=>{
 if(regionMode!=='grow'||e.button!==0||trial)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(!cloth)return;
 const r=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),cam);
 const hit=ray.intersectObjects(items.filter(v=>!v.deleted&&visibleObject(v.o)).map(v=>v.o),false)[0];
 if(!hit?.uv||hit.object!==cloth.torso.o){notice('請點選目標網格的可見表面');return}
 loadTextile();
 const x=Math.min(width-1,Math.max(0,Math.floor(hit.uv.x*width))),y=Math.min(width-1,Math.max(0,Math.floor(hit.uv.y*width)));
 const change={added:[],removed:[]};let addedTotal=0;cloth.seenFrom=viewNow(cloth.torso.o);
 // Default clicks affect only the face actually hit. Connected color
 // selection is an explicit opt-in and always starts at the pointer.
 if(!id('growConnected').checked){
  const uv=hit.object.geometry.attributes.uv;
  const vertices=[hit.face.a,hit.face.b,hit.face.c].map(i=>[uv.getX(i),uv.getY(i)]);
  const pixels=faceTexels(vertices,width,[hit.uv.x,hit.uv.y]);
  const mode=id('combine').value;
  const remove=e.altKey||mode==='subtract'||
   (!e.shiftKey&&mode==='replace'&&pixels.length>0&&pixels.every(p=>clothSelection.has(p)));
  for(const p of pixels){
   if(remove){if(clothSelection.delete(p))change.removed.push(p)}
   else if(!clothSelection.has(p)){clothSelection.add(p);change.added.push(p)}
  }
  if(change.added.length||change.removed.length){
   selectionHistory.push(change);
   if(selectionHistory.length>200)selectionHistory.shift();
   updateRegionUI(change);dirty=true;
  }
  return;
 }
 const connected=true,radius=width*2;
 for(let iteration=0;iteration<1;iteration++){
 const seed=y*width+x;
 const type=cloth.map[seed];if(!type)return;
 const ref=cloth.rgba[seed],limit=180*(1-(+id('sensitivity').value-1)/99)+3;
 const seen=new Uint8Array(width*width);
 const capacity=Math.min(width*width,connected?4000000:Math.min(4000000,(2*radius+1)**2));
 const queue=new Uint32Array(capacity),depth=new Uint32Array(capacity);
 let head=0,tail=1;queue[0]=seed;seen[seed]=1;
 const result=new Set();
 while(head<tail){
  const k=head++,p=queue[k],v=cloth.rgba[p];
  if(cloth.map[p]!==type||Math.hypot((v&255)-(ref&255),(v>>>8&255)-(ref>>>8&255),(v>>>16&255)-(ref>>>16&255))>limit)continue;
  result.add(p);if(depth[k]>=radius)continue;
  const col=p%width;
  for(const q of [col?p-1:-1,col<width-1?p+1:-1,p-width,p+width]){
   if(q<0||q>=seen.length||seen[q]||tail>=capacity)continue;
   seen[q]=1;queue[tail]=q;depth[tail++]=depth[k]+1;
  }
 }
 const mode=id('combine').value;
 // Successive clicks add by default. Alt or the subtract option removes.
 for(const p of result){
  if(e.altKey||mode==='subtract'){
   if(clothSelection.delete(p))change.removed.push(p);
  }else if(!clothSelection.has(p)){clothSelection.add(p);change.added.push(p);addedTotal++}
 }
 if(result.size===0||clothSelection.has(y*width+x)||addedTotal>=4000000)break;
 }
 selectionHistory.push(change);
 if(selectionHistory.length>200)selectionHistory.shift();
 updateRegionUI();dirty=true;
 notice('已新增 '+pretty(addedTotal)+' 個貼圖像素');
},true);

function undoSelection(){
 if(!selectionHistory.length||!cloth)return false;
 const change=selectionHistory.pop();
 for(const p of change.added)clothSelection.delete(p);
 for(const p of change.removed)clothSelection.add(p);
 updateRegionUI({added:change.removed,removed:change.added});dirty=true;
 notice('已復原上一次點選擴張');return true;
}
on('selectionUndo',()=>undoSelection());
// A script selects UVs on the target mesh. The original geometry and UV
// attributes are retained by writeGLB; only the base-color texture is edited.
function selectScriptUV({material,polygon}){
 if(!root||trial||writing)throw Error('請先開啟模型並完成目前預覽');
 if(!Array.isArray(polygon)||polygon.length<3||polygon.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>1)))
  throw Error('polygon 必須包含至少三個 0 到 1 的 UV 座標');
 const target=paintCandidates.findIndex(c=>c.materialIndex===material);
 if(target<0)throw Error('找不到具有 UV 的指定材質 '+material);
 if(fabricVersion&&cloth?.materialIndex!==material)throw Error('同一工作階段只能編輯一個材質');
 if(id('paintTarget').value!==String(target)){
  id('paintTarget').value=String(target);id('paintTarget').dispatchEvent(new Event('change'));
 }
 if(!cloth||cloth.materialIndex!==material)throw Error('無法切換編輯材質');
 const w=width,px=polygon.map(p=>p[0]*w),py=polygon.map(p=>p[1]*w);
 const left=Math.max(0,Math.floor(Math.min(...px))),top=Math.max(0,Math.floor(Math.min(...py)));
 const right=Math.min(w,Math.ceil(Math.max(...px))),bottom=Math.min(w,Math.ceil(Math.max(...py)));
 const bw=right-left,bh=bottom-top;
 if(bw<1||bh<1||bw*bh>4000000)throw Error('UV 選區範圍無效或超過 400 萬像素');
 const mask=document.createElement('canvas');mask.width=bw;mask.height=bh;
 const ctx=mask.getContext('2d',{willReadFrequently:true});
 ctx.translate(-left,-top);ctx.beginPath();ctx.moveTo(px[0],py[0]);
 for(let i=1;i<px.length;i++)ctx.lineTo(px[i],py[i]);ctx.closePath();ctx.clip();
 const item=cloth.torso,g=item.o.geometry,uv=g.attributes.uv,idx=g.index;
 const count=idx?idx.count:uv.count,faces=new Set();
 for(let f=0;f+2<count;f+=3){
  const p=[0,1,2].map(k=>{const i=idx?idx.getX(f+k):f+k;return [uv.getX(i)*w,uv.getY(i)*w]});
  if(Math.max(...p.map(q=>q[0]))<left||Math.min(...p.map(q=>q[0]))>right||
     Math.max(...p.map(q=>q[1]))<top||Math.min(...p.map(q=>q[1]))>bottom)continue;
  ctx.beginPath();ctx.moveTo(...p[0]);ctx.lineTo(...p[1]);ctx.lineTo(...p[2]);ctx.closePath();ctx.fill();
  faces.add(f/3);
 }
 const data=ctx.getImageData(0,0,bw,bh).data,selection=new Set(),points=new Map();
 for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)if(data[4*(y*bw+x)+3]>=128){
  const address=(top+y)*w+left+x;selection.add(address);points.set(address,[left+x,top+y]);
 }
 if(!selection.size)throw Error('UV 選區沒有覆蓋目標網格');
 loadTextile();endRegion();clearMarks();clothSelection=selection;projection=points;
 selectedFaces.set(item,faces);markFaces(item,faces);updateRegionUI();dirty=true;
 return selection.size;
}
function projectScriptPhoto(options={}){
 if(!clothSelection.size||trial)throw Error('請先選取 UV 區域');
 const defaults={scale:100,rotation:0,x:0,y:0,feather:32,match:0,strength:100};
 const controls={scale:'pScale',rotation:'pAngle',x:'pX',y:'pY',feather:'pFeather',match:'pMatch',strength:'power'};
 for(const [key,control] of Object.entries(controls)){
  const value=options[key]??defaults[key],el=id(control);
  if(!Number.isFinite(value)||value<+el.min||value>+el.max)throw Error('無效參數 '+key);
  el.value=String(value);
 }
 const loc=Uint32Array.from(clothSelection);
 let l=width,r=0,t=width,b=0;
 for(const p of loc){const x=p%width,y=Math.floor(p/width);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 trial={fabric:true,loc,before:Uint32Array.from(loc,p=>cloth.rgba[p]),after:new Uint32Array(loc.length),
  region:[l,t,r-l+1,b-t+1],rgb:[128,128,128],ring:[128,128,128],prev:fabricVersion,photo:true,flat:true /* laid on the model's picture, as the script says */,samples:0};
 endRegion();reviewing(true);id('projectControls').hidden=false;showTrial();
}
// Inside the app a script runs in a frame of its own with no origin: it can ask for what api has and nothing else. What the app keeps on this
// device (the coach, settings, keys) is not its to read, and the frame has this page's Content-Security-Policy, so no network.
function runApart(text,api){
 const begin=/^([ \t]*)export\s+default\s+/m;if(!begin.test(text))return Promise.reject(Error('腳本必須匯出 default async function'));
 const code=text.replace(begin,'$1globalThis.scriptTask=').replaceAll(/<\/script/gi,'<\\/script'),box=document.createElement('iframe');
 box.setAttribute('sandbox','allow-scripts');box.hidden=true;
 const inside=`const waits=new Map,calls=[];let n=0;const tell=m=>parent.postMessage(m,'*');
  addEventListener('error',e=>tell({end:true,error:e.message||'?'}));
  addEventListener('message',({data:{id,error,value}})=>{const w=waits.get(id);waits.delete(id);if(w)error==null?w[0](value):w[1](Error(error))});
  const call=name=>(...args)=>{const p=new Promise((ok,no)=>{waits.set(++n,[ok,no]);tell({id:n,name,args})});p.catch(()=>{});calls.push(p);return p};
  const api=Object.fromEntries(${JSON.stringify(Object.keys(api))}.map(name=>[name,call(name)]));
  addEventListener('load',async()=>{try{if(typeof scriptTask!=='function')throw Error('腳本必須匯出 default async function');await scriptTask(api);await Promise.all(calls);tell({end:true})}catch(e){tell({end:true,error:String(e?.message||e)})}});`;
 return new Promise((done,fail)=>{
  let order=Promise.resolve(),broken=null;
  const hear=e=>{
   if(e.source!==box.contentWindow)return;
   const {id,name,args,end,error}=e.data||{};
   if(end){window.removeEventListener('message',hear);box.remove();error==null?done():fail(Error(error));return}
   if(!Object.hasOwn(api,name)||!Array.isArray(args))return;
   // One after the other, also where the script did not wait; after one that failed nothing more is done.
   order=order.then(async()=>{let value=null,why=null;try{if(broken)throw broken;value=await api[name](...args)??null}catch(x){broken=x;why=String(x?.message||x)}box.contentWindow?.postMessage({id,value,error:why},'*')});
  };
  window.addEventListener('message',hear);
  box.srcdoc=`<!doctype html><meta charset="utf-8"><script>${inside}<\/script><script type="module">${code}<\/script>`;document.body.append(box);
 });
}
on('runScript',()=>id('scriptFiles').click());
id('scriptFiles').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
 const scripts=files.filter(f=>/\.(m?js)$/i.test(f.name));
 if(scripts.length!==1){notice('請同時選擇一支 JavaScript 腳本及其 GLB、照片。');return}
 if(new Set(files.map(f=>f.name)).size!==files.length){notice('檔名不可重複。');return}
 const byName=new Map(files.map(f=>[f.name,f]));
 const file=name=>{const f=byName.get(name);if(!f)throw Error('未選擇檔案 '+name);return f};
 const api={
  async open(name){const previous=root;await load(file(name));if(root===previous)throw Error('模型未載入')},
  selectUV:selectScriptUV,
  async loadPhoto(name){await importPhoto(file(name))},
  project:projectScriptPhoto,
  apply(){if(!trial)throw Error('沒有可套用的預覽');id('apply').click()},
  async exportGLB(name){return exportModel(name,true)}
 };
 const url=URL.createObjectURL(scripts[0]);
 try{
  if(!confirm('執行所選 JavaScript 腳本？請只執行你信任的腳本。'))return;
  if(inApp)await runApart(await scripts[0].text(),api);
  else{
   const module=await import(url);
   if(typeof module.default!=='function')throw Error('腳本必須匯出 default async function');
   await module.default(api);
  }
  notice('腳本執行完成。');
 }catch(err){console.error(err);notice('腳本失敗：'+err.message,6000)}
 finally{URL.revokeObjectURL(url)}
};

// Inside the app (src/flow/look-editor.js, 「造型編輯」 in the Cosplay 館) the page opens the coach who is there and takes the
// edited one back, as bytes. On its own this page does not use any of it.
let inApp=false,saver=null,kept=false; // saver(blob, ending): the app's own way to save a file; kept: an edit is already in the model that is open (nextMaterial)
async function openBytes(bytes,name){
 const before=root;savedKey='';await load(new File([bytes],/\.glb$/i.test(name)?name:name+'.glb'));
 if(root===before)throw Error('模型未載入');
}
// One material is edited at a time: what was painted goes into the model, and the next one is opened in it, seen from the same side.
async function nextMaterial(material,label=''){
 if(writing||trial)return;writing=true;
 try{
  const blob=await buildGLB(true),eye=cam.position.clone(),at=controls.target.clone(),name=filename,mode=regionMode;writing=false;
  await openBytes(await blob.arrayBuffer(),name);kept=true;
  $$('[data-v]').forEach(b=>b.classList.remove('on'));controls.target.copy(at);cam.position.copy(eye);controls.update();
  const same=paintCandidates.findIndex(c=>c.materialIndex===material&&c.torso.label===label),i=same<0?paintCandidates.findIndex(c=>c.materialIndex===material):same;
  if(i>=0){id('paintTarget').value=String(i);id('paintTarget').dispatchEvent(new Event('change'))}
  startRegion(mode||'rect');notice('換到另一塊材質了，請再圈一次。');
 }catch(err){console.error(err);notice('換材質失敗，'+err.message,6000)}finally{writing=false}
}
window.glbEditor={
 async open(bytes,{name='coach.glb',limit=4096,save=null}={}){inApp=true;saver=save;kept=false;textureLimit=Math.max(512,Math.min(4096,limit));document.body.classList.add('in-app');await openBytes(bytes,name)},
 /** The model as it is now, its bytes. A preview that was not applied is not in it. */
 async glb(){
  if(!root||trial||writing)throw Error(trial?'請先按「填補」或「取消」。':'模型尚未準備好');
  writing=true;try{return await (await buildGLB(true)).arrayBuffer()}finally{writing=false;id('toast').hidden=true}
 },
 get edited(){return !!root&&(kept||fabricVersion>0||items.some(modified))},
 select:startRegion,notice,
};
