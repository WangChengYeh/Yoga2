import numpy as np, json, csv
from PIL import Image
from scipy.ndimage import map_coordinates, median_filter, gaussian_filter1d

d = json.load(open("C9/points.json"))
assert d["v"] == json.load(open("C8/points.json"))["v"]
sets = [json.load(open("reference.json"))]
for j, file in enumerate(["C8/sheet.png", "C9/sheet.png"], 1):
    p = np.array(d["final"]["marks"][4:7])
    im = np.array(Image.open(file)).astype(float)
    mask = im[:, :, 3] / 255
    ang = np.arctan2(*np.diff(p, axis=0).T)
    print(file, np.degrees(ang))
    ts = np.arange(60, 176)
    base = np.column_stack([np.interp(ts, [0, 100, 200], v) for v in p.T])
    u = np.interp(ts, [92, 108], ang)
    n = np.stack([np.cos(u), -np.sin(u)], 1)
    t = np.arange(-24, 24.01, 0.1)
    pts = base[:, None] + n[:, None] * t[:, None]
    samples = map_coordinates(
        mask,
        (((pts - [190, 64]) * 4 if j else pts) - 0.5).transpose(2, 0, 1)[::-1],
        order=1,
    )
    edges = []
    for row in samples:
        runs = np.split(
            np.flatnonzero(row > 0.5),
            np.where(np.diff(np.flatnonzero(row > 0.5)) > 1)[0] + 1,
        )
        run = min(runs, key=lambda ids: abs(ids.mean() - 240))
        edges.append([t[run[0]] - 0.05, t[run[-1]] + 0.05])
    e = gaussian_filter1d(median_filter(np.array(edges), (3, 1)), 1, axis=0)
    arr = np.column_stack(
        [ts, base + n * e[:, 0, None], base + n * e[:, 1, None], e[:, 1] - e[:, 0]]
    ).round(2)
    print(arr[::10, 5])
    sets.append(dict(p=p.tolist(), ang=np.degrees(ang).tolist(), rows=arr.tolist()))
json.dump(sets, open("values.json", "w"))
with open("left.csv", "w") as f:
    w = csv.writer(f)
    w.writerow(["hip0_knee100_ankle200", "photo_px", "C8_px", "C9_px"])
    w.writerows(np.array([ts] + [np.array(q["rows"])[:, 5] for q in sets]).T)
