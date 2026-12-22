import { aiSkeleton, skeletonFresh } from './skeleton.js?v=0.19.138';
import { BONES, CLOSE } from './pose-compare.js?v=0.19.138';

// Raw image observations, independent of full-body lesson validation/retarget.
// The camera picture is a mirror (the person, 2026-12-21: 「頭向右，但是相機出來是向左」; it was shown unmirrored for a day, #1507):
// CSS mirrors the video and this canvas once, together; draw in original image coordinates. Left and right in the lessons
// are each one's own (Luna says 右手 and raises her right; the person raises their own right): in the mirror the person's
// right is on the right of the screen, Luna's on the left, as with a teacher who faces the class.
export function drawPoseDebug(ctx,{width,height},data,now){
  ctx?.clearRect(0,0,width,height);
  if(!ctx||!width||!height||!skeletonFresh(data?.capturedAt,now))return {edges:0,joints:0};
  const pose=aiSkeleton(data.landmarks,{brightness:data.brightness});
  const points=pose.points.map(p=>p?[(.5-p[0])*width,(.5-p[1])*height]:null);
  const used=new Set(pose.edges.flat());
  // Also display isolated confident observations (e.g. nose or one shoulder).
  for(let i=0;i<points.length;i++)if(points[i]&&i!==33)used.add(i);
  const line=Math.max(4,Math.min(width,height)/90),radius=line*.85;
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const [a,b] of pose.edges){
    ctx.beginPath();ctx.moveTo(...points[a]);ctx.lineTo(...points[b]);
    ctx.strokeStyle='#153f38';ctx.lineWidth=line+3;ctx.stroke();
    ctx.strokeStyle='#77f0c6';ctx.lineWidth=line;ctx.stroke();
  }
  for(const i of used){ctx.beginPath();ctx.arc(...points[i],radius,0,Math.PI*2);ctx.fillStyle='#fff3b0';ctx.fill();ctx.strokeStyle='#153f38';ctx.lineWidth=Math.max(2,line*.35);ctx.stroke();}
  return {edges:pose.edges.length,joints:used.size,ring:null};
}

