"""Local cheek fullness and temple/fringe refinement on the shipped #2273 Luna."""
from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, distance_transform_edt, map_coordinates, median_filter
from scipy.spatial import cKDTree
from scipy.interpolate import PchipInterpolator, CubicSpline
sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[1]/'luna_chin_2230'), str(Path(__file__).resolve().parents[1]/'luna_mei_2179')]
from glb_edit import Glb
from weld_seam import read, write_dense
from luna_willow.compact import save_compact
from jaw_normals import ramp, unit
from strands import _surface
from luna_mei_2179.model import patch_jpeg

BASE = 'ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7'

curve=CubicSpline([1397,1404,1410,1416,1420,1425,1430,1435,1440,1445,1450,1455,1462,1475],[0,-.25,-1,-1.75,-1.8,-.52,.31,-.03,-.65,-1.2,-1.5,-1.55,-.82,0],bc_type="clamped")
def lower_arc(p):
    x,y,z=p.T
    u=np.abs(x-2.946)
    dx=curve(np.clip(y,1397,1475))*ramp(27,49,u)*ramp(-70,-40,z)*ramp(62,49,z)
    dx*=1-ramp(63,72,u)*ramp(4,-18,z)
    # Ease the transition out before it reaches the upper neck.
    dx*=ramp(1410,1420,y)
    return np.c_[np.sign(x-2.946)*dx,np.zeros_like(y),-dx*ramp(10,41,z)*.95]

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
    dx=4.1*w+3.5*upper+2.5*n*(1-w)+(np.where(x<2.946,1.4,.8))*support
    volume=np.exp(-((y-1468)/17)**2)*ramp(24,38,u)*ramp(57,45,u)
    volume*=ramp(34,50,z)*ramp(83,69,z)
    dz=-.70*(4.1*w+3.5*upper)+1.4*volume
    # Fill the visible face surface, not the outer jaw silhouette.
    # This counteracts the concave highlight from a flat lower cheek.
    soft=np.exp(-((y-1449)/20)**2-((u-42)/15)**2)
    soft*=ramp(1418,1435,y)*ramp(1487,1473,y)*ramp(24,35,u)*ramp(65,51,u)
    soft*=ramp(38,53,z)*ramp(84,70,z)
    dz+=1.1*soft
    delta=np.column_stack((np.sign(x-2.946)*dx,np.zeros_like(w),dz))
    return delta+lower_arc(p+delta)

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

def hair_edge(y):
    return PchipInterpolator([1499,1505,1510,1520,1530,1540,1550,1560,1575],
          [1,1,3,10,21,37,46,55,65])(np.clip(y,1499,1575))

