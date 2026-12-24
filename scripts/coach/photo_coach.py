"""Local-only reconstruction of a photo-informed human coach on the shipped male rig.

The two head reference views are caller-supplied estimates, not camera measurements.
See docs/PHOTO_COACH.md for alignment, privacy, and review gates.
"""
import argparse
import hashlib
import io
import json
import math
import os
import shlex
import shutil
import subprocess
import tempfile
import base64
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.interpolate import RBFInterpolator

BASE_SHA256 = "0085beabf4c2fc8b1671371ec4677e32c2b64e4223bfd38736b3606c58ac3d8e"
REFERENCE_SIZE = (1774, 887)

class GLB:
    """Read/write packed accessors in the exact, known-compatible base."""
    def __init__(self, path, *, require_base=True):
        base = Path(path).read_bytes()
        if require_base and hashlib.sha256(base).hexdigest() != BASE_SHA256:
            raise ValueError("Unsupported base: use the documented Yoga2 male MakeHuman GLB")
        if len(base) < 28 or struct.unpack_from("<III", base) != (0x46546C67, 2, len(base)):
            raise ValueError("Invalid GLB 2.0 header")
        size, kind = struct.unpack_from("<II", base, 12)
        if kind != 0x4E4F534A or 28 + size > len(base):
            raise ValueError("Invalid GLB JSON chunk")
        n, kind = struct.unpack_from("<II", base, 20 + size)
        if kind != 0x004E4942 or n != len(base) - (28 + size):
            raise ValueError("Invalid GLB binary chunk")
        self.j = json.loads(base[20:20 + size])
        self.binary = bytearray(base[28 + size:])

    def read_acc(self, i):
        a=self.j['accessors'][i];v=self.j['bufferViews'][a['bufferView']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        d={5126:'<f4',5121:'u1',5123:'<u2',5125:'<u4'}[a['componentType']]
        return np.frombuffer(self.binary,dtype=d,count=a['count']*k,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k).copy()
    def write_acc(self, i, data):
        a=self.j['accessors'][i];v=self.j['bufferViews'][a['bufferView']];off=v.get('byteOffset',0)+a.get('byteOffset',0)
        b=np.ascontiguousarray(data).tobytes();self.binary[off:off+len(b)]=b
        if 'min' in a:a['min']=data.min(0).astype(float).tolist()
        if 'max' in a:a['max']=data.max(0).astype(float).tolist()
    def add_buffer(self, data, target=None):
        off=(len(self.binary)+3)&~3;self.binary.extend(b'\0'*(off-len(self.binary)));self.binary.extend(data)
        e={'buffer':0,'byteOffset':off,'byteLength':len(data)}
        if target:e['target']=target
        self.j['bufferViews'].append(e);return len(self.j['bufferViews'])-1
    def add_acc(self, a, typ, component=5126, target=34962):
        a=np.ascontiguousarray(a);v=self.add_buffer(a.tobytes(),target)
        e={'bufferView':v,'componentType':component,'count':len(a),'type':typ}
        if typ=='VEC3' and component==5126:e.update(min=a.min(0).astype(float).tolist(),max=a.max(0).astype(float).tolist())
        self.j['accessors'].append(e);return len(self.j['accessors'])-1
    def compact_buffers(self):
        """Drop unreachable packed buffer views after replacing a texture.
        
        Only the single, embedded, extension-free GLB layout is supported.
        Preserve all live payloads byte-for-byte and every accessor index.
        """
        if len(self.j.get("buffers", [])) != 1 or self.j["buffers"][0].get("uri"):
            return
        refs = []
        def visit(x):
            if isinstance(x, dict):
                if x.get("extensions") or x.get("extensionsUsed") or x.get("extensionsRequired"):
                    raise ValueError("Cannot compact extension-specific references")
                for k, v in x.items():
                    if k == "bufferView":
                        refs.append((x, k, v))
                    elif k not in ("bufferViews", "extras"):
                        visit(v)
            elif isinstance(x, list):
                for v in x:
                    visit(v)
        try:
            visit(self.j)
        except ValueError:
            return
        old = self.j["bufferViews"]
        used = sorted({i for _, _, i in refs})
        if len(used) == len(old):
            return
        data = bytearray()
        views = []
        remap = {}
        for i in used:
            v = dict(old[i])
            start = v.get("byteOffset", 0)
            end = start + v["byteLength"]
            if v["buffer"] != 0 or not 0 <= start <= end <= len(self.binary):
                raise ValueError("Invalid embedded buffer view")
            data.extend(b"\0" * (-len(data) % 4))
            v["byteOffset"] = len(data)
            data.extend(self.binary[start:end])
            remap[i] = len(views)
            views.append(v)
        for obj, key, i in refs:
            obj[key] = remap[i]
        self.j["bufferViews"] = views
        self.binary = data

    def save(self, output):
        self.compact_buffers()
        self.binary.extend(b"\0" * (-len(self.binary) % 4))
        self.j["buffers"][0]["byteLength"] = len(self.binary)
        data = json.dumps(self.j, separators=(",", ":")).encode()
        data += b" " * (-len(data) % 4)
        output = Path(output)
        output.parent.mkdir(parents=True, exist_ok=True)
        temp = output.with_suffix(output.suffix + ".tmp")
        temp.write_bytes(struct.pack("<III", 0x46546C67, 2, 28 + len(data) + len(self.binary)) +
                         struct.pack("<II", len(data), 0x4E4F534A) + data +
                         struct.pack("<II", len(self.binary), 0x004E4942) + self.binary)
        temp.replace(output)


def normal_for(pos,idx,old):
    q=pos[idx];n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);out=np.zeros_like(pos)
    for k in range(3):np.add.at(out,idx[:,k],n)
    l=np.linalg.norm(out,axis=1);return np.where((l>1e-8)[:,None],out/np.maximum(l[:,None],1e-8),old)
