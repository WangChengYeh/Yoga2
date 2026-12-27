"""Detect fresh landmarks on frontal PNGs and draw both overlays in a new folder."""

from pathlib import Path
import argparse, sys, subprocess, json, hashlib
import numpy as np
from compare_face import V, mp, detect, read, pose, check

root = Path(__file__).resolve().parent
G = root / "strict/glb"
F = G / "ai-fit"
V2 = F / "v2"
parser = argparse.ArgumentParser(description=__doc__)
for name, path in [
    ("ref", G / "Luna-AI.png"),
    ("before", F / "front.png"),
    ("fit", V2 / "front.png"),
]:
    parser.add_argument("--" + name, type=Path, default=path)
parser.add_argument("--out", type=Path, required=True)
args = parser.parse_args()
cfg = V.FaceLandmarkerOptions(
    base_options=mp.tasks.BaseOptions(
        model_asset_path="public/models/face_landmarker.task"
    ),
    output_facial_transformation_matrixes=True,
    min_face_detection_confidence=0.4,
)
report = {}
points = {}
with V.FaceLandmarker.create_from_options(cfg) as model:
    for key in ["ref", "before", "fit"]:
        path = getattr(args, key)
        raw = path.read_bytes()
        if not raw.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("Expected PNG")
        result = detect(model, read(path))
        if key == "ref":
            ref = result
        status = check(ref, result, 0)
        if status != "aligned_estimate":
            raise ValueError(f"{key}: {status}")
        report[key] = dict(sha256=hashlib.sha256(raw).hexdigest(), pose=pose(result))
        points[key] = result["pts"]
args.out.mkdir(parents=True, exist_ok=False)
for key, p in points.items():
    np.save(args.out / (key + ".npy"), p)
    (args.out / (key + ".png")).write_bytes(getattr(args, key).read_bytes())
(args.out / "inputs.json").write_text(json.dumps(report, indent=2))
subprocess.run([sys.executable, V2 / "features.py", args.out], check=True)
subprocess.run(["node", V2 / "features.cjs", args.out], check=True)
