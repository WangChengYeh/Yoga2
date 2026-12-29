"""Historical comparison only. No design targets or acceptance checks."""

import csv

# Leung, Lam & Sze (2001), Results, Table 2. Published group means in inches.
HONG_KONG = {"港姐冠軍": (33.7, 23.3, 34.4), "最上鏡小姐": (33.5, 23.5, 34.8)}
HK_SOURCE = "https://doi.org/10.1080/106402601753454903"
CDC_SOURCE = "https://stacks.cdc.gov/view/cdc/5147/cdc_5147_DS1.pdf#page=43"


def reference_tables(data):
    def values(bust, waist, hip):
        return [f"{v:.1f}" for v in (bust, waist, hip)] + [f"{waist / hip:.3f}"]

    def cm(part):
        return data["cuts"][part]["girth"] / 10

    pageant = [["組別", "胸圍 cm", "腰圍 cm", "臀圍 cm", "腰臀比"]]
    pageant.append(["Luna", *values(cm("胸點"), cm("腰"), cm("臀峰"))])
    for label, inches in HONG_KONG.items():
        pageant.append([label, *values(*(v * 2.54 for v in inches))])
    # NHANES 2003–06, Table 40, women aged 20–29, all groups combined.
    thigh = [
        ["大腿中段 cm", "Luna 左", "Luna 右", "平均", "P25", "中位數", "P75"],
        ["美國女性 20–29 歲", f"{cm('左大腿'):.1f}", f"{cm('右大腿'):.1f}",
         "52.9", "47.3", "51.5", "57.0"],
    ]
    return {"pageant": pageant, "thigh": thigh, "hk_url": HK_SOURCE, "cdc_url": CDC_SOURCE}


def write_references(data, out):
    refs = reference_tables(data)
    with (out / "references.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["GLB SHA-256", data["sha256"]])
        w.writerow(["香港小姐 1987–2000，10 屆共 192 名準決賽選手有三圍資料，得獎組腰臀比用平均圍度相除", HK_SOURCE])
        w.writerows(refs["pageant"])
        w.writerow([])
        w.writerow(["NHANES 2003–2006 表 40，667 名美國女性，量測定位與模型不同，僅供參考", CDC_SOURCE])
        w.writerows(refs["thigh"])