def temple_field(p):
    x,y,z=p.T
    u=abs(x-2.)
    # The original hair is baked into the head surface, creating an
    # abrupt lateral shelf near z=30..45 mm. Where the shifted hairline
    # exposes skin, replace that shelf with an anatomical scalp envelope.
    edge=hair_edge(y)
    d=z-edge
    # Fit the forehead's existing exposed contour at z=45 (roughly
    # 68–72 mm lateral). Skin smoothly follows the oval around the temple.
    scalp=80.5-.30*z-.0035*(z-15.)**2
    excess=np.maximum(0,u-scalp)
    faceband=ramp(1499,1519,y)*ramp(1581,1557,y)
    # Leave the outer hair mass behind the new roots; smoothly expose
    # skin, with no inward discontinuity at the original material edge.
    shrink=excess*.81*faceband*ramp(-23,21,d)*ramp(64,51,z)
    # Modest taper continues into the still-haired transition region.
    shrink+=1.4*faceband*np.exp(-((d+7)/14)**2)*ramp(28,51,u)
    # The aligned front silhouette is 6–7 mm too wide from y=1550
    # to 1580, mostly on the left. Remove that excess from hair only;
    # do not change the ear, exposed forehead, rear scalp, or bun.
    mass=np.where(x<2,3.7,2.0)*np.exp(-((y-1565)/24)**2)
    mass*=ramp(1524,1542,y)*ramp(1600,1587,y)*ramp(62,81,u)
    mass*=ramp(-76,-45,z)*ramp(63,46,z)*ramp(7,-9,d)
    shrink+=mass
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
    active=((abs(x-2)>48)&(y>1480)&(y<1605)&(z>-75)&(z<80))|((y>1520)&(y<1617)&(z>34))|((y>1540)&(y<1633)&(z>-94))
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
        goal_edge=hair_edge
        yq=y[idx].clip(1499,1575);zq=z[idx]
        a=old_edge(yq);b=goal_edge(yq);d=zq-b
        # Keep roots and the forehead continuous: warp vanishes well
        # outside the affected band, with a positive z derivative.
        left=-57.;right=75.
        zy=np.where(d>=0,a+d*(right-a)/(right-b),a+d*(a-left)/(b-left))
        zy=np.clip(zy,-75,79.8)
        coords=np.array([(1605-y[idx])*scale-.5,(zy+75)*scale-.5])
        # Smooth along the hair direction only, leaving the cross-strand
        # texture. Break the hard line by mixing along z near the old edge.
        soft=gaussian_filter1d(grid,9,axis=1)
        warped=np.column_stack([map_coordinates(grid[:,:,j],coords,order=1,mode='nearest')for j in range(3)])
        blurred=np.column_stack([map_coordinates(soft[:,:,j],coords,order=1,mode='nearest')for j in range(3)])
        feather=.38*np.exp(-(d/7.5)**2)
        warped+=(blurred-warped)*feather[:,None]
        # Subdue the pale cast of the swept roots, retaining the original
        # strand contrast and the skin beyond the softened boundary.
        root=ramp(1,-15,d)*ramp(1505,1520,yq)*ramp(1575,1550,yq)
        warped-=root[:,None]*np.maximum(0,warped-np.array([33,21,15]))*.18
        # The roots are individual fine fibres, not a single dark seam.
        edge=ramp(11,1,d)*ramp(-13,-3,d)*ramp(1506,1520,yq)*ramp(1570,1550,yq)
        flowphase=yq-.27*d+.019*d*d
        fibres=(np.maximum(0,np.sin(5.7*flowphase+.65*np.sin(1.2*flowphase)))**4)
        warped-= (edge*fibres)[:,None]*np.array([10,8,6])
        weight=ramp(1501,1514,y[idx])*ramp(1572,1556,y[idx])*ramp(49,67,abs(x[idx]-2))
        weight*=ramp(61,42,abs(d))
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
    transform=np.array([[.9300204318819645,.025154572568494047],[-.025154572568494047,.9300204318819645]])
    source=(screen-np.array([92.96471711983187,598.9583398778434]))@np.linalg.inv(transform).T
    eligible=(abs(x-2)>49)&(y>1498)&(y<1599)&(z>-68)&(z<67)
    ii=np.flatnonzero(eligible)
    rgb=np.column_stack([map_coordinates(ref[:,:,j],source[ii][:,::-1].T,order=1,mode='nearest')for j in range(3)])
    band=ramp(1498,1513,y[ii])*ramp(1599,1570,y[ii])*ramp(-68,-44,z[ii])*ramp(63,47,z[ii])
    band*=ramp(50,68,abs(x[ii]-2))
    # The reference side establishes the real root distribution. Reuse
    # dark hair pixels only, and normalize its neighbouring skin to the
    # existing atlas skin tone. A second dark edge must not be left
    # behind by the old hairline.
    d=z[ii]-goal_edge(y[ii].clip(1499,1575))
    ref_alpha=ramp(175,93,rgb[:,0])
    blend=ramp(-22,-10,d)*ramp(44,29,d)*ramp(1500,1510,y[ii])*ramp(1578,1563,y[ii])
    blend*=ramp(-26,-13,z[ii])*ramp(65,56,z[ii])*ramp(49,62,abs(x[ii]-2))
    # Reuse the side photograph's fine swept hair only on the dark
    # scalp interior. The source's wide specular woodgrain was making
    # the hair look like a solid mould; the crown and back are unchanged.
    inner=.82*ref_alpha*band*ramp(0,-18,d)*ramp(137,82,out[ii,0])
    inner*=ramp(-68,-48,z[ii])*ramp(1599,1579,y[ii])
    out[ii]+=(rgb-out[ii])*inner[:,None]
    changed[ii]|=inner>.005
    target=rgb.copy()
    # Calibrate the reference's exposed temple skin against neighboring
    # model skin at the same height (not the ear, eye or eyebrow).
    for sign in (-1,1):
        ss=sign*(x[ii]-2)>0
        for height_bin in range(1500,1580,5):
            near=ss&(abs(y[ii]-height_bin)<7.5)&(d>12)&(d<40)
            good=near&(rgb[:,0]>185)&(out[ii,0]>165)
            if good.sum()<25:continue
            delta=np.median(out[ii[good]]-rgb[good],axis=0).clip(-20,20)
            local=ss&(abs(y[ii]-height_bin)<2.5)
            target[local]+=delta*(1-ref_alpha[local,None])
    # Hair colour is closer to the approved reference when dark
    # fibres remain intact; use the photo's directional detail.
    target-=ref_alpha[:,None]*np.array([4.,2.,1.])
    amount=.84*blend
    out[ii]+=(target-out[ii])*amount[:,None]
    changed[ii]|=amount>.005
    # Scalp-root shadow and a few short, swept wisps across the
    # exposed boundary. Feather onto skin and avoid a pale wedge
    # caused by the strong lateral illumination on the new curvature.
    h=y[ii]
    fade=ramp(1501,1512,h)*ramp(1575,1555,h)*ramp(49,65,abs(x[ii]-2))
    fade*=ramp(-13,-2,d)*ramp(31,12,d)
    rootshade=.62*fade*np.exp(-((d-6)/16)**2)
    phase=2.4*h+.16*d*d-.8*d+1.6*np.sin(.37*h)+.6*np.sin(1.1*h)
    fibres=np.maximum(0,np.sin(phase))**7
    opacity=rootshade+.32*fade*fibres
    out[ii]+=(np.array([45.,29.,21.])-out[ii])*opacity[:,None]
    changed[ii]|=opacity>.005
    # Cross-check the swept temple in the approved oblique reference.
    # Add its dark fine fibres to the washed-out root area without
    # transferring the reference's skin or changing the face.
    oblique=np.asarray(Image.open(Path(__file__).resolve().parents[1]/'luna_chin_2230'/'ai-45.png').convert('RGB').transpose(Image.Transpose.FLIP_LEFT_RIGHT),dtype=float)
    a45=np.deg2rad(42.)
    proj=np.column_stack((750+3*((2-abs(x-2))*np.cos(a45)+z*np.sin(a45)),3*(1850-y)))
    m45=np.array([[1.1474097866316912,.07759458831064268],[-.07759458831064268,1.1474097866316912]])
    src45=(proj-np.array([218.0451333692044,655.9768704105109]))@np.linalg.inv(m45).T
    iq=np.flatnonzero((abs(x-2)>50)&(y>1507)&(y<1585)&(z>-24)&(z<65))
    rgb45=np.column_stack([map_coordinates(oblique[:,:,j],src45[iq][:,::-1].T,order=1,mode='nearest')for j in range(3)])
    dist=z[iq]-hair_edge(y[iq])
    fibre=ramp(171,92,rgb45[:,0])*ramp(18,0,rgb45[:,2]-rgb45[:,0])
    fit=ramp(-21,-8,dist)*ramp(26,10,dist)*ramp(1507,1523,y[iq])*ramp(1585,1567,y[iq])
    fit*=ramp(50,65,abs(x[iq]-2))*ramp(-24,-9,z[iq])*ramp(65,52,z[iq])
    fac=.52*fibre*fit*ramp(65,54,z[iq])
    out[iq]+=(rgb45-out[iq])*fac[:,None]
    changed[iq]|=fac>.005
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
    strength=.5*ramp(1537,1552,yy)*ramp(1608,1586,yy)*ramp(61,44,abs(xx))*ramp(36,57,z[idx])
    strength*=ramp(170,100,warped[:,0])
    out[idx]+=strength[:,None]*(warped-out[idx])
    changed[idx]|=strength>.005
    # Retain the original root texture but reduce broad grey highlights
    # on the forehead-side of the existing dark hair. No skin is recoloured.
    roots=ramp(1520,1543,y)*ramp(1617,1585,y)*ramp(34,54,z)
    roots*=ramp(142,88,out[:,0])
    tint=roots>.005
    out[tint]-=roots[tint,None]*np.maximum(0,out[tint]-np.array([32,19,12]))*.22
    changed|=tint
    # Colour-match the hair interior against the measured reference
    # dark-hair distribution (the side was 18/14/11 RGB too bright).
    # Subtract a smooth offset to retain the original fibre contrast;
    # do not recolour skin, the ear, the brows, or the accepted nape.
    side=ramp(30,67,abs(x-2))
    band=ramp(1504,1529,y)*ramp(1633,1610,y)*ramp(-94,-67,z)
    band*=ramp(143,98,out[:,0])*ramp(20,45,out[:,0])
    offset=(np.array([7.,4.,1.])+side[:,None]*np.array([10.,10.,10.]))
    out-=band[:,None]*offset
    changed|=band>.005
    # Transfer the fine fringe roots from the approved front reference,
    # only where its dark strands cross the forehead. Mapping in world
    # coordinates preserves the existing skin tone and facial UVs.
    ref_front=np.asarray(Image.open(Path(__file__).resolve().parents[1]/'luna_chin_2230'/'ai-front.png').convert('RGB'),dtype=float)
    a=np.deg2rad(-3.)
    screen=np.column_stack((750+3*(x*np.cos(a)+z*np.sin(a)),3*(1850-y)))
    mat=np.array([[.8927787846447514,-.002632541348444275],[.002632541348444275,.8927787846447514]])
    src=(screen-np.array([193.71931763481825,545.942667371191]))@np.linalg.inv(mat).T
    ii=np.flatnonzero((y>1499)&(y<1607)&(z>32)&(abs(x-2)<86))
    rgb=np.column_stack([map_coordinates(ref_front[:,:,j],src[ii][:,::-1].T,order=1,mode='nearest')for j in range(3)])
    dark=ramp(175,90,rgb[:,0])*ramp(15,0,rgb[:,2]-rgb[:,0])
    window=ramp(1516,1535,y[ii])*ramp(1607,1587,y[ii])*ramp(37,53,z[ii])*ramp(83,65,abs(x[ii]-2))
    # Only the lateral fringe may extend down around the temples;
    # the central brow region remains untouched.
    lateral=ramp(1499,1514,y[ii])*ramp(1557,1537,y[ii])*ramp(54,68,abs(x[ii]-2))
    lateral*=ramp(32,44,z[ii])*ramp(86,78,abs(x[ii]-2))
    window=np.maximum(window,.78*lateral)
    # Allow only actual dark fibers on brighter regions: this avoids an
    # artificial double part on the existing dark scalp.
    # On skin retain individual dark hairs, not the photograph's broad
    # patches. A local high-pass isolates the fine filaments.
    base=gaussian_filter(ref_front[:,:,0],3.3)
    detail=np.clip((base-ref_front[:,:,0])/25,0,1)
    strand=map_coordinates(detail,src[ii][:,::-1].T,order=1,mode='nearest')
    density=np.maximum(.24+.76*strand,ramp(1543,1570,y[ii])*.76)
    mix=.49*dark*window*density*ramp(75,136,out[ii,0])*np.maximum(ramp(41,25,abs(x[ii]-2)),ramp(1543,1560,y[ii]))
    out[ii]+=(rgb-out[ii])*mix[:,None]
    changed[ii]|=mix>.005
    # The existing front hair has broad, low-frequency baked highlights.
    # Transfer only the dark strand structure; keep the mesh's fringe
    # shape and use the side projection for the temples.
    interior=.41*dark*window*ramp(137,83,out[ii,0])*ramp(72,50,abs(x[ii]-2))
    out[ii]+=(rgb-out[ii])*interior[:,None]
    changed[ii]|=interior>.005
    # Compensate the current application's view-light on dark hair.
    # Invert Luna's baked-look equation at the three reference angles,
    # blending restrained corrections only where source and reference
    # are dark scalp. Keep skin, bun and nape intact.
    eligible=(out[:,0]<142)&(y>1512)&(y<1617)&(z>-70)
    all_ih=np.flatnonzero(eligible)
    # Sample the deformed mesh normals in bounded batches. This avoids
    # rasterizing another complete multi-million-texel UV array, and
    # prevents the three view inversions from holding full-size arrays.
    vertex_n=read(g,part['attributes']['NORMAL']).astype(float)
    tree=cKDTree(p)
    def linear(a):
        a=np.clip(a/255,0,1)
        return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    def srgb(a):
        a=np.clip(a,0,1)
        return np.where(a<=.0031308,12.92*a,1.055*a**(1/2.4)-.055)*255
    def normalized(v):
        return np.asarray(v)/np.linalg.norm(v)
    K=normalized([-.68,.48,1]); F=normalized([.85,.1,.58]); R=normalized([1,.65,-.4])
    H=normalized(K+np.array([0,0,1]))
    for first in range(0,len(all_ih),80000):
        ih=all_ih[first:first+80000]
        distance,near=tree.query(sample[ih,2:],k=4)
        w=1/(distance+.30)**2
        w/=w.sum(1,keepdims=True)
        ns=np.einsum('ij,ijk->ik',w,vertex_n[near])
        ns/=np.maximum(1e-12,np.linalg.norm(ns,axis=1,keepdims=True))
        total=np.zeros((len(ih),3));ws=np.zeros(len(ih))
        for refimg,ang,mat2,offset in [
            (ref_front,-3,mat,np.array([193.71931763481825,545.942667371191])),
            (oblique,42,m45,np.array([218.0451333692044,655.9768704105109])),
            (ref,83,transform,np.array([92.96471711983187,598.9583398778434])),
        ]:
            a=np.deg2rad(ang);cs=np.cos(a);sn=np.sin(a)
            xx=x[ih].copy();nn=ns.copy()
            if ang>0:
                flip=xx>2;xx[flip]=4-xx[flip];nn[flip,0]*=-1
            nv=np.column_stack((cs*nn[:,0]+sn*nn[:,2],nn[:,1],-sn*nn[:,0]+cs*nn[:,2]))
            proj=np.column_stack((750+3*(cs*xx+sn*z[ih]),3*(1850-y[ih])))
            uvp=(proj-offset)@np.linalg.inv(mat2).T
            target=np.column_stack([map_coordinates(refimg[:,:,j],uvp[:,::-1].T,order=1,mode='nearest') for j in range(3)])
            d0=nv@K;f0=nv@F
            broad=(d0+np.sqrt(d0*d0+.21))*.477
            fill=(f0+np.sqrt(f0*f0+.42))*.455
            edge=np.maximum(nv@R,0)**3.5
            shine=np.maximum(nv@H,0)**15
            lit=.52+broad[:,None]*[.62,.61,.595]+fill[:,None]*[.123,.13,.142]+edge[:,None]*[.39,.36,.33]
            extra=shine[:,None]*[.028,.027,.026]+.018*edge[:,None]
            desired=srgb((np.clip((linear(target)-extra)/lit,0,1))**(1/.865))
            delta=np.clip(desired-out[ih],-31,4)
            weight=ramp(.22,.73,nv[:,2])*ramp(155,92,target[:,0])*ramp(15,1,target[:,2]-target[:,0])
            if ang>0:weight*=ramp(33,60,abs(x[ih]-2))
            else:weight*=ramp(28,50,z[ih])
            total+=delta*weight[:,None];ws+=weight
        effect=ramp(142,89,out[ih,0])*ramp(1512,1530,y[ih])*ramp(1617,1592,y[ih])*ramp(-70,-45,z[ih])
        effect*=np.minimum(ws,1)
        out[ih]+=.57*effect[:,None]*total/np.maximum(ws[:,None],1e-8)
        changed[ih]|=effect>.005
    rr,cc=row[changed],col[changed]
    atlas[rr,cc]=np.clip(np.rint(out[changed]),0,255).astype('u1')
    occupied=np.zeros(atlas.shape[:2],bool);occupied[rr,cc]=True
    # Preserve neighbouring UV chart pixels; extend only into unoccupied
    # gutters. The coefficient writer keeps all untouched JPEG blocks.
    from seam_paint import islands
    from scipy.ndimage import label
    head=[pr for pr in g.j['meshes'][0]['primitives'] if pr['material']==part['material']]
    m=islands(g,head,atlas.shape[1],atlas.shape[0])
    labels,_=label(m)
    core=distance_transform_edt(m)>2
    dist,(iy,ix)=distance_transform_edt(~core,return_indices=True)
    rim=m & ~core & (dist<=4) & (labels==labels[iy,ix]) & (occupied|occupied[iy,ix])
    atlas[rim]=atlas[iy[rim],ix[rim]]
    dist,(iy,ix)=distance_transform_edt(~m,return_indices=True)
    gutter=(~m) & (dist<=12) & (occupied|rim)[iy,ix]
    atlas[gutter]=atlas[iy[gutter],ix[gutter]]
    idx=g.j['images'][1]['bufferView']
    g.views[idx]=patch_jpeg(g.views[idx],atlas,blocks)
    print('temple atlas pixels',int(occupied.sum()))

