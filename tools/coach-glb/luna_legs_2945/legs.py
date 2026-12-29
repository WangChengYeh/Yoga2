# 量小腿、膝蓋、腳跟。用法：python3 legs.py public/models/luna-v2.glb   （只要 numpy、scipy）
# T 姿勢，單位毫米，左右照 Luna 自己的方向。每個高度水平切一刀，取那條腿最外圈：寬（左右）、厚（前後）、圍（拉直皮尺）。
import json, struct, sys
import numpy as np
from scipy.spatial import ConvexHull

b = open(sys.argv[1], "rb").read()
n = struct.unpack("<I", b[12:16])[0]
J = json.loads(b[20 : 20 + n])
B = b[28 + n :]
KIND = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
SIZE = {"SCALAR": 1, "VEC3": 3}


def read(i):
    a = J["accessors"][i]
    v = J["bufferViews"][a["bufferView"]]
    t = np.dtype(KIND[a["componentType"]])
    c = SIZE[a["type"]]
    return np.ndarray(
        (a["count"], c),
        t,
        B,
        v.get("byteOffset", 0) + a.get("byteOffset", 0),
        (v.get("byteStride") or t.itemsize * c, t.itemsize),
    ).copy()


body = next(
    p
    for m in J["meshes"]
    for p in m["primitives"]
    if J["materials"][p["material"]]["name"] == "Body"
)
V = read(body["attributes"]["POSITION"]).astype(float) * 1000
T = read(body["indices"]).reshape(-1, 3).astype(int)
E = np.unique(np.sort(np.r_[T[:, :2], T[:, 1:], T[:, [0, 2]]], 1), axis=0)


def cut(side, y):
    p, q = V[E[:, 0]], V[E[:, 1]]
    k = (p[:, 1] - y) * (q[:, 1] - y) < 0
    p, q = p[k], q[k]
    s = p + (q - p) * ((y - p[:, 1]) / (q[:, 1] - p[:, 1]))[:, None]
    s = s[s[:, 0] * side > 5][:, [0, 2]]
    h = ConvexHull(s)
    return dict(w=np.ptp(s[:, 0]), d=np.ptp(s[:, 1]), c=h.area, back=s[:, 1].min())


ok = True
rows = {}
for name, side in (("左", 1), ("右", -1)):
    calf = max((cut(side, y) for y in range(250, 401, 3)), key=lambda q: q["c"])
    slim = min((cut(side, y) for y in range(110, 171, 3)), key=lambda q: q["c"])
    knee = cut(side, 444)
    heel = min(cut(side, y)["back"] for y in range(12, 46, 3))
    ankle = max(cut(side, y)["back"] for y in range(85, 151, 5))
    f = V[(V[:, 0] * side > 40) & (V[:, 1] < 45)]
    rows[name] = [
        ("腳跟在腳踝後緣的後面", ankle - heel, 5, 13),
        ("腳長", np.ptp(f[:, 2]), 220, 236),
        ("小腿最粗一圈", calf["c"], 325, 360),
        ("小腿前後厚", calf["d"], 100, 115),
        ("膝蓋前後厚（離地 444）", knee["d"], 104, 116),
        ("膝蓋左右寬", knee["w"], 97, 104),
        ("小腿最細一圈", slim["c"], 190, 210),
    ]
for l, r in zip(rows["左"], rows["右"]):
    good = all(l[2] <= v <= l[3] for v in (l[1], r[1])) and abs(l[1] - r[1]) <= 4
    ok &= good
    print(
        f"{'過  ' if good else '沒過'} {l[0]}：左 {l[1]:.1f}　右 {r[1]:.1f}　要 {l[2]} 到 {l[3]}"
    )
sys.exit(0 if ok else 1)
