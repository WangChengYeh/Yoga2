"""Optional local search. Use isolated fresh renders and save only to a new directory."""

import sys, subprocess, argparse
from shapely.geometry import Polygon
import numpy as np
from build import build, data, B
from pathlib import Path

lab = B.parents[3]
sys.path.insert(0, str(lab))
from compare_face import V, mp, read, detect

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
parser.add_argument("--steps", type=int, default=20)
args = parser.parse_args()
dest = args.directory.resolve()
dest.mkdir(parents=True, exist_ok=False)
cfg = V.FaceLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(
        model_asset_path="public/models/face_landmarker.task"
    ),
    output_facial_transformation_matrixes=True,
    min_face_detection_confidence=0.4,
)
keys = ["left", "nose", "right", "lips"]
ix = data["indices"]


target = {k: np.array(data["ref"]["polys"][k]) for k in keys}
polys = {k: Polygon(t) for k, t in target.items()}


def norm(p):
    return (
        (p - [p[[234, 454], 0].mean(), p[[33, 133, 362, 263], 1].mean()])
        * 400
        / (p[454, 0] - p[234, 0])
    )


def measure(pts):
    q = norm(pts)
    scores = []
    errs = []
    for k, wt in zip(keys, [1.9, 1, 0.28, 0.12]):
        x = q[ix[k]]
        shape = Polygon(x)
        a = polys[k]
        scores.append(100 * shape.intersection(a).area / shape.union(a).area)
        r = x - target[k]
        tangent = np.roll(target[k], 1, 0) - np.roll(target[k], -1, 0)
        tangent /= np.linalg.norm(tangent, axis=1)[:, None]
        errs.extend(
            (wt * (r - 0.74 * tangent * np.sum(r * tangent, axis=1)[:, None])).flatten()
        )
    return np.array(errs), np.array(scores)


best = float("inf")


def run(x):
    global best
    out = dest / "trial.glb"
    build(x, out)
    subprocess.run(["node", lab / "render.cjs", out, dest], check=True)
    pts = detect(m, read(dest / "front.png"))["pts"]
    err, scores = measure(pts)
    loss = (
        np.linalg.norm(100 - scores[:2])
        + max(0, 96.7 - scores[2]) * 0.45
        + max(0, 96.4 - scores[3]) * 0.3
    )
    if loss < best:
        best = loss
        np.save(dest / "best.npy", x)
        np.save(dest / "fit.npy", pts)
        (dest / "best.glb").write_bytes(out.read_bytes())
        (dest / "best.png").write_bytes((dest / "front.png").read_bytes())
        print("best", scores.round(3), "max shift", abs(x).max().round(2), flush=True)
    return err, scores


with V.FaceLandmarker.create_from_options(cfg) as m:
    x = np.load(B / "best.npy")
    e, sc = run(x)
    h = 1.45
    samples = [(x, e)]
    for d in np.eye(len(x)) if args.steps > 0 else []:
        v = x + d * h
        samples.append((v, run(v)[0]))
    for step in range(args.steps):
        x = np.load(dest / "best.npy")
        e = next(r for v, r in samples if np.allclose(v, x))
        dx = np.stack([v - x for v, r in samples])
        de = np.stack([r - e for v, r in samples])
        w = 1 / (0.45 + np.linalg.norm(dx, axis=1, keepdims=True))
        J = np.linalg.lstsq(dx * w, de * w, rcond=0.001)[0].T
        damp = [0.18, 0.06, 0.12, 0.27][step % 4]
        direction = np.linalg.lstsq(
            np.vstack([J, np.eye(len(x)) * damp]), np.r_[-e, -0.008 * x], rcond=None
        )[0]
        v = np.clip(
            x + np.clip(direction, -2, 2) * [1, 0.72, 0.42, 1.2, 0.27][step % 5], -5, 5
        )
        ee, sc = run(v)
        samples.append((v, ee))
        if min(sc[:2]) >= 99:
            break
