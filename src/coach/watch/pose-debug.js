import { aiSkeleton, skeletonFresh } from './skeleton.js?v=0.19.65';

// Raw image observations, independent of full-body lesson validation/retarget.
// CSS mirrors both the video and canvas once; draw in original image coordinates.
export function drawPoseDebug(ctx,{width,height},data,now,focus=null){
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
  // The part to fix first (pose-score.js focusOf, issue 1445): a red ring round it and how far off it is.
  const at=(focus?.joints||[]).map(i=>points[i]).filter(Boolean);
  let ring=null;
  if(at.length){
    const x=at.reduce((v,p)=>v+p[0],0)/at.length,y=at.reduce((v,p)=>v+p[1],0)/at.length,r=line*3.2;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle='#ff4d4f';ctx.lineWidth=Math.max(3,line*.6);ctx.stroke();
    const label=focus.off!=null?`${focus.name} 差 ${focus.off}${focus.unit}`:focus.name;
    // The canvas is mirrored by CSS (the person sees themselves as in a mirror): the words are drawn mirrored back.
    ctx.save();ctx.translate(x,y-r-line);ctx.scale(-1,1);ctx.font=`bold ${Math.round(line*3)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='bottom';
    ctx.lineWidth=line*.8;ctx.strokeStyle='#153f38';ctx.strokeText(label,0,0);ctx.fillStyle='#ff4d4f';ctx.fillText(label,0,0);ctx.restore();
    ring={part:focus.part,x:Math.round(x),y:Math.round(y),label};
  }
  return {edges:pose.edges.length,joints:used.size,ring};
}

export function createPoseDebugOverlay({canvas,enabled,now=()=>performance.now()}){
  const ctx=canvas.getContext('2d');let latest=null,latestFocus=null,drawn=null;
  const clear=()=>{latest=null;ctx?.clearRect(0,0,canvas.width,canvas.height);};
  return {
    update(data,time=now(),focus=null){latest=data;latestFocus=focus;return this.refresh(time);},
    refresh(time=now()){if(!enabled()){ctx?.clearRect(0,0,canvas.width,canvas.height);return {edges:0,joints:0};}return drawn=drawPoseDebug(ctx,canvas,latest,time,latestFocus);},
    get ring(){return drawn?.ring??null;},
    clear,
  };
}
