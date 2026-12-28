"""Luna 肩膀前面的量法：A 手臂本身的前緣、B 最前面的皮膚、C 肩膀前後總厚度，都除以上臂中段的前後厚度。

用法：python3 ab.py <luna-v2.glb> <posed.f32> <joints.json> Right|Left
posed.f32    擺好 App 站姿後 Body 每個頂點的世界座標，float32 x y z，單位公尺，順序和 GLB 的 Body 相同
joints.json  {"J": {"RightArm": [x,y,z], "LeftArm": [x,y,z]}}，同一個姿勢的肩關節世界座標，單位公尺
需要 numpy 和 Pillow。
"""
import io
import json,struct,numpy as np,sys
CT={5120:('i1',1),5121:('u1',1),5122:('<i2',2),5123:('<u2',2),5125:('<u4',4),5126:('<f4',4)}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(p):
    b=open(p,'rb').read();l=struct.unpack('<I',b[12:16])[0];return json.loads(b[20:20+l]),b[28+l:]
def acc(j,B,i):
    a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];t,s=CT[a['componentType']];n=NC[a['type']]
    off=bv.get('byteOffset',0)+a.get('byteOffset',0);st=bv.get('byteStride') or s*n
    r=np.ndarray((a['count'],n),t,B,off,(st,s)).copy()
    if a.get('normalized'): r=r.astype(float)/np.iinfo(t).max
    return r
