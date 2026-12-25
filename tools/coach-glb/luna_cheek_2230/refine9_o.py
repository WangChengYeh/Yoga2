"""Local cheek fullness and temple/fringe refinement on the shipped #2273 Luna."""
from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, binary_dilation, distance_transform_edt, map_coordinates, median_filter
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
    # A broad outward lobe with a secondary support field through the
    # jaw-to-neck transition; compensate depth to preserve the oblique edge.
    w=np.exp(-((y-1430)/42)**2)*ramp(1372,1397,y)*ramp(1490,1470,y)
    w*=ramp(18,49,u)*ramp(-26,20,z)*ramp(83,56,z)
    n=np.exp(-((y-1411)/24)**2)*ramp(1368,1385,y)*ramp(1448,1427,y)*ramp(10,32,u)
    n*=ramp(-73,-27,z)*ramp(58,22,z)
    # Upper cheek fullness: the signed front overlay shows the
    # area from 1465 to 1495 mm still needs outward volume. Keep
    # the lower jaw and neck from becoming unnecessarily wide.
    upper=np.exp(-((y-1477)/21)**2)*ramp(1446,1460,y)*ramp(1504,1490,y)
    upper*=ramp(26,53,u)*ramp(-24,20,z)*ramp(83,56,z)
    support=np.exp(-((y-1478)/16)**2)*ramp(1457,1467,y)*ramp(1498,1488,y)
    support*=ramp(65,73,u)*ramp(-49,-29,z)*ramp(2,-16,z)
    dx=3.0*w+3.5*upper+2.0*n*(1-w)+(np.where(x<2.946,1.4,.8))*support
    volume=np.exp(-((y-1468)/17)**2)*ramp(24,38,u)*ramp(57,45,u)
    volume*=ramp(34,50,z)*ramp(83,69,z)
    dz=-.70*(3.0*w+3.5*upper)+1.2*volume
    return np.column_stack((np.sign(x-2.946)*dx,np.zeros_like(w),dz))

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
    shrink=np.clip(excess,0,11)*.22*band
    # Relieve the helmet-like width only in the temple's swept bulge.
    # Blend out entirely before the crown, ear, and rear bun.
    extra=1.4*np.exp(-((y-1545)/22)**2)*ramp(61,78,u)*ramp(-31,-5,z)*ramp(68,42,z)
    extra*=ramp(1508,1525,y)*ramp(1583,1565,y)
    shrink+=extra
    # When the hairline moves backwards, the newly exposed temple must
    # follow the skull, rather than retaining the raised hair-cap bulge.
    edge=PchipInterpolator([1499,1505,1510,1520,1530,1540,1550,1560,1575],
                           [1,6,14,23,31,39,49,55,61])
    d=z-edge(y.clip(1499,1575))
    relief=3.4*np.exp(-((d-7)/16)**2)*ramp(1504,1518,y)*ramp(1574,1552,y)*ramp(59,73,u)
    shrink+=relief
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
    move*=np.minimum(1,1.5/np.maximum(np.linalg.norm(move,axis=1),1e-9))[:,None]
    q+=move[inv];hit=w[inv]>0
    p[hit]=q[hit]/1000
    # Soften the abrupt shading transition over the same band.
    ns=n[first].astype(float)
    sn=ns.copy()
    for _ in range(13):sn=unit(sn+.48*w[:,None]*(average(sn)-sn))
    n[hit]=sn[inv[hit]]
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n)
    print('temple',hit.sum(),np.linalg.norm(move,axis=1).max())

