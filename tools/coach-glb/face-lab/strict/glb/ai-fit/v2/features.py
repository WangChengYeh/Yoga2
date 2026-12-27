# /// script
# dependencies = ["numpy","shapely>=2"]
# ///
import numpy as np, json
from pathlib import Path
from shapely.geometry import Polygon
from shapely import line_interpolate_point, distance
import sys

D = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent
parts = {
    "left": [
        33,
        246,
        161,
        160,
        159,
        158,
        157,
        173,
        133,
        155,
        154,
        153,
        145,
        144,
        163,
        7,
    ],
    "right": [
        362,
        398,
        384,
        385,
        386,
        387,
        388,
        466,
        263,
        249,
        390,
        373,
        374,
        380,
        381,
        382,
    ],
    "nose": [
        168,
        193,
        122,
        196,
        3,
        236,
        134,
        131,
        115,
        219,
        235,
        240,
        75,
        60,
        97,
        2,
        326,
        290,
        305,
        460,
        455,
        439,
        344,
        360,
        363,
        456,
        248,
        419,
        351,
        417,
    ],
    "lips": [
        61,
        185,
        40,
        39,
        37,
        0,
        267,
        269,
        270,
        409,
        291,
        375,
        321,
        405,
        314,
        17,
        84,
        181,
        91,
        146,
    ],
}
data = {}
for k in ["ref", "before", "fit"]:
    p = np.load(D / (k + ".npy"))
    c = np.array([p[[234, 454], 0].mean(), p[[33, 133, 362, 263], 1].mean()])
    s = 400 / (p[454, 0] - p[234, 0])
    q = (p - c) * s
    data[k] = dict(
        center=c.tolist(),
        scale=s,
        polys={key: q[ix].tolist() for key, ix in parts.items()},
    )


def dist(a, b):
    t = np.arange(3000) / 3000
    return distance(a.exterior, line_interpolate_point(b.exterior, t, normalized=True))


for k in ["before", "fit"]:
    metrics = {}
    for key, xy in data[k]["polys"].items():
        a, b = Polygon(xy), Polygon(data["ref"]["polys"][key])
        assert a.is_valid and b.is_valid, (k, key)
        i = a.intersection(b).area
        u = a.union(b).area
        d = np.r_[dist(a, b), dist(b, a)]
        metrics[key] = dict(
            iou=100 * i / u,
            mean=d.mean(),
            p95=np.percentile(d, 95),
            intersection=i,
            union=u,
        )
        print(k, key, round(i / u * 100, 2), round(d.mean(), 3))
    eyes = [metrics[t] for t in ("left", "right")]
    metrics["both_eyes_iou"] = (
        100 * sum(r["intersection"] for r in eyes) / sum(r["union"] for r in eyes)
    )
    print(k, metrics["both_eyes_iou"])
    data[k]["metrics"] = metrics
(D / "features.json").write_text(json.dumps({"indices": parts, **data}, indent=2))
