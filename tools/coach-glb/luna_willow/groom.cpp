// Bake in rest space, shared by the scalp and the gathered hair. Copy all
// untouched JPEG coefficients directly so the face never gets recompressed.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <jpeglib.h>
using namespace std;

static double ramp(double a, double b, double x) {
    double t = clamp((x-a)/(b-a),0.,1.);
    return t*t*(3-2*t);
}
static double random1(int x) {
    uint32_t h = uint32_t(x)*0x9e3779b9u+0x5ac3e511u;
    h ^= h>>16; h *= 0x7feb352du; h ^= h>>15;
    return double(h)/2147483648.-1.;
}
static double noise(double x) {
    int i = int(floor(x));
    return random1(i)+(random1(i+1)-random1(i))*ramp(0,1,x-i);
}
static double bell(double x) {return exp(-x*x);}

struct Vertex {float x,y,z,u,v;};
struct RGB {uint8_t r,g,b;};
static uint8_t quant(double x) {return uint8_t(clamp(round(x),0.,255.));}

static bool shade(int layer,double x,double y,double z,RGB &pixel) {
    x -= 2;
    double X = abs(x);
    // Blend to the skin below the occiput. Keep ears and temples out of the mask.
    double mask = 1;
    if (layer < 2) {
        mask = ramp(-21,-64,z)*ramp(91,76,X)*ramp(1393,1404,y)*ramp(1598,1540,y);
        if (mask<=0) return false;
        double hairOnly = ramp(39,57,X)*ramp(1410,1436,y);
        mask *= 1 - hairOnly * ramp(101,164,pixel.r);
        mask *= 1 - ramp(1421,1451,y)*ramp(76,125,pixel.r)*ramp(-59,-21,z);
        mask *= 1 - ramp(35,60,X)*ramp(-41,-18,z)*ramp(1490,1463,y);
    }
    double side = ramp(22,77,X);
    double t = (y-1415)/151;
    double angle = atan2(x,max(2.,-z-15));
    double a = x+(angle*92-x)*ramp(1440,1515,y);
    double sweep = (x<0?-1:1)*ramp(10.,93.,abs(a));
    a += sweep*(23*t*t+5*sin(5*t))*ramp(1425,1477,y);
    // Sweep the sides up from behind the ears, turning into the knot.
    double s = a*(.90+1.05*t*t)+3.3*sin(t*6+.033*a)+1.65*sin(8*t+.13*a);
    s += 1.05*noise(s*.067+t*.82) + .31*sin(s*.37+6*t);
    // By the ears the tangent approaches horizontal. Bend this same
    // field around the side instead of cross-fading perpendicular textures.
    double bend = ramp(-112,-38,z)*ramp(37,74,X)*ramp(1432,1498,y);
    double nearEar = 130+1.64*(y-1504)+.40*(z+57)+2.7*sin(.062*y+.053*z);
    s += bend*((x<0?-1:1)*nearEar-s);
    double h = noise(.074*s), m = noise(.37*s+104), f = noise(s*1.96+.49*sin(t*12+s*.13));
    double shine = bell((y-1472+side*15+9*m+11*h)/25);
    double stray = noise(s*1.32+5.4*sin(t*4+.057*a)+.84*sin(t*12+.26*s));
    double l = 40 + 7*h + 7*m + 17*f + 8*noise(s*.93+.63*sin(.7*s+7*t)) + 9*shine
             + 14*stray + 8*noise(2.3*a+5.5*t+sin(a*.19+7*t))
             - 7*bell((y-1540)/18) + 4*noise(t*7+s*.28) + 0.28*noise(floor(y*4)*1631+floor(x*5));
    // Shorter, less directional hairs at the roots and around the ears.
    double edge = max(ramp(1484,1436,y),ramp(50,78,X)*.71);
    double curl = noise(x*1.88 + .075*(y-1411) + 1.4*sin(.16*y+.072*x));
    l += edge*(.68*(39-l)+11*curl+6*noise(s*1.18+y*.11)+6*noise(y*.24+s*1.7));
    l += ramp(1454,1423,y)*(.76*(36-l)+6*noise(.78*x+.1*y)+5*noise(2*x+.32*y));
    l += bend*(6*noise(1.5*s+.22*z)+7*noise(s*.93+.35*sin(y*.23+z*.12)));
    double hair = 1, skin = 0;
    if (y < 1500) {
        // Untrimmed edges: a shallow M with two low points, individual varying tips.
        double line = 1423-4.8*bell((X-26)/12)+.028*pow(min(29.,max(0.,X-32)),2)
                    + 1.8*sin(.23*x)+2.2*noise(.15*x+37);
        double v = y-line;
        double fine = noise(x*2.9-.18*v+.8*sin(x*.46+v*.18));
        double wisp = noise(.91*x-.17*v+.67*sin(x*.24+v*.13));
        hair = ramp(-10,7,v+1.4*fine+2*wisp+1.6*m);
        double curls = noise(3.62*(x+.003*v*v*sin(.083*x)+.12*v)+.91*sin(x*.55+v*.15));
        hair = max(hair,.53*ramp(-16,-3,v)*ramp(.37,.93,curls+.31*wisp));
        hair = max(hair, .42*ramp(-18,1,v)*ramp(.40,.98,fine+.18*wisp));
        skin = -12*ramp(-15,3,v) - 7.5*ramp(12,55,X) + noise(x*.75+y*.45);
        if(layer!=2)mask *= 1 - ramp(47,68,X)*ramp(1448,1415,y);
        else hair=max(hair,ramp(1420,1438,y));
    }
    if(mask<=0) return false;
    double mix[3] = {max(18.,l),max(10.,.767*l-2),max(7.,.663*l-3)};
    double base[3] = {227+skin,184+skin,164+skin};
    auto channel=[&](double old,int i){return quant(old+mask*(base[i]+hair*(mix[i]-base[i])-old));};
    pixel = {channel(pixel.r,0),channel(pixel.g,1),channel(pixel.b,2)};
    return true;
}

