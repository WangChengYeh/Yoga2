const process = require('node:process');
// Two eye surfaces share a single atlas. Their local horizontal axes point
// in opposite directions. Use viewer coordinates to light both from the left.
const {PNG}=require('pngjs');
const {sin,cos,hypot,pow,sqrt,exp,atan2,round,abs,max,min,PI}=Math;
const clamp=(a)=>max(0,min(1,a)), smooth=(a,b,x)=>{let s=clamp((x-a)/(b-a));return s*s*(3-2*s)};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t), add=(a,b,t)=>a.map((v,i)=>v+b[i]*t);
const g=(x,y,a,b)=>exp(-((x/a)**2+(y/b)**2));
const src=PNG.sync.read(require('fs').readFileSync(0)), dst=new PNG({width:512,height:512});
function shade(u,v,side) {
  const srcI=(Math.floor(u)+256*(Math.floor(v)+(side>0?128:0)))*4;
  const orig=Array.from(src.data.slice(srcI,srcI+3));
  const x=(u-109.8)*side/47.6, y=(v-58)/43.1, r=hypot(x,y);
  const arch=1.0-(x*.39)**2, shadow=clamp(.70-y-.23*arch);
  const sub=clamp((abs(x)-.94)*1.24);
  let white=mix([208,196,187],[131,99,96],shadow*.74+.15*sub);
  white=mix(white,add(orig,[7,10,12],g(x,y,2.1,.65)),smooth(1.06,1.47,r));
  if(r>1.48)return white;
  const T=atan2(y,x)+side*.59;
  const t=T+.017*sin(31*T+2*r)+.012*sin(18*T-3*r)+.006*sin(6*T+10*r);
  const ray=.48*sin(t*47+5*r)+.32*sin(t*117-2*r)+.22*sin(t*241+6*r)+.32*sin(T*29-8*r)+.17*sin(T*376);
  const rim=smooth(.80,1.00,r+.009*ray);
  const gold=g(r-.579,0,.104,1), base=g(r-.719,0,.32,1);
  let iris=mix([27,15,13],[70,39,25],base);
  iris=add(iris,[22,15,6],ray*(.6+.4*base)+gold*.4);
  iris=add(iris,[22,16,12],clamp(.26+.8*y-.24*x)*base);
  iris=add(iris,[16,9,2],gold*sin(52*r+3*ray+sin(T*11))*base);
  iris=mix(iris,[18,10,11],rim*.94);
  iris=mix(iris,[7,4,6],smooth(.545,.466,r+.004*ray));
  iris=mix(iris,[8,5,7],.68*smooth(.015,-.78,y-.18*x*x));
  let rgba=mix(iris,white,smooth(.969,1.083,r));
  // The reflected soft box spans the pupil and limbus. A separate pin light
  // and a narrow lower bounce keep depth at the app's small display sizes.
  const sky=g(x+.05,y+.45,.78,.32)*smooth(.07,-.21,y+.18*x*x);
  rgba=add(rgba,[25,30,38],sky);
  rgba=add(rgba,[43,44,47],g(x+.285,y+.322,.235,.19));
  rgba=add(rgba,[11,14,17],g(x-.35,y-.45,.255,.145));
  rgba=add(rgba,[25,21,18],g(r-.816,x-.3,.038,.29)*clamp(3*y));
  rgba=mix(rgba,[255,253,251],.97*smooth(1.15,.47,hypot((x+.279)/.134,(y+.347)/.127)));
  rgba=mix(rgba,[229,240,253],.82*smooth(1.21,.32,hypot((x+.061)/.058,(y+.308)/.065)));
  rgba=mix(rgba,[246,219,176],.68*smooth(1.49,.47,hypot((x-.46)/.040,(y-.49)/.034)));
  return rgba;
}
for(let i=0;i<512*512;i++){
 const c=shade((i%512+.5)/2,((i>>9)%256+.5)/2,i<512*256?-1:1);
 for(let j=0;j<3;j++)dst.data[4*i+j]=min(255,max(0,round(c[j])));
 dst.data[4*i+3]=255;
}
// Supersample the iris but keep the original 256-pixel runtime budget.
const out=new PNG({width:256,height:256});
for(let n=0;n<65536;n++) {
 const k=((n>>8)*1024+(n%256)*2)*4;
 for(let c=0;c<4;c++)out.data[n*4+c]=round((dst.data[k+c]+dst.data[k+4+c]+dst.data[k+2048+c]+dst.data[k+2052+c])/4);
}
process.stdout.write(PNG.sync.write(out,{colorType:2}));
