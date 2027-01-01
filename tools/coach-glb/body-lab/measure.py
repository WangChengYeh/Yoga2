"""Luna's bind-space sections, in millimetres. No writes to the source GLB."""

from pathlib import Path
import sys, json, hashlib, csv
import numpy as np
from scipy.spatial import ConvexHull
from pageant_reference import write_references

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from weld_seam import Glb, read
from luna_mouth import parts, points, hits


def unit(v):
    return v / np.linalg.norm(v)


def section(tri, origin, axis, u, v):
    # Half-open edge convention. Assemble the loop containing the requested axis.
    dist = (tri - origin) @ axis
    mask = dist >= 0
    keep = mask.any(1) & ~mask.all(1)
    d = dist[keep]
    p = tri[keep]
    m = mask[keep]
    i, j = np.where(m != np.roll(m, -1, axis=1))
    k = (j + 1) % 3
    a = p[i, j]
    b = p[i, k]
    q = (a + (b - a) * (d[i, j] / (d[i, j] - d[i, k]))[:, None] - origin) @ np.array(
        [u, v]
    ).T
    adj = {}
    for a, b in np.round(q, 4).reshape(-1, 2, 2):
        a, b = tuple(a), tuple(b)
        if a != b:
            adj.setdefault(a, set()).add(b)
            adj.setdefault(b, set()).add(a)
    loops = []
    while adj:
        start = cur = next(iter(adj))
        path = []
        while cur in adj:
            path.append(cur)
            nxt = adj.pop(cur)
            if len(nxt) != 2:
                raise ValueError("Open or branched section at " + str(origin))
            cur = next(x for x in sorted(nxt) if len(path) == 1 or x != path[-2])
        if cur != start:
            raise ValueError("Broken loop")
        ring = np.array(path)
        x, y = ring.T
        if x.min() < 0 < x.max() and y.min() < 0 < y.max():
            x1, y1 = np.roll(ring, -1, axis=0).T
            t = (y > 0) != (y1 > 0)
            if np.sum((x[t] * y1[t] - x1[t] * y[t]) / (y1[t] - y[t]) > 0) % 2:
                loops.append(ring)
    if len(loops) != 1:
        raise ValueError(f"{len(loops)} contours for {origin}")
    return loops[0]


def stats(q):
    hull = ConvexHull(q)
    x, z = q.T
    width, depth = np.ptp(q, axis=0)
    area = abs(x @ np.roll(z, 1) - z @ np.roll(x, 1)) / 2
    skin = np.linalg.norm(q - np.roll(q, 1, axis=0), axis=1).sum()
    return dict(
        width=width,
        depth=depth,
        girth=hull.area,
        area=area,
        ratio=depth / width,
        skin=skin,
        front=z.max(),
        rear=z.min(),
        circularity=4 * np.pi * area / skin**2,
        curve=q.tolist(),
    )


class Model:
    def __init__(self, path):
        self.path = path
        g = Glb(path)
        self.sha = hashlib.sha256(Path(path).read_bytes()).hexdigest()
        p = next(p for n, p in parts(g) if n == "Body")
        self.q = points(g, p) * 1000
        # The skin of the head is the largest primitive named Head; the others are hair and the mouth.
        self.head = max(
            (points(g, h) * 1000 for n, h in parts(g) if n == "Head"), key=len
        )
        self.tri = self.q[read(g, p["indices"]).reshape(-1, 3)]
        skin = g.j["skins"][0]
        self.joints = {
            g.j["nodes"][j]["name"]: np.linalg.inv(m.reshape(4, 4).T.astype(float))[
                :3, 3
            ]
            * 1000
            for j, m in zip(skin["joints"], read(g, skin["inverseBindMatrices"]))
        }
        if not 1250 < self.joints["LeftArm"][1] < 1310:
            raise ValueError("Expected Luna bind pose and metre units")

    def torso(self, y):
        return dict(
            level=y,
            **stats(section(self.tri, [0, y, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1])),
        )

    def limb(self, side, bone, end, t):
        a = self.joints[side + bone]
        b = self.joints[side + end]
        n = unit(b - a)
        ref = np.array([1, 0, 0]) if "Leg" in bone else np.array([0, 1, 0])
        u = unit(ref - n * (ref @ n))
        v = np.cross(n, u)
        if v[2] < 0:
            v = -v
        return dict(fraction=t, **stats(section(self.tri, a + t * (b - a), n, u, v)))