from PIL import Image
def body(p):
    j,B=load(p);pr=next(q for q in j['meshes'][0]['primitives'] if j['materials'][q['material']]['name']=='Body');a=pr['attributes']
    names=[j['nodes'][k]['name'] for k in j['skins'][0]['joints']]
    return j,B,names,acc(j,B,a['POSITION']).astype(float),acc(j,B,a['JOINTS_0']),acc(j,B,a['WEIGHTS_0']).astype(float),acc(j,B,pr['indices']).reshape(-1,3),acc(j,B,a['TEXCOORD_0']),np.linalg.inv(acc(j,B,j['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1))
def prof(V,T,sel,ys,ax=1):
    t=V[T[sel]];o=[]
    for y in ys:
        d=t[:,:,1]-y;c=[]
        for a,b in((0,1),(1,2),(2,0)):
            m=(d[:,a]<0)!=(d[:,b]<0);u=(d[m,a]/(d[m,a]-d[m,b]))[:,None];c.append(t[m][:,a]+(t[m][:,b]-t[m][:,a])*u)
        c=np.concatenate(c);o.append([np.nan]*4 if not len(c) else [c[:,2].max(),c[c[:,2].argmax(),0],c[:,2].min(),np.ptp(c[:,2])])
    return np.array(o)
def tex(j,B):
    m=next(m for m in j['materials'] if m['name']=='Body');ti=(m.get('emissiveTexture') or m['pbrMetallicRoughness'].get('baseColorTexture'))['index'];ti=m['pbrMetallicRoughness'].get('baseColorTexture',{}).get('index',ti)
    im=j['images'][j['textures'][ti]['source']];bv=j['bufferViews'][im['bufferView']];o=bv.get('byteOffset',0)
    return np.asarray(Image.open(io.BytesIO(bytes(B[o:o+bv['byteLength']]))).convert('RGB'))
def side(V,T,s,z0,z1,y0,y1,mm):
    # orthographic from the arm's side. returns tri id, barycentric, for each pixel; col = z forward, row = y down
    w=int((z1-z0)/mm);h=int((y1-y0)/mm);best=np.full((h,w),-1e9);tid=np.full((h,w),-1);bc=np.zeros((h,w,3))
    t=V[T];c=(t[:,:,2]-z0)/mm;r=(y1-t[:,:,1])/mm;d=t[:,:,0]*s
    ok=(c.max(1)>0)&(c.min(1)<w)&(r.max(1)>0)&(r.min(1)<h)&(d.max(1)>0)
    for k in np.where(ok)[0]:
        a0,a1=max(int(c[k].min()),0),min(int(c[k].max())+2,w);b0,b1=max(int(r[k].min()),0),min(int(r[k].max())+2,h)
        if a0>=a1 or b0>=b1: continue
        X,Y=np.meshgrid(np.arange(a0,a1)+.5,np.arange(b0,b1)+.5);x,y=c[k],r[k]
        D=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if abs(D)<1e-9: continue
        u=((y[1]-y[2])*(X-x[2])+(x[2]-x[1])*(Y-y[2]))/D;v=((y[2]-y[0])*(X-x[2])+(x[0]-x[2])*(Y-y[2]))/D;q=1-u-v
        dd=u*d[k,0]+v*d[k,1]+q*d[k,2];m=(u>=-1e-6)&(v>=-1e-6)&(q>=-1e-6)&(dd>best[b0:b1,a0:a1])
        best[b0:b1,a0:a1][m]=dd[m];tid[b0:b1,a0:a1][m]=k;bc[b0:b1,a0:a1][m]=np.stack([u,v,q],-1)[m]
    return best,tid,bc
def attr(A,T,tid,bc): return np.where((tid>=0)[...,None],(A[T[tid.clip(0)]]*bc[...,None]).sum(2),np.nan)

def go(src,posed,joints,sd):
    j,Bn,N,P,J,W,T,UV,M=body(src);P=P*1000;Tx=tex(j,Bn)
    V=np.fromfile(posed,'<f4').reshape(-1,3)*1000;jj=json.load(open(joints))['J'];a=np.array(jj[sd+'Arm'])*1000;s=-1 if sd=='Right' else 1
    F=np.zeros((len(P),len(N)));np.add.at(F,(np.arange(len(P))[:,None],J),W)
    arm=F[:,[i for i,n in enumerate(N) if n.startswith((sd+'Arm',sd+'Fore',sd+'Hand'))]].sum(1);sel=(arm[T].mean(1)>.45)&((P[T][:,:,0]*s)>.1).all(1)
    off=np.arange(-150,-206,-5);p=prof(V,T,sel,a[1]+off);k=np.polyfit(off,p[:,0]-a[2],1);kb=np.polyfit(off,p[:,2]-a[2],1);aw=np.nanmean(p[:,3])
    mm=.5;d,t,bc=side(V,T,s,a[2]-130,a[2]+150,a[1]-120,a[1]+50,mm);ok=t>=0;uv=attr(UV,T,t,bc);H,Wd=Tx.shape[:2]
    col=np.full(t.shape+(3,),228,np.uint8);col[ok]=Tx[(uv[ok][:,1]%1*H).astype(int).clip(0,H-1),(uv[ok][:,0]%1*Wd).astype(int).clip(0,Wd-1)]
    cloth=ok&(col[...,2].astype(int)-col[...,0]>-8);A=[];Bb=[];back=[]
    for o in range(5,-61,-5):
        r=int((50-o)/mm);i=int(130/mm);kk=i
        while kk+1<t.shape[1] and ok[r,kk+1] and abs(d[r,kk+1]-d[r,kk])<5: kk+=1
        c=np.where(cloth[r,i:]|~ok[r,i:])[0][0]+i;L=np.polyval(k,o)
        kk=min(kk,c);A.append(kk*mm-130-L);Bb.append(c*mm-130-L)
        b=np.where(ok[r,:i])[0][0];back.append(b*mm-130)
    A=np.array(A);Bb=np.array(Bb);ib=Bb.argmax();lev=np.arange(5,-61,-5)
    m=(lev<=-20)&(lev>=-40)  # just below the tip, where photographs show the arm's edge beside the armpit's skin
    front=max(Bb+np.polyval(k,lev));C=front-min(back)
    print(sd,'arm',round(aw,1),'| A mm',round(A[m].mean(),1),round(A[m].mean()/aw,2),'| B mm',round(Bb[ib],1),round(Bb[ib]/aw,2),'at',lev[ib],'| C',round(C),round(C/aw,2))
    return A[m].mean()/aw,Bb[ib]/aw,C/aw
if __name__=='__main__': go(*sys.argv[1:5])
