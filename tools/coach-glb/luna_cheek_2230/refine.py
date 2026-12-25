"""Local cheek fullness and temple/fringe refinement on the shipped #2273 Luna."""
from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, binary_dilation
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator
sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[1]/'luna_chin_2230'), str(Path(__file__).resolve().parents[1]/'luna_mei_2179')]
from glb_edit import Glb
from weld_seam import read, write_dense
from luna_willow.compact import save_compact
from jaw_normals import ramp, unit
from strands import _surface
from luna_mei_2179.model import patch_jpeg

BASE = 'ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7'

def cheek(p):
    x,y,z=p.T
    u=abs(x-2.946)
    # Put the fullness below the ear on the cheek, not the chin tip or lips.
    w=ramp(1398,1430,y)*ramp(1485,1440,y)*ramp(34,56,u)*ramp(-9,34,z)*ramp(68,53,z)
    return np.column_stack((np.sign(x-2.946)*1.8*w,np.zeros_like(w),-.65*w))

def transport(g, part, field, closed=True):
    a=part['attributes']
    p=read(g,a['POSITION'])
    q=p.astype(float)*1000
    if closed:q+=read(g,part['targets'][1]['POSITION'])*1000
    delta=field(q)
    hit=np.any(delta!=0,axis=1)
    if not hit.any(): return
    p[hit]=(p[hit]+delta[hit]/1000)
    n=read(g,a['NORMAL'])
    pts=q[hit]
    jac=np.eye(3)+np.stack([(field(pts+e*.025)-field(pts-e*.025))/.05 for e in np.eye(3)],axis=1)
    assert (np.linalg.det(jac)>0).all()
    n[hit]=unit(np.linalg.solve(jac,n[hit,:,None].astype(float))[:,:,0])
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n)
    print('geometry',len(pts),np.abs(delta).max(0))

def temple_field(p):
    x,y,z=p.T
    u=abs(x-2.)
    # Match the swept temple to the continuous oval of the scalp. Remove
    # the overhanging lip centred around the front edge of the side hair.
    cap=89.*np.sqrt(np.maximum(.12,1-((z+15.)/101.)**2))
    band=ramp(1498,1528,y)*ramp(1590,1563,y)*ramp(54,73,u)*ramp(-27,0,z)*ramp(64,47,z)
    # Soft threshold avoids building a new hard ridge at the fitted surface.
    excess=u-cap
    shrink=np.clip(excess,0,11)*.43*band
    return np.column_stack((-np.sign(x-2.)*shrink,np.zeros_like(y),np.zeros_like(z)))

def temple(g, part):
    # Relax local high-frequency surface ridges around both temples only.
    a=part['attributes']; p=read(g,a['POSITION']); n=read(g,a['NORMAL'])
    q=p.astype(float)*1000
    unique, first, inv=np.unique(np.round(q,3),axis=0,return_index=True,return_inverse=True)
    inv=inv.ravel(); xyz=q[first]
    faces=inv[read(g,part['indices']).reshape(-1,3)]
    x,y,z=xyz.T
    w=ramp(1498,1525,y)*ramp(1590,1560,y)*ramp(52,71,abs(x-2))*ramp(-42,-10,z)*ramp(64,40,z)
    edges=np.unique(np.sort(np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]),axis=1),axis=0)
    src,dst=np.concatenate([edges[:,0],edges[:,1]]),np.concatenate([edges[:,1],edges[:,0]])
    count=np.bincount(src,minlength=len(xyz)).clip(1)
    def average(v):
        out=np.zeros_like(v);np.add.at(out,src,v[dst]);return out/count[:,None]
    smooth=xyz.copy()
    for _ in range(8):smooth+=.42*w[:,None]*(average(smooth)-smooth)
    move=smooth-xyz
    # A small bounded displacement retains all silhouette and ear anchors.
    move*=np.minimum(1,1.0/np.maximum(np.linalg.norm(move,axis=1),1e-9))[:,None]
    q+=move[inv];hit=w[inv]>0
    p[hit]=q[hit]/1000
    # Soften the abrupt shading transition over the same band.
    ns=n[first].astype(float)
    sn=ns.copy()
    for _ in range(13):sn=unit(sn+.48*w[:,None]*(average(sn)-sn))
    n[hit]=sn[inv[hit]]
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n)
    print('temple',hit.sum(),np.linalg.norm(move,axis=1).max())

