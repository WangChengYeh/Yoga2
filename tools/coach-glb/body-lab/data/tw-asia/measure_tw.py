"""Manual photo landmarks and matched horizontal sections on isolated GLB meshes.
Widths use display pixels. Longer trousers and merged contours are missing data.
"""

import csv, json
from pathlib import Path
import numpy as np

# image, label, W,H, display bounds x0,y0,x1,y1, shoulders (x1,x2,y),
# waist, hips, one leg hip/knee/ankle, x pairs at 50/70/90/100% and calf 30%.
rows = {
    "tw02": [
        "16-4.jpg",
        "台灣小姐 2025　02 號",
        1200,
        735,
        [564, 5, 898, 730],
        [734, 783, 220],
        None,
        None,
        [[781, 388], [785, 515], [778, 650]],
        [[752, 811], [757, 806], [763, 804], [765, 804], [775, 812]],
    ],
    "tw07": [
        "20-4.jpg",
        "台灣小姐 2023　07 號",
        1200,
        971,
        [399, 54, 742, 953],
        [515, 671, 250],
        [525, 636, 389],
        None,
        [[610, 484], [559, 665], [566, 838]],
        [[552, 629], [544, 611], [534, 591], [532, 587], [539, 595]],
    ],
    "tw08": [
        "20-4.jpg",
        "台灣小姐 2023　08 號",
        1200,
        971,
        [791, 26, 1104, 941],
        [842, 972, 220],
        [864, 966, 356],
        [839, 993, 469],
        [[963, 464], [934, 640], [947, 819]],
        [[915, 977], [912, 968], [909, 962], [909, 961], [919, 970]],
    ],
    "tz": [
        "orig13.png",
        "周子瑜　#20",
        900,
        473,
        [318, 18, 579, 472],
        [428, 504, 117],
        [436, 497, 190],
        None,
        [[495, 236], [489, 341], [482, 432]],
        [None] * 5,
    ],
    "rose": [
        "42-18.jpg",
        "Rosé　#01",
        513,
        770,
        [139, 10, 372, 757],
        [216, 307, 163],
        None,
        None,
        [[268, 383], [279, 522], [300, 646]],
        [[246, 296], [250, 294], [256, 295], [262, 297], [275, 308]],
    ],
    "ji": [
        "44-2.jpg",
        "Jisoo　#11",
        513,
        770,
        [146, 80, 363, 729],
        [207, 312, 225],
        None,
        None,
        [[293, 398], [293, 517], [300, 640]],
        [None, None, [272, 310], [275, 311], [280, 315]],
    ],
}
names = ["thigh50", "thigh70", "thigh90", "knee", "calf30"]


def width(net, y, leg):
    pts = np.asarray(net["pts"])
    idx = np.asarray(net["tris"])
    if leg:
        mask = np.array([p.startswith(("LeftUpLeg", "LeftLeg")) for p in net["parts"]])
        idx = idx[mask[idx].all(axis=1)]
    a = pts[idx].reshape(-1, 2)
    b = pts[np.roll(idx, -1, axis=1)].reshape(-1, 2)
    keep = (a[:, 1] <= y) != (b[:, 1] <= y)
    a, b = a[keep], b[keep]
    xx = a[:, 0] + (y - a[:, 1]) * (b[:, 0] - a[:, 0]) / (b[:, 1] - a[:, 1])
    return [round(float(xx.min()), 2), round(float(xx.max()), 2), round(y, 2)]


def span(c):
    return None if c is None else c[1] - c[0]


def run():
    poses = json.load(open("rendered/standing.json"))
    result = {}
    with open("widths.csv", "w") as file:
        w = csv.writer(file, lineterminator="\n")
        w.writerow(
            "id,metric,photo_px,luna_px,photo_index,luna_index,delta_pp,normalizer".split(
                ","
            )
        )
        for key, (
            f,
            label,
            W,
            H,
            bounds,
            sh,
            wa,
            hips,
            (h, k, a),
            legs,
        ) in rows.items():
            pose = poses[key]
            j = {n: b["px"] for n, b in pose["joints"].items()}
            h1, k1, a1 = [j["Left" + n][1] for n in ("UpLeg", "Leg", "Foot")]

            def levels(x, y, z):
                return [x + (y - x) * s for s in [0.5, 0.7, 0.9, 1]] + [
                    y + 0.3 * (z - y)
                ]

            photo = [
                pair + [y] if pair else None
                for pair, y in zip(legs, levels(h[1], k[1], a[1]))
            ]
            rig = [width(pose["net"], y, True) for y in levels(h1, k1, a1)]
            ls, rs = j["LeftArm"], j["RightArm"]
            sy = (ls[1] + rs[1]) / 2
            hy = (j["LeftUpLeg"][1] + j["RightUpLeg"][1]) / 2
            body = [sh, wa, hips]
            glb = [
                [rs[0], ls[0], sy],
                width(pose["net"], hy - 0.30 * (hy - sy), False),
                width(pose["net"], hy, False),
            ]
            vals = []

            def add(n, x, y, d1, d2, ref):
                vx = 100 * x / d1 if x and d1 else None
                vy = 100 * y / d2
                items = [
                    None if i is None else round(i, 2)
                    for i in (x, y, vx, vy, vy - vx if vx else None)
                ]
                w.writerow([key, n, *items, ref])
                vals.append(items)

            for n, p, r in zip(names, photo, rig):
                add(n, span(p), span(r), span(photo[0]), span(rig[0]), "thigh50")
            add(
                "calf_to_knee",
                span(photo[4]),
                span(rig[4]),
                span(photo[3]),
                span(rig[3]),
                "knee",
            )
            for n, p, r in zip(["shoulders", "waist", "hips"], body, glb):
                add(
                    n,
                    None if key == "tw02" and n == "shoulders" else span(p),
                    span(r),
                    a[1] - sh[2],
                    a1 - sy,
                    "shoulder_to_ankle",
                )
            add("leg", a[1] - h[1], a1 - h1, a[1] - sh[2], a1 - sy, "shoulder_to_ankle")
            result[key] = [photo, rig, vals]
            print(key, [(i[2], i[3]) for i in vals])
    Path("comparison.json").write_text(json.dumps(result))


if __name__ == "__main__":
    run()
