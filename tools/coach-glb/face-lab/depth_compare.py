"""Compare identical world-space cuts of the two AI-fit GLBs."""

import json, hashlib
from pathlib import Path
import numpy as np
import face_depth as fd

folder = Path(__file__).resolve().parent / "strict/glb/ai-fit"
result = {}
for key, path in [
    ("before", folder / "Luna-AI-match.glb"),
    ("fit", folder / "v2/Luna-AI-match-v2.glb"),
]:
    z = fd.depth(*fd.luna(str(path)))
    data = {"sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
    for name, _, height in fd.CUTS:
        line = fd.cut(z, height)
        row = {"height_mm": height * 1000}
        for side, sign in [("image_left", -1), ("image_right", 1)]:
            a, b, c = np.interp(sign * np.array([20, 35, 50]), 1000 * fd.X, line)
            row[side] = round(
                float(np.degrees(np.arctan2(b - c, 15) - np.arctan2(a - b, 15))), 3
            )
        data[name] = row
    result[key] = data
    if key == "before":
        base = z
    else:
        X, Y = np.meshgrid(fd.X, fd.Y)
        # World coordinates, not the 30 mm zeroed curves.
        for label, lo, hi, bottom, top in [
            ("left_eye", -55, -10, 1488, 1524),
            ("nose", -20, 20, 1450, 1500),
        ]:
            mask = (
                (X * 1000 >= lo)
                & (X * 1000 <= hi)
                & (Y * 1000 >= bottom)
                & (Y * 1000 <= top)
            )
            delta = 1000 * np.abs(z[mask] - base[mask])
            if not np.isfinite(delta).all():
                raise ValueError(label)
            result[label + "_abs_mm"] = dict(
                mean=float(delta.mean()),
                p95=float(np.percentile(delta, 95)),
                max=float(delta.max()),
            )
(folder / "v2/asaro.json").write_text(
    json.dumps(result, indent=2, allow_nan=False) + "\n"
)
print(result)
