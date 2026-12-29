import numpy as np, csv
from scipy.interpolate import PchipInterpolator
from PIL import Image
from pathlib import Path


# photo landmarks at native pixels. Detached belt, ties and jewelry skipped.
def p(y, v):
    return np.arange(len(v)) * 5 + y, np.array(v)


hip = p(
    370,
    [
        806,
        808,
        810,
        811,
        812,
        813,
        813,
        814,
        814,
        814,
        814,
        813,
        813,
        812,
        811,
        811,
        810,
        809,
        808,
        808,
        807,
        807,
        806,
        806,
        805,
        805,
        804,
        804,
        804,
        804,
    ],
)
sections = [
    (
        "肩峰到上臂",
        p(
            215,
            [
                795,
                800,
                804,
                806,
                808,
                811,
                814,
                816,
                818,
                821,
                824,
                827,
                830,
                833,
                836,
                838,
                840,
                842,
            ],
        ),
        400,
        601,
        1,
    ),
    (
        "胸前到胸下",
        p(
            240,
            [721, 718, 715, 713, 709, 707, 705, 704, 703, 704, 705, 707, 709, 711, 712],
        ),
        475,
        602,
        -1,
    ),
    ("髖外側到膝", hip, 836, 1242, 1),
    (
        "大腿中段到膝",
        (np.r_[451.5, hip[0][17:]], np.r_[810, hip[1][17:]]),
        1064,
        1242,
        1,
    ),
    (
        "小腿外側",
        p(
            515,
            [
                804,
                804,
                805,
                806,
                807,
                808,
                809,
                810,
                810,
                811,
                811,
                811,
                811,
                811,
                811,
                810,
                809,
                809,
                807,
                807,
                805,
                803,
                802,
                801,
                800,
                798,
            ],
        ),
        1242,
        1580,
        1,
    ),
]


def contour(d):
    im = np.array(Image.open(Path(d) / "tw02.png").convert("RGB"), int)[:, :, :3]
    mask = abs(im - im[0, 0]).max(2) > 12

    def point(y, i):
        a = np.flatnonzero(mask[y])
        if i == 1:
            return a[0]

        return a[-1]

    return [
        (np.arange(a, b + 1), np.array([point(y, i) for y in range(a, b + 1)]))
        for i, (_, _, a, b, s) in enumerate(sections)
    ]


traces = [[r[1] for r in sections], contour("tRel"), contour("tC1")]
t = np.linspace(0, 1, 101)


def arc(y, x, s):
    q = PchipInterpolator((y - y[0]) / (y[-1] - y[0]), x)(t)
    return s * 100 * (q - q[0] - (q[-1] - q[0]) * t) / (y[-1] - y[0])


with open("arcs.csv", "w", encoding="utf-8-sig") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(
        ["section", "pct"]
        + [
            k + "_" + v
            for k in ["tw02", "release", "c1"]
            for v in ["x", "y", "offset_pct"]
        ]
    )
    for i, (name, _, a, b, s) in enumerate(sections):
        cols = []
        for trace in traces:
            y, x = trace[i]
            yy = y[0] + t * (y[-1] - y[0])
            cols.extend([PchipInterpolator(y, x)(yy), yy, arc(y, x, s)])
        for j, r in enumerate(np.array(cols).T):
            w.writerow([name, j, *np.round(r, 4)])