def fringe(g,part):
    """Comb 23 existing double-sided strips. Control points in mm (height, lateral, depth)."""
    a=part['attributes']
    p,n,c,uv=[read(g,a[key]) for key in ('POSITION','NORMAL','COLOR_0','TEXCOORD_0')]
    starts=np.flatnonzero(np.diff(uv[:,1])<-.5)+1
    assert len(starts)==22
    # The outer and inner locks have independent roots, contours and tip lengths.
    # Width is the half-width before taper, opacity modulates the alpha atlas.
    guides=[
      None,
      None,
      None,
      (9.6,.96,[(1580,46,53),(1557,58,60),(1534,69,49),(1506,76,36),(1486,79,29),(1468,81,31),(1436,76,43),(1413,67,39)]),
      (9.2,.68,[(1571,50,51),(1553,62,55),(1524,74,39),(1500,79,29),(1473,82,24),(1449,82,28),(1425,73,26),(1396,65,40)]),
      (8,.91,[(1550,69,40),(1535,82,36),(1523,84,25),(1515,82,13),(1506,83,4)]),
      (8,.64,[(1600,4,51),(1581,14,77),(1563,26,84),(1540,43,79),(1527,54,69),(1510,65,57)]),
      (8,.79,[(1598,5,55),(1580,9,77),(1564,16,86),(1543,25,89),(1529,36,85),(1521,46,76)]),
      (10,.97,[(1598,10,55),(1581,23,74),(1562,38,80),(1545,51,74),(1525,64,62),(1495,73,47)]),
      (6,.67,[(1574,43,58),(1551,59,62),(1524,71,54),(1505,76,44),(1482,78,33),(1466,74,29)]),
      None,
      (7.4,.55,[(1593,3,62),(1571,4,82),(1549,3,88),(1529,5,89),(1510,14,84)])]
    for i,ids in enumerate(np.split(np.arange(len(p)),starts)):
        j=i%12; side=-1 if i<12 else 1
        if guides[j] is None:
            t=np.clip((uv[ids,1]*512-146.5)/360,0,1)
            c[ids,3]=np.rint(c[ids,3]*ramp(.75,.4,t)*.76)
            continue
        half,opacity,control=guides[j]
        yy,xx,zz=np.array(control,dtype=float).T
        width=np.sum(abs(uv[ids,1]-uv[ids[0],1])<1.e-5)
        t=np.linspace(0,1,len(ids)//width)
        grid=p[ids].reshape(len(t),width,3).astype(float)
        h=yy[0]+(yy[-1]-yy[0])*t
        x=PchipInterpolator(-yy,xx)(-h)
        z=PchipInterpolator(-yy,zz)(-h)
        if j in (3,4,9):
            z=gaussian_filter1d(z,1.65,mode="nearest")
        x+=side*1.45*np.sin(np.pi*t)*np.sin(4*t+j)
        if side>0:
            h+=([1,-2,5,8,-6,1,2,2,3,6,2,0][j])*t
            z+=1.7*np.sin(t*np.pi)
            x+=1.2*t+4.8*np.sin(t*np.pi) * (j==7)
        # Stagger the fan's part, soften the arc across each lock.
        x=2+side*x+4*(1-ramp(.05,.66,t))
        q=np.linspace(-1,1,width)
        radius=half*(.75+.25*np.sin(np.pi*t))*(1-.36*ramp(.78,1,t))
        tilt=np.arctan2(x-2,z+8)
        cross=radius[:,None]*q
        grid[:,:,0]=x[:,None]+cross*np.cos(tilt)[:,None]
        grid[:,:,1]=h[:,None]
        grid[:,:,2]=z[:,None]-cross*np.sin(tilt)[:,None]
        if j in (6,7,8,11):
            grid[:,:,1]+=side*cross*.60*np.sin(np.pi*t[:,None])
        grid/=1000
        norms=unit(np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3))
        if np.mean(np.sum(n[ids]*norms,axis=1))<0:
            grid=grid[:,::-1,:]
            norms=-norms.reshape(len(t),width,3)[:,::-1,:].reshape(-1,3)
        p[ids]=grid.reshape(-1,3)
        n[ids]=norms
        # The longer temple wisp thins just below the cheekbone.
        if j==4:
            opacity*=1-.46*ramp(.53,.83,t)
        c[ids,3]=np.repeat(np.rint(255*opacity*ramp(.0,.13,t)*ramp(1,.83,t)),width)
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n);write_dense(g,a['COLOR_0'],c)
    atlas=np.array(g.image(3));rng=np.random.default_rng(2230)
    # Draw the alpha from narrow, slightly divergent hairs. The soft
    # centre survives downsampling and the ends fade at different levels.
    for left,width,clusters,num in [(2,212,7,12),(217,167,4,6),(388,122,3,6)]:
        t=np.arange(361)[:,None]/360;u=(np.arange(width)[None,:]+.5)/width
        alpha=np.zeros((361,width)); tone=np.zeros_like(alpha)
        for k in range(clusters):
            loc=.5+((k+.5)/clusters-.5)*.84+rng.uniform(-.018,.018)
            end=rng.uniform(.75,1.1)
            drift=rng.uniform(-.22,.22)
            spine=loc+drift*t+.068*np.sin(7.7*t+k*2.1)
            spine=.50+(spine-.5)*(1-.18*t)
            fade=ramp(end,end-.33,t)*ramp(0,.085,t)
            mist=(.5 if left==2 else .11)*fade*np.exp(-((u-spine)/(.044-.025*t))**2)
            alpha+=(1-alpha)*mist
            for _ in range(num):
                stop=np.clip(end+rng.uniform(-.17,.12),.54,.99)
                center=spine+rng.normal(0,.046)+rng.uniform(-.17,.17)*t
                center+=rng.uniform(.026,.085)*np.sin(rng.uniform(4,7)*t+rng.uniform(0,6))
                sigma=rng.uniform(.42,.76)*(1-.45*t)
                strand=rng.uniform(.62,1.0)*np.exp(-.5*((u-center)*width/sigma)**2)
                strand*=ramp(0,.08,t)*ramp(stop,stop-.18,t)
                shade=rng.uniform(-5,20)
                tone+=(shade-tone)*strand;alpha+=(1-alpha)*strand
        zone=atlas[146:507,left:left+width]
        zone[:,:,:3]=np.rint(np.array([31,17,12])+tone[:,:,None]*[1,.73,.62])
        zone[:,:,3]=np.rint(alpha*ramp(0,.05,u)*ramp(1,.95,u)*255)
    g.set_image(3,Image.fromarray(atlas))


