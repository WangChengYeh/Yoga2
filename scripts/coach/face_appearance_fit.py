"""Photo-guided local appearance calibration in the already fixed camera.

Only relative lip/adjacent-skin chroma is measured: absolute tone is confounded
by lighting. Never bake photographed glasses, teeth or background into skin.
"""
from pathlib import Path
import io
import numpy as np
try:
    import cv2
except ImportError:
    cv2 = None
from PIL import Image
from scipy.ndimage import distance_transform_edt, map_coordinates
from scipy.spatial.transform import Rotation
from face_mesh_qa import detect, nine
from photo_coach import GLB, rasterize_uv, smooth
from photo_refine import primitive, positions

LOWER=(61,146,91,181,84,17,314,405,321,375,291,308,324,318,402,317,14,87,178,88,95,78)
OUTER=(61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146)
INNER=(78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95)

def polygon(shape, points):
    mask=np.zeros(shape,np.uint8)
    cv2.fillPoly(mask,[np.rint(points).astype(np.int32)],1)
    return mask.astype(bool)

def observations(image):
    if cv2 is None:raise RuntimeError("OpenCV is required for appearance calibration")
    q=detect(image);eye=float(np.linalg.norm(nine(q)[1]-nine(q)[0]))
    if eye<30:raise ValueError("Face too small for appearance calibration")
    a=np.asarray(image.convert("RGB"),np.float32)/255
    lab=cv2.cvtColor(a,cv2.COLOR_RGB2LAB)
    lower=polygon(lab.shape[:2],q[list(LOWER)])
    lower=distance_transform_edt(lower)>max(1,.008*eye)
    skin=np.zeros(lab.shape[:2],np.uint8)
    for c,d in ((61,172),(291,397)):
        center=np.rint(.6*q[c]+.4*q[d]).astype(int)
        cv2.circle(skin,tuple(center),round(.075*eye),1,-1)
    skin=skin.astype(bool)
    if lower.sum()<100 or skin.sum()<100:raise ValueError("Unreliable lip/skin sampling")
    lip_med=np.median(lab[lower],axis=0);skin_med=np.median(lab[skin],axis=0)
    # Source and rendered lips must have usable visible chroma and brightness.
    if not (15<lip_med[0]<85 and 15<skin_med[0]<90):
        raise ValueError("Appearance region too dark/bright")
    interior=polygon(lab.shape[:2],q[list(INNER)])
    inner_core=distance_transform_edt(interior)>max(1,.008*eye)
    if inner_core.sum()<100:raise ValueError("Teeth/mouth interior too small")
    inner_l=lab[inner_core,0]
    tooth_rel=float(np.percentile(inner_l,75)-skin_med[0])
    lip=polygon(lab.shape[:2],q[list(OUTER)]) & ~interior
    feather=smooth(distance_transform_edt(lip)/max(2,.02*eye))
    return {"relative":(lip_med-skin_med),"lip":lip_med,"skin":skin_med,
            "mask":feather,"inner_mask":smooth(distance_transform_edt(interior)/max(2,.015*eye)),
            "inner_l75_relative":tooth_rel,"eye":eye,"points":q}

def panels(sheet):
    with Image.open(sheet) as im:
        if im.width%3 or im.height<=32:raise ValueError("Unexpected aligned sheet")
        w=im.width//3
        return [im.crop((i*w,32,(i+1)*w,im.height)).convert("RGB") for i in (0,1)]

def measure(sheet):
    source,render=map(observations,panels(sheet))
    delta=source["relative"]-render["relative"]
    return {"source_relative_lab":source["relative"].tolist(),"render_relative_lab":render["relative"].tolist(),
            "error_ab":float(np.linalg.norm(delta[1:])),"error_l":float(abs(delta[0])),
            "source_inner_l75_relative":source["inner_l75_relative"],"render_inner_l75_relative":render["inner_l75_relative"],
            "error_inner_l75":abs(source["inner_l75_relative"]-render["inner_l75_relative"])}

def screen(points,cfg):
    r=Rotation.from_quat(cfg["quaternion"]).inv()
    q=r.apply(points-np.asarray(cfg["position"]))
    return q[:,:2]*[cfg["scale"],-cfg["scale"]]+[cfg["width"]/2,cfg["height"]/2]

