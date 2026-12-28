from pathlib import Path
import numpy as np, json

D = Path(__file__).parent
out = {}
for k in ["before", "fit", "ref"]:
    p = np.load(D / (k + ".npy"))
    x, y = p.T
    slit = (y[13] + y[14]) / 2
    out[k] = dict(
        width_pct_face=100 * (x[291] - x[61]) / (x[454] - x[234]),
        nose_to_slit_pct_lower=100 * (slit - y[2]) / (y[152] - y[2]),
        upper_to_lower=(y[13] - y[0]) / (y[17] - y[14]),
        width_over_nose=(x[291] - x[61]) / (x[327] - x[98]),
        landmarks={str(i): p[i].tolist() for i in [2, 0, 13, 14, 17, 61, 291, 152]},
    )
    print(k, list(out[k].values())[:4])
(D / "mouth.json").write_text(json.dumps(out, indent=2))