def smooth(x): x=np.clip(x,0,1);return x*x*(3-2*x)

# The head geometry stays on the original skinned topology. Small conservative corrections to jaw/cheek/nose.
def deform(p, strength=1.0):
    original=p; p=p.copy();x,y,z=p.T
    absx=np.abs(x); gate=smooth((y-1.57)/.035)*smooth((1.84-y)/.025)
    front=smooth((z-.075)/.050)
    jaw=np.exp(-((y-1.632)/.038)**2);cheek=np.exp(-((y-1.688)/.033)**2)
    # Wider lower cheeks, slightly shorter and softer chin.
    p[:,0]+= x*gate*(.035*jaw+.075*cheek)
    chin=np.exp(-(x/.039)**2-((y-1.609)/.022)**2)*front
    p[:,1]+= .0030*chin
    p[:,2]+= .0025*chin
    # Nose: reduce tip projection and nose root depth, broaden the alae.
    tip=np.exp(-(x/.020)**2-((y-1.679)/.017)**2)*front
    root=np.exp(-(x/.018)**2-((y-1.714)/.020)**2)*front
    alae=np.exp(-((absx-.015)/.012)**2-((y-1.671)/.010)**2)*front
    p[:,2]-=.0055*tip+.0025*root
    p[:,0]+=x*.10*alae
    p[:,1]-=.0015*tip
    # Cheekbone soft tissue and smile cheek.
    cheeksoft=np.exp(-((absx-.041)/.024)**2-((y-1.686)/.027)**2)*front
    p[:,2]+=.0045*cheeksoft
    p[:,1]+=.002*cheeksoft
    # Eyes narrower: physically move eyelid rings, leave globe spherical.
    eye=np.exp(-((absx-.0305)/.0185)**4-((y-1.716)/.016)**4)*front
    p[:,1]-=.13*(y-1.716)*eye
    p[:,1]+=.0016*eye*np.clip((absx-.031)/.015,-1,1)
    # Relax lower brow/eye socket shape and adjust upper cheek depth.
    brow=np.exp(-((absx-.032)/.024)**2-((y-1.738)/.013)**2)*front
    p[:,2]-=.0017*brow
    # Smile corners lift and widen; displacement smoothly blends across cheeks.
    mouth=np.exp(-((y-1.647)/.022)**2)*smooth((z-.103)/.036)*np.exp(-(absx/.040)**6)
    corner=np.exp(-((absx-.028)/.014)**2-((y-1.648)/.017)**2)*front
    p[:,0]+=x*.065*mouth
    p[:,1]+=.0035*corner
    p[:,2]+=.0018*corner
    # Open smile modestly by separating the central upper/lower lip bands.
    open_gate=np.exp(-(absx/.026)**4)*np.exp(-((y-1.645)/.019)**4)*smooth((z-.115)/.023)
    p[:,1]+=.0018*np.tanh((y-1.645)/.004)*open_gate
    lowerlip=np.exp(-(x/.026)**4-((y-1.634)/.007)**2)*front
    p[:,2]-=.0014*lowerlip
    return original + strength * (p - original)

# Weld normals by original vertex position before differential correction to keep UV seam normals consistent.
def welded_normals(p, original, tris):
    _,inv=np.unique(np.round(original,6),axis=0,return_inverse=True)
    tri=p[tris]; n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    out=np.zeros((inv.max()+1,3),dtype=np.float64)
    for k in range(3):np.add.at(out,inv[tris[:,k]],n)
    out=out[inv];return out/np.maximum(np.linalg.norm(out,axis=1)[:,None],1e-9)

def fit_adjustment(points, values):
    """Smooth, bounded corrections relative to the initial approximate head."""
    elong, width, depth, chin, cheek = values
    q = points.copy()
    x, y, z = points.T
    gate = smooth((y - 1.55) / .05) * smooth((1.80 - y) / .04)
    lower = smooth((1.716 - y) / .105) * gate
    q[:, 1] -= elong * (1.716 - y) * lower
    q[:, 0] += width * x * np.exp(-((y - 1.647) / .024)**2) * np.exp(-(abs(x) / .046)**6) * smooth((z - .095) / .04)
    q[:, 2] += depth * np.exp(-(x / .022)**2 - ((y - 1.68) / .024)**2) * smooth((z - .10) / .04)
    q[:, 2] += chin * np.exp(-(x / .046)**2 - ((y - 1.607) / .028)**2) * smooth((z - .08) / .05)
    q[:, 0] += cheek * x * np.exp(-((y - 1.68) / .045)**2) * gate
    return q

def validate_adjustment(values):
    a = np.asarray(values, dtype=float)
    limit = np.array([.30, .20, .008, .008, .15])
    if a.shape != (5,) or not np.isfinite(a).all() or np.any(abs(a) > limit):
        raise ValueError("shape adjustment must contain five bounded values: elongation, width, nose depth, chin depth, cheek width")
    return a