template<class T> static vector<T> get(size_t n) {
    vector<T> a(n);
    if(fread(a.data(),sizeof(T),n,stdin)!=n) abort();
    return a;
}
static void draw(vector<RGB>& rgb,vector<uint8_t>& changed,int W,int H,int layer) {
    auto info=get<uint32_t>(2);
    auto p=get<Vertex>(info[0]);auto faces=get<uint32_t>(info[1]);
    for (auto &v:p) {v.u=v.u*W-.5;v.v=v.v*H-.5;}
    for (size_t i=0;i<faces.size();i+=3) {
        Vertex a=p[faces[i]], b=p[faces[i+1]], c=p[faces[i+2]];
        if(layer!=2 && (min({a.z,b.z,c.z})>-12 || max({a.y,b.y,c.y})<1393))continue;
        double u=b.u-a.u,v=b.v-a.v,r=c.u-a.u,s=c.v-a.v,D=u*s-v*r;
        if(abs(D)<1e-7) continue;
        int pad=layer==2?5:0;
        int y0=max(0,int(ceil(min({a.v,b.v,c.v})))-pad), y1=min(H-1,int(floor(max({a.v,b.v,c.v})))+pad);
        int x0=max(0,int(ceil(min({a.u,b.u,c.u})))-pad), x1=min(W-1,int(floor(max({a.u,b.u,c.u})))+pad);
        for(int y=y0;y<=y1;y++) for(int x=x0;x<=x1;x++) {
            double B=((x-a.u)*s-(y-a.v)*r)/D,C=((y-a.v)*u-(x-a.u)*v)/D,A=1-B-C;
            int k=y*W+x;
            if(min({A,B,C})<-.00001 && (!pad||changed[k]))continue;
            if(shade(layer,A*a.x+B*b.x+C*c.x,A*a.y+B*b.y+C*c.y,A*a.z+B*b.z+C*c.z,rgb[k]))changed[k]=1;
        }
    }
}
static void decode(jpeg_decompress_struct& in, jpeg_error_mgr& err,unsigned char* data,size_t size) {
    in.err=jpeg_std_error(&err); jpeg_create_decompress(&in);
    jpeg_mem_src(&in,data,size);jpeg_read_header(&in,TRUE);
}
int main(int argc,char** argv) {
    if(argc!=2)return 1;
    int layer=atoi(argv[1]);
    auto bytes=get<unsigned char>(get<uint32_t>(1)[0]);
    jpeg_error_mgr err; jpeg_decompress_struct in{},src{},modified{};
    decode(in,err,bytes.data(),bytes.size());
    jpeg_start_decompress(&in);int W=in.output_width,H=in.output_height;
    vector<RGB> rgb(W*H);vector<uint8_t> changed(W*H);
    for(int y=0;y<H;y++){
        JSAMPROW row=(JSAMPROW)&rgb[y*W];jpeg_read_scanlines(&in,&row,1);
    }
    jpeg_finish_decompress(&in);jpeg_destroy_decompress(&in);
    draw(rgb,changed,W,H,layer);
    if(layer==1)draw(rgb,changed,W,H,2);
    auto used=get<uint8_t>(W*H/64);
    decode(src,err,bytes.data(),bytes.size());auto old=jpeg_read_coefficients(&src);
    jpeg_compress_struct enc{},out{};
    enc.err=&err;jpeg_create_compress(&enc);jpeg_copy_critical_parameters(&src,&enc);
    unsigned char* buf=nullptr;unsigned long n=0;jpeg_mem_dest(&enc,&buf,&n);
    enc.in_color_space=JCS_RGB;enc.input_components=3;
    jpeg_start_compress(&enc,TRUE);
    for(int y=0;y<H;y++){
        JSAMPROW row=(JSAMPROW)&rgb[y*W];jpeg_write_scanlines(&enc,&row,1);
    }
    jpeg_finish_compress(&enc);jpeg_destroy_compress(&enc);
    decode(modified,err,buf,n);auto fresh=jpeg_read_coefficients(&modified);
    for(int c=0;c<3;c++){
        const auto &ci=src.comp_info[c];
        int dx=8*src.max_h_samp_factor/ci.h_samp_factor,dy=8*src.max_v_samp_factor/ci.v_samp_factor;
        for(unsigned j=0;j<ci.height_in_blocks;j++) {
            auto a=src.mem->access_virt_barray((j_common_ptr)&src,old[c],j,1,TRUE)[0];
            auto b=modified.mem->access_virt_barray((j_common_ptr)&modified,fresh[c],j,1,FALSE)[0];
            for(unsigned i=0;i<ci.width_in_blocks;i++){
                bool hit=false;
                for(int y=j*dy;y<min(H,int(j+1)*dy)&&!hit;y++)
                    for(int x=i*dx;x<min(W,int(i+1)*dx);x++)if(changed[y*W+x]){hit=true;break;}
                bool sampled=false;
                for(int v=0;v<dy/8;v++)for(int u=0;u<dx/8;u++)
                    sampled |= used[(j*dy/8+v)*(W/8)+i*dx/8+u];
                // Remove only unreferenced high frequencies. Preserve DC for distant mipmaps.
                if(!sampled) fill(a[i]+1,a[i]+DCTSIZE2,0);
                else if(hit) copy_n(b[i],DCTSIZE2,a[i]);
            }
        }
    }
    out.err=&err;jpeg_create_compress(&out);jpeg_stdio_dest(&out,stdout);
    jpeg_copy_critical_parameters(&src,&out);out.optimize_coding=TRUE;
    jpeg_write_coefficients(&out,old);jpeg_finish_compress(&out);jpeg_destroy_compress(&out);
    jpeg_destroy_decompress(&modified);jpeg_destroy_decompress(&src);free(buf);
}
