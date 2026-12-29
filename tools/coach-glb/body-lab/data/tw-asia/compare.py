from measure import Model
import csv, sys

with open("trial.csv", "w") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["model", "leg", "station_pct", "width_mm", "depth_mm", "girth_mm"])
    for path in sys.argv[1:]:
        m = Model(path)
        for s in ["Left", "Right"]:
            for t in range(45, 101, 5):
                q = m.limb(s, "UpLeg", "Leg", t / 100)
                w.writerow(
                    [
                        path.split("/")[-1],
                        s,
                        t,
                        *[round(q[k], 2) for k in ["width", "depth", "girth"]],
                    ]
                )