def cheek_transition(p):
    """Blend the closed-mouth cheek into the lip corner on the right."""
    x,y,z=p.T
    weight=np.maximum(0,1-((x-47)/8)**2-((y-1421.5)/5)**2-((z-64)/8)**2)**2
    return np.c_[.25*weight, np.zeros_like(y), np.zeros_like(z)]


def side_volume(p):
    """Comb a broad arc from behind the ear to the crown, clear of the hairline."""
    x,y,z=p.T
    # Centre the sweep on the outermost hair. A short, narrow falloff
    # leaves a ledge there in front and back views.
    spine=np.clip((y-1523)*.59,-14,11)
    width=CubicSpline([1498,1505,1510,1515,1520,1525,1530,1535,1540,1545,1550,1560,1570,1580],
                      [0,.05,.92,2.08,3.6,4.86,5.42,4.41,3.35,2.91,2.51,1.81,1.19,0],bc_type='clamped')
    dx=width(np.clip(y,1498,1580))*np.exp(-((z-spine)/24)**2)
    dx*=ramp(-46,-22,z)*ramp(41,23,z)*ramp(64,85,abs(x-2))
    # Blend into the helix, avoiding a small notch at the right cheek.
    ear=1.28*np.exp(-((y-1488)/7.)**2-((z+26)/16.)**2)
    ear*=ramp(1468,1478,y)*ramp(1503,1497,y)*ramp(59,78,x)*ramp(-4,-15,z)
    return np.c_[np.sign(x-2)*dx+ear,np.zeros_like(y),np.zeros_like(y)]


