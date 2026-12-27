/* global __dirname */
const process = require("node:process");
const fs=require('fs'),{execFileSync}=require('node:child_process')
const s=fs.readFileSync('tools/coach-glb/render_views.mjs','utf8')
const tmp='tools/coach-glb/.faceviews-'+process.pid+'.mjs'
const code=s.slice(0,s.indexOf('for (const [n, d] of Object.entries({ ...angles')).replace('W = 900, H = 1200','W = 1320, H = 1520').replace('-.15, .15, .2, -.2','-.165, .165, .19, -.19').replaceAll('1.55','1.518')+`

for (const [name,a,b] of [['idle',0,1],['small',.3,.725],['mid',.45,.6875],['big',.6,.65],['peak',.8,.6],['test',1,0]]){
 app.traverse(o=>{if(o.morphTargetInfluences){o.morphTargetInfluences[0]=a;o.morphTargetInfluences[1]=b;}})
 shoot(name,app,0)
}
`+s.slice(s.indexOf('window.result = { shots };'))
fs.writeFileSync(tmp,code,{flag:'wx'})
try{execFileSync(process.execPath,[tmp,__dirname+'/Luna-arc-v6.glb',__dirname+'/mouth'],{stdio:'inherit'})}finally{fs.unlinkSync(tmp)}
