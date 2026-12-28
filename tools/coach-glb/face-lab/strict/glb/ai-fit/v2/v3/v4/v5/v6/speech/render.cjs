/* global __dirname */
const process = require("node:process");
const fs=require('node:fs'),{execFileSync}=require('node:child_process')
const s=fs.readFileSync('tools/coach-glb/render_views.mjs','utf8')
const tmp='tools/coach-glb/.v6talk-'+process.pid+'.mjs'
const timeline=fs.readFileSync(__dirname+'/timeline.json','utf8')
const code=s.slice(0,s.indexOf('for (const [n, d] of Object.entries({ ...angles')).replace('W = 900, H = 1200','W = 960, H = 1080').replace('-.15, .15, .2, -.2','-.20, .20, .225, -.225').replace('0xe3e4e2','0xeceae6')+`
import {createMouthMotion,SYLLABLES_A_SECOND} from './coach/watch/mouth.js';
const coach=app.children[0],mouth=createMouthMotion(coach),head=coach.getObjectByName('Head'),base=head.quaternion.clone();
if(!mouth.supported || coach.userData.yoga2CoachLook!=='luna-soft-v1')throw Error('Luna profile missing');
for(const side of ['Left','Right']){
 const arm=coach.getObjectByName(side+'Arm')
 const parent=arm.parent.getWorldQuaternion(new THREE.Quaternion())
 const bend=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),side==='Left'?-1.36:1.36)
 arm.quaternion.premultiply(parent.clone().invert().multiply(bend).multiply(parent))
}
const backdrop=document.createElement('canvas');backdrop.width=W;backdrop.height=H
const bg=backdrop.getContext('2d'), grad=bg.createLinearGradient(0,0,W,H)
grad.addColorStop(0,'#ede8dd');grad.addColorStop(.50,'#e1e8e2');grad.addColorStop(1,'#aecbc6')
bg.fillStyle=grad;bg.fillRect(0,0,W,H)
const tex=new THREE.CanvasTexture(backdrop);tex.colorSpace=THREE.SRGBColorSpace;app.background=tex
const tl=${timeline};
const layer=document.createElement('canvas');layer.width=W;layer.height=H;
const ctx=layer.getContext('2d');
window.draw=(i)=>{
 const t=i/30, line=tl.lines.find(l=>t>=l.start && t<l.end)
 const text=line?.text||'',n=Math.max(0,[...text].length-1)
 const elapsed=line?(t-line.start)*n/((line.end-line.start)*SYLLABLES_A_SECOND):0
 mouth.setSpeech(!!line,elapsed,text,t)
 const nod=Math.exp(-(((t-1.22)/.24)**2))+.8*Math.exp(-(((t-9.44)/.26)**2))
 const breath=Math.exp(-(((t-6.63)/1.04)**2))
 head.quaternion.copy(base);head.rotateY(.046*Math.sin(1.18*t)+.023*Math.sin(.57*t));head.rotateX(.048*nod-.022*breath+.009*Math.sin(2*t));head.rotateZ(.015*Math.sin(.92*t))
 coach.position.y=.003*breath
 cam.position.set(0,1.484,5);cam.lookAt(0,1.484,0)
 renderer.render(app,cam);ctx.drawImage(renderer.domElement,0,0)
 const sub=tl.lines.find(l=>t>=l.start-.035&&t<l.end+.135)
 if(sub){
 ctx.font='600 38px "PingFang TC", sans-serif'
 const caption=sub.text.replace(/[，。]$/,'');const width=ctx.measureText(caption).width+70
 ctx.fillStyle='rgba(16,44,47,.83)';ctx.beginPath();ctx.roundRect((W-width)/2,H-120,width,75,35);ctx.fill()
 ctx.fillStyle='white';ctx.textAlign='center';ctx.fillText(caption,W/2,H-68)
 }
 return [layer.toDataURL('image/jpeg',.963),t,text,mouth.amount,mouth.closed]
}
window.result={frames:Math.ceil(tl.seconds*30),shots:{}};
`+s.slice(s.indexOf('</script>\x60;')).replace('  ws.close();',`
  assert.ok(result,errors.join(' ')||'no result');
  await mkdir(out,{recursive:true})
  let rows=[]
  for(let i=0;i<result.frames;i++){
   const [url,...stats]=await evaluate('window.draw('+i+')')
   rows.push(stats)
   await writeFile(join(out,String(i).padStart(4,'0')+'.jpg'),Buffer.from(url.split(',')[1],'base64'))
  }
  await writeFile(join(out,'motion.json'),JSON.stringify(rows))
  ws.close();`)
fs.writeFileSync(tmp,code,{flag:'wx'})
try{execFileSync(process.execPath,[tmp,__dirname+'/../Luna-arc-v6.glb',__dirname+'/frames'],{stdio:'inherit'})}finally{fs.unlinkSync(tmp)}
