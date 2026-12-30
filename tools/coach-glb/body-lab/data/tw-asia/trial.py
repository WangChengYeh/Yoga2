from pathlib import Path
import csv

rows = list(csv.reader(open("trial.csv")))[1:]
bend = [l.split() for l in open("stations.txt")]
with open("flex.csv", "w") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["model", "time_side", "station_pct", "projected_mm"])
    for i, l in enumerate(bend):
        w.writerow([*l[:2], 50 + 10 * (i % 5), l[3]])
for title, name, views in [
    ("站姿　｜　髖到膝的收窄曲線", "static", ["front", "diag", "side"]),
    ("戰士二式　｜　左右彎膝", "warrior", ["bent", "other"]),
]:
    page = (
        "<meta charset=utf-8><style>body{background:#fafafa;color:#14354a;font:23px PingFang TC;margin:18px}h2{margin:5px}table{width:100%;text-align:center;table-layout:fixed}th{background:#184153;color:white;padding:7px}img{width:100%;display:block}td{padding:1px}p{margin:8px}</style><h2>LUNA　/　"
        + title
        + '</h2><table><tr><th>E3　原版</th><th>B1　第一輪</th><th style="background:#087c76">C1　02 號站姿版</th></tr>'
    )
    for j, v in enumerate(views):
        page += (
            "<tr>"
            + "".join(f'<td><img src="{k}/{v}.png"></td>' for k in ["E3", "B1", "C1"])
            + "</tr>"
        )
        if name == "warrior":
            page += (
                "<tr>"
                + "".join(
                    "<td>"
                    + " → ".join(f"{float(l[3]):.1f}" for l in bend[i : i + 5])
                    + "</td>"
                    for i in range(j * 5, 30, 10)
                )
                + "</tr>"
            )
    page += "</table>"
    if name == "static":
        page += "<p>由上而下為正面、45°、側面。左腿髖至膝 60% 處，厚度由 167.0 → 159.1 → 158.1 mm。</p>"
    else:
        page += "<p>上排左腿 19.5 秒，下排右腿 54.5 秒。由髖至膝 50%、60%、70%、80%、90% 的投影寬度（mm）。</p>"
    Path(name + ".html").write_text(page)
