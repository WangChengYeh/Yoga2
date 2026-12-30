from quality import *

a, b = [json.load(open(f"C{k}/points.json")) for k in [8, 9]]
assert (
    a["restHash"] == b["restHash"]
    and a["drift"] == b["drift"] == 0
    and a["final"] == b["final"]
)
m = np.loadtxt("left.csv", delimiter=",", skiprows=1)
print(abs(m[:, 2:] - m[:, 1, None]).mean(0))
s = "<meta charset=utf-8><style>body{margin:24px;background:#edf2f4;font:20px system-ui;color:#193748}main{display:flex;gap:10px}section{width:372px;height:690px;position:relative;overflow:hidden;background:#dce2e3}header{text-align:center;color:white;padding:10px;font-weight:bold}img{position:absolute;left:-720px;top:-1592px;width:1400px}</style><h2>BODY LAB　／　左膝放大　·　同角度原始渲染</h2><main>"
svg = ""
for k, c in [(8, "#736a9e"), (9, "#008479")]:
    s += f'<div><header style="background:{c}">Luna　C{k}</header><section><img src="C{k}/sheet.png"></section></div>'
    y, e = edges(k)
    for x in e:
        pts = " ".join(f"{8*(i-280)},{8*(j-263)}" for i, j in zip(x, y))
        svg += (
            f'<polyline points="{pts}" stroke="{c}" fill="none" stroke-width="3" stroke-dasharray="'
            + ("8 4" if k == 8 else "none")
            + '"/>'
        )
s += (
    '<div><header style="background:#234254">內外輪廓　／　紫 C8　綠 C9</header><section><svg width="372" height="690">'
    + svg
    + "</svg></section></div></main><p>同一鏡頭、同一動作　　大腿 22.3°　／　小腿 4.9°　　右圖沿渲染外緣取樣，紫色虛線為修正前。</p>"
)
open("zoom.html", "w").write(s)
