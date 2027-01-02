"""Add one sparse, bilateral blink to the #3125 head, independently of speech."""
from hashlib import sha256
import sys
from scipy.interpolate import LinearNDInterpolator
from model import Model, np, portrait, world, Path, normals
from finish import smooth

def lids(m):
    a=m.arr['front']
    uv=a['TEXCOORD_0'][:15961].astype(float)*1254
    x=np.abs(uv[:,0]-627)
    y=uv[:,1]
    p=portrait(a['POSITION'][:len(x)])
    ids=np.flatnonzero((x>22)&(x<125)&(y>310)&(y<418))
    u,v=x[ids],y[ids]
    curve=np.clip((u-73)/45,-1,1)
    # Trace the painted lid and lash in the 1254 px front atlas. Keep the
    # fringe above top, compress the iris to a subpixel strip and pull the
    # cheek up only as far as row 418, before the first speech vertex.
    upper=np.interp(u,[22,33,44,55,65,82,94,105,117,125],[346,343,339,330,327,326,331,338,355,370])
    lower=np.interp(u,[22,33,44,55,65,82,94,105,117,125],[379,394,405,412,414,413,407,404,397,390])
    edge=np.interp(u,[22,33,44,55,65,82,94,105,117,125],[360,357,353,347,344,347,354,369,383,387])
    seam=387-13*curve**2-2*curve
    lash=11-6*curve**2
    top=np.interp(u,[22,40,50,60,80,90,100,110,125],[329,335,324,318,318,321,329,340,358])
    new=np.where(v<upper,top+(v-top)*(seam-lash-top)/(upper-top),
        np.where(v<edge,seam-lash+(v-upper)*lash/(edge-upper),
        np.where(v<lower,seam+(v-edge)*.6/(lower-edge),seam+.6+(v-lower)*(418-seam-.6)/(418-lower))))
    w=smooth((u-31)/10)*smooth((122-u)/10)*(v>top)
    coord=uv[ids].copy()
    coord[:,1]+=w*(new-v)
    # Interpolate on the cheek surface so the closed lid follows its depth.
    to=LinearNDInterpolator(uv,p)(coord)
    delta=world(to)-world(p[ids])
    return ids,delta

def add(m,ids,delta):
    mesh=m.mesh
    mesh['extras']['targetNames'].append('eyeBlink')
    mesh['weights'].append(0)
    def view(data):
        m.g['bufferViews'].append({'buffer':0})
        m.buf.append(data.tobytes())
        return len(m.buf)-1
    a=m.arr['front']
    orig=a['POSITION'].copy()
    n=a['NORMAL'].copy()
    a['POSITION'][ids]+=delta
    normals(a,0,15961)
    dn=a['NORMAL'][ids]-n[ids]
    a['POSITION'],a['NORMAL']=orig,n
    index=view(ids.astype('<u2'))
    for name,pr in m.prims.items():
        if name!='front':
            # Non-face primitives have a zero-filled first morph accessor.
            empty=m.g['accessors'][pr['targets'][0]['POSITION']]
            assert 'bufferView' not in empty and 'sparse' not in empty
            pr['targets'].append(pr['targets'][0].copy())
            continue
        target={}
        for k,d in [('POSITION',delta),('NORMAL',dn)]:
            d=d.astype('<f4')
            assert np.isfinite(d).all()
            target[k]=len(m.g['accessors'])
            m.g['accessors'].append(dict(componentType=5126,count=len(orig),type='VEC3',
                min=np.minimum(d.min(0),0).tolist(),max=np.maximum(d.max(0),0).tolist(),
                sparse=dict(count=len(ids),indices=dict(bufferView=index,componentType=5123),
                            values=dict(bufferView=view(d)))))
        pr['targets'].append(target)

if __name__=='__main__':
    src,dst=sys.argv[1:]
    assert sha256(Path(src).read_bytes()).hexdigest()=='1f3e3f34ea5a7fd2c8cdccceba26d361692042b0fb3a279ba7e13b1c8e766ad7'
    m=Model(src)
    add(m,*lids(m))
    m.save(dst)