def candidate(model,sheet,cfg,output,strength=.8,tooth_gain=0.):
    if not 0<strength<=1 or not 0<=tooth_gain<=1:raise ValueError("Invalid appearance strength")
    output=Path(output)
    if output.exists() or output.resolve()==Path(model).resolve():raise ValueError("Use new candidate filename")
    source,render=map(observations,panels(sheet))
    # LAB transfer only chroma plus a very limited luminance adjustment.
    delta=np.clip(source["relative"]-render["relative"],[-2,-12,-10],[2,12,10])*strength
    g=GLB(model,require_base=False)
    image=g.j["images"][5];v=g.j["bufferViews"][image["bufferView"]]
    orig=np.asarray(Image.open(io.BytesIO(g.binary[v["byteOffset"]:v["byteOffset"]+v["byteLength"]])).convert("RGB"))
    if orig.shape[0]!=orig.shape[1]:raise ValueError("Expected square body atlas")
    s=orig.shape[0];mask=np.zeros((s,s),np.float32);inner_mask=np.zeros_like(mask)
    for part in ((5,0),(5,1)):
        pr=primitive(g,part);pos=positions(g,part);uv=g.read_acc(pr["attributes"]["TEXCOORD_0"]);tri=g.read_acc(pr["indices"]).reshape(-1,3)
        for xx,yy,xyz in rasterize_uv(pos,uv,tri,s,min_y=1.59):
            q=screen(xyz,cfg);x,y,z=xyz.T
            al=map_coordinates(render["mask"],[q[:,1],q[:,0]],order=1,mode="constant",cval=0)
            gate=smooth((z-.108)/.022)*smooth((.043-np.abs(x))/.008)*smooth((y-1.61)/.012)*smooth((1.677-y)/.013)
            al*=gate
            if part==(5,1):
                inside=map_coordinates(render["inner_mask"],[q[:,1],q[:,0]],order=1,mode="constant",cval=0)*gate
                inner_mask[yy,xx]=np.maximum(inner_mask[yy,xx],inside)
            # Retain the existing teeth, mouth cavity, dark edge and highlights.
            mask[yy,xx]=np.maximum(mask[yy,xx],al)
    lab=cv2.cvtColor(orig.astype(np.float32)/255,cv2.COLOR_RGB2LAB)
    # Lip-red pixels are the target; protect tooth-white/gray and dark cavity.
    red=smooth((lab[:,:,1]-8)/10)
    light=smooth((lab[:,:,0]-18)/18)*smooth((85-lab[:,:,0])/12)
    mask*=red*light
    changed=mask>.002
    if changed.sum()<100:raise ValueError("No reliable lip atlas pixels")
    new=lab+mask[:,:,None]*delta
    # Brightest interior pixels approximate visible teeth only if the photo
    # supplies sufficient evidence; never brighten the dark cavity or red lip.
    tooth_shift=float(np.clip(source["inner_l75_relative"]-render["inner_l75_relative"],0,12))*tooth_gain
    if tooth_shift:
        tooth=inner_mask*smooth((lab[:,:,0]-27)/15)*smooth((19-lab[:,:,1])/11)
        new[:,:,0]+=tooth*tooth_shift
        changed|=tooth>.002
    rgb=np.rint(np.clip(cv2.cvtColor(new.astype(np.float32),cv2.COLOR_LAB2RGB),0,1)*255).astype(np.uint8)
    out=orig.copy();out[changed]=rgb[changed]
    b=io.BytesIO();Image.fromarray(out).save(b,format="JPEG",quality=96,subsampling=0)
    image["bufferView"]=g.add_buffer(b.getvalue())
    g.save(output)
    return {"changed_uv_pixels":int(changed.sum()),"delta_lab":delta.tolist(),"tooth_lift_l":tooth_shift}

def eye_ratios(image):
    q=detect(image)
    # Both lids in native MediaPipe numbering; height divided by eye width.
    return np.asarray([np.linalg.norm(q[a]-q[b])/np.linalg.norm(q[c]-q[d])
                       for a,b,c,d in ((159,145,33,133),(386,374,263,362))])

def eye_measure(sheet):
    a,b=map(eye_ratios,panels(sheet))
    return {"source":a.tolist(),"render":b.tolist(),"rmse":float(np.sqrt(np.mean((a-b)**2)))}

def eye_candidate(model,anchor,sheet,output,strength):
    """One common symmetric eyelid adjustment, not inferred gaze or eye color."""
    from photo_refine import deform, PARTS
    from photo_coach import welded_normals
    if not 0<strength<=1:raise ValueError("Invalid eye strength")
    a,b=map(eye_ratios,panels(sheet))
    ratio=a/np.maximum(b,.01)-1
    if not np.isfinite(ratio).all() or np.min(abs(ratio))<.04 or ratio[0]*ratio[1]<=0 or abs(ratio[0]-ratio[1])>.15:
        return {"candidate_written":False,"reason":"Inconsistent or small eye observation"}
    opening=float(np.clip(np.median(ratio)/.18,-1,1))*strength
    out=Path(output)
    if out.exists() or out.resolve() in (Path(model).resolve(),Path(anchor).resolve()):raise ValueError("Use new eye candidate")
    g=GLB(model,require_base=False);base=GLB(anchor,require_base=False)
    peak=total=0.
    for part in PARTS:
        pr=primitive(g,part);old=positions(g,part);new=deform(old,{"eye_opening":opening})
        peak=max(peak,float(np.max(np.linalg.norm(new-old,axis=1))*1000))
        total=max(total,float(np.max(np.linalg.norm(new-positions(base,part),axis=1))*1000))
        tri=g.read_acc(pr["indices"]).reshape(-1,3)
        a,b=old[tri],new[tri];n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);m=np.cross(b[:,1]-b[:,0],b[:,2]-b[:,0])
        norms=np.linalg.norm(n,axis=1);valid=norms>1e-9;ratios=np.linalg.norm(m[valid],axis=1)/norms[valid]
        if peak>8.001 or total>12.001 or np.any(np.sum(n[valid]*m[valid],axis=1)<=0) or np.any((ratios<.25)|(ratios>4)):
            return {"candidate_written":False,"reason":"Geometry limit"}
        normals=g.read_acc(pr["attributes"]["NORMAL"])
        normals+=welded_normals(new,old,tri)-welded_normals(old,old,tri)
        normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-9)
        g.write_acc(pr["attributes"]["POSITION"],new);g.write_acc(pr["attributes"]["NORMAL"],normals.astype("<f4"))
    g.save(out)
    return {"candidate_written":True,"eye_opening":opening,"peak_mm":peak,"total_mm":total}
