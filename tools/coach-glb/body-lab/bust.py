"""Issue 3096. Luna's front surface in the bind pose. Millimetres, y up."""

import csv
import numpy as np
from luna_mouth import hits, parts
from weld_seam import Glb, read
from texture import sample

X = np.arange(-160, 161)
Y = np.arange(980, 1281)


def front(model):
    """Keep the first visible triangle and barycentric coordinates of each ray."""
    idx, face, z, u, v = hits(model.tri - [X[0], Y[0], 0], len(X), len(Y))
    depth = np.full((len(Y), len(X)), -np.inf)
    np.maximum.at(depth.ravel(), idx, z)
    keep = z == depth.ravel()[idx]
    depth[~np.isfinite(depth)] = np.nan
    # Sample albedo only AFTER projection. Never use RGB to locate the body.
    g = Glb(model.path)
    part = next(p for name, p in parts(g) if name == "Body")
    material = g.j["materials"][part["material"]]["pbrMetallicRoughness"]
    tex = material.get("baseColorTexture")
    light = np.full_like(depth, np.nan)
    if tex and "TEXCOORD_0" in part["attributes"]:
        image = np.asarray(
            g.image(g.j["textures"][tex["index"]]["source"]).convert("RGB")
        )
        uv = read(g, part["attributes"]["TEXCOORD_0"])
        a, b, c = uv[read(g, part["indices"]).reshape(-1, 3)[face[keep]]].transpose(
            1, 0, 2
        )
        xy = a + (b - a) * u[keep, None] + (c - a) * v[keep, None]
        light.flat[idx[keep]] = sample(image, xy) @ [0.2126, 0.7152, 0.0722]
    return depth, light


def turn(z, y, apex):
    """Largest change of tangent over two 4 mm chords along the lower profile."""
    arc = np.r_[0, np.hypot(np.diff(z), np.diff(y)).cumsum()]
    s = np.arange(0, arc[-1], 0.5)
    a, b = np.interp(s, arc, z), np.interp(s, arc, y)
    angles = np.degrees(np.arctan2(a[8:] - a[:-8], b[8:] - b[:-8]))
    value = abs(angles[8:] - angles[:-8])
    height = b[8:-8]
    value[(height < apex - 65) | (height > apex)] = -1
    i = value.argmax()
    return float(value[i]), float(height[i])


def scan(depth, light):
    result = {}
    for label, sign in [("右", -1), ("左", 1)]:
        half = depth[:, 160 + sign * np.arange(161)]
        # Orthographic side silhouette, separately for each half of the torso.
        side = np.nanmax(half, axis=1)
        if not np.isfinite(side).all():
            raise ValueError("Incomplete torso profile")
        j = np.argmax(np.where((Y >= 1120) & (Y <= 1200), side, -np.inf))
        y = int(Y[j])
        x = int(np.nanargmax(half[j]))
        peak = side[j]
        # Interpolate the first outward crossing 20 mm behind the summit.
        row = half[j]
        outer = None
        for i in range(x + 1, len(row)):
            if not np.isfinite(row[i]):
                break
            if row[i] <= peak - 20:
                outer = i - 1 + (row[i - 1] - peak + 20) / (row[i - 1] - row[i])
                break
        upper = side[j : j + 71]
        chord = np.linspace(peak, upper[-1], len(upper))
        # Keep the original arc sampling origin for comparable lower turns.
        angle, level = turn(side[Y >= 1040], Y[Y >= 1040], y)
        # Local colour contrast over a 9 mm strip, sampled below the summit.
        lum = light[j - 75 : j - 39, 160 + sign * x - 4 : 160 + sign * x + 5]
        contrast = None
        if np.isfinite(lum).all():
            line = np.median(lum, axis=1)
            contrast = float(np.max(np.linspace(line[0], line[-1], len(line)) - line))
        # Fixed levels in Luna's bind pose. The upper end avoids the lower arc.
        abdomen = side[(Y >= 1010) & (Y <= 1080)]
        offset = float(abdomen[-1] - abdomen[0])
        result[label] = dict(
            abdomen_offset=offset,
            abdomen_angle=float(np.degrees(np.arctan2(offset, 70))),
            abdomen_span=float(np.ptp(abdomen)),
            start_y=int(Y[0]),
            x=x,
            y=y,
            z=float(peak),
            outer=outer,
            upper_angle=float(np.degrees(np.arctan2(peak - upper[-1], 70))),
            upper_bow=float(abs(upper - chord).max()),
            lower_turn=angle,
            lower_y=level,
            contrast=contrast,
            side=np.round(side, 3).tolist(),
            across=[round(float(z), 3) if np.isfinite(z) else None for z in row],
        )
    return dict(spacing=result["右"]["x"] + result["左"]["x"], sides=result)


def export_bust(model, previous, out):
    result = {}
    with (out / "bust.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            [
                "sha256",
                "版本",
                "側",
                "峰距 mm",
                "離中線 mm",
                "峰高 mm",
                "前緣 Z mm",
                "退後 20 mm 處離中線 mm",
                "上緣斜角 °",
                "上緣離弦 mm",
                "下緣轉角 °",
                "轉角高度 mm",
                "基色明暗差",
                "上腹前移 mm",
                "上腹前傾 °",
                "上腹深度差 mm",
            ]
        )
        for key, m in [("current", model), ("before", previous)]:
            if m is None:
                continue
            data = scan(*front(m))
            result[key] = dict(sha256=m.sha, **data)
            for name, r in data["sides"].items():
                w.writerow(
                    [
                        m.sha,
                        key,
                        name,
                        data["spacing"],
                        *[
                            r[k]
                            for k in (
                                "x",
                                "y",
                                "z",
                                "outer",
                                "upper_angle",
                                "upper_bow",
                                "lower_turn",
                                "lower_y",
                                "contrast",
                                "abdomen_offset",
                                "abdomen_angle",
                                "abdomen_span",
                            )
                        ],
                    ]
                )
    return result
