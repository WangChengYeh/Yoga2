"""Fit lip-loop coefficients for the J4 lip rig."""

from measure import surface, measure, Glb
import numpy as np
import json, sys


def fit(a):
    # Fit single vowel surfaces from actual 3-D rim lengths, including shutter transitions.
    w = []
    for j, limit in [(2, 0.55), (3, 0.85), (4, 0.85), (5, 0.48)]:
        for v in np.linspace(0, limit, 7):
            for op in np.linspace(0, 0.6, 7):
                for d in np.linspace(0, 0.4, 6):
                    p = [op, 1 - d, 0, 0, 0, 0, 0]
                    p[j] = v
                    w.append(p)
    w = np.array(w)
    for _ in range(6):
        err = measure(a, w)[:, 0] - 107.1
        w[:, 6] += err / 19
    x, c, e, h, u, m, n = w.T
    y = 1 - c
    cols = [
        x,
        x * x,
        y,
        y * y,
        x * y,
        e,
        h,
        u,
        m,
        e * e,
        h * h,
        u * u,
        x * e,
        x * h,
        x * u,
    ]
    train = (n < 1.25) & (n > -0.4)
    coeff = np.linalg.lstsq(np.array(cols).T[train], n[train], rcond=None)[0].round(6)
    return dict(
        zip(
            "mouthOpen open2 lipsApart apart2 openApart viseme_ee viseme_oh viseme_ou mouthSmile ee2 oh2 ou2 xee xoh xou".split(),
            coeff,
        )
    )


if __name__ == "__main__":
    a = surface(Glb(sys.argv[1]))
    k = fit(a)
    print(json.dumps(k))
