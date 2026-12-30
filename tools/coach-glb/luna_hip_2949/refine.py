"""Trade short interior edges on fingers and soles for samples on the flexion arcs."""

import numpy as np
from collections import defaultdict


def refine(p, f, uv):
    _, inv, count = np.unique(
        p.round(3), axis=0, return_inverse=True, return_counts=True
    )
    inv = inv.ravel()
    # Collapse a short edge only inside a chart and with the link condition.
    fans = defaultdict(set)
    for n, tri in enumerate(f):
        for i in tri:
            fans[i].add(n)
    cand = []
    for i in np.flatnonzero(
        ((abs(p[:, 0]) > 644) | (p[:, 1] < 16)) & (count[inv] == 1)
    ):
        ids = sorted(fans[i])
        if len(ids) < 3:
            continue
        a, b = np.array(
            [np.roll(f[k], -int(np.where(f[k] == i)[0][0]) - 1)[:2] for k in ids]
        ).T
        if sorted(a) != sorted(b) or len(set(a)) != len(a):
            continue
        u, v = p[a] - p[i], p[b] - p[i]
        norm = np.cross(u, v)
        norm /= np.maximum(np.linalg.norm(norm, axis=1, keepdims=True), 1.0e-9)
        for j in a:
            d = p[j] - p[i]
            dist = np.linalg.norm(d)
            if dist > 5.5:
                continue
            err = np.max(abs(norm @ d))
            if err > 1:
                continue
            if set(a) & set(f[list(fans[j])].ravel()) - {j} != set(b[a == j]) | set(
                a[b == j]
            ):
                continue
            keep = (a != j) & (b != j)
            n2 = np.cross(u - d, v - d)
            if np.any(
                (n2 * norm).sum(1)[keep] < 0.84 * np.linalg.norm(n2, axis=1)[keep]
            ):
                continue

            def area(k):
                l, r = uv[a] - uv[k], uv[b] - uv[k]
                return l[:, 0] * r[:, 1] - l[:, 1] * r[:, 0]

            if np.any((area(i) * area(j))[keep] <= 0):
                continue
            cand.append((err + 0.05 * dist, i, j))
    # Edges with duplicated UV endpoints must be split together.
    edges = defaultdict(set)
    for a, b in np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]):
        key = tuple(sorted((inv[a], inv[b])))
        edges[key].add(tuple(sorted((int(a), int(b)))))
    ranked = []
    for key, pairs in edges.items():
        i, j = min(pairs)
        x, y, z = (p[i] + p[j]) / 2
        x = abs(x)
        if x > 200:
            continue
        size = 1000
        if 776 < y < 871 and z < -112 and x < 120:
            size = 11
        elif 754 < y < 845 and z > 32 and 10 < x < 45:
            size = 18
        elif 409 < y < 532 and x < 74:
            size = 17
        elif 33 < y < 122 and z < -49:
            size = 12
        score = np.linalg.norm(p[i] - p[j]) / size
        if score > 1:
            ranked.append((-score, key))
    busy = set()
    removed = {}
    for err, i, j in sorted(cand):
        if i in busy or j in busy:
            continue
        removed[i] = j
        busy.update(f[list(fans[i])].ravel())
    print("available", len(removed), "requested", len(ranked))
    order = sorted(ranked)[: len(removed)]
    ids = list(removed)[: len(order)]
    m = np.arange(len(p))
    for i in ids:
        m[i] = removed[i]
    F = m[f]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 0] != F[:, 2]) & (F[:, 1] != F[:, 2])]
    assert len(F) == len(f) - 2 * len(order)
    mid = {}
    samples = []
    for _, key in order:
        for pair in sorted(edges[key]):
            mid[pair] = (
                ids[len(samples)]
                if len(samples) < len(ids)
                else len(p) + len(samples) - len(ids)
            )
            samples.append(pair)
    out = []
    for tri in F:
        a, b, c = tri
        S = [mid.get(tuple(sorted((i, j)))) for i, j in [(a, b), (b, c), (c, a)]]
        n = 3 - S.count(None)
        if n == 0:
            out.append(tri)
            continue
        if n == 3:
            u, v, w = S
            out.extend([(a, u, w), (u, b, v), (w, v, c), (u, v, w)])
            continue
        r = next(i for i in range(3) if S[i] is not None and S[i - 1] is None)
        a, b, c = np.roll(tri, -r)
        u = S[r]
        if n == 1:
            out.extend([(a, u, c), (u, b, c)])
        else:
            v = S[(r + 1) % 3]
            out.extend([(a, u, c), (u, b, v), (u, v, c)])
    assert len(out) == len(f)
    return (
        np.array(out),
        np.r_[ids, np.arange(len(p), len(p) + len(samples) - len(ids))].astype(int),
        np.array(samples),
    )
