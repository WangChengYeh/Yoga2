"""Run from Yoga2 f79daef46 with uv run --python 3.14 /path/to/extract.py
# Front orthographic render only. Hairline is manually estimated in source pixels.
"""

# /// script
# requires-python = ">=3.14"
# dependencies = ["mediapipe==1.5.0","opencv-contrib-python","numpy","scipy","facial-geometry-math==1.0.1","pillow"]
# ///
import json, sys, hashlib
from pathlib import Path
import cv2, numpy as np
import facial_geometry_math as geo

root = Path.cwd()
sys.path[:0] = [str(root / "scripts/coach"), str(root / "tools/coach-glb")]
import facemesh, face_depth as fd

out = Path(__file__).parent
glb = root / "public/models/luna-v2.glb"
sha = hashlib.sha256(glb.read_bytes()).hexdigest()
if sha != json.loads((out / "glb.json").read_text())["sha256"]:
    raise ValueError("Use the GLB matching the render")
facemesh.MODEL = str(root / "public/models/face_landmarker.task")
img = cv2.imread(str(out / "front.png"))
h, w = img.shape[:2]
p = facemesh.find(img)
if p is None or (w, h) != (900, 1200):
    raise ValueError("Need a detectable frontal Yoga2 render")
xy = p[:, :2] * [w, h]
roll = geo.compute_head_roll_rad(xy[33], xy[263])
xy = np.array([geo.derotate_point_2d(pt, roll, (w / 2, h / 2)) for pt in xy])

np.savez_compressed(
    out / "luna.npz",
    xy=xy,
    roll=roll,
    sha=sha,
    cuts=np.stack(
        [
            fd.cut(z, height)
            for z in [fd.depth(*fd.luna(str(glb)))]
            for _, _, height in fd.CUTS
        ]
    ),
    x_mm=1000 * fd.X,
    names=[name for name, _, _ in fd.CUTS],
)