def load_reference(path):
    with Image.open(path) as image:
        w, h = image.size
        if not 1.85 <= w / h <= 2.15:
            raise ValueError("Reference must be two square views side by side (front, left-facing side)")
        return np.asarray(image.convert("RGB").resize(REFERENCE_SIZE, Image.Resampling.LANCZOS), dtype=np.float32)

def add_original_detail(target, photo_path, registration_path):
    """Optional caller-provided correspondence; never embeds source photo or landmarks in GLB."""
    data = json.loads(Path(registration_path).read_text())
    with Image.open(photo_path) as image:
        photo = np.asarray(image.convert("RGB"), float)
    front = np.asarray(data["reference_points"], float); source = np.asarray(data["photo_points"], float)
    if front.ndim != 2 or front.shape != source.shape or front.shape[1] != 2 or len(front) < 6:
        raise ValueError("registration requires >=6 corresponding normalized [x,y] point pairs")
    if not np.isfinite(front).all() or not np.isfinite(source).all() or np.any((front < 0) | (front > 1)) or np.any((source < 0) | (source > 1)):
        raise ValueError("registration points must be within [0,1]")
    land_f = front * [887, 887]
    land_p = source * [photo.shape[1], photo.shape[0]]
    warp=RBFInterpolator(land_f,land_p,smoothing=15,kernel='thin_plate_spline')
    yy,xx=np.mgrid[200:756,225:695]; pix=np.stack([xx,yy],-1); src=warp(pix.reshape(-1,2)).reshape(pix.shape)
    pcol=np.stack([map_coordinates(photo[:,:,c],[src[:,:,1],src[:,:,0]],order=1,mode='nearest') for c in range(3)],-1)
    sub=target[200:756,225:695]; detail=pcol-gaussian_filter(pcol,(7,7,0)); mix=smooth((xx-250)/55)*smooth((675-xx)/55)*smooth((yy-225)/60)*smooth((740-yy)/45)
    # Avoid copied glasses and photo shadows while retaining real skin/smile microcontrast.
    mix*=1-.85*np.exp(-((yy-434)/80)**2)
    target[200:756,225:695]=np.clip(sub+detail*mix[:,:,None]*.4,0,255)

def deform_head(glb, strength, adjustment):
    """Use the same map on skin, lip, ear and eyelash primitives; leave eyes and body rig intact."""
    j = glb.j
    read_acc, write_acc = glb.read_acc, glb.write_acc
    body = j["meshes"][5]["primitives"][0]
    pos = read_acc(body["attributes"]["POSITION"])
    idx = read_acc(body["indices"]).reshape(-1, 3)
    uv = read_acc(body["attributes"]["TEXCOORD_0"])
    def transform(points):
        return fit_adjustment(deform(points, strength), adjustment).astype("<f4")
    def update(primitive):
        old = read_acc(primitive["attributes"]["POSITION"])
        old_normal = read_acc(primitive["attributes"]["NORMAL"])
        tris = read_acc(primitive["indices"]).reshape(-1, 3)
        new = transform(old)
        moved = np.linalg.norm(new-old, axis=1) > 1e-6
        new_normal = old_normal.copy()
        new_normal[moved] += (welded_normals(new, old, tris) - welded_normals(old, old, tris))[moved]
        new_normal /= np.maximum(np.linalg.norm(new_normal, axis=1)[:, None], 1e-9)
        write_acc(primitive["attributes"]["POSITION"], new)
        write_acc(primitive["attributes"]["NORMAL"], new_normal.astype("<f4"))
        return new
    newpos = update(body)
    for i in (1, 4):
        update(j["meshes"][5]["primitives"][i])
    update(j["meshes"][2]["primitives"][0])
    delta = np.linalg.norm(newpos-pos, axis=1)
    return newpos, uv, idx, {"moved_vertices": int(np.sum(delta > 1e-6)), "max_displacement_mm": float(delta.max()*1000)}

def rasterize_uv(positions, uv, triangles, size, min_y=None):
    """Yield atlas coordinates and interpolated surface points from one UV rasterizer."""
    for ids in triangles:
        q = positions[ids]
        if min_y is not None and q[:, 1].max() < min_y:
            continue
        U = uv[ids] * size - .5
        lo = np.maximum(np.floor(U.min(0)).astype(int), 0)
        hi = np.minimum(np.ceil(U.max(0)).astype(int), size - 1)
        if np.any(hi < lo):
            continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0]+1), np.arange(lo[1], hi[1]+1))
        a, b = U[1]-U[0], U[2]-U[0]
        det = a[0]*b[1] - a[1]*b[0]
        if abs(det) < 1e-7:
            continue
        s = ((X-U[0,0])*b[1] - (Y-U[0,1])*b[0])/det
        t = (a[0]*(Y-U[0,1]) - a[1]*(X-U[0,0]))/det
        mask = (s >= -.015) & (t >= -.015) & (s+t <= 1.015)
        if mask.any():
            w = np.column_stack((1-s[mask]-t[mask], s[mask], t[mask]))
            yield X[mask], Y[mask], w @ q


