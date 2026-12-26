const process = require('node:process');
const { Buffer } = require('node:buffer');
const fs=require('fs'),sharp=require('sharp');
const {abs,min,max,exp,sqrt,sin,cos,atan2,hypot,round,floor,ceil}=Math;
const buffer=fs.readFileSync(0),n=buffer.readUInt32LE(0),nf=buffer.readUInt32LE(4);
const xyz=new Float32Array(buffer.buffer,buffer.byteOffset+8,n*3),uv=new Float32Array(buffer.buffer,buffer.byteOffset+8+n*12,n*2),F=new Uint32Array(buffer.buffer,buffer.byteOffset+8+n*20,nf);
const arms=new Float32Array(buffer.buffer,buffer.byteOffset+8+n*20+nf*4,n*2),img=buffer.slice(8+n*28+nf*4);
async function run(){
 const {data,info:{width:w,height:h}}=await sharp(img).removeAlpha().raw().toBuffer({resolveWithObject:true})
 const p=new Float64Array(xyz.length),q=new Float64Array(uv.length);
 for(let i=0;i<p.length;i++)p[i]=xyz[i]*1000;
 for(let i=0;i<q.length;i++)q[i]=uv[i]*(i%2?h:w)-.5;
 // Project once with the Yoga2 neutral arm transforms. The result is baked
 // into the original UVs and follows the shoulder in every other pose.
 const P=new Float64Array(2*n);
 for(let i=0;i<n;i++){
  let x=p[i*3],y=p[i*3+1],z=p[i*3+2],r=arms[2*i],l=arms[2*i+1];
  P[i*2]=(1-r-l)*(1.045206*x+.408)+r*(.174538*x+1.030529*y-.00054*z-1179.09544)+l*(.183626*x-1.028921*y-.00766*z+1179.991613);
  P[i*2+1]=(1-r-l)*(1.045206*y+20)+r*(-1.020401*x+.172899*y+.146096*z+1300.797528)+l*(1.017297*x+.180374*y+.158201*z+1290.117856);
 }
 const S=(a,b,q)=>{let t=min(1,max(0,(q-a)/(b-a)));return t*t*(3-2*t)};
 // Reconstruct only a narrow strip on both sides of each seam.
 const original=Buffer.from(data);
 for(let f=0;f<nf;f+=3){
 const a=F[f],b=F[f+1],c=F[f+2];
 if(max(p[3*a+1],p[3*b+1],p[3*c+1])<1170||min(p[3*a+1],p[3*b+1],p[3*c+1])>1380)continue;
 const x=q[a*2],y=q[a*2+1],u=q[b*2]-x,v=q[b*2+1]-y,s=q[c*2]-x,t=q[c*2+1]-y;
 const det=u*t-v*s; if(abs(det)<1e-7)continue;
 for(let j=max(0,ceil(y+min(0,v,t)));j<=min(h-1,floor(y+max(0,v,t)));j++)
 for(let i=max(0,ceil(x+min(0,u,s)));i<=min(w-1,floor(x+max(0,u,s)));i++){
 const B=((i-x)*t-(j-y)*s)/det,C=((j-y)*u-(i-x)*v)/det,A=1-B-C;
 if(min(A,B,C)<-.0001)continue;
 const px=A*p[a*3]+B*p[b*3]+C*p[c*3]-2.95;
 const py=A*p[a*3+1]+B*p[b*3+1]+C*p[c*3+1];
 const pz=A*p[a*3+2]+B*p[b*3+2]+C*p[c*3+2];
 if(py<1170||py>1380||abs(px)>220)continue;
 const k=3*(j*w+i);
 if(py<1195||pz< -48||abs(px)>170)continue;
 const X=abs(A*P[a*2]+B*P[b*2]+C*P[c*2]-3.45),Y=A*P[a*2+1]+B*P[b*2+1]+C*P[c*2+1];
 const inner=abs(px)<84;
 let dist, weight;
 if(inner){
   const line=1361.6+.0053*X*X+.00000038*X**4;
   dist=(line-Y)/hypot(1,.0106*X+.00000152*X**3);
   weight=S(-51,-34,pz)*S(1435,1421,Y);
 }else{
   const side=125.7+17.5*S(1373,1324,Y)+.30*max(0,1324-Y)+.012*max(0,Y-1373)**2+.055*max(0,Y-1389)**2;
   dist=side-X;
   weight=S(1295,1318,Y)*S(1403,1396,Y)*S(-10,7,pz)*S(7,28,pz+max(0,Y-1370));
   const edge=130.6-.83*(py-1254);
   weight*=max(S(1280,1291,py),S(15,6,abs(abs(px)-edge))*S(14,3,40+.33*(min(py,1250)-1220)-pz));
 }
 weight*=S(14,7,abs(dist));
 if(weight<.001)continue;
 let skin=[222,175,148],cloth=[201,185,234],sn=0,cn=0;
 for(let j0=-9;j0<=9;j0+=3)for(let i0=-9;i0<=9;i0+=3){
   let h=k+3*(i0+j0*w),r=original[h],g=original[h+1],b=original[h+2];
   if(r-b>35&&g>118&&b>108&&r-b<80){
    if(!sn)skin=[0,0,0];skin[0]+=r;skin[1]+=g;skin[2]+=b;sn++;
   }
   if(b-r>26&&b>210&&b<250){
    if(!cn)cloth=[0,0,0];cloth[0]+=r;cloth[1]+=g;cloth[2]+=b;cn++;
   }
 }
 let amount=S(-.95,.95,dist);
 for(let h=0;h<3;h++){
   let value=(skin[h]/max(1,sn))*(1-amount)+cloth[h]/max(1,cn)*amount;
   data[k+h]=round(original[k+h]+(value-original[k+h])*weight);
 }
 }
 }
 process.stdout.write(await sharp(data,{raw:{width:w,height:h,channels:3}}).jpeg({quality:97,chromaSubsampling:'4:4:4'}).toBuffer())
}
run();