// 骨架對齊比對 (pose-compare.js, issue 1445), drawn as its page draws it: the coach's skeleton scaled onto the person's
// trunk (green, glowing), the person's (orange), a pulsing red ring on the joint most off, and the numbers.
const COACH='rgba(47,191,165,.85)',PERSON='#ff9a55',RED='#ff5040';
function figure(ctx,pts,w,h,color,width,jointR,glow){ // glow: the coach's
  ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor=color;ctx.shadowBlur=glow?14:0;ctx.strokeStyle=color;ctx.lineWidth=width;
  for(const [a,b] of BONES){if(!pts[a]||!pts[b])continue;ctx.beginPath();ctx.moveTo(pts[a][0]*w,pts[a][1]*h);ctx.lineTo(pts[b][0]*w,pts[b][1]*h);ctx.stroke();}
  // Both outlines over the camera, nothing filled (the person: 「對，都要用輪廓疊上去」, 2026-12-20).
  if(pts[11]&&pts[12]&&pts[23]&&pts[24]){ctx.strokeStyle=color;ctx.lineWidth=Math.max(1.5,width*.4);ctx.beginPath();ctx.moveTo(pts[11][0]*w,pts[11][1]*h);ctx.lineTo(pts[12][0]*w,pts[12][1]*h);ctx.lineTo(pts[24][0]*w,pts[24][1]*h);ctx.lineTo(pts[23][0]*w,pts[23][1]*h);ctx.closePath();ctx.stroke();}
  // The head a ring for both: never a disc over the face (「為什麼中間一個圓」).
  if(pts[0]&&pts[11]&&pts[12]){const hr=Math.max(10,Math.hypot((pts[11][0]-pts[12][0])*w,(pts[11][1]-pts[12][1])*h)*.24);ctx.beginPath();ctx.arc(pts[0][0]*w,pts[0][1]*h,hr,0,7);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
  for(const i of [11,12,13,14,15,16,23,24,25,26,27,28]){if(!pts[i])continue;ctx.beginPath();ctx.arc(pts[i][0]*w,pts[i][1]*h,jointR,0,7);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();}
  ctx.shadowBlur=0;
}
// Words read the right way round on a canvas CSS mirrors: drawn in a mirrored frame.
function words(ctx,w,draw){ctx.save();ctx.translate(w,0);ctx.scale(-1,1);draw();ctx.restore();}
export function drawPoseCompare(ctx,{width:w,height:h},cmp,now,{info=null}={}){
  ctx?.clearRect(0,0,w,h);
  if(!ctx||!w||!h||!cmp)return {ring:null};
  const k=Math.min(w,h)/400;
  if(cmp.coach)figure(ctx,cmp.coach,w,h,COACH,11*k,5*k,true);
  figure(ctx,cmp.user,w,h,PERSON,5*k,4*k,false);
  let ring=null;const worst=cmp.worst,wp=worst&&worst.diff>CLOSE?cmp.user[worst.j.b]:null;
  if(wp){
    const pulse=(15+Math.sin(now/180)*4)*k,x=wp[0]*w,y=wp[1]*h,label=worst.j.name;
    ctx.strokeStyle=RED;ctx.lineWidth=3.5*k;ctx.beginPath();ctx.arc(x,y,pulse,0,7);ctx.stroke();
    words(ctx,w,()=>{ctx.fillStyle=RED;ctx.font=`700 ${Math.round(14*k)}px sans-serif`;ctx.textAlign='center';ctx.fillText(label,w-x,y-pulse-8*k);});
    ring={joint:worst.j.key,x:Math.round(x),y:Math.round(y),label};
  }
  // Nothing else on the camera (the person, 2026-12-20: 「camera 跟之前比就是多一副完美骨架，跟最大誤差紅圈」): the score,
  // seconds held, curve and hint are words in the text under it (pose-panel.js, compareText).
  return {ring};
}

// 畫面和骨架同一張 (#1505 「相機frame數跟骨骼偵測frame 數要一致」「會有畫面跟骨架對不上的問題」, 2026-12-21): the camera
// gives 20 pictures a second, the skeleton 2 or 3, each about 0.1 s after its picture, so a skeleton on the live picture
// sat where she had been. The picture a detection reads is kept (keep, from the camera session) and, when its skeleton
// comes, drawn under it in place of the live video: picture and skeleton change together, as many of one as the other.
export function frameStill(kept,data){return kept&&Number.isFinite(data?.capturedAt)&&kept.at===data.capturedAt?kept:null;}
export function createPoseDebugOverlay({canvas,enabled,now=()=>performance.now(),makeCanvas=()=>canvas.ownerDocument?.createElement('canvas')}){
  const ctx=canvas.getContext('2d');let latest=null,latestCompare=null,latestInfo=null,drawn=null,pending=null,shown=null;
  const still=on=>(canvas.closest?.('.camera-source')||canvas.parentElement)?.classList.toggle('camera-still',on);
  const clear=()=>{latest=null;shown=null;still(false);ctx?.clearRect(0,0,canvas.width,canvas.height);};
  return {
    /** The picture a detection is about to read (its capturedAt): kept while the debug view is shown. */
    keep(video,at){if(!enabled()||!video?.videoWidth)return;const c=(pending?.canvas&&pending.canvas!==shown?.canvas?pending.canvas:null)||makeCanvas();if(!c)return;
      c.width=video.videoWidth;c.height=video.videoHeight;c.getContext('2d')?.drawImage(video,0,0,c.width,c.height);pending={canvas:c,at};},
    /** compare: pose-compare.js's latest (null: no coach to compare with, the plain skeleton); info: the move's card. */
    update(data,time=now(),compare=null,info=null){latest=data;latestCompare=compare;latestInfo=info;const s=frameStill(pending,data);if(s){shown=s;pending=null;}return this.refresh(time);},
    refresh(time=now()){if(!enabled()){still(false);ctx?.clearRect(0,0,canvas.width,canvas.height);return {edges:0,joints:0};}
      drawn=latestCompare&&skeletonFresh(latest?.capturedAt,time)?drawPoseCompare(ctx,canvas,latestCompare,time,{info:latestInfo}):drawPoseDebug(ctx,canvas,latest,time);
      // The kept picture under the skeleton, only its own (same capturedAt) and while it is fresh; else the live video.
      const own=shown&&shown.at===latest?.capturedAt&&skeletonFresh(latest?.capturedAt,time);
      if(own&&ctx){ctx.save();ctx.globalCompositeOperation='destination-over';ctx.drawImage(shown.canvas,0,0,canvas.width,canvas.height);ctx.restore();}
      still(Boolean(own&&ctx));
      return drawn;},
    get ring(){return drawn?.ring??null;},
    get still(){return shown&&shown.at===latest?.capturedAt?shown.at:null;},
    clear,
  };
}