def bake_skin(glb, target, newpos, uv, idx, glasses):
    """Project skin and the independent lip UV islands, pad seams, preserve body atlas."""
    j, binary = glb.j, glb.binary
    read_acc, add_buffer = glb.read_acc, glb.add_buffer
    image=j['images'][5];view=j['bufferViews'][image['bufferView']];orig=np.asarray(Image.open(io.BytesIO(binary[view['byteOffset']:view['byteOffset']+view['byteLength']])).convert('RGB')).copy()
    S=orig.shape[0];out=orig.copy()
    # Eye centres from stock geometry and inferred portrait. Fit the face vertically using real landmark locations in reference.
    # x=0 centre, x +/-30.5mm eyes; y=1.718 eye height; inferred reference eyes at (370,402),(550,402).
    def project(q):
        x,y,z=q.T
        px=460+x*2950
        py=np.interp(y,[1.57,1.60,1.62,1.633,1.642,1.648,1.655,1.665,1.68,1.718,1.755,1.79,1.84],[820,745,684,639,611,595,574,550,505,402,291,180,34])
        # lift corners in reference to match raised 3D corner geometry, no duplicated stock mouth
        m=np.exp(-((y-1.649)/.025)**4)*np.exp(-(abs(x)/.04)**6)
        py+=4*m*np.clip(abs(x)/.03,0,1)
        return px,py
    # Use original atlas median relative to the generated face skin, avoiding eye/mouth/frames.
    px,py=project(newpos)
    is_pair=(np.abs(newpos[:,0])<.055)&(newpos[:,1]>1.735)&(newpos[:,1]<1.775)&(newpos[:,2]>.125)
    ix=np.clip((uv[:,0]*S).astype(int),0,S-1);iy=np.clip((uv[:,1]*S).astype(int),0,S-1)
    fcol=target[np.clip(py.astype(int),0,886),np.clip(px.astype(int),0,886)]
    delta=np.median(orig[iy[is_pair],ix[is_pair]].astype(float)-fcol[is_pair],axis=0) if is_pair.any() else np.zeros(3)
    delta=np.clip(delta,-12,12);print('color match',delta,len(np.where(is_pair)[0]))
    # Keep the eyes from separate existing eyeball meshes; mask around photographed frames to avoid painting duplicate glasses.
    def source_alpha(q,px,py):
        x,y,z=q.T
        vertical=smooth((y-1.592)/.040)*smooth((1.79-y)/.039)
        face=smooth((z-.100)/.053)*smooth((.068-np.abs(x))/.025)
        # the photo rings are approximately elliptical, bridge and side temples; exclude frame pixels and eye sockets.
        e1=np.sqrt(((px-360)/70)**2+((py-429)/61)**2)
        e2=np.sqrt(((px-556)/70)**2+((py-431)/61)**2)
        # Lower alpha on rims and sockets; keep authentic cheek, nose, brows, lip and forehead details.
        rim=np.minimum(np.abs(e1-1),np.abs(e2-1))
        no_rim=smooth((rim-.055)/.12) if glasses else np.ones_like(rim)
        eye1=np.exp(-((px-370)/48)**2-((py-404)/26)**2)
        eye2=np.exp(-((px-550)/48)**2-((py-403)/26)**2)
        bridge=np.exp(-((px-460)/34)**2-((py-403)/12)**2) if glasses else np.zeros_like(px)
        # Preserve native mouth opening geometry; texture only lip/outside.
        mouth=(1-smooth((np.abs(x)-.040)/.010))*(1-smooth((np.abs(y-1.646)-.027)/.010))
        return .95*vertical*face*(.24+.76*no_rim)*(1-.92*np.maximum(eye1,eye2))*(1-.98*bridge)*(1-mouth)
    changed=np.zeros((S,S),bool);valid=np.zeros((S,S),bool)
    for xx, yy, xyz in rasterize_uv(newpos, uv, idx, S, min_y=1.58):
        sx,sy=project(xyz);al=source_alpha(xyz,sx,sy)
        src=np.column_stack([map_coordinates(target[:,:,c],[sy,sx],order=1,mode='nearest') for c in range(3)])+delta
        # Exclude generated hair, background, and unexpected dark frame pixels.
        skin_ok=smooth((src.mean(1)-55)/45)*smooth((250-src.mean(1))/20)
        mouth_patch=(1-smooth((np.abs(xyz[:,0])-.038)/.010))*(1-smooth((np.abs(xyz[:,1]-1.648)-.025)/.012))*smooth((xyz[:,2]-.105)/.022)
        al*=np.maximum(skin_ok,mouth_patch)
        old=orig[yy,xx].astype(float);color=old*(1-al[:,None])+src*al[:,None]
        good=al>.002;out[yy[good],xx[good]]=np.clip(color[good],0,255).astype(np.uint8)
        changed[yy[good],xx[good]]=True;valid[yy,xx]=True
    # Bake the actual lip primitive separately. Outer face UV remains stock around lips so photo smile cannot duplicate.
    lip=j['meshes'][5]['primitives'][1]
    lipxyz=read_acc(lip['attributes']['POSITION']);lipuv=read_acc(lip['attributes']['TEXCOORD_0']);lipidx=read_acc(lip['indices']).reshape(-1,3)
    for xx, yy, xyz in rasterize_uv(lipxyz, lipuv, lipidx, S):
        x,y,z=xyz.T
        # This matches the physical lip bounds 0.062 x 0.024 m to the inferred smile image.
        sx=460+x*2960; sy=np.interp(y,[1.630,1.635,1.642,1.648,1.655,1.662],[653,638,614,598,577,559])
        # raised corners in the model already carry the smile contour
        color=np.column_stack([map_coordinates(target[:,:,c],[sy,sx],order=1,mode='nearest') for c in range(3)])+delta*.55
        # Only recolour front lip surface; leave mouth interior, rim and underside intact.
        al=smooth((z-.134)/.012)*smooth((.032-np.abs(x))/.005)
        al*=smooth((y-1.631)/.005)*smooth((1.661-y)/.005)
        old=orig[yy,xx].astype(float);new=old*(1-al[:,None])+color*al[:,None]
        good=al>.002;out[yy[good],xx[good]]=np.clip(new[good],0,255).astype(np.uint8)
        changed[yy[good],xx[good]]=True;valid[yy,xx]=True
    # UV dilation only outside valid mapped triangles to avoid seams.
    d,ind=distance_transform_edt(~valid,return_indices=True);edge=(d<=8)&~valid
    near_changed=changed[ind[0],ind[1]]
    edge &= near_changed
    out[edge]=out[ind[0][edge],ind[1][edge]]
    tex=io.BytesIO();Image.fromarray(out).save(tex,format='JPEG',quality=95,subsampling=0);image['bufferView']=add_buffer(tex.getvalue());print('changed UV pixels',changed.sum())
    return int(changed.sum())