def cheek_normals(g,part):
    a=part['attributes'];p=read(g,a['POSITION']);n=read(g,a['NORMAL'])
    q=(p+read(g,part['targets'][1]['POSITION'])).astype(float)*1000
    _,first,inv=np.unique(np.round(q,3),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    xyz=q[first];x,y,z=xyz.T;u=abs(x-2.946)
    w=ramp(1406,1426,y)*ramp(1500,1473,y)*ramp(23,40,u)*ramp(77,52,u)
    w*=ramp(-20,10,z)*ramp(85,61,z)
    faces=inv[read(g,part['indices']).reshape(-1,3)]
    edges=np.unique(np.sort(np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[0,2]]]),axis=1),axis=0)
    src,dst=np.r_[edges[:,0],edges[:,1]],np.r_[edges[:,1],edges[:,0]]
    count=np.bincount(src,minlength=len(first)).clip(1)
    smooth=n[first].astype(float)
    for _ in range(12):
        near=np.zeros_like(smooth);np.add.at(near,src,smooth[dst])
        smooth=unit(smooth+.28*w[:,None]*(near/count[:,None]-smooth))
    hit=w[inv]>0;n[hit]=smooth[inv[hit]]
    write_dense(g,a['NORMAL'],n)

def temple_atlas(g, part, blocks):
    # Unwrap a small side-of-head patch into world y,z. Reparameterize
    # the existing texture (not synthetic painted hair) along a smooth,
    # monotone hairline; stretch and feather the former abrupt S edge.
    p=read(g,part['attributes']['POSITION']).astype(float)*1000
    x,y,z=p.T
    active=((abs(x-2)>48)&(y>1480)&(y<1605)&(z>-75)&(z<80))|((y>1520)&(y<1617)&(z>34))|((y>1560)&(y<1637)&(z>-93)&(abs(x-2)>28))
    sample=_surface(g,p,active)
    x,y,z=sample[:,2:].T
    atlas=np.array(g.image(1))
    col,row=sample[:,:2].astype(int).T
    old=atlas[row,col].astype(float)
    W,H,scale=620,500,4.
    changed=np.zeros(len(x),bool)
    out=old.copy()
    for sign in (-1,1):
        good=(sign*(x-2)>48)&(y>1480)&(y<1605)&(z>-75)&(z<80)
        idx=np.flatnonzero(good)
        c=np.clip(((z[idx]+75)*scale).astype(int),0,W-1)
        r=np.clip(((1605-y[idx])*scale).astype(int),0,H-1)
        k=r*W+c
        order=np.argsort(sign*x[idx],kind='stable')
        grid=np.zeros((W*H,3));valid=np.zeros(W*H,bool)
        grid[k[order]]=old[idx[order]]
        valid[k]=True
        grid=grid.reshape(H,W,3);valid=valid.reshape(H,W)
        inds=distance_transform_edt(~valid,return_distances=False,return_indices=True)
        grid=grid[inds[0],inds[1]]
        # Remove the narrow pink remnant of the original ear's UV seam,
        # using neighboring original dark hair, not a broad colour fill.
        yy,zz=np.mgrid[:H,:W];yy=1605-yy/scale;zz=zz/scale-75
        med=median_filter(grid,size=(5,7,1))
        pink=(yy>1509)&(yy<1529)&(zz>-62)&(zz<-14)&(grid[:,:,0]-med[:,:,0]>19)
        pink&=(grid[:,:,0]-grid[:,:,1]>24)&(med[:,:,0]<108)
        grid[pink]=med[pink]
        old_edge=PchipInterpolator([1499,1505,1510,1515,1520,1525,1530,1535,1540,1545,1550,1555,1560,1575],
           [1,11,24,30,34,36.5,38,39.5,39,38,37,38,43,55])
        goal_edge=PchipInterpolator([1499,1505,1510,1520,1530,1540,1550,1560,1575],
           [1,6,14,23,31,39,49,55,61])
        yq=y[idx].clip(1499,1575);zq=z[idx]
        a=old_edge(yq);b=goal_edge(yq);d=zq-b
        # Keep roots and the forehead continuous: warp vanishes well
        # outside the affected band, with a positive z derivative.
        flow=(a-b)*np.exp(-(d/31)**2)-.28*d*np.exp(-(d/13)**2)
        zy=zq+flow
        coords=np.array([(1605-y[idx])*scale-.5,(zy+75)*scale-.5])
        # Smooth along the hair direction only, leaving the cross-strand
        # texture. Break the hard line by mixing along z near the old edge.
        soft=gaussian_filter1d(grid,9,axis=1)
        warped=np.column_stack([map_coordinates(grid[:,:,j],coords,order=1,mode='nearest')for j in range(3)])
        blurred=np.column_stack([map_coordinates(soft[:,:,j],coords,order=1,mode='nearest')for j in range(3)])
        feather=.50*np.exp(-(d/8.5)**2)
        warped+=(blurred-warped)*feather[:,None]
        # Subdue the pale cast of the swept roots, retaining the original
        # strand contrast and the skin beyond the softened boundary.
        root=ramp(1,-15,d)*ramp(1505,1520,yq)*ramp(1575,1550,yq)
        warped-=root[:,None]*np.maximum(0,warped-np.array([33,21,15]))*.34
        # The roots are individual fine fibres, not a single dark seam.
        edge=ramp(11,1,d)*ramp(-13,-3,d)*ramp(1506,1520,yq)*ramp(1570,1550,yq)
        flowphase=yq-.27*d+.019*d*d
        fibres=(np.maximum(0,np.sin(5.7*flowphase+.65*np.sin(1.2*flowphase)))**4)
        warped-= (edge*fibres)[:,None]*np.array([17,13,10])
        weight=ramp(1501,1512,y[idx])*ramp(1575,1560,y[idx])*ramp(49,67,abs(x[idx]-2))
        weight*=ramp(43,25,abs(d))
        # Preserve hair away from the temple and skin further forward.
        valid_weight=weight>.005
        out[idx[valid_weight]]=old[idx[valid_weight]]+(warped[valid_weight]-old[idx[valid_weight]])*weight[valid_weight,None]
        changed[idx[valid_weight]]=True
        # The tiny pre-existing ear line is separate from the hairline.
        near_pink=(y[idx]>1509)&(y[idx]<1529)&(z[idx]>-62)&(z[idx]<-14)
        if near_pink.any():
            ii=idx[near_pink];rr=np.clip(((1605-y[ii])*scale).astype(int),0,H-1);cc=np.clip(((z[ii]+75)*scale).astype(int),0,W-1)
            pp=pink[rr,cc]
            out[ii[pp]]=grid[rr[pp],cc[pp]]
            changed[ii[pp]]=True
    # Reproject ONLY the dark hair fibres in the project's approved AI
    # profile picture onto the temple. This keeps the original skin and
    # scalp shape, but replaces the grey, woodgrain-like swept patch with
    # the actual reference's fine hair flow. Fixed similarity transform
    # from the unchanged reference comparison at the 83-degree view.
    ref=Image.open(Path(__file__).resolve().parents[1]/'luna_chin_2230'/'ai-side.png').convert('RGB').transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    ref=np.asarray(ref,dtype=float)
    left_x=2.-abs(x-2.)
    a=np.deg2rad(83.)
    screen=np.column_stack((750+3*(left_x*np.cos(a)+z*np.sin(a)),3*(1850-y)))
    transform=np.array([[.9294566708218676,.02527023343505172],[-.02527023343505172,.9294566708218676]])
    source=(screen-np.array([93.44595386033768,599.40903644182]))@np.linalg.inv(transform).T
    eligible=(abs(x-2)>50)&(y>1498)&(y<1599)&(z>-68)&(z<63)
    ii=np.flatnonzero(eligible)
    rgb=np.column_stack([map_coordinates(ref[:,:,j],source[ii][:,::-1].T,order=1,mode='nearest')for j in range(3)])
    hair=ramp(167,86,rgb[:,0])*ramp(22,11,rgb[:,2]-rgb[:,0])
    band=ramp(1498,1513,y[ii])*ramp(1599,1570,y[ii])*ramp(-68,-44,z[ii])*ramp(63,47,z[ii])
    band*=ramp(50,68,abs(x[ii]-2))
    # Keep the reprojected photo in the dark interior, not on the
    # independently aligned hairline (which would form a second edge).
    d=z[ii]-goal_edge(y[ii].clip(1499,1575))
    mix=.55*hair*band*ramp(0,-22,d)*ramp(130,70,out[ii,0])
    # Register the reference's fine edge separately from the whole head,
    # and transfer only positive hair coverage (not reference skin).
    ref_edge=PchipInterpolator([1499,1505,1510,1515,1520,1525,1530,1535,1540,1545,1550,1555,1560,1565,1575],
                              [-2,0,2,4,7,13,21,32,38,43.5,47.5,50.5,60,62.5,65])
    correction=(ref_edge(y[ii].clip(1499,1575))-goal_edge(y[ii].clip(1499,1575)))*np.exp(-(d/26)**2)
    aligned=screen[ii].copy();aligned[:,0]+=3*np.sin(a)*correction
    coords=((aligned-np.array([93.44595386033768,599.40903644182]))@np.linalg.inv(transform).T)[:,::-1].T
    edge_rgb=np.column_stack([map_coordinates(ref[:,:,j],coords,order=1,mode='nearest') for j in range(3)])
    density=ramp(187,86,edge_rgb[:,0])
    edge_mix=.70*density*band*np.exp(-(d/17)**2)*ramp(0,35,out[ii,0]-edge_rgb[:,0])
    out[ii]+=(edge_rgb-out[ii])*edge_mix[:,None]
    changed[ii]|=edge_mix>.005
    # Blend the reference root color into the original photo material;
    # the ear and skin never receive projected reference pixels.
    out[ii]+=(rgb-out[ii])*mix[:,None]
    changed[ii]|=mix>.005
    # Frontal bangs: reuse the original fine dark hair texture, flowing
    # down from an asymmetrical part rather than exposing a sharp V.
    idx=np.flatnonzero((y>1520)&(y<1617)&(z>34)&(abs(x)<80))
    W,H,scale=640,388,4.
    cc=np.clip(((x[idx]+80)*scale).astype(int),0,W-1)
    rr=np.clip(((1617-y[idx])*scale).astype(int),0,H-1)
    k=rr*W+cc;order=np.argsort(z[idx],kind='stable')
    grid=np.zeros((W*H,3));valid=np.zeros(W*H,bool)
    grid[k[order]]=old[idx[order]];valid[k]=True
    grid=grid.reshape(H,W,3);valid=valid.reshape(H,W)
    inds=distance_transform_edt(~valid,return_distances=False,return_indices=True)
    grid=grid[inds[0],inds[1]]
    xx=x[idx];yy=y[idx]
    down=7.0*np.exp(-((xx+23)/20)**2)+5.0*np.exp(-((xx-25)/17)**2)
    down*=ramp(1533,1550,yy)*ramp(1608,1586,yy)
    coords=np.array([(1617-yy-down)*scale-.5,(xx+80)*scale-.5])
    warped=np.column_stack([map_coordinates(grid[:,:,j],coords,order=1,mode='nearest') for j in range(3)])
    strength=ramp(1531,1545,yy)*ramp(1608,1586,yy)*ramp(61,44,abs(xx))*ramp(36,57,z[idx])
    strength*=ramp(170,100,warped[:,0])
    out[idx]+=strength[:,None]*(warped-out[idx])
    changed[idx]|=strength>.005
    # The front photo's sparse, asymmetrical fringe is already approved.
    # Reproject dark fibres only into the frontal root band; leave the
    # original skin and eyebrow material untouched.
    pic=np.asarray(Image.open(Path(__file__).resolve().parents[1]/'luna_chin_2230'/'ai-front.png').convert('RGB'),float)
    ids=np.flatnonzero((y>1530)&(y<1596)&(z>43)&(abs(x-2)<68))
    angle=np.deg2rad(-3)
    screen=np.column_stack((750+3*(x[ids]*np.cos(angle)+z[ids]*np.sin(angle)),3*(1850-y[ids])))
    affine=np.array([[.8918195152246791,-.004115574992828771],[.004115574992828771,.8918195152246791]])
    coords=((screen-np.array([195.98568519389318,546.7310418937707]))@np.linalg.inv(affine).T)[:,::-1].T
    rgb=np.column_stack([map_coordinates(pic[:,:,j],coords,order=1,mode='nearest')for j in range(3)])
    density=ramp(184,85,rgb[:,0])
    band=ramp(1530,1542,y[ids])*ramp(1596,1583,y[ids])*ramp(43,61,z[ids])*ramp(68,52,abs(x[ids]-2))
    mix=.60*density*band*ramp(0,35,out[ids,0]-rgb[:,0])
    out[ids]+=(rgb-out[ids])*mix[:,None]
    changed[ids]|=mix>.005
    # Interior swept hair: transfer fine tonal contrast, not a new
    # silhouette or skin, from the side/front approved views. Preserve
    # the already accepted crown shape and bun.
    ii=np.flatnonzero((y>1558)&(y<1628)&(z>-85)&(abs(x-2)>30)&(out[:,0]<135))
    aa=np.deg2rad(83)
    screen=np.column_stack((750+3*((2-abs(x[ii]-2))*np.cos(aa)+z[ii]*np.sin(aa)),3*(1850-y[ii])))
    affine=np.array([[.9294566708218676,.02527023343505172],[-.02527023343505172,.9294566708218676]])
    coords=((screen-np.array([93.44595386033768,599.40903644182]))@np.linalg.inv(affine).T)[:,::-1].T
    rgb=np.column_stack([map_coordinates(ref[:,:,j],coords,order=1,mode='nearest')for j in range(3)])
    band=ramp(1558,1580,y[ii])*ramp(1628,1606,y[ii])*ramp(-85,-57,z[ii])*ramp(67,42,z[ii])*ramp(30,63,abs(x[ii]-2))
    band*=ramp(140,88,out[ii,0])*ramp(150,85,rgb[:,0])
    # A mild contrast transfer avoids a new blurry photographic patch.
    out[ii]+=.38*band[:,None]*(rgb-out[ii])
    changed[ii]|=band>.005
    # Retain the original root texture but reduce broad grey highlights
    # on the forehead-side of the existing dark hair. No skin is recoloured.
    roots=ramp(1520,1543,y)*ramp(1617,1585,y)*ramp(34,54,z)
    roots*=ramp(142,88,out[:,0])
    tint=roots>.005
    out[tint]-=roots[tint,None]*np.maximum(0,out[tint]-np.array([32,19,12]))*.22
    changed|=tint
    rr,cc=row[changed],col[changed]
    atlas[rr,cc]=np.clip(np.rint(out[changed]),0,255).astype('u1')
    occupied=np.zeros(atlas.shape[:2],bool);occupied[rr,cc]=True
    # Preserve neighbouring UV chart pixels; extend only into unoccupied
    # gutters. The coefficient writer keeps all untouched JPEG blocks.
    gutter=binary_dilation(occupied,iterations=2)&~occupied
    gy,gx=np.where(gutter)
    near=cKDTree(np.c_[rr,cc]).query(np.c_[gy,gx])[1]
    atlas[gy,gx]=atlas[rr[near],cc[near]]
    idx=g.j['images'][1]['bufferView']
    g.views[idx]=patch_jpeg(g.views[idx],atlas,blocks)
    print('temple atlas pixels',int(occupied.sum()))

