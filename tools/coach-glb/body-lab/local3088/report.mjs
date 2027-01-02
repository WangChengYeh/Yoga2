// Lay out the unretouched WebGL shots from views.cjs at identical scale.
import { writeFileSync,readFileSync,rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
const [base,dest]=process.argv.slice(2);
const html=join(tmpdir(),'shorts-'+process.pid+'.html');
const details=[
 ['左下巴 45°','chin45',446,208,2],
 ['胯下弧線','hip0',377,226,2],
 ['內側褲口','hip0',270,388,1.6],
 ['側面前緣','hip90',235,205,1.65],
 ['樹式','y1-tree0',302,310,2],
 ['前彎','y1-fold90',630,328,1.9]
];
let content='<meta charset="utf-8"><style>body{font:600 18px system-ui;background:#fafafa;color:#173646;margin:16px}section{display:grid;grid-template-columns:120px 420px 420px;gap:5px;align-items:center}div{height:155px;overflow:hidden;position:relative}img{position:absolute}b{color:white;background:#29475a;padding:6px;text-align:center}</style><section><strong>LAB 3088</strong><b>Sport 01　修改前</b><b style="background:#087569">Luna　修改後</b>';
for(const [label,key,x,y,s] of details){
 content+='<span>'+label+'</span>';
 for(const folder of ['before','after']){
  const data=readFileSync(join(base,folder,key+'.png')).toString('base64');
  content+='<div><img style="width:'+750*s+'px;left:'+(210-x*s)+'px;top:'+(78-y*s)+'px" src="data:image/png;base64,'+data+'"></div>';
 }
}
writeFileSync(html,content+'</section>');
try { execFileSync(process.env.CHROMIUM_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless','--no-first-run','--disable-gpu','--user-data-dir='+html+'.profile','--window-size=1002,1035','--hide-scrollbars','--screenshot='+resolve(dest),pathToFileURL(html).href],{stdio:'ignore'});
} finally {
  rmSync(html,{force:true});
  rmSync(html+'.profile',{recursive:true,force:true});
}