def thigh_scan(model, side):
    """Independent thigh loops only. Reject contours enclosing both femur axes."""
    opposite = "Right" if side == "Left" else "Left"
    a, b = (model.joints[side + s] for s in ("UpLeg", "Leg"))
    c, d = (model.joints[opposite + s] for s in ("UpLeg", "Leg"))
    n = unit(b - a)
    u = unit([1, 0, 0] - n * n[0])
    v = np.cross(n, u)
    if v[2] < 0:
        v = -v
    rows = []
    for pct in range(101):
        origin = a + (b - a) * (pct / 100)
        other = c + (d - c) * (((origin - c) @ n) / ((d - c) @ n))
        ring = section(model.tri, origin, n, u, v)
        x, y = (ring - (other - origin) @ np.array([u, v]).T).T
        xx, yy = np.roll([x, y], -1, axis=1)
        cross = (y > 0) != (yy > 0)
        if (
            np.count_nonzero(
                (x[cross] * yy[cross] - xx[cross] * y[cross]) / (yy[cross] - y[cross])
                > 0
            )
            % 2
        ):
            continue
        q = stats(ring)
        rows.append(
            dict(pct=pct, **{k: float(q[k]) for k in ("girth", "width", "depth")})
        )
    if not rows:
        raise ValueError(f"No independent thigh section on {side}")
    peak = max(r["girth"] for r in rows)
    for r in rows:
        r["index"] = 100 * r["girth"] / peak
    return rows


def profiles(model):
    """Parallel planes through each joint, negative towards the shoulder or hip."""
    result = {}
    for label, bones, radius, ref in [
        ("手臂", ("Arm", "ForeArm", "Hand"), 160, np.array([0., 1., 0.])),
        ("腿部", ("UpLeg", "Leg", "Foot"), 280, np.array([1., 0., 0.])),
    ]:
        for side, prefix in (("Right", "右"), ("Left", "左")):
            a, center, b = [model.joints[side + k] for k in bones]
            axis = unit(b - a)
            u = unit(ref - axis * (ref @ axis))
            if label == "腿部" and side == "Right":
                u = -u  # mirror so the lateral side is always positive
            v = np.cross(axis, u)
            if v[2] < 0:
                v = -v
            distance = (model.tri - center) @ axis
            lo, hi = distance.min(1), distance.max(1)
            rows = []
            for offset in range(-radius, radius + 1, 2):
                near = model.tri[(lo < offset) & (hi >= offset)]
                ring = section(near, center + offset * axis, axis, u, v)
                rows.append(dict(mm=offset, **stats(ring)))
            result[prefix + label] = rows
    result["軀幹"] = [dict(mm=y, **model.torso(y)) for y in range(810, 1211, 2)]
    return result


def export_profiles(model, previous, out):
    scans = {"current": profiles(model)}
    if previous:
        scans["before"] = profiles(previous)
    keys = ["width", "depth", "girth", "skin", "area", "circularity"]
    with (out / "profiles.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["sha256", "版本", "部位", "切面位置 mm", "寬 mm", "厚 mm",
                         "凸包圍 mm", "表面周長 mm", "面積 mm²", "圓度"])
        for version, groups in scans.items():
            digest = (model if version == "current" else previous).sha
            for name, rows in groups.items():
                for r in rows:
                    writer.writerow([digest, version, name, r["mm"], *[round(r[k], 5) for k in keys]])
    return dict(before_sha=previous.sha if previous else None, **scans)


def analyze(m):
    torso = [m.torso(y) for y in range(810, 1211, 2)]

    def pick(low, high, key, fn=max):
        return fn((s for s in torso if low <= s["level"] <= high), key=lambda s: s[key])

    apex = pick(1120, 1200, "front")
    waist = pick(950, 1060, "girth", min)
    hip = pick(810, 880, "rear", min)
    cuts = {
        "胸點": apex,
        "胸下取樣": m.torso(apex["level"] - 70),
        "腰": waist,
        "腹部": m.torso(930),
        "臀峰": hip,
    }
    levels = {k: v["level"] for k, v in cuts.items()}
    limbs = {}
    for name, start, end in [
        ("上臂", "Arm", "ForeArm"),
        ("前臂", "ForeArm", "Hand"),
        ("大腿", "UpLeg", "Leg"),
        ("小腿", "Leg", "Foot"),
    ]:
        limbs[name] = {}
        for side, label in [("Left", "左"), ("Right", "右")]:
            curve = [m.limb(side, start, end, t / 100) for t in range(20, 81, 5)]
            limbs[name][label] = curve
            cuts[label + name] = (
                max(curve, key=lambda s: s["girth"]) if name == "小腿" else curve[6]
            )

    def slim(s):
        return {k: v for k, v in s.items() if k != "curve"}

    # Shoulder width between the two shoulder joints (LeftArm, RightArm); in the T pose
    # the arms hide the outer shoulder, so the joints stand in for the acromion points.
    # Head width is the widest horizontal 4 mm band of the head skin, ears included.
    shoulder = abs(m.joints["LeftArm"][0] - m.joints["RightArm"][0])
    h = m.head
    bands = range(int(h[:, 1].min()) + 2, int(h[:, 1].max()) - 1)
    head_level = max(bands, key=lambda y: np.ptp(h[abs(h[:, 1] - y) <= 2][:, 0]))
    head = float(np.ptp(h[abs(h[:, 1] - head_level) <= 2][:, 0]))
    widest = max(apex["width"], hip["width"])
    proportions = dict(
        shoulder_width=float(shoulder),
        head_width=head,
        head_level=head_level,
        shoulder_head=float(shoulder / head),
        widest_torso_head=float(widest / head),
    )
    rear = pick(1160, 1210, "rear", min)
    p = np.array(apex["curve"])
    tips = [v[v[:, 1].argmax()] for v in (p[p[:, 0] < -25], p[p[:, 0] > 25])]
    return dict(
        sha256=m.sha,
        levels=levels,
        waist_hip=waist["girth"] / hip["girth"],
        bust_spacing=tips[1][0] - tips[0][0],
        projection=apex["front"] - cuts["胸下取樣"]["front"],
        back_offset=waist["rear"] - rear["rear"],
        rear_level=rear["level"],
        proportions=proportions,
        cuts=cuts,
        torso=list(map(slim, torso)),
        limbs=limbs,
        thigh_scan={s: thigh_scan(m, s) for s in ("Left", "Right")},
    )


