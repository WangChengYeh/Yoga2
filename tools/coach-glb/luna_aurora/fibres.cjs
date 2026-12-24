const process = require('node:process');
// Procedural anisotropic hair material. Three independently groomed swatches
// share a 512-square atlas with the original brow layer, retained at 1:1.
const {PNG}=require('pngjs'),{createCanvas}=require('@napi-rs/canvas');
const src=PNG.sync.read(require('fs').readFileSync(0));
const W=512,H=512,F=4,c=createCanvas(W*F,H*F),g=c.getContext('2d');
let seed=38;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function gauss(){return (rand()+rand()+rand()+rand()-2)*1.68}
function bell(t,p,w){return Math.exp(-(((t-p)/w)**2))}
g.scale(F,F);g.lineCap='round';
for(const [k,x0,width,count] of [[0,2,211,313],[1,217,166,104],[2,388,121,33]]){
 const start=146,dist=361;
 g.save();g.beginPath();g.rect(x0,start,width,dist);g.clip();
 for(let m=0;m<count;m++){
   const col=(rand()+rand()*.28-.14)/1.02;const aa=2*(col-.5);
   const spiral=gauss(),wiggle=gauss(),thick=rand(),dry=rand()*.28;
   const life=.982-(.06+k*.015)*Math.abs(aa)**1.4-.15*rand()**2;
   const root=.06*rand(),amp=.011*gauss(),tip=.067*gauss(),band=.5+.3*Math.sin(aa*16+1)+.2*Math.cos(aa*27);
   const variation=gauss()*12+16*band;const glint=.32+.045*aa+.031*gauss();
   const color=g.createLinearGradient(0,start,0,start+dist);
   for(let a=0;a<=40;a++){
     const t=a/40; const L=variation+(.55+.38*thick+.4*rand())*(25*bell(t,glint,.086)+14*bell(t,.68+.043*aa,.071))-11*bell(t,.10,.13)-8;
     const rgb=[40+L,28+L*.79,23+L*.71].map(x=>Math.max(5,Math.round(x)));
     const alpha=Math.max(0,Math.min(1,(t-root)/.1,(life-t)/.13))*(.80-dry);
     color.addColorStop(t,'rgba('+rgb.join(',')+','+alpha+')');
   }
   g.strokeStyle=color;g.lineWidth=(k===2?.87:1.04)*(.48+thick*.95);
   g.beginPath();
   for(let n=0;n<=68;n++){
      const t=n/68;
      const xx=.5+.403*aa*(.91-.28*t**3)+amp*Math.sin(3.4*Math.PI*t)+tip*t**3+.027*spiral*Math.sin(t*2.5)+.0065*wiggle*Math.sin(7*t+aa*4)+.017*Math.sin(aa*19+1)*t;
      g.lineTo(x0+width*xx,start+t*dist);
   }
   g.stroke();
 }
 g.restore();
}
const tmp=createCanvas(W,H),d=tmp.getContext('2d');d.imageSmoothingQuality='high';d.drawImage(c,0,0,W,H);
const out=PNG.sync.read(tmp.toBuffer('image/png'));
for(let j=0;j<H;j++)for(let i=0;i<W;i++){
 const p=4*(j*W+i);
 if(j<136){const q=p+4*W*139;for(let k=0;k<3;k++)out.data[p+k]=src.data[q+k];out.data[p+3]=Math.round(src.data[q+3]*.04)}
 else if(out.data[p+3]===0){out.data[p]=44;out.data[p+1]=29;out.data[p+2]=23;}
 else{
 if(out.data[p+1]>out.data[p]+5 || out.data[p+2]>out.data[p]+5 || out.data[p]>136){out.data[p]=47;out.data[p+1]=32;out.data[p+2]=24;}
 const bounds=i<215?[2,213]:i<386?[217,383]:[388,509];
 out.data[p+3]=Math.round(out.data[p+3]*(i<215?.97:i<386?.72:.69)*Math.max(0,Math.min(1,(j-151)/51,(498-j)/26,(i-bounds[0])/21,(bounds[1]-i)/21)));
 }
}
process.stdout.write(PNG.sync.write(out));