def temple_atlas(g, part, blocks):
    # Repaint only the side hair's rigid dark ridge in scalp-space, flowing
    # fibres from the forward hairline back over the ear.
    p=read(g,part['attributes']['POSITION']).astype(float)*1000
    x,y,z=p.T
    active=(abs(x-2)>58)&(y>1499)&(y<1595)&(z>-40)&(z<69)
    sample=_surface(g,p,active)
    x,y,z=sample[:,2:].T
    atlas=np.array(g.image(1))
    col,row=sample[:,:2].astype(int).T
    old=atlas[row,col].astype(float)
    edge=PchipInterpolator([1499,1506,1516,1528,1540,1552,1565,1580,1595],
                           [5.,12.,25.,37.,44.,47.,53.,62.,67.])(y.clip(1499,1595))
    distance=edge-z
    # The existing hair already contains detailed strands. Pull nearby
    # dark hair samples forward along the same scalp instead of painting a
    # flat fill. Keep the two sides separate so their original flow remains.
    phase=y+.21*z+.0024*(z-5)**2+1.4*np.sin(z*.072+y*.022)
    grain=np.sin(phase*3.25)+.53*np.sin(phase*6.19+.8)+.35*np.cos(phase*11.3)
    root=.65*np.sin(phase*4.73)+.48*np.sin(phase*11.65)
    density=ramp(-7.5,7.5,distance+root)
    skin=np.array([218.,174.,154.])+np.clip(old[:,0:1]-218,-14,14)*.30
    brown=np.array([62.,39.,30.])+grain[:,None]*[4.2,2.9,2.4]
    for sign in (-1,1):
        selected=(np.sign(x-2)==sign)&(y>1500)&(y<1592)&(distance>-13)&(distance<47)
        donors=(np.sign(x-2)==sign)&(old[:,0]<112)&(distance>10)&(y>1499)&(y<1595)
        offset=np.clip(18-distance*.65,2,25)
        query=np.c_[y[selected]+offset[selected]*.13,z[selected]-offset[selected]]
        tr=cKDTree(np.c_[y[donors],z[donors]])
        donor=old[donors][tr.query(query,k=1)[1]]
        brown[selected]=.80*donor+.20*brown[selected]
    # Keep the old texture away from the hairline, preserve natural finer
    # variation where the original is already a dark, continuous hair mass.
    depth=ramp(9,26,distance)
    brown+=.65*depth[:,None]*(old-brown)
    target=skin+(brown-skin)*density[:,None]
    blend=ramp(1502,1518,y)*ramp(1589,1573,y)*ramp(58,75,abs(x-2))
    blend*=ramp(-39,-21,z)*ramp(68,53,z)*ramp(-12,-4,distance)
    # Fade into the old combed crown, but absorb the painted S edge.
    blend*=.91*ramp(42,18,distance)
    keep=blend>.005
    row,col=row[keep],col[keep]
    values=old[keep]+blend[keep,None]*(target[keep]-old[keep])
    atlas[row,col]=np.rint(np.clip(values,0,255)).astype('u1')
    occupied=np.zeros(atlas.shape[:2],bool);occupied[row,col]=True
    # UV chart padding to prevent stale edge colours along the changed strips.
    gutter=binary_dilation(occupied,iterations=2)&~occupied
    yy,xx=np.where(gutter)
    near=cKDTree(np.c_[row,col]).query(np.c_[yy,xx])[1]
    atlas[yy,xx]=atlas[row[near],col[near]]
    idx=g.j['images'][1]['bufferView']
    g.views[idx]=patch_jpeg(g.views[idx],atlas,blocks)
    print('temple atlas pixels',int(occupied.sum()))

