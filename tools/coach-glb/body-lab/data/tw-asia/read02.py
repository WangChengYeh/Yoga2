import json, sys
from measure_tw import width, span


def calc(path):
    p = json.load(open(path + "/standing.json"))["tw02"]
    h, k, a = [p["joints"]["Left" + n]["px"][1] for n in ("UpLeg", "Leg", "Foot")]
    ys = [h + (k - h) * s for s in [0.50, 0.60, 0.70, 0.80, 0.90, 1]] + [
        k + 0.30 * (a - k)
    ]
    cuts = [width(p["net"], y, True) for y in ys]
    return cuts, [round(100 * span(c) / span(cuts[0]), 1) for c in cuts]


if __name__ == "__main__":
    for path in sys.argv[1:]:
        print(path, *calc(path))
