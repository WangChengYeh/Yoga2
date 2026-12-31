"""Compose the actual Three.js renders at equal scales in Chrome."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os,sys,subprocess
root=Path(sys.argv[1]).resolve()
chrome=os.getenv("CHROMIUM_BIN","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
def render(name,html,w,h):
    page=root/(name+'.html')
    page.write_text('<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;background:#eff2f4;color:#173343;font:24px "PingFang TC",sans-serif;padding:20px}header{height:65px;font-size:32px;font-weight:bold}main{display:grid;gap:8px;grid-template-columns:144px 720px 720px}b{display:grid;place-items:center;background:#29445a;color:white;min-height:48px}b:nth-child(3){background:#00766d}div{position:relative;overflow:hidden;width:720px;height:270px}img{position:absolute}section{display:flex;gap:6px}section img{position:static;width:440px}article{text-align:center;background:white}</style>'+html)
    with TemporaryDirectory() as profile:
        png=root/(name+'.png')
        png.unlink(missing_ok=True)
        result=subprocess.run([chrome,'--headless','--disable-gpu','--no-first-run','--hide-scrollbars','--user-data-dir='+profile,'--window-size=%s,%s'%(w,h),'--screenshot='+str(root/(name+'.png')),page.as_uri()],check=False)
        # Chrome on macOS can return 2 during shutdown after writing a complete screenshot.
        if result.returncode not in (0,2) or not png.exists():
            result.check_returncode()
        from PIL import Image
        with Image.open(png) as image:
            assert image.size==(w,h)
            image.verify()
for pose,label in [('stand','站姿'),('up','雙手舉高')]:
    html=f'<header>LUNA　/　{label}　 ·　 衣物邊緣近拍</header><main><b>部位</b><b>修正前　J3b</b><b>修正後　#3009</b>'
    for name,side,x,y,scale in [('右袖口','front',-129,1295,1.05),('左袖口','front',129,1295,1.05),('前下襬','front',0,1135,.85),('後下襬','back',0,1135,.85),('前褲頭','front',0,1042,.85),('後褲頭','back',0,1042,.85)]:
        html+=f'<b>{name}</b>'
        for folder in ('base','one'):
            left=360-(840+4*x)*scale
            top=135-(840+4*(1140-y+(13 if pose=='up' else 0)))*scale
            html+=f'<div><img style="width:{1680*scale}px;left:{left}px;top:{top}px" src="{folder}/{pose}-{side}.png"></div>'
    render(pose,html+'</main>',1640,1821)
html='<header>LUNA　/　換裝檢查</header><section>'
for name,label in [('track-pants','長褲'),('striped-tee','條紋'),('star-tee','星星')]:
    html+=f'<article><b>{label}</b><img src="one/{name}.png"></article>'
render('wear',html+'</section>',1372,855)
