"""Bounded single-view face deformation driven by actual MediaPipe render residuals.

No depth is inferred: offsets lie in the fixed camera plane. The deformation
is smooth, localized, and screened against actual rerenders before retention.
"""
from pathlib import Path
import numpy as np
from scipy.spatial.distance import cdist
from scipy.spatial.transform import Rotation
from PIL import Image
from face_mesh_qa import detect, nine, facemesh, improves
from photo_coach import GLB, smooth, welded_normals
from photo_refine import primitive, positions

# Body face surfaces, lip/inner mouth and eyelashes; pose and rig untouched.
PARTS = ((5,0),(5,1),(5,4),(2,0))
MAX_STEP_MM=8.
MAX_TOTAL_MM=12.

def read_points(sheet):
    with Image.open(sheet) as im:
        if im.width % 3 or im.height <= 32:
            raise ValueError("Invalid aligned sheet")
        w=im.width//3
        return [detect(im.crop((i*w,32,(i+1)*w,im.height))) for i in range(3)]

def field(points, *, sigma=.20, color_weight=.35):
    """Gaussian basis regression, using both clay and color as evidence.
    Outer rim and interior points share the same smooth field. No arbitrary
    nearest-vertex identity; controls are actual visible render coordinates.
    """
    points=np.asarray(points,float)
    if points.shape!=(3,468,2) or not np.isfinite(points).all():
        raise ValueError("Expected three finite 468-point observations")
    source,color,clay=points
    eye=float(np.linalg.norm(nine(source)[1]-nine(source)[0]))
    if eye<10:raise ValueError("Face too small")
    ids=np.unique(np.concatenate([np.asarray(v) for v in facemesh.POINTS.values()]+[np.arange(0,468,4)]))
    center=(clay[ids]*(1-color_weight)+color[ids]*color_weight)/eye
    residual=(source[ids]/eye-center)
    weights=np.ones(len(ids))
    weights[np.isin(ids,facemesh.POINTS["FACE_OVAL"])]=3.
    # Eyes/brows are already comparatively stable: avoid moving them excessively.
    weights[np.isin(ids,facemesh.POINTS["LEFT_EYE"]+facemesh.POINTS["RIGHT_EYE"])]=1.8
    kernel=lambda a,b: np.exp(-cdist(a,b,"sqeuclidean")/(2*sigma*sigma))
    k=kernel(center,center)
    coeff=np.linalg.solve(k+np.diag(.12/weights),residual)
    def evaluate(xy):
        return kernel(np.asarray(xy)/eye,center)@coeff*eye
    return evaluate

def displace(points, cfg, evaluate, strength, mouth_gain=1.):
    p=np.asarray(points,float)
    rot=Rotation.from_quat(cfg["quaternion"]).inv()
    q=rot.apply(p-np.asarray(cfg["position"]))
    scale=float(cfg["scale"])
    screen=q[:,:2]*[scale,-scale]+[cfg["width"]/2,cfg["height"]/2]
    delta=evaluate(screen)*strength
    # In-plane correction, never claim inferred depth; taper to neck/back/scalp.
    world=rot.inv().apply(np.c_[delta[:,0]/scale,-delta[:,1]/scale,np.zeros(len(p))])
    x,y,z=p.T
    gate=smooth((y-1.55)/.045)*smooth((1.87-y)/.06)*smooth((z-.015)/.085)
    # The source expression and a fixed base smile need not share lip opening;
    # optionally damp mouth-local displacement to protect the neutral 3D smile.
    mouth=np.exp(-(x/.047)**4-((y-1.645)/.027)**4)*smooth((z-.095)/.035)
    world*= (gate*(1-(1-mouth_gain)*mouth))[:,None]
    norm=np.linalg.norm(world,axis=1)
    world*=np.minimum(1,MAX_STEP_MM/1000/np.maximum(norm,1e-12))[:,None]
    return (p+world).astype("<f4")

def safe_candidate(model, anchor, sheet, cfg, output, strength, *, sigma=.20,color_weight=.35,mouth_gain=1.):
    """Write only non-flipped bounded geometry, leaving skin/weights intact."""
    if not 0<strength<=1 or not .1<=sigma<=.4 or not 0<=color_weight<=1 or not 0<=mouth_gain<=1:
        raise ValueError("Invalid dense deformation settings")
    output=Path(output)
    if output.exists() or output.resolve() in (Path(model).resolve(),Path(anchor).resolve(),Path(sheet).resolve()):
        raise ValueError("Dense candidate output must be a new file")
    g=GLB(model,require_base=False);initial=GLB(anchor,require_base=False)
    evaluate=field(read_points(sheet),sigma=sigma,color_weight=color_weight)
    peak=total=0.
    for part in PARTS:
        pr=primitive(g,part);old=positions(g,part);new=displace(old,cfg,evaluate,strength,mouth_gain)
        peak=max(peak,float(np.max(np.linalg.norm(new-old,axis=1))*1000))
        total=max(total,float(np.max(np.linalg.norm(new-positions(initial,part),axis=1))*1000))
        tri=g.read_acc(pr["indices"]).reshape(-1,3)
        a,b=old[tri],new[tri]
        n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);m=np.cross(b[:,1]-b[:,0],b[:,2]-b[:,0])
        norms=np.linalg.norm(n,axis=1);valid=norms>1e-9
        ratios=np.linalg.norm(m[valid],axis=1)/norms[valid]
        if peak>MAX_STEP_MM+.001 or total>MAX_TOTAL_MM or np.any(np.sum(n[valid]*m[valid],axis=1)<=0) or np.any((ratios<.25)|(ratios>4)):
            return {"candidate_written":False,"reason":"geometry_limit","peak_mm":peak,"total_mm":total}
        normal=g.read_acc(pr["attributes"]["NORMAL"])
        normal+=welded_normals(new,old,tri)-welded_normals(old,old,tri)
        normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-9)
        g.write_acc(pr["attributes"]["POSITION"],new)
        g.write_acc(pr["attributes"]["NORMAL"],normal.astype("<f4"))
    g.save(output)
    return {"candidate_written":True,"peak_mm":peak,"total_mm":total}


TRIALS=((1.,.20,.35,.35),(1.,.20,.35,.55),(.85,.28,.5,.35))
LATER_TRIALS=((.3,.20,.1,.35),(.18,.20,.35,.35),(.3,.28,.65,.35))

def objective(report):
    """Equal weight to both render types and to whole-face / oval RMSE."""
    if report.get("status")!="MEASURED":return float("inf")
    return sum(report[n]["all"]["rmse"]+report[n]["groups"]["oval"]["rmse"]
               for n in ("color","clay"))/4

def admissible(previous, new):
    return improves(previous,new) and objective(new)<objective(previous)-.0005
