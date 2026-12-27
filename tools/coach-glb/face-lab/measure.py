# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy","scipy","facial-geometry-math==1.0.1","pillow"]
# ///
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator
import facial_geometry_math as geo

out = Path(__file__).parent
sample = np.load(out / "luna.npz", allow_pickle=False)
xy = sample["xy"]
x, y = xy.T
roll = float(sample["roll"])
parser = argparse.ArgumentParser()
parser.add_argument(
    "--hairline",
    type=float,
    help="Manual estimate of y from top of levelled 900x1200 render",
)
parser.add_argument(
    "--method",
    choices=["thirds_fifths", "golden", "loomis", "asaro", "reilly", "surface", "all"],
    default="all",
)
args = parser.parse_args()
hairline = args.hairline
eye = (x[263] - x[362] + x[133] - x[33]) / 2
width = x[454] - x[234]
brow = np.mean(y[[107, 336, 55, 285]])
levels = [hairline, brow, y[2], y[152]]
thirds = None
if hairline is not None:
    sizes = np.diff(levels)
    if min(sizes) <= 0:
        raise ValueError("Invalid hairline")
    thirds = {
        k: v
        for k, v in geo.compute_facial_thirds_balance(*sizes).items()
        if k.endswith("_pct")
    }
jaw = [
    234,
    93,
    132,
    58,
    172,
    136,
    150,
    149,
    176,
    148,
    152,
    377,
    400,
    378,
    379,
    365,
    397,
    288,
    361,
    323,
    454,
]
t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy[jaw], axis=0), axis=1))]
curve = PchipInterpolator(t, xy[jaw])(np.linspace(0, t[-1], 101))


def thirds_fifths():
    spans = np.diff(x[[234, 33, 133, 362, 263, 454]])
    return dict(
        thirds_pct=thirds,
        width_in_eyes=width / eye,
        gap_in_eyes=(x[362] - x[133]) / eye,
        five_spans_in_eyes=(spans / eye).tolist(),
    )


def golden():
    phi = (1 + 5**0.5) / 2
    ratio = (y[152] - hairline) / width if thirds else None
    return dict(height_over_width=ratio, phi=phi, delta=ratio - phi if ratio else None)


def loomis():
    return dict(
        midline_x_px=x[[10, 168, 2, 152]].tolist(), brow_nose_chin_y_px=levels[1:]
    )


def asaro():
    planes = {}
    for name, line in zip(sample["names"], sample["cuts"]):
        for side, s in [("image_left", -1), ("image_right", 1)]:
            a, b, c = np.interp(s * np.array([20, 35, 50]), sample["x_mm"], line)
            planes[name + "_" + side] = round(
                float(np.degrees(np.arctan2(b - c, 15) - np.arctan2(a - b, 15))), 2
            )
    return dict(cheek_slope_change_deg=planes)


def reilly():
    edges = np.diff(curve, axis=0)
    turn = np.diff(np.unwrap(np.arctan2(edges[:, 1], edges[:, 0])))
    return dict(
        jaw_arc_over_width=np.linalg.norm(edges, axis=1).sum() / width,
        jaw_turn_p90_deg=float(np.percentile(np.abs(np.degrees(turn)), 90)),
    )


def surface():
    return dict(
        nose_width_in_eyes=(x[327] - x[98]) / eye,
        mouth_width_in_eyes=(x[291] - x[61]) / eye,
    )


methods = [thirds_fifths, golden, loomis, asaro, reilly, surface]
results = {f.__name__: f() for f in methods if args.method in ("all", f.__name__)}
data = dict(
    glb=str(sample["sha"]),
    landmarks=len(xy),
    hairline_estimate_px=hairline,
    results=results,
)
txt = json.dumps(data, indent=2, allow_nan=False)
print(txt)
if args.method != "all":
    raise SystemExit(0)
(out / "measurements.json").write_text(txt)
im = (
    Image.open(out / "front.png")
    .convert("RGB")
    .rotate(float(np.degrees(roll)), resample=Image.Resampling.BICUBIC)
)
d = ImageDraw.Draw(im, "RGBA")
for a in levels:
    if a is not None:
        d.line((130, a, 770, a), (2, 90, 103, 185), 3)
for a in x[[234, 33, 133, 362, 263, 454]]:
    d.line((a, 690, a, 815), (143, 45, 64, 210), 3)
d.line([tuple(pt) for pt in curve], (2, 90, 103, 225), 4)
d.line([tuple(pt) for pt in xy[[10, 168, 2, 152]]], (255, 255, 255, 170), 2)
im.crop((70, 265, 830, 1130)).save(out / "guides.png")
