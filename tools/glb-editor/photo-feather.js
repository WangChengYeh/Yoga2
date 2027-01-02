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

const smoothStep=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
/** A photo that grows into what is round it (the person, 2027-01-02: 「影像要融合」). Its edge fades, and its colors are led to the ones that were there: along the
 *  edge the difference of the two is measured, spread smoothly over the whole part (Laplace), and added to the photo, all of it at the edge, less in the middle.
 *  Measured where the part is SEEN (xy), not in the model's picture: that one is cut in pieces, and each cut would fade too.
 *  xy: where each texel is, two numbers each; before: its color, 0xAABBGGRR; photo: what the photo has for it, RGBA, A 0 where there is no photo.
 *  feather: texels, or null for what suits the size; match: 0 (the photo's own colors) to 1 (all led to the ones round it).
 *  → { colors: RGBA for each texel, feather: the one used } */
export function blendPhoto({xy,before,photo,feather=null,match=0}){
 const n=before.length,colors=new Uint8ClampedArray(n*4);
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity,count=0,whole=true;
 for(let i=0;i<n;i++)if(photo[4*i+3]>127){const x=xy[2*i],y=xy[2*i+1];l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);count++;whole&&=Number.isInteger(x)&&Number.isInteger(y)}
 const plain=(i,a,add)=>{for(let k=0;k<3;k++){const base=before[i]>>>(8*k)&255;colors[4*i+k]=base+(photo[4*i+k]+(add?add[k]:0)-base)*a}};
 if(!count||feather===0&&!match){for(let i=0;i<n;i++)plain(i,photo[4*i+3]/255);return {colors,feather:feather??0}}
 // Cells of a few texels each, at most 160 across, with an empty one all round.
 const w=Math.max(1,r-l),h=Math.max(1,b-t),cell=Math.max(Math.max(w,h)/160,2*Math.sqrt(w*h/count),whole?1:1e-3 /* places in whole points: finer cells would stand empty between them */),W=Math.floor(w/cell)+4,H=Math.floor(h/cell)+4;
 const at=i=>Math.floor((xy[2*i+1]-t)/cell+1.5)*W+Math.floor((xy[2*i]-l)/cell+1.5),has=new Uint8Array(W*H),num=new Float32Array(W*H),sum=new Float32Array(W*H*3);
 for(let i=0;i<n;i++)if(photo[4*i+3]>127){const c=at(i);has[c]=1;num[c]++;for(let k=0;k<3;k++)sum[3*c+k]+=(before[i]>>>(8*k)&255)-photo[4*i+k]}
 const around=[-W-1,-W,-W+1,-1,1,W-1,W,W+1];
 for(let pass=0;pass<2;pass++){const fill=[];for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const c=y*W+x;if(!has[c]&&around.reduce((s,d)=>s+has[c+d],0)>=5)fill.push(c)}for(const c of fill)has[c]=1} // a cell no texel fell in
 const cells=[];for(let c=0;c<W*H;c++)if(has[c])cells.push(c);
 const far=selectionEdgeDistances(cells,W,[0,0,W,H]),depth=new Float32Array(W*H);let deepest=0;
 for(let i=0;i<cells.length;i++){depth[cells[i]]=far[i]+.5;deepest=Math.max(deepest,far[i]+.5)}
 const side=Math.sqrt(count/cells.length),used=feather??Math.max(2,Math.min(128,Math.round(.45*deepest*side))),fade=used/side;
 let lead=null;
 if(match>0){
  lead=new Float32Array(W*H*3);const inner=[],mean=[0,0,0];let edge=0;
  for(let i=0;i<cells.length;i++){
   const c=cells[i];if(far[i]>=1){inner.push(c);continue}
   // What the edge is led by: the difference over a few cells, so that one hair or dot there draws no streak inward.
   const s=[0,0,0];let m=0;const cx=c%W,cy=(c-cx)/W;
   for(let y=Math.max(0,cy-2);y<=Math.min(H-1,cy+2);y++)for(let x=Math.max(0,cx-2);x<=Math.min(W-1,cx+2);x++){const q=y*W+x;if(num[q]){m+=num[q];for(let k=0;k<3;k++)s[k]+=sum[3*q+k]}}
   if(m)edge++;for(let k=0;k<3;k++){lead[3*c+k]=m?s[k]/m:0;if(m)mean[k]+=s[k]/m}
  }
  for(const c of inner)for(let k=0;k<3;k++)lead[3*c+k]=edge?mean[k]/edge:0;
  const over=2/(1+Math.sin(Math.PI/Math.max(4,2*deepest+2)));
  for(let turn=0;turn<Math.min(200,20+4*deepest);turn++)for(const c of inner)for(let k=0;k<3;k++){const p=3*c+k;lead[p]+=over*((lead[p-3]+lead[p+3]+lead[p-3*W]+lead[p+3*W])/4-lead[p])}
 }
 const add=[0,0,0];
 for(let i=0;i<n;i++){
  const alpha=photo[4*i+3]/255;if(!alpha){plain(i,0);continue}
  // Between the middles of four cells.
  const gx=Math.max(0,Math.min(W-1.001,(xy[2*i]-l)/cell+1)),gy=Math.max(0,Math.min(H-1.001,(xy[2*i+1]-t)/cell+1)),x=Math.floor(gx),y=Math.floor(gy),fx=gx-x,fy=gy-y,c=y*W+x;
  const weights=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy],four=[c,c+1,c+W,c+W+1];let d=0,sure=0;add[0]=add[1]=add[2]=0;
  for(let j=0;j<4;j++){const q=four[j],v=weights[j];d+=v*depth[q];if(lead&&has[q]){sure+=v;for(let k=0;k<3;k++)add[k]+=v*lead[3*q+k]}}
  if(lead){const inward=smoothStep(1.3*d/deepest) /* well inside, the photo is mostly itself */,much=Math.min(1,2*match)*(1-inward)+match**2.5*inward;for(let k=0;k<3;k++)add[k]=sure?add[k]/sure*much:0}
  plain(i,alpha*(used?featherOpacity(d,fade):1),lead&&add);
 }
 return {colors,feather:used};
}