def depth(m, out):
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    # mm grid, front and rear intersections of the actual Body triangles.
    tris = m.tri.copy()
    tris[:, :, 0] += 780
    tris[:, :, 1] = 1410 - tris[:, :, 1]
    zmax = np.full(1561 * 1411, -np.inf)
    zmin = -zmax.copy()
    for batch in np.array_split(tris, 50):
        idx, _, z, *_ = hits(batch, 1561, 1411)
        np.maximum.at(zmax, idx, z)
        np.minimum.at(zmin, idx, z)
    zmax[~np.isfinite(zmax)] = np.nan
    zmin[~np.isfinite(zmin)] = np.nan
    fig, axes = plt.subplots(
        1, 3, figsize=(13, 6.35), facecolor="#faf9f5", layout="constrained"
    )
    for ax, a, title, lim in zip(
        axes,
        [zmax, -zmin, zmax - zmin],
        ["FRONT   /   +Z", "BACK   /   -Z", "DEPTH   /   Z span"],
        [(-140, 150), (-140, 150), (0, 230)],
    ):
        arr = a.reshape(1411, 1561)[90:660, 590:971]
        ax.set_facecolor("#faf9f5")
        im = ax.imshow(
            arr,
            extent=(-190.5, 190.5, 750.5, 1320.5),
            vmin=lim[0],
            vmax=lim[1],
            cmap="viridis",
        )
        ax.contour(
            np.arange(-190, 191),
            np.arange(1320, 750, -1),
            arr,
            levels=np.arange(-140, 241, 10),
            colors="white",
            linewidths=0.42,
            alpha=0.65,
        )
        ax.set_title(title, loc="left", color="#183a3e", fontsize=13)
        ax.set_xlabel("mm")
        fig.colorbar(im, ax=ax, shrink=0.62)
        for s in ax.spines.values():
            s.set_visible(False)
    fig.savefig(out / "depth.png", dpi=145)
    plt.close(fig)


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("model", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--compare", type=Path, help="Earlier Luna GLB for matched cross sections")
    args = ap.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    m = Model(args.model)
    data = analyze(m)
    from bust import export_bust
    previous = Model(args.compare) if args.compare else None
    data["bust"] = export_bust(m, previous, args.out)
    data["profiles"] = export_profiles(m, previous, args.out)
    from texture import audit
    data["texture"] = audit(args.model, args.out / "texture.csv")
    if args.compare:
        data["texture_before"] = audit(args.compare, args.out / "texture-before.csv")
    (args.out / "body.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=1, allow_nan=False)
    )
    with (args.out / "sections.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        keys = ["width", "depth", "girth", "skin", "area", "ratio", "circularity"]
        w.writerow(
            [
                "部位",
                "高度 mm",
                "骨段位置",
                "寬 mm",
                "厚 mm",
                "圍 mm",
                "貼面長 mm",
                "面積 mm²",
                "厚寬比",
                "圓度",
            ]
        )
        for name, s in data["cuts"].items():
            w.writerow(
                [
                    name,
                    s.get("level", ""),
                    s.get("fraction", ""),
                    *[round(s[k], 4) for k in keys],
                ]
            )
    with (args.out / "proportions.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as f:
        w = csv.writer(f)
        p = data["proportions"]
        w.writerow(["項目", "數值"])
        w.writerow(["肩寬 mm（兩個肩關節）", round(p["shoulder_width"], 2)])
        w.writerow(["頭寬 mm", round(p["head_width"], 2)])
        w.writerow(["頭寬的高度 mm", p["head_level"]])
        w.writerow(["肩寬 ÷ 頭寬", round(p["shoulder_head"], 3)])
        w.writerow(["軀幹最寬 ÷ 頭寬", round(p["widest_torso_head"], 3)])
    write_references(data, args.out)
    with (args.out / "thigh-scan.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(
            [
                "side",
                "hip_to_knee_pct",
                "girth_mm",
                "width_mm",
                "depth_mm",
                "peak_girth_100",
            ]
        )
        for side, rows in data["thigh_scan"].items():
            for row in rows:
                w.writerow(
                    [
                        side,
                        row["pct"],
                        *[
                            round(row[k], 4)
                            for k in ("girth", "width", "depth", "index")
                        ],
                    ]
                )
    depth(m, args.out)
