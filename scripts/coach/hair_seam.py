"""Reduce color discontinuities across duplicated stock-hair UV vertices."""
import io
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt,gaussian_filter
from photo_coach import GLB

def read(glb):
    p=glb.j['meshes'][4]['primitives'][0]
    mat=glb.j['materials'][p['material']]
    if mat.get('name')!='Hair-short02':raise ValueError("Not the stock short02 hair")
    image=glb.j['images'][glb.j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
    view=glb.j['bufferViews'][image['bufferView']]
    rgba=np.asarray(Image.open(io.BytesIO(glb.binary[view['byteOffset']:view['byteOffset']+view['byteLength']])).convert('RGBA')).copy()
    xyz=glb.read_acc(p['attributes']['POSITION']);uv=glb.read_acc(p['attributes']['TEXCOORD_0'])
    _,inv,c=np.unique(np.round(xyz,6),axis=0,return_inverse=True,return_counts=True)
    pairs=[]
    for i in np.flatnonzero(c==2):
        ids=np.flatnonzero(inv==i)
        if np.linalg.norm(uv[ids[0]]-uv[ids[1]])>.04:pairs.append(uv[ids])
    if len(pairs)<8:raise ValueError("No supported UV seam")
    return image,rgba,np.asarray(pairs)

def sample(rgba,pairs):
    alpha=rgba[:,:,3].astype(float)/255
    # Low-frequency colors sampled at opaque hair immediately inside the UV islands.
    rgb=rgba[:,:,:3].astype(float)
    weight=gaussian_filter(alpha,3)
    filtered=np.stack([gaussian_filter(rgb[:,:,i]*alpha,3)/np.maximum(weight,.01) for i in range(3)],axis=2)
    if np.count_nonzero(alpha>.6)<100:raise ValueError("No opaque hair pixels")
    _,nearest=distance_transform_edt(alpha<.6,return_indices=True)
    h,w=alpha.shape;xy=pairs*[w,h]-.5;xy=np.rint(xy).astype(int)
    xy[:,:,0]=np.clip(xy[:,:,0],0,w-1);xy[:,:,1]=np.clip(xy[:,:,1],0,h-1)
    ys,xs=nearest[:,xy[:,:,1],xy[:,:,0]]
    return filtered[ys,xs],np.stack((xs,ys),axis=-1)

def candidate(model,output,strength=1.):
    if not 0<strength<=1:raise ValueError("Invalid strength")
    output=Path(output)
    if output.exists() or output.resolve()==Path(model).resolve():raise ValueError("Use a new output")
    g=GLB(model,require_base=False);image,rgba,pairs=read(g)
    old,xy=sample(rgba,pairs)
    delta=np.clip((old[:,1]-old[:,0])/2,-18,18)*strength
    h,w=rgba.shape[:2];correction=np.zeros((h,w,3),float);weights=np.zeros((h,w),float)
    for i in range(len(pairs)):
        for k,sign in ((0,1),(1,-1)):
            x,y=xy[i,k];radius=35;lo=max(0,x-radius);hi=min(w,x+radius+1);top=max(0,y-radius);bottom=min(h,y+radius+1)
            yy,xx=np.mgrid[top:bottom,lo:hi];weight=np.exp(-((xx-x)**2+(yy-y)**2)/(2*12**2))
            correction[top:bottom,lo:hi]+=weight[:,:,None]*delta[i]*sign;weights[top:bottom,lo:hi]+=weight
    out=rgba.copy();mask=rgba[:,:,3]>0
    out[mask,:3]=np.rint(np.clip(rgba[mask,:3]+correction[mask]/np.maximum(weights[mask,None],1),0,255)).astype(np.uint8)
    new,_=sample(out,pairs)
    rmse=lambda a:float(np.sqrt(np.mean((a[:,0]-a[:,1])**2)))
    before,after=rmse(old),rmse(new)
    if after>=before-.2:return {"candidate_written":False,"reason":"UV seam did not improve","before":before,"after":after}
    b=io.BytesIO();Image.fromarray(out).save(b,format='PNG')
    image['bufferView']=g.add_buffer(b.getvalue());g.save(output)
    return {"candidate_written":True,"before":before,"after":after,"pairs":len(pairs),"alpha_unchanged":bool(np.array_equal(rgba[:,:,3],out[:,:,3]))}
