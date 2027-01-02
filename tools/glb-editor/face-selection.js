// Rasterize only the clicked face in UV space. Coordinates use the same
// bottom-up texture convention as the editor's selection mask.
export function faceTexels(uvs, width, hitUV) {
  const [[ax,ay],[bx,by],[cx,cy]]=uvs.map(([x,y])=>[x*width,y*width]);
  const den=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
  if(Math.abs(den)<1e-8)return [];
  const result=[];
  const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx)));
  const x1=Math.min(width-1,Math.ceil(Math.max(ax,bx,cx)));
  const y0=Math.max(0,Math.floor(Math.min(ay,by,cy)));
  const y1=Math.min(width-1,Math.ceil(Math.max(ay,by,cy)));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const b=((x+.5-ax)*(cy-ay)-(y+.5-ay)*(cx-ax))/den;
    const c=((y+.5-ay)*(bx-ax)-(x+.5-ax)*(by-ay))/den;
    if(b>=0&&c>=0&&b+c<=1)result.push(y*width+x);
  }
  // A face smaller than one texel still needs a selectable sample.
  if(!result.length&&hitUV){
    const x=Math.max(0,Math.min(width-1,Math.floor(hitUV[0]*width)));
    const y=Math.max(0,Math.min(width-1,Math.floor(hitUV[1]*width)));
    result.push(y*width+x);
  }
  return result;
}