def fringe(g,part):
    a=part['attributes']; p=read(g,a['POSITION']); n=read(g,a['NORMAL']);c=read(g,a['COLOR_0']);uv=read(g,a['TEXCOORD_0'])
    starts=np.flatnonzero(np.r_[True,np.diff(uv[:,1])<-.5])
    for i,ids in enumerate(np.split(np.arange(len(p)),starts[1:])):
        j=i%12; side=-1 if i<12 else 1
        t=np.clip((uv[ids,1]*512-146.5)/360,0,1)
        # Retain a few fine, distinct locks instead of many parallel ones.
        fade={0:1.0,1:.65,2:.55,3:1.,4:.90,5:.35,6:.80,7:.90,8:.40,9:.65,10:.3,11:.85}[j]
        c[ids,3]=np.rint(np.minimum(255,c[ids,3].astype(float)*1.5)*fade)
        if j in (3,4,9):
            grid=p[ids].reshape(-1,5,3).astype(float)
            f=np.linspace(0,1,len(grid))
            bend=(np.sin(f*4.5+j*.47)-np.sin(j*.47))*np.sin(np.pi*f)*.0035
            grid[:,:,0]+=side*bend[:,None]
            p[ids]=grid.reshape(-1,3)
            norm=np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3)
            n[ids]=unit(norm)
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n);write_dense(g,a['COLOR_0'],c)
    atlas=np.array(g.image(3));rng=np.random.default_rng(22301)
    for left,width,clusters,num,gauge in [(2,211,9,5,1.40),(217,166,4,3,1.52),(388,121,3,2,1.5)]:
        t=np.arange(361)[:,None]/360;x=np.arange(width)[None,:]+.5
        alpha=np.zeros((361,width)); tone=np.zeros_like(alpha)
        for k in range(clusters):
            location=.5+((k+.5)/clusters-.5)*.78
            end=rng.uniform(.72,1.05)
            drift=rng.uniform(-.19,.19)
            for h in range(num):
                start=rng.uniform(0,.025);stop=end+rng.uniform(-.12,.09)
                center=location+(h-(num-1)/2)*.019+drift*t*t+.022*np.sin(3.9*t+k*.9)
                spread=gauge*rng.uniform(.8,1.35)*(1-.38*t)*ramp(stop,stop-.18,t)
                strand=np.clip(.5+.5*spread-abs(x-width*center),0,1)*ramp(start,start+.08,t)*ramp(stop,stop-.07,t)
                strand*=ramp(1,7,x)*ramp(width-1,width-7,x)
                shade=rng.uniform(0,13)
                tone+=(shade-tone)*strand;alpha+=(1-alpha)*strand
        zone=atlas[146:507,left:left+width]
        zone[:,:,:3]=np.rint(np.array([38,22,15])+tone[:,:,None]*[1,.75,.6])
        zone[:,:,3]=np.rint(alpha*255)
    g.set_image(3,Image.fromarray(atlas))

def build(source,out,blocks):
    assert sha256(source.read_bytes()).hexdigest()==BASE
    g=Glb(source); parts=g.j['meshes'][0]['primitives']
    patch=parts.pop();assert g.j['materials'][patch['material']]['name']=='LipPatch'
    for i in (0,1,15):transport(g,parts[i],cheek)
    transport(g,parts[1],temple_field,False);temple(g,parts[1]);temple_atlas(g,parts[1],blocks);fringe(g,parts[17])
    # The local displacement vanishes on the folded lip patch, put it back last.
    parts.append(patch)
    save_compact(g,out)
    print(sha256(out.read_bytes()).hexdigest(),out.stat().st_size)

if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]).resolve())
