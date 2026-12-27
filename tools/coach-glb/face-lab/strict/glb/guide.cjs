const fs=require('fs'),a=require('./front.json'),p=a.points,y=a.levels,w=p[5][0]-p[0][0]
let s='<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1400" style="font-family:PingFang TC,sans-serif"><rect width="1800" height="1400" fill="#103c42"/>'
function t(x,y,v,n=28,c='white'){s+='<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+n+'" fill="'+c+'">'+v+'</text>'}
function l(x,y,u,v,c='#006b70',d='none',b=2){s+='<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+c+'" stroke-width="'+b+'" stroke-dasharray="'+d+'"/>'}
function label(x,y,v,width=156){s+='<rect x="'+(x-width/2)+'" y="'+(y-24)+'" width="'+width+'" height="48" rx="9" fill="#103c42"/>';t(x,y+9,v,25)}
for(let i=0;i<2;i++){
t(450+900*i,52,i?'三庭五眼與臉長寬比':'Luna　｜　GLB 正面渲染',33)
s+='<image x="'+(i*900)+'" y="80" width="900" height="1200" href="data:image/png;base64,'+fs.readFileSync('front.png').toString('base64')+'"/>'
}
s+='<g transform="translate(900 80)">'
const manual=[[210,618],[307,635],[404,646],[499,645],[593,635],[689,615]]
const span=manual.slice(1).map(([u],j)=>u-manual[j][0])
fs.writeFileSync('five.json',JSON.stringify({estimated:manual,px:span,ratios:span.map(v=>v/95.5)}))
for(let i=0;i<=5;i++){
let x=210+i*96;l(x,294,x,739,'#c85418','8 5',2.6)
if(i<5)label(x+48,264,span[i]+' px',92)
}
label(450,194,'五眼估值　｜　目標每段 96 px',390)
for(let i=0;i<4;i++){
let h=y[i];l(144,h,750,h);label(81,h,['髮際估值','眉頭中心','鼻底','下巴'][i],145)
if(i<3)label(801,(h+y[i+1])/2,['上','中','下'][i]+' '+a.thirds[i].toFixed(2)+'%',174)
}
for(const [u,v] of manual)s+='<circle cx="'+u+'" cy="'+v+'" r="4" stroke="#143941" stroke-width="2" fill="white"/>';for(let [i,j] of [[1,2],[4,3]]){
let [x,b]=p[i],[u,v]=p[j];l(x,b,u,v,'#a2185c','none',3);l(x,v,u,v,'#a2185c','4 3')
label((x+u)/2,710,(Math.atan2(v-b,Math.abs(x-u))*180/Math.PI).toFixed(1)+'°',80)
}
for(let k of [0,5]){let [u,v]=p[k];l(u,v,u,1105,'#846321','10 5');s+='<circle cx="'+u+'" cy="'+v+'" r="5" fill="#846321"/>'}
l(p[0][0],1100,p[5][0],1100,'#846321');label(450,1100,'臉頰寬 '+w.toFixed(1)+' px',255)
label(450,1170,'臉長 '+(y[3]-y[0]).toFixed(1)+' ÷ '+w.toFixed(1)+' ≈ '+a.ratio.toFixed(3),478)
s+='</g>'
t(900,1328,'綠線　偵測的三庭分界　　　橘虛線　五眼設計格線　　　紫線　眼角斜度　　　褐線　臉頰寬度')
t(900,1373,'白點為手動估位，紫線為 MediaPipe 眼角連線。髮際與耳廓部分遮擋，數值只適用這張正面圖。',24,'#cfebe4')
fs.writeFileSync('guide.svg',s+'</svg>')
