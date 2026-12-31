"""Render a static contact sheet of the four measured front views."""
import sys,base64
from pathlib import Path
from compare_views import read,chin,corner,face,part,MM

before,after,out=map(Path,sys.argv[1:])
page="""<!doctype html><meta charset="UTF-8"><style>
*{box-sizing:border-box}body{margin:0;background:#ecf1f3;color:#172e3d;font:26px "PingFang TC",sans-serif;padding:30px}
h1{margin:0;font-size:38px}header{display:flex;justify-content:space-between;align-items:center;height:67px}
article{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
section{background:white}b{display:flex;justify-content:space-between;padding:9px 22px;background:#495775;color:white;height:56px}
section+section b{background:#006d66}
div{height:320px;overflow:hidden;position:relative}img{width:1500px;position:absolute;left:50%;margin-left:-750px;top:-1140px}
footer{margin-top:14px;font-size:21px}</style>
<header><h1>LUNA　/　V6 下顎與嘴角</h1><span>正面嘴寬　/　下顎轉角</span></header>"""
for name,label in [('rest','閉嘴'),('normal','一般說話 0.45'),('emphasis','重音 0.60'),('smile','微笑露齒')]:
    page+='<article>'
    for tag,root in [('C9 原版',before),('J3b 內收',after)]:
        d=root/name
        deg=corner(chin(read(str(d/'depth-0.png'))))
        pts=face(part(read(str(d/'near-0.png'))))
        width=abs(pts[291,0]-pts[61,0])/MM
        img=base64.b64encode((d/'near-0.png').read_bytes()).decode()
        page+=f'<section><b>{label}　{tag}<span>{width:.1f} mm　{deg:.1f}°</span></b><div><img src="data:image/png;base64,{img}"></div></section>'
    page+='</article>'
out.write_text(page+'<footer>同鏡頭、同尺寸。嘴寬為 MediaPipe 嘴角水平投影，下顎轉角取深度輪廓前後各 8 mm。</footer>')
