import {loadCharacter} from '../../../tests/helpers/character.js'
import {prepareStandingCoach} from '../../../src/coach/lesson/rig.js'
import {songDanceAt} from '../../../src/show-kit/dance-party.js'
import {SONGS} from '../../../tests/helpers/looks-lists.js'
import * as T from 'three'
const song=SONGS.find(s=>s.id==='neon-heartbeat')
for(const file of process.argv.slice(2)){
 const m=await loadCharacter(file),pose=prepareStandingCoach(m),hips=m.getObjectByName('Hips'),joint=m.getObjectByName('WhaleTail')
 let back;m.traverse(o=>{if(o.material?.name==='back')back=o})
 const at=(o,i)=>hips.worldToLocal(o.getVertexPosition(i,new T.Vector3).applyMatrix4(o.matrixWorld)).multiplyScalar(1000)
 let angles=[],worst=0
 const cols=joint?68:34,rows=joint?41:9
 const idx=(i,c)=>i*cols+c+(i*cols+c<306?5965:11009-306)
 for(let frame=0;frame<=114;frame++){
  let t=64.4+frame/30
  const dance=songDanceAt(song,t,'da-fei-yu').d
  pose(0,'reach',{armAngle:.14,lean:0,depth:0,dance});m.updateMatrixWorld(true)
  for(let dx=-3;dx<=3;dx++){
   const points=Array.from({length:joint?21:5},(_,i)=>at(back,idx(i,cols/2+dx*(joint?2:1))))
   const edges=points.slice(1).map((p,i)=>p.clone().sub(points[i]))
   for(let j=1;j<edges.length;j++)angles.push(edges[j-1].angleTo(edges[j])*180/Math.PI)
  }
  const strip=m.getObjectByName('Skirt12Strip')
  const a=strip.quaternion.angleTo(joint?.quaternion||new T.Quaternion())*180/Math.PI
  worst=Math.max(a,worst)
  if(frame===72)console.log('66.8s panel vs tail',a.toFixed(2))
 }
 angles.sort((a,b)=>a-b)
 console.log(file,'115 frames nape bend p95/max',angles[Math.floor(.95*angles.length)].toFixed(2),angles.at(-1).toFixed(2),'maximum tail angle difference',worst.toFixed(2))
}
