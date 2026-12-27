const fs=require('fs'),a=require('./luna-balanced-v11.json'),p=a.points,x=p.map(t=>t[0]),y=a.levels,w=x[5]-x[0],h=y[3]-y[0],c=(x[5]+x[0])/2
let s='<svg xmlns="http://www.w3.org/2000/svg" width="1086" height="1448" style="font-family:PingFang TC,sans-serif"><image width="1086" height="1448" href="data:image/png;base64,'+fs.readFileSync('luna-balanced-v11.png').toString('base64')+'"/>'
let dark='#123640',teal='#006e71',orange='#c24a17',gold='#ffcd47'
function box(x,y,w,h){s+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="13" fill="'+dark+'"/>'}
function t(x,y,v,n=26,col='white'){s+='<text text-anchor="middle" font-weight="600" x="'+x+'" y="'+y+'" font-size="'+n+'" fill="'+col+'">'+v+'</text>'}
function l(x,y,u,v,col=teal,d='',b=2){s+='<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="'+col+'" stroke-width="'+b+'" stroke-dasharray="'+d+'"/>'}
box(267,296,557,94)
a.five.forEach((v,i)=>{let m=(x[i]+x[i+1])/2;t(m,333,['外側','眼寬','眼距','眼寬','外側'][i],23);t(m,371,v.toFixed(2),28,i===2?gold:'white')})
for(let i=0;i<6;i++){let q=x[0]+w*i/5;l(q,390,q,820,orange,'7 6');l(x[i],390,x[i],820)}
for(let i=1;i<3;i++)l(190,y[0]+i*h/3,892,y[0]+i*h/3,orange,'8 5')
y.forEach((v,i)=>{l(155,v,925,v);box(20,v-25,160,50);t(100,v+9,['髮際估值','眉頭中心','鼻底','下巴'][i]);if(i<3){let m=(v+y[i+1])/2;box(873,m-47,185,94);t(965,m-8,['上庭','中庭','下庭'][i]);t(965,m+29,a.thirds[i]+'%',29)}})
for(let j of [-1,1]){let u=c+j*h/3.236;l(u,y[0],u,y[3],gold,'14 5 3 5',3)}
for(let [i,j] of [[1,2],[4,3]]){let [u,v]=p[i],[z,b]=p[j],ang=Math.atan2(b-v,Math.abs(u-z))*180/Math.PI;l(u,b,z,b,dark,'4 3');l(u,v,z,b,'#a22060','',3);box((u+z)/2-40,736,80,43);t((u+z)/2,766,ang.toFixed(1)+'°',24)}
box(55,1100,976,295)
t(543,1153,'Luna V11　｜　三庭五眼與黃金比例',35)
t(543,1204,'綠實線  實測分界　　橘虛線  三庭與五眼均分　　紫線  眼尾角度',25)
t(543,1255,'臉寬 '+a.width.toFixed(2)+' 個眼寬　　眼距 '+a.five[2].toFixed(2)+' 個眼寬　　眼尾目標 5–8°',27)
t(543,1308,'金色點畫線　固定臉長，按 1.618 推算的參考臉寬',28,gold)
t(543,1360,'實測臉長 ÷ 臉寬 = '+(h/w).toFixed(3)+'　　髮際線與眼角位置為估值',26)
fs.writeFileSync('v11-guides.svg',s+'</svg>')
