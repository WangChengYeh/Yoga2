const fs=require('fs')
let s=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1120" style="font-family:PingFang TC,sans-serif"><defs>
<radialGradient id="skin" cx=".5" cy=".39" r=".61"><stop stop-color="#fff2dd"/><stop offset=".69" stop-color="#f7d0b9"/><stop offset="1" stop-color="#cb8e78"/></radialGradient>
<linearGradient id="hair" x2=".4" y2="1"><stop stop-color="#201c25"/><stop offset=".4" stop-color="#513636"/><stop offset="1" stop-color="#211923"/></linearGradient>
<radialGradient id="iris"><stop stop-color="#251a20"/><stop offset=".7" stop-color="#78503d"/><stop offset="1" stop-color="#211823"/></radialGradient>
<radialGradient id="blush"><stop stop-color="#ec847a" stop-opacity=".42"/><stop offset="1" stop-color="#eb827b" stop-opacity="0"/></radialGradient>
<g id="eye"><path d="M-52 -8 Q-13 -47 40 -5 Q5 -25 -52 -8" fill="#b67769"/><path d="M-50 -8 Q1 -43 50 8 Q-5 23 -50 -8" fill="#fff9f4"/><clipPath id="lid"><path d="M-50 -8 Q1 -43 50 8 Q-5 23 -50 -8"/></clipPath><g clip-path="url(#lid)"><circle cy="-3" r="21" fill="url(#iris)"/><circle cy="-4" r="11" fill="#211820"/><circle cx="-7" cy="-10" r="4" fill="white"/></g><path d="M-57 -14 Q-49 -10 -39 -17 Q10 -45 50 8 Q5 -36 -44 -5Z" fill="#321e26"/><path d="M-50 -8 Q-5 23 50 8" fill="none" stroke="#94584f" stroke-width="1.6"/><path d="M-67 -48 Q-31 -79 42 -52 L49 -42 Q-23 -65 -67 -48" fill="#503232"/></g></defs>
<rect width="1600" height="1120" fill="#f8f4ed"/>`
function t(x,y,m,n=27,col='#193f43'){s+='<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+n+'" font-weight="600" fill="'+col+'">'+m+'</text>'}
t(800,58,'五眼比例  ｜  固定耳廓間距，改變眼寬與眼距',38)
for(let i=0;i<2;i++){
s+='<g transform="translate('+(400+800*i)+' 0)">'
t(0,112,i?'嚴格五等分':'Luna V11 估計比例',32)
s+='<g transform="translate(0 595)">'
s+=`<ellipse cy="-330" rx="139" ry="106" fill="url(#hair)"/><ellipse cy="-60" rx="295" ry="321" fill="url(#hair)"/><path d="M-107 170L-124 340H124L107 170" fill="#dca38d"/>`
for(let k of [-1,1])s+='<g transform="scale('+k+' 1)"><path d="M222 0 Q308 -97 306.5 -32 C306.5 37 263 136 225 119Z" fill="#e4aa94"/><path d="M261 17 Q309 -57 275 36 L248 87" fill="#b87568"/><circle cx="251" cy="107" r="13" fill="#fff7e6" stroke="#b1896b" stroke-width="3"/></g>'
s+=`<path d="M0 -260 C-126 -252 -243 -216 -248 -56 C-251 45 -215 163 -167 225 Q-66 353 0 353 Q66 353 167 225 C215 163 251 45 248 -56 C243 -216 126 -252 0 -260" fill="url(#skin)"/>`
for(let k of [-1,1]){
let d=i?122.6:(k<0?97.5:98.5),w=i?122.6:(k<0?99:101)
s+='<g transform="scale('+(-k)+' 1)"><ellipse cx="-148" cy="83" rx="95" ry="64" fill="url(#blush)"/><path d="M-267 -13 Q-309 -314 0 -327 L0 -260 Q-210 -237 -245 -4Z" fill="url(#hair)"/><path d="M-38 129 Q-77 126 -27 47 Q-56 116 -38 129" fill="#cd8c7c"/><path d="M-39 131 Q-30 120 -14 134 Q-29 128 -39 134" fill="#844d44"/></g><use href="#eye" transform="translate('+(k*d)+' 0) scale('+(-k*w/100)+' '+(w/100)+')"/>'
}
s+='<path d="M-83 204 Q-37 195 -17 191 L0 196 L17 191 Q37 195 83 204 Q0 271 -83 204" fill="#c47170"/><path d="M-83 204 Q0 218 83 204 Q0 225 -83 204" fill="#803943"/><path d="M-29 223 Q0 228 29 223" stroke="#f4aaa3" stroke-width="5" fill="none"/>'
let xs=i?[-306.5,-183.9,-61.3,61.3,183.9,306.5]:[-306.5,-147,-48,48,149,306.5]
for(let j=0;j<6;j++){
let u=xs[j];s+='<path d="M'+u+' -198V76" stroke="#087776" stroke-width="2" stroke-dasharray="6 4"/>'
if(j<5){let m=(u+xs[j+1])/2;s+='<rect x="'+(m-43)+'" y="-238" width="86" height="40" rx="8" fill="#16484a"/>';t(m,-209,i?'1.00':['1.58','0.99','0.96','1.01','1.59'][j],24,'white')}
}
s+='</g>';t(0,1010,i?'平均眼寬 122.6　｜　眼距 122.6':'平均眼寬 100　｜　眼距 96',27);s+='</g>'
}
t(800,1080,'等比例繪圖示意　·　兩耳外緣間距均為 613 單位　·　右圖眼寬增加 22.6%，眼距增加 27.7%',25)
fs.writeFileSync('fifths-demo.svg',s+'</svg>')
