"""Luna Body Lab. Inspect base colour jumps on the actual mesh, in bind space.

From tools/coach-glb/body-lab (NumPy, SciPy, Pillow; patch also needs C++ and libjpeg):
    python3 texture.py check C5S.glb before/
    python3 texture.py patch C5S.glb B1.glb
    python3 texture.py check B1.glb after/
    node texture-views.mjs C5S.glb B1.glb comparison/
    python3 measure.py B1.glb report/ --compare C5S.glb

Check reports contrast candidates, including intended borders. Patch only applies
the reviewed C5S regions in surface_patch.py. Distances assume Luna's T pose.
"""
import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from luna_mouth import parts, points
from weld_seam import Glb, read


def zones(xyz, name):
    x, y, _ = xyz.T
    if name != "Body":
        return np.full(len(y), name, dtype="U20")
    a = abs(x)
    return np.select([y > 1320, a > 595, a > 270, (a > 139) & (y > 1150),
                      y > 1040, y > 951, y > 686, y > 516, y > 397, y > 163, y > 53],
                     ["頸肩", "手掌", "手臂", "腋肩", "胸背", "腰腹", "臀髖", "大腿",
                      "膝部", "小腿", "腳踝"], default="腳掌")


def sample(image, uv):
    # GLTFLoader uses the stored V coordinate, without flipping the image.
    xy = uv * image.shape[1::-1] - .5
    coords = xy.reshape(-1, 2).T[::-1]
    return np.stack([map_coordinates(plane, coords, order=1, mode="nearest", output=float)
                     for plane in image.transpose(2, 0, 1)], -1).reshape((*uv.shape[:-1], image.shape[2]))


def pairs(pos, uv, faces):
    # Sort by 3D endpoints, not by vertex indices (duplicates split the UV chart).
    _, ids = np.unique(np.rint(pos * 10000).astype(np.int64), axis=0, return_inverse=True)
    ids = ids.ravel()
    triplets = np.concatenate([np.roll(faces, i, axis=1) for i in range(3)])
    a, b = ids[triplets[:, :2]].T
    rev = a > b
    triplets[rev, :2] = triplets[rev, 1::-1]
    key = np.minimum(a,b) * len(pos) + np.maximum(a,b)
    order = np.argsort(key, kind="stable")
    _, start, counts = np.unique(key[order], return_index=True, return_counts=True)
    start = start[counts == 2]
    matched = triplets[order[start[:, None] + [0, 1]]]
    split = np.any(abs(uv[matched[:, 0, :2]] - uv[matched[:, 1, :2]]) > 1e-6, axis=(1,2))
    return matched[split], int((counts == 1).sum()), int((counts > 2).sum())


def seams(pos, uv, faces, image):
    split, opened, multi = pairs(pos, uv, faces)
    t = np.linspace(.1, .9, 9)[None, None, :, None]
    a, b = uv[split[:, :, :2]].transpose(2, 0, 1, 3)
    loc = a[:, :, None] * (1-t) + b[:, :, None] * t
    rgb = sample(image, loc)
    gap = abs(rgb[:,0] - rgb[:,1]).mean(-1)
    return split, gap, opened, multi

def pixels(g, j):
    im = g.image(j)
    if im.mode != "RGBA":
        return np.array(im.convert("RGB"))
    rgba = np.asarray(im).astype(np.float32)
    rgba[:,:,:3] *= rgba[:,:,3:] / 255
    return rgba

def surface(g):
    for i, (name, part) in enumerate(parts(g)):
        mat = g.j["materials"][part["material"]]
        tex = mat["pbrMetallicRoughness"].get("baseColorTexture")
        if tex is None:
            continue
        src = g.j["textures"][tex["index"]]["source"]
        yield i, name, points(g,part)*1000, read(g,part["attributes"]["TEXCOORD_0"]).astype(float), read(g,part["indices"]).reshape(-1,3), src


def inside(pos, uv, faces, image):
    # Three directions through each centroid, up to 2 mm tip to tip.
    xyz = pos[faces]
    d = xyz - xyz.mean(1, keepdims=True)
    r = np.minimum(.48, 1 / np.maximum(np.linalg.norm(d, axis=2), 1e-8))
    tex = uv[faces]
    c = tex.mean(1, keepdims=True)
    h = (tex-c)*r[...,None]
    return abs(sample(image,c+h)-sample(image,c-h)).mean(-1).max(1)


def audit(path, dest):
    g = Glb(path)
    rows = {}
    join = {}
    stats = dict(sha256=hashlib.sha256(Path(path).read_bytes()).hexdigest(),
                 textured=0, total=len(list(parts(g))), regions=rows, boundaries={})
    with Path(dest).open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.writer(stream, lineterminator='\n')
        writer.writerow(['primitive','zone','type','index','x_mm','y_mm','z_mm','jump_255'])

        def record(label, kind, xyz, scores):
            labels = zones(xyz,label)
            for k in np.unique(labels):
                idx = np.flatnonzero(labels==k)
                a = scores[idx]
                row = rows.setdefault(k,{}).setdefault(kind,dict(n=0,over=0,peak=0))
                row['n'] += len(a)
                row['over'] += int((a>6).sum())
                row['peak'] = max(row['peak'],round(float(a.max()),2))
                for j in idx[a>6]:
                    writer.writerow([i,k,kind,j,*xyz[j].round(3),round(float(scores[j]),3)])

        for i,name,p,u,f,j in surface(g):
            stats['textured'] += 1
            im = pixels(g,j)
            e,d,o,m = seams(p,u,f,im)
            stats['boundaries'][str(i)] = [name,o,m]
            record(name,'uv',p[e[:,0,:2]].mean(1),d.mean(1))
            record(name,'face',p[f].mean(1),inside(p,u,f,im))
            if name in ('Body','Head'):
                ix = np.flatnonzero(p[:,1]>1250)
                color = sample(im,u[ix])[:,:3]
                for point,rgb in zip(p[ix],color):
                    key = tuple(np.rint(point*10000).astype(int))
                    join.setdefault(key,{}).setdefault(name,(point,rgb))
        # Several accessories share the Head material. Count a common point once.
        common = [v for v in join.values() if len(v)==2]
        if common:
            i = "Body/Head"
            record('頸部交界','uv',np.array([v['Body'][0] for v in common]),
                   np.array([abs(v['Body'][1]-v['Head'][1]).mean() for v in common]))
    return stats


def patch(path, out):
    from surface_patch import paint
    from luna_willow.compact import save_compact
    if hashlib.sha256(path.read_bytes()).hexdigest() != '16155caaf272b826663866f5d4a918439bfcd228174a084e3642f093463ce75f':
        raise ValueError('Patch requires the original C5S GLB')
    if out.exists() or out.suffix != '.glb':
        raise ValueError('Specify a new .glb path')
    g = Glb(path)
    paint(g)
    save_compact(g,str(out))
    old,new = Glb(path),Glb(out)
    changed = [i for i,(a,b) in enumerate(zip(old.views,new.views,strict=True)) if a!=b]
    if changed != [6] or any(old.j[k]!=new.j[k] for k in old.j if k not in ('buffers','bufferViews')):
        raise ValueError('Unexpected non-texture changes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['check','patch'])
    parser.add_argument('model',type=Path)
    parser.add_argument('output',type=Path,help='New GLB for patch, output folder for check')
    args = parser.parse_args()
    if args.mode=='patch':
        patch(args.model,args.output)
    else:
        args.output.mkdir(exist_ok=True,parents=True)
        summary = audit(args.model,args.output/'texture.csv')
        (args.output/'texture.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
