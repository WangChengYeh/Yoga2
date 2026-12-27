const fs=require('fs'),a=require('./luna-v14.json')
let s='<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1160" style="font-family:PingFang TC,sans-serif"><rect width="1800" height="1160" fill="#17383c"/>'
function t(x,y,v,n=28){s+='<text x="'+x+'" y="'+y+'" fill="white" text-anchor="middle" font-size="'+n+'">'+v+'</text>'}
for(let i=0;i<3;i++){
let x=300+i*600,k=425/(i?530.79:445),top=550-k*(i?745:748),left=x-k*(i?548:455)
t(x,50,['原始 Luna  GLB','原始模型圖生圖','等分與黃金比例參考線'][i])
s+='<svg x="'+(i*600+3)+'" y="80" width="594" height="920"><image x="'+(left-i*600-3)+'" y="'+(top-80)+'" width="'+(k*(i?1086:900))+'" height="'+(k*(i?1448:1200))+'" href="data:image/png;base64,'+fs.readFileSync(i?'luna-v14.png':'front.png').toString('base64')+'"/></svg>'
if(i==2){
function l(x,y,u,v,b){s+='<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+(b?'#005d62':'#cf5d0d')+'" stroke-width="2.5" stroke-dasharray="'+(b?'none':'8 5')+'"/>'}
for(let j=0;j<4;j++){let y=top+k*a.levels[j],z=top+k*426+425*1.618*j/3;l(x-277,y,x+277,y,true);l(x-277,z,x+277,z,false)}
for(let j=0;j<6;j++){let u=left+k*a.manual_x[j],v=left+k*(217+656*j/5);l(u,355,u,680,true);l(v,355,v,680,false)}
}
t(x,1055,['臉長寬比  1.221','臉長寬比  1.459','綠實線為估值，橘虛線為目標'][i])
}
t(900,1120,'統一臉頰寬度與眼線高度　｜　目標以髮際為起點，臉長為臉頰寬的 1.618 倍，兩耳之間分五等份',25)
fs.writeFileSync('luna-match.svg',s+'</svg>')