def chin_floor(p):
    """Lift only the soft underside of the chin, tapering off before the jaw seam."""
    x,y,z=p.T
    lift=1.30*ramp(1397,1389,y)*ramp(1373,1384,y)
    lift*=ramp(42,58,z)*ramp(76,67,z)*ramp(24,11,abs(x-3))
    return np.c_[np.zeros_like(x),lift,np.zeros_like(z)]


def crown(p):
    """Round the middle of the front crown without moving the bun."""
    x,y,z=p.T
    height=2.8*np.exp(-((x+1)/31.)**2-((z+21)/34.)**2)
    height*=ramp(1612,1640,y)*ramp(-82,-56,z)*ramp(37,19,z)
    return np.c_[np.zeros_like(y),height,np.zeros_like(y)]


def build(source,out,blocks):
    assert sha256(source.read_bytes()).hexdigest()==BASE
    g=Glb(source); parts=g.j['meshes'][0]['primitives']
    patch=parts.pop();assert g.j['materials'][patch['material']]['name']=='LipPatch'
    for i in (0,1,15):transport(g,parts[i],cheek)
    transport(g,parts[0],chin_floor,False)
    cheek_normals(g,parts[1])
    transport(g,parts[1],temple_field,False)
    temple(g,parts[1])
    fringe(g,parts[17])
    temple_atlas(g,parts[1],blocks)
    transport(g,parts[1],side_volume,False)
    transport(g,parts[1],cheek_transition)
    transport(g,parts[1],crown,False)
    # The local displacement vanishes on the folded lip patch, put it back last.
    from weld_seam import weld
    count,far=weld(g)
    assert count==229 and far==0
    parts.append(patch)
    save_compact(g,out)
    print(sha256(out.read_bytes()).hexdigest(),out.stat().st_size)

if __name__=='__main__':build(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]).resolve())
