// Fill the centre of Luna's racerback and the inner shorts seams in rest
// coordinates. Grow each island into unused texels for mipmapped viewing.
#include <algorithm>
#include <cmath>
#include <vector>
#include <cstdint>
using namespace std;
struct V { float u,v,x,y,z; };
extern "C" void raster(int w,int h,const V* p,const int* idx,int count,uint8_t *mask,int body) {
 for (int i=0;i<count;i+=3) {
   V a=p[idx[i]],b=p[idx[i+1]],c=p[idx[i+2]];
   float x=b.u-a.u,y=b.v-a.v,u=c.u-a.u,v=c.v-a.v,d=x*v-y*u;
   if(abs(d)<.00001)continue;
   for(int j=max(0,(int)ceil(min({a.v,b.v,c.v})));j<=min(h-1,(int)max({a.v,b.v,c.v}));j++)
   for(int k=max(0,(int)ceil(min({a.u,b.u,c.u})));k<=min(w-1,(int)max({a.u,b.u,c.u}));k++){
     float B=((k-a.u)*v-(j-a.v)*u)/d,C=((j-a.v)*x-(k-a.u)*y)/d,A=1-B-C;
     if(min({A,B,C})<-.0001)continue;
     uint8_t& m=mask[j*w+k]; m=max(m,uint8_t(1));
     if(!body)continue;
     float X=abs(a.x*A+b.x*B+c.x*C-3),Y=a.y*A+b.y*B+c.y*C,Z=a.z*A+b.z*B+c.z*C;
     if(X<78 && Y>706 && Y<902)m=2;
     if(X<40 && Z<-32 && Y>1116 && Y<1175)m=3;
   }
 }
}
extern "C" void finish(int w,int h,uint8_t* rgb,uint8_t *mask,int body){
 int N=w*h;
 vector<int> src(N,-1),edge,next;
 for(int i=w;i<N-w;i++){
   if(!mask[i])continue;
   auto p=rgb+3*i;
   if(mask[i]==2 && p[0]>69){p[0]=58;p[1]=57;p[2]=71;}
   if(mask[i]==3 && p[2]-p[0]<29){p[0]=199;p[1]=183;p[2]=232;}
   src[i]=i;
   if(!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w])edge.push_back(i);
 }
 // Inner seam pixels can already contain skin from the previous bake.
 if(body) for(int i:edge) if(mask[i]==2){
   auto p=rgb+3*i;p[0]=58;p[1]=57;p[2]=71;
 }
 for(int pass=0;pass<36;pass++){
   for(int i:edge)for(int j:{i-1,i+1,i-w,i+w}){
     if(j<0||j>=N||abs(j%w-i%w)>1||src[j]!=-1||mask[j])continue;
     src[j]=src[i];next.push_back(j);
     for(int k=0;k<3;k++)rgb[3*j+k]=rgb[3*src[j]+k];
   }
   edge.swap(next); next.clear();
 }
}
