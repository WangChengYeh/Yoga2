"""Local cheek fullness and temple/fringe refinement on the shipped #2273 Luna."""
from pathlib import Path
from hashlib import sha256
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, binary_dilation, distance_transform_edt, map_coordinates, median_filter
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
    shrink=excess*.94*faceband*ramp(-9,7,d)*ramp(64,51,z)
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
    hair=ramp(167,86,rgb[:,0])*ramp(22,11,rgb[:,2]-rgb[:,0])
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
    inner=.70*ref_alpha*band*ramp(0,-18,d)*ramp(137,82,out[ii,0])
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
    amount=.95*blend
    out[ii]+=(target-out[ii])*amount[:,None]
    changed[ii]|=amount>.005
    # Scalp-root shadow and a few short, swept wisps across the
    # exposed boundary. Feather onto skin and avoid a pale wedge
    # caused by the strong lateral illumination on the new curvature.
    h=y[ii]
    fade=ramp(1501,1512,h)*ramp(1575,1555,h)*ramp(49,65,abs(x[ii]-2))
    fade*=ramp(-13,-2,d)*ramp(24,9,d)
    rootshade=.37*fade*np.exp(-((d-4)/12)**2)
    phase=2.4*h+.16*d*d-.8*d+1.6*np.sin(.37*h)+.6*np.sin(1.1*h)
    fibres=np.maximum(0,np.sin(phase))**7
    opacity=rootshade+.29*fade*fibres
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
    fac=.55*fibre*fit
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
    strength=ramp(1531,1545,yy)*ramp(1608,1586,yy)*ramp(61,44,abs(xx))*ramp(36,57,z[idx])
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
    mix=.73*dark*window*density*ramp(75,136,out[ii,0])
    out[ii]+=(rgb-out[ii])*mix[:,None]
    changed[ii]|=mix>.005
    # The existing front hair has broad, low-frequency baked highlights.
    # Transfer only the dark strand structure; keep the mesh's fringe
    # shape and use the side projection for the temples.
    interior=.72*dark*window*ramp(137,83,out[ii,0])*ramp(72,50,abs(x[ii]-2))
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
    front_skin=skin[(skin[:,2]>32)&(skin[:,1]>1505)&(skin[:,1]<1620)]
    front_tree=cKDTree(front_skin[:,:2])
    for sign in (-1,1):
        q=skin[(sign*(skin[:,0]-2)>34)&(skin[:,2]>-40)&(skin[:,1]>1400)&(skin[:,1]<1590)]
        sides[sign]=(q,cKDTree(q[:,1:]))
    for i,ids in enumerate(np.split(np.arange(len(p)),starts[1:])):
        j=i%12; side=-1 if i<12 else 1
        t=np.clip((uv[ids,1]*512-146.5)/360,0,1)
        # Retain a few fine, distinct locks instead of many parallel ones.
        fade={0:.67,1:.48,2:.40,3:1.,4:.90,5:.82,6:.52,7:.93,8:.32,9:.65,10:.76,11:.89}[j]
        c[ids,3]=np.rint(np.minimum(255,c[ids,3].astype(float)*1.5)*fade*ramp(1,.88,t))
        if i>=12:
            fade_adjust={0:.83,1:1.08,2:.9,3:.9,4:1.,5:.8,6:1.1,7:.86,8:.94,9:1.1,10:1.}[j]
            c[ids,3]=np.rint(np.clip(c[ids,3].astype(float)*fade_adjust,0,255))
        if j in (0,1,2,6,8):
            width=np.count_nonzero(abs(uv[ids,1]-uv[ids[0],1])<1e-6)
            if width>1 and len(ids)%width==0:
                grid=p[ids].reshape(-1,width,3).astype(float)
                f=np.linspace(0,1,len(grid))
                arc=np.sin(np.pi*f)*np.sin(4.9*f+j*.93+side*.3)
                grid[:,:,0]+=side*(.0035*arc)[:,None]
                grid[:,:,1]+=((.0040 if j%2 else -.0030)*ramp(.4,1,f))[:,None]
                p[ids]=grid.reshape(-1,3)
                n[ids]=unit(np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3))
        if j in (7,11):
            # Re-comb the central fringe into a loose near-vertical
            # lock that curves out only toward its end, rather than a
            # uniform diagonal fan from the top of the scalp.
            grid=p[ids].reshape(-1,5,3).astype(float)
            f=np.linspace(0,1,len(grid))
            if j==7:
                yy=1599-(84 if side<0 else 79)*f
                xx=2+side*(6+9*f+13*f**2)+3*np.sin(np.pi*f)*side
                width=(6.6-4.3*f)*np.sin(np.pi*(.17+.81*f))
            else:
                yy=1591-73*f
                xx=2-5*f+10*f*f+2.4*np.sin(np.pi*f)
                width=(4.4-2.7*f)*np.sin(np.pi*(.15+.83*f))
            direction=unit(np.c_[np.gradient(xx),np.gradient(yy),np.zeros_like(f)])
            wide=width[:,None]*np.linspace(-1,1,5)
            xxg=xx[:,None]-direction[:,1,None]*wide
            yyg=yy[:,None]+direction[:,0,None]*wide
            _,near=front_tree.query(np.c_[xxg.ravel(),yyg.ravel()],k=7)
            zg=np.percentile(front_skin[near,2],82,axis=1).reshape(xxg.shape)
            zg=gaussian_filter1d(zg,1.4,axis=0)+(.85+1.2*np.sin(np.pi*f))[:,None]
            grid[:,:,0]=xxg/1000;grid[:,:,1]=yyg/1000;grid[:,:,2]=zg/1000
            p[ids]=grid.reshape(-1,3)
            n[ids]=unit(np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3))
        if j in (5,10):
            # Reuse two existing ribbons for short flyaways that follow
            # the actual swept temple rather than vertical scratch lines.
            grid=p[ids].reshape(-1,5,3).astype(float)
            f=np.linspace(0,1,len(grid))
            if j==5:
                yy=1549-39*f-2.0*np.sin(np.pi*f)
                zz=hair_edge(yy)+(-5+11*f+2.5*np.sin(np.pi*f))
            else:
                yy=1573-43*f-3.0*np.sin(np.pi*f)
                zz=hair_edge(yy)+(-6+12*f+3.0*np.sin(np.pi*f))
            q,tree=sides[side]
            _,near=tree.query(np.c_[yy,zz],k=7)
            xx=gaussian_filter1d(np.percentile(side*(q[near,0]-2),75,axis=1),1.8)+1.0
            width=(3.2-2.1*f)[:,None]*np.linspace(-1,1,5)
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
            # Reference side locks descend nearer the ear, bending
            # back towards the cheek as the final tip separates.
            sweep={3:-.009,4:-.007,9:-.005}[j]*np.sin(np.pi*f)**1.5
            grid[:,:,2]+=(.0028*np.sin(np.pi*f)+.0017*tail+wav+sweep)[:,None]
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
            lift=np.clip(surface+.85-inner,0,8.0)
            lift=gaussian_filter1d(lift,2)*ramp(.19,.42,f)
            grid[:,:,0]+=side*.001*lift[:,None]
            p[ids]=grid.reshape(-1,3)
            norm=np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1)).reshape(-1,3)
            n[ids]=unit(norm)
    write_dense(g,a['POSITION'],p);write_dense(g,a['NORMAL'],n);write_dense(g,a['COLOR_0'],c)
    atlas=np.array(g.image(3));rng=np.random.default_rng(22301)
    for left,width,clusters,num,gauge in [(2,211,9,5,1.49),(217,166,4,4,1.75),(388,121,3,2,1.50)]:
        t=np.arange(361)[:,None]/360;x=np.arange(width)[None,:]+.5
        alpha=np.zeros((361,width)); tone=np.zeros_like(alpha)
        for k in range(clusters):
            location=.5+((k+.5)/clusters-.5)*.78+rng.uniform(-.025,.025)
            end=rng.uniform(.63,.97)
            drift=rng.uniform(-.21,.21)
            # A translucent centre holds the few fine strands together
            # at normal phone scale; the edges and tips are still individual.
            spine=location+drift*t*t+.020*np.sin(4.7*t+k*.9)
            density=(.40 if left==2 else .49)*(1-.61*t)
            density*=ramp(0,.11,t)*ramp(end,end-.24,t)
            lock=density*np.exp(-((x-width*spine)/(width*.027*(1-.46*t)))**2)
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
