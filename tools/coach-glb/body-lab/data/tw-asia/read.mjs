const {loadCharacter}=await import(process.cwd()+'/tests/helpers/character.js'),{bentCoach}=await import(process.cwd()+'/tests/helpers/bent-body.js')
for (const file of process.argv.slice(2)){
 const model=await loadCharacter(file), c=bentCoach(model);c.stand()
 let mesh;model.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Body')mesh=o})
 const out={}
 for (let t of [19.5,54.5]){
 c.hold('y1-warrior-2',t)
 for(let side of ['Left','Right']){
 const tris=c.part([side+'UpLeg',side+'Leg']), pts=c.skin(tris),k=c.joint(side+'Leg'),u=c.joint(side+'UpLeg').sub(k);u.z=0;u.normalize()
 const e=[]
 for(const [i,p] of pts){
 const r=p.sub(k); e.push([i,r.dot(u),(u.y*r.x-u.x*r.y)*(side==='Left'?1:-1),...mesh.geometry.attributes.position.array.slice(i*3,i*3+3).map(v=>v*1000)])}
 out[t+side]={e,tris}
 }}
 requireX(file,out)
}
function requireX(file,out){fs.writeFileSync(process.env.K+'/'+file.split('/').pop()+'.json',JSON.stringify(out))}
import fs from 'node:fs'
