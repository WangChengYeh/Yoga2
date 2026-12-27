/* global __dirname */
const process = require("node:process");
const fs=require('fs'),{execFileSync}=require('node:child_process')
const s=fs.readFileSync('tools/coach-glb/render_views.mjs','utf8')
const tmp='tools/coach-glb/.faceviews-'+process.pid+'.mjs'
const code=s.slice(0,s.indexOf('for (const [n, d] of Object.entries({ ...angles')).replace('W = 900, H = 1200','W = 1320, H = 1520').replace('-.15, .15, .2, -.2','-.165, .165, .19, -.19').replaceAll('1.55','1.518')+`
const panel=document.createElement('canvas');panel.width=W*3+24;panel.height=H+132
const ctx=panel.getContext('2d');ctx.fillStyle='#f9f8f4';ctx.fillRect(0,0,panel.width,panel.height)
for(const [i,[name,deg,shift,label]] of [['front',0,0,'正面   0°'],['angle',45,-.016,'斜側面   45°'],['side',90,-.034,'側面   90°']].entries()){
 cam.left=-.165+shift;cam.right=.165+shift;cam.updateProjectionMatrix()
 shoot(name,app,deg)
 const left=i*(W+12)
 ctx.drawImage(renderer.domElement,left,132)
 ctx.fillStyle='#163f47';ctx.font='600 50px "PingFang TC", sans-serif';ctx.textAlign='center'
 ctx.fillText(label,left+W/2,84)
}
shots['Luna-V5-head']=panel.toDataURL('image/png')
`+s.slice(s.indexOf('window.result = { shots };'))
fs.writeFileSync(tmp,code,{flag:'wx'})
try{execFileSync(process.execPath,[tmp,__dirname+'/Luna-depth-v5.glb',__dirname+'/head'],{stdio:'inherit'})}finally{fs.unlinkSync(tmp)}
