const fs=require('fs'),a=require('./luna-balanced-v11.json'),p=[[238,656],[396,681],[495,698],[591,698],[692,681],[851,656]],x=p.map(t=>t[0]),y=a.levels,w=x[5]-x[0],h=y[3]-y[0],c=(x[5]+x[0])/2

const eye=(x[2]-x[1]+x[4]-x[3])/2
a.five=x.slice(1).map((v,i)=>(v-x[i])/eye)
a.width=w/eye
const cheek=a.points[5][0]-a.points[0][0]
fs.writeFileSync('v11-canthus.json',JSON.stringify({source:'https://cosmoderma.org/canons-of-ideal-facial-dimensions-and-facial-beauty/',image:'luna-balanced-v11.png',manual_estimates_px:p,mean_eye_px:eye,fifths:a.five,ear_span_in_eyes:a.width,cheek_span_px:cheek},null,2))
let s='<svg xmlns="http://www.w3.org/2000/svg" width="1086" height="1448" style="font-family:PingFang TC,sans-serif"><image width="1086" height="1448" href="data:image/png;base64,'+fs.readFileSync('luna-balanced-v11.png').toString('base64')+'"/>'
let dark='#123640',teal='#006e71',orange='#c24a17',gold='#ffcd47'
function box(x,y,w,h){s+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="13" fill="'+dark+'"/>'}
function t(x,y,v,n=26,col='white'){s+='<text text-anchor="middle" font-weight="600" x="'+x+'" y="'+y+'" font-size="'+n+'" fill="'+col+'">'+v+'</text>'}
function l(x,y,u,v,col=teal,d='',b=2){s+='<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+col+'" stroke-width="'+b+'" stroke-dasharray="'+d+'"/>'}
box(218,296,650,94)
a.five.forEach((v,i)=>{let m=(x[i]+x[i+1])/2;t(m,333,['耳至眼尾','眼寬','眼距','眼寬','耳至眼尾'][i],23);t(m,371,v.toFixed(2),28,i===2?gold:'white')})
for(let i=0;i<6;i++){let q=x[0]+w*i/5;l(q,390,q,820,orange,'7 6');l(x[i],390,x[i],820)}
for(let i=1;i<3;i++)l(190,y[0]+i*h/3,892,y[0]+i*h/3,orange,'8 5')
y.forEach((v,i)=>{l(155,v,925,v);box(20,v-25,160,50);t(100,v+9,['髮際估值','眉頭中心','鼻底','下巴'][i]);if(i<3){let m=(v+y[i+1])/2;box(873,m-47,185,94);t(965,m-8,['上庭','中庭','下庭'][i]);t(965,m+29,a.thirds[i]+'%',29)}})
for(let j of [-1,1]){let u=c+j*h/3.236;l(u,y[0],u,y[3],gold,'14 5 3 5',3)}
for(let [i,j] of [[1,2],[4,3]]){let [u,v]=p[i],[z,b]=p[j],ang=Math.atan2(b-v,Math.abs(u-z))*180/Math.PI;l(u,b,z,b,dark,'4 3');l(u,v,z,b,'#a22060','',3);box((u+z)/2-40,736,80,43);t((u+z)/2,766,ang.toFixed(1)+'°',24)}
for(const [u,v] of p)s+='<circle cx="'+u+'" cy="'+v+'" r="4" fill="white" stroke="#123640" stroke-width="2"/>'
box(55,1100,976,295)
t(543,1153,'Luna V11　｜　五眼校訂版',35)
t(543,1204,'綠實線  人工估位　　橘虛線  三庭與五眼均分　　紫線  眼尾角度',25)
t(543,1255,'耳廓外緣間距 '+a.width.toFixed(2)+' 個眼寬　　眼距 '+a.five[2].toFixed(2)+' 個眼寬',27)
t(543,1308,'金色點畫線　固定臉長，按 1.618 推算的參考臉寬',28,gold)
t(543,1360,'臉長 ÷ 臉頰寬 = '+(h/cheek).toFixed(3)+'　　耳廓部分遮擋，外段為估值',26)
fs.writeFileSync('v11-canthus.svg',s+'</svg>')
