import numpy as np, json, sys, os

for f in sys.argv[1:]:
    src = json.load(open(os.environ["K"] + "/" + os.path.basename(f) + ".json"))
    for label in ["19.5Left", "54.5Right"]:
        a = src[label]
        q = np.zeros((20000, 5))
        e = np.array(a["e"])
        q[e[:, 0].astype(int)] = e[:, 1:]
        t = q[np.array(a["tris"])]
        l = t.reshape(-1, 5)
        r = np.roll(t, 1, axis=1).reshape(-1, 5)
        for x in np.array([0.5, 0.4, 0.3, 0.2, 0.1]) * 387.746:
            m = (l[:, 0] <= x) & (r[:, 0] > x)
            u = l[m]
            v = r[m]
            s = u + (v - u) * ((x - u[:, 0]) / (v[:, 0] - u[:, 0]))[:, None]
            p = s[s[:, 1].argmin()]
            b = s[s[:, 1].argmax()]
            print(
                os.path.basename(f),
                label,
                x,
                round(b[1] - p[1], 2),
                round(-p[1], 2),
                round(b[1], 2),
                *p[2:].round().astype(int)
            )
