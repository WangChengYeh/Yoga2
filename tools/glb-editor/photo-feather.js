// Distance to the selection boundary in texture pixels. Only the selected
// texels are written by the caller, so surrounding texture pixels stay intact.
export function selectionEdgeDistances(loc, textureWidth, region) {
 const [left,top,width,height]=region;
 const stride=width+2, rows=height+2;
 if(stride*rows>40000000)throw Error('選區範圍過大，請分段貼照片。');
 const dist=new Float32Array(stride*rows);
 for(const p of loc){
  const x=p%textureWidth-left+1,y=Math.floor(p/textureWidth)-top+1;
  dist[y*stride+x]=1e6;
 }
 for(let y=1;y<=height;y++)for(let x=1;x<=width;x++){
  const k=y*stride+x;
  if(dist[k])dist[k]=Math.min(dist[k],dist[k-1]+1,dist[k-stride]+1,
   dist[k-stride-1]+Math.SQRT2,dist[k-stride+1]+Math.SQRT2);
 }
 for(let y=height;y>=1;y--)for(let x=width;x>=1;x--){
  const k=y*stride+x;
  if(dist[k])dist[k]=Math.min(dist[k],dist[k+1]+1,dist[k+stride]+1,
   dist[k+stride+1]+Math.SQRT2,dist[k+stride-1]+Math.SQRT2);
 }
 return Float32Array.from(loc,p=>Math.max(0,dist[(Math.floor(p/textureWidth)-top+1)*stride+p%textureWidth-left+1]-1));
}

export function featherOpacity(distance, radius) {
 if(radius<=0)return 1;
 const t=Math.max(0,Math.min(1,distance/radius));
 return t*t*(3-2*t);
}
