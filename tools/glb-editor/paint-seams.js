// A model's picture is cut in pieces with empty room between them. The edge of a piece is drawn mixed with that room, and the smaller she is seen the more
// of it: paint that stopped at the edge left the old color there, as thin lines all over the place that was painted (issue 3124). So it goes on a little
// into the room.

/** Which texels of a picture width × width lie on a face, added to `onto`. corners: u, v of every face's three corners, 0 to 1. */
export function coverTexels(corners,width,onto=new Uint8Array(width*width)){
 for(let i=0;i<corners.length;i+=6){
  const [ax,ay,bx,by,cx,cy]=[0,1,2,3,4,5].map(k=>corners[i+k]*width-.5),den=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(!(Math.abs(den)>=1e-6))continue;
  const right=Math.min(width-1,Math.floor(Math.max(ax,bx,cx))),bottom=Math.min(width-1,Math.floor(Math.max(ay,by,cy)));
  for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)));y<=bottom;y++)for(let x=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));x<=right;x++){
   const b=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/den,c=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/den;
   if(Math.min(1-b-c,b,c)>=-1e-6)onto[y*width+x]=1;
  }
 }
 return onto;
}

/** The empty texels round the painted ones `loc`, and for each the painted one it takes its color from: the nearest texel of a face. Where that one is not
 *  painted the room is another piece's, and stays. → { at, from: indexes into loc, region: [left, top, width, height] of both } */
export function seamTexels(loc,covered,width,reach=8){
 const painted=new Set(loc),near=[],rim=new Set(),pairs=new Map(),needed=new Map();
 for(let y=-reach;y<=reach;y++)for(let x=-reach;x<=reach;x++){const d=x*x+y*y;if(d&&d<=reach*reach)near.push([d,x,y])}
 near.sort((a,b)=>a[0]-b[0]);
 const each=(p,see)=>{const px=p%width,py=(p-px)/width;for(const [,x,y] of near){const u=px+x,v=py+y;if(u>=0&&v>=0&&u<width&&v<width&&see(v*width+u))return}};
 for(const p of loc){
  const x=p%width;if(!((x>0&&!covered[p-1])||(x<width-1&&!covered[p+1])||(p>=width&&!covered[p-width])||(p<width*(width-1)&&!covered[p+width])))continue;
  each(p,q=>{if(!covered[q]&&!painted.has(q))rim.add(q)});
 }
 for(const q of rim)each(q,p=>{if(!covered[p])return false;if(painted.has(p)){pairs.set(q,p);needed.set(p,-1)}return true});
 let left=width,right=0,top=width,bottom=0;const grow=p=>{const x=p%width,y=(p-x)/width;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)};
 for(let i=0;i<loc.length;i++){grow(loc[i]);if(needed.has(loc[i]))needed.set(loc[i],i)}
 for(const q of pairs.keys())grow(q);
 return {at:Uint32Array.from(pairs.keys()),from:Uint32Array.from(pairs.values(),p=>needed.get(p)),region:[left,top,right-left+1,bottom-top+1]};
}
