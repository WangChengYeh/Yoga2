import { aiSkeleton, skeletonFresh } from './skeleton.js?v=0.19.68';
import { BONES, CLOSE, HOLD_AT, HISTORY } from './pose-compare.js?v=0.19.68';

// Raw image observations, independent of full-body lesson validation/retarget.
// CSS mirrors both the video and canvas once; draw in original image coordinates.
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
  if(pts[11]&&pts[12]&&pts[23]&&pts[24]){ctx.fillStyle=color;ctx.globalAlpha=.28;ctx.beginPath();ctx.moveTo(pts[11][0]*w,pts[11][1]*h);ctx.lineTo(pts[12][0]*w,pts[12][1]*h);ctx.lineTo(pts[24][0]*w,pts[24][1]*h);ctx.lineTo(pts[23][0]*w,pts[23][1]*h);ctx.closePath();ctx.fill();ctx.globalAlpha=1;}
  // The head: filled for her; for the person a ring, not a disc over their face (the person's iPhone, 2026-12-20: 「為什麼中間一個圓」).
  if(pts[0]&&pts[11]&&pts[12]){const hr=Math.max(10,Math.hypot((pts[11][0]-pts[12][0])*w,(pts[11][1]-pts[12][1])*h)*.24);ctx.beginPath();ctx.arc(pts[0][0]*w,pts[0][1]*h,hr,0,7);if(glow){ctx.fillStyle=color;ctx.fill();}else{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}}
  ctx.fillStyle='#fff';
  for(const i of [11,12,13,14,15,16,23,24,25,26,27,28]){if(!pts[i])continue;ctx.beginPath();ctx.arc(pts[i][0]*w,pts[i][1]*h,jointR,0,7);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();}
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
    const pulse=(15+Math.sin(now/180)*4)*k,x=wp[0]*w,y=wp[1]*h,label=`${worst.j.name} 偏差 ${Math.round(worst.diff)}°`;
    ctx.strokeStyle=RED;ctx.lineWidth=3.5*k;ctx.beginPath();ctx.arc(x,y,pulse,0,7);ctx.stroke();
    words(ctx,w,()=>{ctx.fillStyle=RED;ctx.font=`700 ${Math.round(14*k)}px sans-serif`;ctx.textAlign='center';ctx.fillText(label,w-x,y-pulse-8*k);});
    ring={joint:worst.j.key,x:Math.round(x),y:Math.round(y),label};
  }
  words(ctx,w,()=>{
    const pad=10*k,box=(x,y,bw,bh)=>{ctx.fillStyle='rgba(10,30,26,.72)';ctx.fillRect(x,y,bw,bh);};
    // The score and the seconds held (top left).
    box(pad,pad,150*k,58*k);ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#fff';
    ctx.font=`700 ${Math.round(30*k)}px sans-serif`;ctx.fillText(`${Math.round(cmp.score)}%`,pad+8*k,pad+4*k);
    ctx.font=`${Math.round(12*k)}px sans-serif`;ctx.fillText(`保持 ≥${HOLD_AT}%：${(info?Math.min(cmp.held,info.sec):cmp.held).toFixed(1)}${info?` / ${info.sec}`:''} 秒`,pad+8*k,pad+38*k);
    // The hint and the cue (bottom), the last scores above them.
    const hb=44*k,gy=h-pad-hb-56*k;
    box(pad,h-pad-hb,w-2*pad,hb);ctx.fillStyle=cmp.hint.close?'#77f0c6':'#fff';ctx.font=`700 ${Math.round(13*k)}px sans-serif`;ctx.fillText(cmp.hint.text,pad+8*k,h-pad-hb+6*k);
    ctx.fillStyle='#d8efe8';ctx.font=`${Math.round(12*k)}px sans-serif`;ctx.fillText(cmp.hint.cue,pad+8*k,h-pad-hb+24*k);
    box(pad,gy,w-2*pad,50*k);ctx.strokeStyle='rgba(255,255,255,.25)';ctx.lineWidth=1;
    const gx=pad+30*k,gw=w-2*pad-38*k,yOf=v=>gy+46*k-(v/100)*42*k;
    for(const v of [85,60,30]){ctx.beginPath();ctx.moveTo(gx,yOf(v));ctx.lineTo(gx+gw,yOf(v));ctx.stroke();ctx.fillStyle='#bcd';ctx.font=`${Math.round(9*k)}px sans-serif`;ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillText(`${v}%`,gx-3*k,yOf(v));}
    if(cmp.history.length>1){ctx.strokeStyle='#2fbfa5';ctx.lineWidth=2*k;ctx.beginPath();cmp.history.forEach((v,i)=>{const x=gx+gw*i/(HISTORY-1),y=yOf(v);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
    // Every joint (right), when the picture has the room.
    if(w>=520*k&&h>=380*k){
      const tx=w-pad-170*k,ty=pad,row=15*k;box(tx,ty,170*k,row*(cmp.rows.length+1)+6*k);
      ctx.textBaseline='top';ctx.font=`${Math.round(10*k)}px sans-serif`;const cols=[['關節',4],['目標',52],['你',84],['差',112]];
      ctx.fillStyle='#bcd';ctx.textAlign='left';for(const [t,x] of cols)ctx.fillText(t,tx+x*k,ty+3*k);
      cmp.rows.forEach((r,i)=>{const y=ty+3*k+row*(i+1),bad=worst&&r.j.key===worst.j.key&&r.diff>CLOSE,n=v=>v==null?'—':String(Math.round(v));
        ctx.fillStyle=bad?RED:'#fff';ctx.fillText(r.j.name,tx+4*k,y);ctx.fillText(n(r.tgt),tx+52*k,y);ctx.fillText(r.cur==null?'未偵測':n(r.cur),tx+84*k,y);ctx.fillText(n(r.diff),tx+112*k,y);
        ctx.fillStyle='rgba(255,255,255,.2)';ctx.fillRect(tx+136*k,y+3*k,28*k,5*k);ctx.fillStyle=bad?RED:'#2fbfa5';ctx.fillRect(tx+136*k,y+3*k,28*k*(r.score??0)/100,5*k);});
    }
  });
  return {ring};
}

export function createPoseDebugOverlay({canvas,enabled,now=()=>performance.now()}){
  const ctx=canvas.getContext('2d');let latest=null,latestCompare=null,latestInfo=null,drawn=null;
  const clear=()=>{latest=null;ctx?.clearRect(0,0,canvas.width,canvas.height);};
  return {
    /** compare: pose-compare.js's latest (null: no coach to compare with, the plain skeleton); info: the move's card. */
    update(data,time=now(),compare=null,info=null){latest=data;latestCompare=compare;latestInfo=info;return this.refresh(time);},
    refresh(time=now()){if(!enabled()){ctx?.clearRect(0,0,canvas.width,canvas.height);return {edges:0,joints:0};}
      return drawn=latestCompare&&skeletonFresh(latest?.capturedAt,time)?drawPoseCompare(ctx,canvas,latestCompare,time,{info:latestInfo}):drawPoseDebug(ctx,canvas,latest,time);},
    get ring(){return drawn?.ring??null;},
    clear,
  };
}