def rebuild_hair(glb, target, newpos, idx):
    """Ray-fit a short hair cap to the head, then bake a front/side texture."""
    j = glb.j
    add_buffer, add_acc = glb.add_buffer, glb.add_acc
    head_tris=newpos[idx[np.all(newpos[idx,1]>1.59,axis=1)]]
    O=np.array([0,1.745,.045]); A=head_tris[:,0]; E1=head_tris[:,1]-A; E2=head_tris[:,2]-A; T=O-A
    G=[]; M=144; L=40
    rng=np.random.default_rng(19)
    for row in range(L+1):
     for k in range(M):
      theta=2*np.pi*k/M
      front=max(0,np.cos(theta)); back=max(0,-np.cos(theta))
      # hairline: high forehead at the front, short sideburns, nape behind.
      limit=1.66-.55*front+.57*back
      limit+=.058*np.sin(theta+.7)*front+.018*np.sin(9*theta)+.012*np.sin(17*theta)+.009*np.sin(41*theta)
      phi=max(.0005,row/L*limit)
      D=np.array([np.sin(phi)*np.sin(theta),np.cos(phi),np.sin(phi)*np.cos(theta)])
      P=np.cross(D,E2); det=np.sum(E1*P,axis=1); valid=np.abs(det)>1e-9
      inv=np.divide(1,det,out=np.zeros_like(det),where=valid)
      u=np.sum(T*P,axis=1)*inv; Q=np.cross(T,E1); v=Q@D*inv; dist=np.sum(E2*Q,axis=1)*inv
      good=valid&(u>=-1e-6)&(v>=-1e-6)&(u+v<=1.000001)&(dist>0)
      r=dist[good].max() if good.any() else .086
      top=max(0,np.cos(phi)); texture=.0015*np.sin(19*theta+phi*12)*np.sin(np.pi*row/L)+.0008*np.sin(43*theta+phi*19)*np.sin(np.pi*row/L)
      radius=r+.0028+.0185*top**2+.0045*np.sin(theta+.4)*top**2+texture
      G.append(O+radius*D)
    head_index=next(i for i,k in enumerate(j['skins'][0]['joints']) if j['nodes'][k]['name'].endswith(':Head'))
    # Photo-derived hair atlas: sample dark hair in the estimated front/side views; 
    # texture stays inferred, original photo does not expose back of the head.
    grid=np.asarray(G).reshape(L+1,M,3)
    GG=np.roll(grid,-M//2,axis=1)
    GG=np.concatenate([GG,GG[:,:1]],axis=1)
    hh,ww=768,1536
    Y,X=np.mgrid[0:hh,0:ww]; ry=Y/(hh-1)*L; rx=X/(ww-1)*M
    P=np.stack([map_coordinates(GG[:,:,c],[ry,rx],order=1,mode='nearest') for c in range(3)],axis=-1)
    th=rx/M*2*np.pi+np.pi
    py=np.interp(P[:,:,1],[1.65,1.718,1.77,1.81,1.86],[607,402,246,130,32])
    pxf=460+P[:,:,0]*2950
    pxs=np.clip(1532-P[:,:,2]*2770,1110,1575)
    # nearest valid hair pixels when the inferred silhouette does not match exactly
    ref=target.astype(float); ru,rv=np.meshgrid(np.arange(1774),np.arange(887))
    bright=ref.mean(axis=2)
    mf=(ru>205)&(ru<700)&(rv<380)&(bright<100)&((rv<300)|(ru<265)|(ru>650))
    ms=(ru>1060)&(ru<1680)&(rv<675)&(bright<100)&((rv<305)|(ru>1320))
    if np.count_nonzero(mf)<100 or np.count_nonzero(ms)<100:
        raise ValueError("Reference must show dark short hair in both views; use --keep-hair for other styles")
    _,fnear=distance_transform_edt(~mf,return_indices=True);_,snear=distance_transform_edt(~ms,return_indices=True)
    def refsample(xx,yy,near):
        ix=np.clip(np.rint(xx).astype(int),0,1773);iy=np.clip(np.rint(yy).astype(int),0,886)
        return ref[near[0,iy,ix],near[1,iy,ix]]
    cf=refsample(pxf,py,fnear);cs=refsample(pxs,np.minimum(py,565),snear)
    # Rear surface cannot come from the side silhouette edge; remap a real hair-interior patch instead.
    rearx=1470+65*np.sin(th)+10*np.sin(ry*.20)
    reary=130+260*(ry/L)+12*np.sin(th*1.7)
    rear=refsample(rearx,reary,snear)
    rear_mix=smooth((-np.cos(th)+.15)/.62)
    cs=cs*(1-rear_mix[:,:,None])+rear*rear_mix[:,:,None]
    af=smooth((np.cos(th)-.05)/.82)
    hair_rgb=cf*af[:,:,None]+cs*(1-af[:,:,None])
    # Retain photo texture, plus subtle directional high frequency fibers (not painted stripes).
    lum=hair_rgb.mean(2)
    hair_rgb=hair_rgb*(np.minimum(1,40/np.maximum(lum,1))[:,:,None])
    hair_rgb=np.clip(hair_rgb*.86+2,7,52)
    noise=rng.normal(0,1,(hh,ww)); fibers=gaussian_filter(noise,(2.6,.44)); fibers/=max(fibers.std(),.01)
    hair_rgb=np.clip(hair_rgb+fibers[:,:,None]*2.7,4,78).astype(np.uint8)
    tex=io.BytesIO();Image.fromarray(hair_rgb).save(tex,format='JPEG',quality=94,subsampling=0)
    j['images'].append({'bufferView':add_buffer(tex.getvalue()),'mimeType':'image/jpeg','name':'inferred-photo-hair'})
    j['textures'].append({'sampler':0,'source':len(j['images'])-1})
    # Duplicated rear seam keeps UV interpolation continuous.
    g=GG.reshape(-1,3).astype('<f4');N=M+1
    uvh=np.array([(k/M,r/L) for r in range(L+1) for k in range(N)],dtype='<f4')
    tri=[]
    for r in range(L):
     for k in range(M):
      a=r*N+k;b=a+1;c=a+N;d=b+N;tri.extend([(a,c,b),(b,c,d)])
    ff=np.asarray(tri,dtype='<u2');gn=normal_for(g,ff,np.zeros_like(g))
    if np.mean(np.sum(gn*(g-O),axis=1))<0:
     ff=ff[:,[0,2,1]].copy();gn=-gn
    gj=np.zeros((len(g),4),dtype='<u2');gj[:,0]=head_index;gw=np.zeros((len(g),4),dtype='<f4');gw[:,0]=1
    j['materials'].append({'name':'Photo-informed short hair','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[.85,.85,.85,1],'baseColorTexture':{'index':len(j['textures'])-1},'metallicFactor':0,'roughnessFactor':.9}})
    j['meshes'][4]['primitives']=[{'attributes':{'POSITION':add_acc(g,'VEC3'),'NORMAL':add_acc(gn,'VEC3'),'TEXCOORD_0':add_acc(uvh,'VEC2'),'JOINTS_0':add_acc(gj,'VEC4',5123),'WEIGHTS_0':add_acc(gw,'VEC4')},'indices':add_acc(ff.reshape(-1,1),'SCALAR',5123,34963),'mode':4,'material':len(j['materials'])-1}]
    print('scalp',g.min(0),g.max(0))

def add_glasses(glb):
    """Head-weighted thin metal frames (no optical lens simulation)."""
    j, add_acc = glb.j, glb.add_acc
    V=[];F=[]
    def tube(points,r=.0012,closed=False):
        points=np.asarray(points,float);n=len(points);offset=len(V);m=8
        for i,p in enumerate(points):
            tangent=points[(i+1)%n]-points[(i-1)%n] if closed else points[min(i+1,n-1)]-points[max(i-1,0)]
            tangent/=np.linalg.norm(tangent)
            ref=np.array([0,0,1.]);side=np.cross(tangent,ref)
            if np.linalg.norm(side)<.01:side=np.cross(tangent,[0,1,0])
            side/=np.linalg.norm(side);second=np.cross(tangent,side)
            for a in np.linspace(0,2*np.pi,m,endpoint=False):V.append(p+r*(np.cos(a)*side+np.sin(a)*second))
        for i in range(n if closed else n-1):
            for k in range(m):
                a=offset+i*m+k;b=offset+i*m+(k+1)%m;c=offset+((i+1)%n)*m+k;d=offset+((i+1)%n)*m+(k+1)%m
                F.extend([(a,b,c),(b,d,c)])
    def framez(x):return .168-.020*(np.abs(x)/.065)**2
    for side in (-1,1):
        th=np.linspace(0,2*np.pi,64,endpoint=False)
        x=side*.032+.0269*np.cos(th);y=1.711+.0230*np.sin(th);y-=.0025*np.maximum(0,np.sin(th))**4
        tube(np.column_stack((x,y,framez(x))),.00062,True)
        x0=side*.0587
        tube([(x0,1.722,framez(x0)),(side*.066,1.723,.133),(side*.073,1.722,.111),(side*.078,1.716,.066),(side*.078,1.705,.046)],.00105)
        # Tiny translucent nose pads omitted; frame and bridge alone avoid dark marks on the nose.
    bx=np.linspace(-.009,.009,17);tube(np.column_stack((bx,1.723+.002*(1-(bx/.009)**2),np.full_like(bx,.169))),.00095)
    v=np.asarray(V,dtype='<f4');f=np.asarray(F,dtype='<u2');no=normal_for(v,f,np.zeros_like(v));joints=np.zeros((len(v),4),dtype='<u2');head_index=next(i for i,k in enumerate(j['skins'][0]['joints']) if j['nodes'][k]['name'].endswith(':Head'));joints[:,0]=head_index;weights=np.zeros((len(v),4),dtype='<f4');weights[:,0]=1
    j['materials'].append({'name':'Glasses-frame','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[.045,.034,.026,1],'metallicFactor':.32,'roughnessFactor':.38}})
    p={'attributes':{'POSITION':add_acc(v,'VEC3'),'NORMAL':add_acc(no,'VEC3'),'JOINTS_0':add_acc(joints,'VEC4',5123),'WEIGHTS_0':add_acc(weights,'VEC4')},'indices':add_acc(f.reshape(-1,1),'SCALAR',5123,34963),'material':len(j['materials'])-1,'mode':4}
    j['meshes'].append({'name':'Thin-rim glasses','primitives':[p]});j['nodes'].append({'name':'Glasses-head-skinned','mesh':len(j['meshes'])-1,'skin':0});root=j['scenes'][j.get('scene',0)]['nodes'][0];j['nodes'][root]['children'].append(len(j['nodes'])-1)
    return len(f)

def save_clay(glb, output):
    """Review geometry without color texture, hair or eyewear. No change to positions or skin."""
    import copy
    review = copy.copy(glb)
    review.j = copy.deepcopy(glb.j)
    review.binary = glb.binary.copy()
    j = review.j
    material = len(j["materials"])
    j["materials"].append({"name": "Geometry review", "doubleSided": True,
        "pbrMetallicRoughness": {"baseColorFactor": [.65, .65, .65, 1], "metallicFactor": 0, "roughnessFactor": .8}})
    for mesh in j["meshes"]:
        for primitive in mesh["primitives"]:
            primitive["material"] = material
    for node in j["nodes"]:
        if node.get("mesh") == 4 or node.get("name") == "Glasses-head-skinned":
            node.pop("mesh", None)
            node.pop("skin", None)
    review.save(output)


def build(base, reference, output, *, glasses=False, keep_hair=False, photo=None, registration=None, strength=1.0, adjustment=None, clay_output=None):
    if Path(base).resolve() == Path(output).resolve():
        raise ValueError("Output must not overwrite the base GLB")
    if (photo is None) != (registration is None):
        raise ValueError("--photo and --registration must be provided together")
    if not np.isfinite(strength) or not 0 <= strength <= 1.5:
        raise ValueError("strength must be between 0 and 1.5")
    values = validate_adjustment([0]*5 if adjustment is None else adjustment)
    glb = GLB(base)
    target = load_reference(reference)
    if photo is not None:
        add_original_detail(target, photo, registration)
    newpos, uv, idx, report = deform_head(glb, strength, values)
    report["changed_uv_pixels"] = bake_skin(glb, target, newpos, uv, idx, glasses)
    if not keep_hair:
        rebuild_hair(glb, target, newpos, idx)
    report["glasses_triangles"] = add_glasses(glb) if glasses else 0
    report["identity_status"] = "UNVERIFIED_REVIEW_REQUIRED"
    report["reference_status"] = "caller-supplied estimates; not measured multi-view geometry"
    report["triangles"] = sum(glb.j["accessors"][p["indices"]]["count"] // 3 for m in glb.j["meshes"] for p in m["primitives"])
    report["joints"] = len(glb.j["skins"][0]["joints"])
    glb.save(output)
    if clay_output is not None:
        save_clay(glb, clay_output)
    report["bytes"] = Path(output).stat().st_size
    return report

REFERENCE_PROMPT = """Create a photorealistic two-view head reference of the main adult in the supplied
photo, not a different person. Preserve apparent age, face shape, hairstyle, skin tone and expression.
No other people, original background, hood, accessories covering the face, or labels. Neutral diffuse
lighting, plain light gray background. Two equal square panels side by side, no gap: left is exactly
frontal, right is a strict profile facing left. Both show the entire head and neck. In each square
head fills the frame. In left panel eyes at x=41.7%,62.0%, y=45.3%, nose tip at x=51.9%, y=56.9%,
mouth center x=51.9%, y=67.4%, chin y=83.4%. Match the head scale and vertical position in the profile.
The unseen side is an estimate. Keep the person recognizable; do not beautify or change age."""


def generate_reference(photo, output):
    """One image in, two estimated views out. Only configured providers receive the photo."""
    with Image.open(photo) as source:
        source = ImageOps.exif_transpose(source).convert("RGB")
        source.thumbnail((2048, 2048))
        if min(source.size) < 128:
            raise ValueError("Photo is too small; use a clear image with a visible face")
        # Remove EXIF and normalize orientation before sending to the configured provider.
        with tempfile.TemporaryDirectory(prefix="photo-coach-input-") as tmp:
            normalized = Path(tmp) / "photo.jpg"
            source.save(normalized, quality=95)
            command = os.environ.get("PHOTO_COACH_REFERENCE_COMMAND")
            if command:
                subprocess.run([*shlex.split(command), str(normalized), str(output)],
                               check=True, timeout=600)
                provider = "configured_reference_command"
            else:
                if not os.environ.get("OPENAI_API_KEY"):
                    raise ValueError("Set OPENAI_API_KEY and install the OpenAI SDK, or configure PHOTO_COACH_REFERENCE_COMMAND")
                try:
                    from openai import OpenAI
                except ImportError as exc:
                    raise ValueError("Install the OpenAI SDK in the Python environment: pip install openai") from exc
                model = os.environ.get("PHOTO_COACH_IMAGE_MODEL", "gpt-image-2.5-sunburst")
                with normalized.open("rb") as image:
                    response = OpenAI(timeout=600, max_retries=0).images.edit(
                        model=model, image=image, prompt=REFERENCE_PROMPT,
                        size="1536x768", quality="high", output_format="png")
                output.write_bytes(base64.b64decode(response.data[0].b64_json))
                provider = model
    with Image.open(output) as image:
        if min(image.size) < 512 or not 1.85 <= image.width / image.height <= 2.15:
            raise ValueError("Generated reference must contain two equal square panels at sufficient resolution")
        image.verify()
    return provider


def review_paths(output):
    output = Path(output)
    return [output.with_name(output.stem + suffix) for suffix in ("-confirm.jpg", "-pose-check.jpg")]


def render_review(output):
    """Render the real GLB through Yoga2; do not substitute reference artwork."""
    output = Path(output).resolve()
    root = Path(__file__).resolve().parents[2]
    destinations = review_paths(output)
    result = {"status": "FAIL", "confirm": None, "pose_check": None}
    for dest in destinations:
        dest.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory(prefix="photo-coach-review-", dir=output.parent) as tmp:
        try:
            run = subprocess.run(["node", str(root / "scripts/coach.mjs"), str(output),
                                  "--review-dir", tmp], cwd=root, check=False)
            result["exit_code"] = run.returncode
        except OSError as exc:
            result["error"] = str(exc)
            return result
        for source, dest, key in zip(("confirm.jpg", "sheet.jpg"), destinations, ("confirm", "pose_check")):
            try:
                image = Path(tmp) / source
                with Image.open(image) as img:
                    if img.format != "JPEG" or (key == "confirm" and img.size != (1200, 3700)):
                        raise ValueError("Unexpected review image format or size")
                    img.verify()
                shutil.copyfile(image, dest)
                result[key] = str(dest)
            except (OSError, ValueError) as exc:
                result[key + "_error"] = str(exc)
        if run.returncode == 0 and all(result[k] for k in ("confirm", "pose_check")):
            result["status"] = "PASS"
    return result


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base", type=Path, default=Path(__file__).resolve().parents[2] / "public/coaches/man.glb")
    p.add_argument("--reference", type=Path, help="optional prealigned two-view head reference; bypasses image generation")
    p.add_argument("--output", required=True, type=Path)
    p.add_argument("--photo", type=Path, help="single source photo; with --reference and --registration, used for texture detail")
    p.add_argument("--registration", type=Path, help="local JSON with paired normalized reference_points / photo_points")
    p.add_argument("--glasses", action="store_true", help="add independent 3D glasses to a glasses-wearing subject")
    p.add_argument("--keep-hair", action="store_true", help="keep stock short hair if photo hair cannot be sampled")
    p.add_argument("--strength", type=float, default=1.0)
    p.add_argument("--adjustment", nargs=5, type=float, metavar=("ELONGATION", "WIDTH", "NOSE_M", "CHIN_M", "CHEEKS"))
    p.add_argument("--clay-output", type=Path, help="optional separate gray geometry-review GLB")
    p.add_argument("--report", type=Path, help="local JSON report (default: <output stem>-build.json); identity is always unverified")
    a = p.parse_args(argv)
    try:
        if not a.reference and not a.photo:
            raise ValueError("Provide one --photo, or an existing --reference")
        if a.registration and not (a.reference and a.photo):
            raise ValueError("--registration requires an existing --reference and --photo")
        if a.reference and a.photo and not a.registration:
            raise ValueError("With --reference, --photo requires --registration")
        a.report = a.report or a.output.with_name(a.output.stem + "-build.json")
        models = [x for x in (a.output, a.clay_output) if x]
        if any(x.suffix != ".glb" for x in models):
            raise ValueError("Model outputs must use .glb")
        generated = None if a.reference else a.output.with_name(a.output.stem + "-reference.png")
        inputs = {x.resolve() for x in (a.base,a.reference,a.photo,a.registration) if x}
        derived = [p for m in models for p in review_paths(m)]
        outputs = [x.resolve() for x in [*models, a.report, generated, *derived] if x]
        if len(set(outputs)) != len(outputs) or inputs.intersection(outputs):
            raise ValueError("Outputs must be distinct and must not overwrite any input")
        for path in [a.report, *derived]:
            path.unlink(missing_ok=True)
        provider = "caller_supplied_reference"
        if generated:
            generated.parent.mkdir(parents=True, exist_ok=True)
            generated.unlink(missing_ok=True)
            with tempfile.TemporaryDirectory(prefix="photo-coach-reference-", dir=generated.parent) as tmp:
                temporary = Path(tmp) / "reference.png"
                provider = generate_reference(a.photo, temporary)
                temporary.replace(generated)
        report = build(a.base, a.reference or generated, a.output, glasses=a.glasses,
                       keep_hair=a.keep_hair, photo=a.photo if a.registration else None,
                       registration=a.registration, strength=a.strength, adjustment=a.adjustment,
                       clay_output=a.clay_output)
        report["reference_provider"] = provider
        report["reference_status"] = "estimated head views; not measured multi-view geometry"
        report["reviews"] = [dict(model=str(model.resolve()), **render_review(model)) for model in models]
        report["technical_status"] = "PASS" if all(r["status"] == "PASS" for r in report["reviews"]) else "FAIL"
        result = json.dumps(report, indent=2)
        a.report.parent.mkdir(parents=True, exist_ok=True)
        a.report.write_text(result + "\n")
        print(result)
        return 0 if report["technical_status"] == "PASS" else 1
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    sys.exit(main())
