const process = require('node:process');
// Tea-brown irises for the two non-spherical eye surfaces.
// Atlas u points outwards in each half. Studio reflections stay in world space.
const {PNG}=require('pngjs'),{sin,cos,hypot,exp,atan2,round,abs,max,min}=Math;
const src=PNG.sync.read(require('fs').readFileSync(0)),out=new PNG({width:256,height:256});
const cap=x=>min(1,max(0,x)),S=(a,b,v)=>{let x=cap((v-a)/(b-a));return x*x*(3-2*x)};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t), add=(a,b,t)=>a.map((v,i)=>v+b[i]*t);
const spot=(x,y,u,v)=>exp(-((x/u)**2+(y/v)**2));
function shade(u,v,k,base) {
 const x=(u-110.7)*k/46.1,y=(v-60.6)/41.7,r=hypot(x,y);
 if(r>1.6)return base;
 const lid=S(-.84,.28,y-x*x*.16), shade=S(.86,1.67,abs(x));
 const white=mix(mix([120,89,92],[198,185,177],lid),[130,89,87],shade*.46);
 let sclera=mix(white,base,S(1.10,1.56,r));
 const a=atan2(y,x)+.66*k;
 const theta=a+.013*sin(13*a+3*r)+.021*sin(a*24-3*r)+.0017*sin(a*37+r*4)+.0016*sin(17*r+3*a);
 const rays=sin(53*theta+.33*sin(r*29))*.28+cos(100*theta+1.4*r)*.34+cos(199*theta+3*r)*.13+.22*sin(22*theta-3.7*r)+.25*sin(14*a+2*r);
 const wav=.021*sin(a*9)+.018*sin(a*13)+.009*sin(48*a),c=r+wav;
 let iris=mix([29,19,17],[84,58,42],S(.34,.65,c));
 iris=add(iris,[27,18,12],rays*(.4+.6*S(.30,.65,r)));
 iris=add(iris,[16,11,4],spot(c-.576,0,.078,1)*(sin(c*57+1.6*rays)*.48+.52));
 iris=mix(iris,[26,17,17],S(.685,1,c+.03*rays));
 iris=mix(iris,[12,9,11],S(.525,.396,r+.006*rays));
 iris=mix(iris,[8,5,8],.8*S(.36,-.62,y-.17*x*x+.12*x));
 // Shaded upper lid. Low window glow and small elliptical glint on the curved cornea.
 iris=add(iris,[22,15,9],spot(x-.03,y-.56,.56,.25)*S(.32,.66,r));
 let col=mix(iris,sclera,S(.91,1.095,r+.005*rays));
 const sky=spot(x+.12,y+.42,.72,.37)*S(.08,-.26,y-.2*x*x);
 col=add(col,[16,20,26],sky);
 col=add(col,[27,32,39],spot(x+.31,y+.26,.235,.20));
 col=add(col,[13,16,19],spot(r-.79,x-.45,.061,.355)*S(.11,.36,y));
 col=add(col,[14,17,21],spot(x+.12,y+.38,.52,.12));
 col=mix(col,[255,249,244],.81*S(1.55,.45,hypot((x+.268+.185*(y+.315))/.116,(y+.315)/.088)));
 col=mix(col,[185,205,224],.58*S(1.4,.15,hypot((x+.098)/.045,(y+.289)/.095)));
 col=mix(col,[236,220,203],.52*S(1.6,.42,hypot((x-.437)/.038,(y-.49)/.029)));
 return col;
}
for(let j=0;j<256;j++)for(let i=0;i<256;i++){
 const m=(j*256+i)*4,source=Array.from(src.data.slice(m,m+3));
 let val=[0,0,0];for(let u of [.25,.75])for(let v of [.25,.75])val=add(val,shade(i+u,j%128+v,j<128?-1:1,source),.25);
 for(let k=0;k<3;k++)out.data[m+k]=round(cap(val[k]/255)*255);
 out.data[m+3]=255;
}
process.stdout.write(PNG.sync.write(out,{colorType:2}));