def fringe(g,part,head):
    a=part['attributes']; p=read(g,a['POSITION']); n=read(g,a['NORMAL']);c=read(g,a['COLOR_0']);uv=read(g,a['TEXCOORD_0'])
    starts=np.flatnonzero(np.r_[True,np.diff(uv[:,1])<-.5])
    skin=read(g,head['attributes']['POSITION']).astype(float)*1000
    sides={}
    for sign in (-1,1):
        q=skin[(sign*(skin[:,0]-2)>34)&(skin[:,2]>-40)&(skin[:,1]>1400)&(skin[:,1]<1590)]
        sides[sign]=(q,cKDTree(q[:,1:]))
    for i,ids in enumerate(np.split(np.arange(len(p)),starts[1:])):
        j=i%12; side=-1 if i<12 else 1
        t=np.clip((uv[ids,1]*512-146.5)/360,0,1)
        # Retain a few fine, distinct locks instead of many parallel ones.
        fade={0:.82,1:.53,2:.55,3:1.,4:.90,5:.62,6:.68,7:.92,8:.40,9:.65,10:.56,11:.92}[j]
        c[ids,3]=np.rint(np.minimum(255,c[ids,3].astype(float)*1.5)*fade*ramp(1,.80,t))
        if i>=12:
            fade_adjust={0:.83,1:1.08,2:.9,3:.9,4:1.,5:.8,6:1.1,7:.86,8:.94,9:1.1,10:1.}[j]
            c[ids,3]=np.rint(np.clip(c[ids,3].astype(float)*fade_adjust,0,255))
        if j in (0,1,2,6,7,8,11):
            width=np.count_nonzero(abs(uv[ids,1]-uv[ids[0],1])<1e-6)
            if width>1 and len(ids)%width==0:
                grid=p[ids].reshape(-1,width,3).astype(float)
                f=np.linspace(0,1,len(grid))
                arc=np.sin(np.pi*f)*np.sin(3.1*f+j*.67+side*.3)
                grid[:,:,0]+=side*(.0025*arc)[:,None]
                grid[:,:,1]+=((.0030 if j%2 else -.0025)*ramp(.4,1,f))[:,None]
                if j in (7,11):
                    tail=ramp(.30,.91,f)
                    grid[:,:,0]-=side*.004*tail[:,None]
                    grid[:,:,2]+=.0017*tail[:,None]
                p[ids]=grid.reshape(-1,3)
                n[ids]=unit(np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3))
        if j in (5,10):
            # Reuse two existing ribbons for short flyaways that follow
            # the actual swept temple rather than vertical scratch lines.
            grid=p[ids].reshape(-1,5,3).astype(float)
            f=np.linspace(0,1,len(grid))
            if j==5:
                yy=1549-37*f-4*np.sin(np.pi*f)
                zz=31-45*f+5*np.sin(np.pi*f)
            else:
                yy=1570-51*f-5*np.sin(np.pi*f)
                zz=45-27*f+2*np.sin(np.pi*f)
            q,tree=sides[side]
            _,near=tree.query(np.c_[yy,zz],k=7)
            xx=gaussian_filter1d(np.percentile(side*(q[near,0]-2),75,axis=1),1.8)+.65
            width=(2.4-1.4*f)[:,None]*np.linspace(-1,1,5)
            tangent=unit(np.c_[np.gradient(yy),np.gradient(zz),np.zeros_like(f)])
            grid[:,:,0]=(2+side*xx[:,None])/1000
            grid[:,:,1]=(yy[:,None]-width*tangent[:,1,None])/1000
            grid[:,:,2]=(zz[:,None]+width*tangent[:,0,None])/1000
            p[ids]=grid.reshape(-1,3)
            n[ids]=unit(np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3))
        if j in (3,4,9):
            grid=p[ids].reshape(-1,5,3).astype(float)
            f=np.linspace(0,1,len(grid))
            bend=(np.sin(f*4.5+j*.47)-np.sin(j*.47))*np.sin(np.pi*f)*.0035
            grid[:,:,0]+=side*bend[:,None]
            # A loose S-shaped end rather than a vertically hanging wire.
            tail=ramp(.31,.92,f)
            curl=(np.sin(np.pi*(f-.28))*5.5-9.0*tail)*.001
            grid[:,:,0]+=side*curl[:,None]
            # Side view: a loose flowing curve, not straight vertical
            # stripes. Different locks have slightly different curl/length.
            wav=(.006 if j==3 else .0035)*np.sin(2*np.pi*f+j*.35)*ramp(.10,.35,f)
            grid[:,:,2]+=(.0028*np.sin(np.pi*f)+.0017*tail+wav)[:,None]
            if j==4:grid[:,:,1]+= (.008*tail)[:,None]
            if j==5:grid[:,:,1]+= (.010*tail)[:,None]
            if j==9:grid[:,:,1]+= (.004*tail)[:,None]
            # Keep the curved card just proud of the cheek so strands
            # do not enter the skin and end in straight chopped lines.
            q,tree=sides[side]
            center=grid.mean(1)*1000
            _, near=tree.query(center[:,1:],k=5)
            surface=np.median(side*(q[near,0]-2),axis=1)
            inner=(side*(grid[:,:,0]*1000-2)).min(1)
            lift=np.clip(surface+.85-inner,0,4.0)
            lift=gaussian_filter1d(lift,2)*ramp(.19,.42,f)
            grid[:,:,0]+=side*.001*lift[:,None]
            p[ids]=grid.reshape(-1,3)
            norm=np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3)
            n[ids]=unit(norm)
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n);write_dense(g,a['COLOR_0'],c)
    atlas=np.array(g.image(3));rng=np.random.default_rng(22301)
    for left,width,clusters,num,gauge in [(2,211,9,5,1.58),(217,166,4,4,1.85),(388,121,3,2,1.65)]:
        t=np.arange(361)[:,None]/360;x=np.arange(width)[None,:]+.5
        alpha=np.zeros((361,width)); tone=np.zeros_like(alpha)
        for k in range(clusters):
            location=.5+((k+.5)/clusters-.5)*.78+rng.uniform(-.025,.025)
            end=rng.uniform(.63,.97)
            drift=rng.uniform(-.21,.21)
            # A translucent centre holds the few fine strands together
            # at normal phone scale; the edges and tips are still individual.
            spine=location+drift*t*t+.020*np.sin(4.7*t+k*.9)
            density=(.72 if left==2 else .57)*(1-t)**1.25
            density*=ramp(0,.11,t)*ramp(end,end-.24,t)
            lock=density*np.exp(-((x-width*spine)/(width*.034*(1-.55*t)))**2)
            alpha+=(1-alpha)*lock
            for h in range(num):
                start=rng.uniform(0,.025);stop=min(.99,end+rng.uniform(-.14,.07))
                center=location+(h-(num-1)/2)*rng.uniform(.010,.019)+drift*t*t
                center+=rng.uniform(.010,.038)*np.sin(rng.uniform(3.8,5.5)*t+k*.9+h*.43)
                center+=rng.uniform(-.035,.035)*t
                spread=gauge*rng.uniform(.72,1.38)*(1-.55*t)*ramp(stop,stop-.20,t)
                strand=np.clip(.5+.5*spread-abs(x-width*center),0,1)*ramp(start,start+.08,t)*ramp(stop,stop-.07,t)
                strand*=ramp(1,7,x)*ramp(width-1,width-7,x)
                shade=rng.uniform(0,18)
                tone+=(shade-tone)*strand;alpha+=(1-alpha)*strand
        zone=atlas[146:507,left:left+width]
        zone[:,:,:3]=np.rint(np.array([28,16,10])+tone[:,:,None]*[1,.75,.6])
        zone[:,:,3]=np.rint(alpha*255)
    g.set_image(3,Image.fromarray(atlas))

def build(source,out,blocks):
    assert sha256(source.read_bytes()).hexdigest()==BASE
    g=Glb(source); parts=g.j['meshes'][0]['primitives']
    patch=parts.pop();assert g.j['materials'][patch['material']]['name']=='LipPatch'
    for i in (0,1,15):transport(g,parts[i],cheek)
    cheek_normals(g,parts[1]);transport(g,parts[1],temple_field,False);temple(g,parts[1]);temple_atlas(g,parts[1],blocks);fringe(g,parts[17],parts[1])
    # The local displacement vanishes on the folded lip patch, put it back last.
    parts.append(patch)
    save_compact(g,out)
    print(sha256(out.read_bytes()).hexdigest(),out.stat().st_size)

if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]).resolve())
