"""Conditional lower bound for the frontal crown gap at the recorded face fit.

Use the unchanged render_views/compare_views cameras, angles and landmarks.
No rescale or change to the model, picture, measurements or pass criteria.
"""
import argparse
import json
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import compare_views as match


def gap(folder, report, view):
    selected = report["pictures"][view]
    render = match.read(str(folder / (match.VIEWS[view][selected["degrees"]] + ".png")))
    pic = match.read(str(HERE.parents[2] / selected["file"]))
    if selected["mirrored"]:
        pic = pic[:, ::-1].copy()
    matrix, _, b, _, _, _ = match.lay(view, pic, match.part(render))
    if abs(np.hypot(*matrix[:, 0]) - selected["larger"]) > .001:
        raise ValueError("Face fit differs from the recorded one")
    y0, y1, x0, x1 = match.WHOLE[view]["top of the head"]
    x, y = b.T
    inside = (y > y0) & (y < y1) & (x > x0) & (x < x1)
    # After removing OFF the camera is 400 mm tall, centred at 1550 mm.
    heights = 1750 - y[inside] / match.MM
    # Allow 3 px for the contour before measuring the vertical remainder.
    # Every possible horizontal match has at least this much separation.
    height = 1646.41731
    excess = np.maximum(0, heights - height - 3 / match.MM)
    print(view, "AI top (mm)", round(heights.max(), 2), "samples", len(heights),
          "vertical lower bound (mean, P90 mm)",
          round(excess.mean(), 2), round(np.percentile(excess, 90), 2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("views", type=Path)
    args = parser.parse_args()
    record = json.loads(Path(match.RECORD).read_text())
    if json.loads((args.views / "glb.json").read_text())["sha256"] != record["glb"]:
        raise ValueError("Use the same GLB and views as the measurement record")
    for angle in ("front", "side"):
        gap(args.views, record, angle)
