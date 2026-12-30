"""Historical comparison only. No design targets or acceptance checks."""

import csv
from pathlib import Path

# Leung, Lam & Sze (2001), Results, Table 2. Published group means in inches.
HONG_KONG = {"港姐冠軍": (33.7, 23.3, 34.4), "最上鏡小姐": (33.5, 23.5, 34.8)}
HK_SOURCE = "https://doi.org/10.1080/106402601753454903"


def reference_tables(data):
    def values(bust, waist, hip):
        return [f"{v:.1f}" for v in (bust, waist, hip)] + [f"{waist / hip:.3f}"]

    def cm(part):
        return data["cuts"][part]["girth"] / 10

    pageant = [["組別", "胸圍 cm", "腰圍 cm", "臀圍 cm", "腰臀比"]]
    pageant.append(["Luna", *values(cm("胸點"), cm("腰"), cm("臀峰"))])
    for label, inches in HONG_KONG.items():
        pageant.append([label, *values(*(v * 2.54 for v in inches))])
    thigh = [
        ["部位", "Luna 左", "Luna 右", "香港小姐研究"],
        ["大腿中段圍 cm", f"{cm('左大腿'):.1f}", f"{cm('右大腿'):.1f}", "未提供"],
    ]
    taiwan = [
        pageant[0],
        ["劉琦（報導）", *values(34 * 2.54, 25 * 2.54, 36 * 2.54)],
        ["Anita Huang（自述）", *values(34 * 2.54, 25 * 2.54, 35 * 2.54)],
    ]
    legs = [["照片 / E3", "大腿 70%", "大腿 90%", "膝", "小腿 30%"]]
    with (Path(__file__).parent / "data/tw-asia/widths.csv").open(encoding="utf8") as f:
        measurements = {(r["id"], r["metric"]): r for r in csv.DictReader(f)}
    for key, name in zip(
        ("tw02", "tw07", "tw08", "tz", "rose", "ji"),
        ("2025 02", "2023 07", "2023 08", "周子瑜", "Rosé", "Jisoo"),
    ):
        row = [name]
        for metric in ("thigh70", "thigh90", "knee", "calf30"):
            r = measurements[key, metric]
            row.append((r["photo_index"] or "—") + " / " + r["luna_index"])
        legs.append(row)
    return {
        "taiwan": taiwan,
        "legs": legs,
        "pageant": pageant,
        "thigh": thigh,
        "hk_url": HK_SOURCE,
    }


def write_references(data, out):
    refs = reference_tables(data)
    with (out / "references.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["GLB SHA-256", data["sha256"]])
        w.writerow(
            [
                "香港小姐 1987–2000，10 屆共 192 名準決賽選手有三圍資料，得獎組腰臀比用平均圍度相除",
                HK_SOURCE,
            ]
        )
        w.writerows(refs["pageant"])
        w.writerow([])
        w.writerows(refs["thigh"])

        w.writerow([])
        w.writerow(
            [
                "台灣個別資料，非統計均值",
                "https://style.udn.com/style/story/8065/970170",
                "https://www.showgirl.com.tw/card/S0002452",
            ]
        )
        w.writerows(refs["taiwan"])
        w.writerow(
            [
                "固定 E3 站姿，真人與 E3 各自大腿中段寬為 100。來源見 data/tw-asia/sources.csv"
            ]
        )
        w.writerows(refs["legs"])
