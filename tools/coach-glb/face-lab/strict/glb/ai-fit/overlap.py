import numpy as np, json
from pathlib import Path

D = Path(__file__).parent


def face(name):
    a = json.loads((D / (name + ".json")).read_text())
    p = np.array(a["points"])
    return (
        (np.array(a["jaw"]) - [(p[0, 0] + p[-1, 0]) / 2, p[1:5, 1].mean()])
        * 400
        / (p[-1, 0] - p[0, 0])
    )


faces = {k: face(k) for k in ["ref", "before", "fit"]}
top = 50


def clip(p):
    def side(q):
        assert np.all(np.diff(q[:, 1]) > 0)
        return np.vstack([[np.interp(top, q[:, 1], q[:, 0]), top], q[q[:, 1] > top]])

    return np.vstack([side(p[:11])[:-1], side(p[10:][::-1])[::-1]])


def slices(p, y):
    return np.array([np.interp(y, q[:, 1], q[:, 0]) for q in (p[:11], p[10:][::-1])])


def distance(p, q, n):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    u = np.column_stack([np.interp(np.linspace(0, s[-1], n), s, x) for x in p.T])
    d = np.diff(q, axis=0)
    v = u[:, None, :] - q[None, :-1, :]
    t = np.clip((v * d).sum(2) / (d * d).sum(1), 0, 1)
    return np.linalg.norm(v - t[:, :, None] * d, axis=2).min(1), u


def score(name, n):
    a, b = faces[name], faces["ref"]
    y = np.linspace(top, max(a[10, 1], b[10, 1]), n)
    l, r = slices(a, y)
    L, R = slices(b, y)
    inter = np.maximum(0, np.minimum(r, R) - np.maximum(l, L))
    iou = np.trapezoid(inter, y) / np.trapezoid(r - l + R - L - inter, y)
    d, u = distance(clip(a), clip(b), n)
    e, v = distance(clip(b), clip(a), n)
    z = np.r_[d, e]
    w = np.vstack([u, v])
    return dict(
        iou=100 * iou,
        mean=z.mean(),
        p95=np.percentile(z, 95),
        maximum=z.max(),
        worst=w[z.argmax()].tolist(),
        within2=100 * np.mean(z <= 2),
        curve=clip(a).tolist(),
    )


out = {"reference": clip(faces["ref"]).tolist()}
for k in ["before", "fit"]:
    a = score(k, 10001)
    b = score(k, 20001)
    assert abs(a["iou"] - b["iou"]) < 0.001 and abs(a["mean"] - b["mean"]) < 0.001
    out[k] = b
    print(k, {i: v for i, v in b.items() if i != "curve"})
(D / "overlap.json").write_text(json.dumps(out, indent=2))
