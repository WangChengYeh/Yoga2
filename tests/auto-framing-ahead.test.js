// The lesson's camera looking a moment ahead (issue 2604). Out of auto-framing.test.js, which took its 8 s on GitHub.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createStageCamera,createAim} from '../src/devices/stage-camera/index.js';
import {createAvatarEnvelope,createAutoFraming} from '../src/devices/stage-camera/framing.js';
import {prepareStandingCoach} from '../src/coach/lesson/rig.js';
import {loadCharacter} from './helpers/character.js';
// Two real phones, 0.20.92: up from the fold and then her arms out, the camera went back at 1.5 m/s, all but stopped (0.15) and shot back at 3.6.
test('issue 2604: up from a fold, her arms out after it: the camera goes back once, begun before she needs it, and she is in the picture all the way', async () => {
 const {coachMotionAt,coachTurn}=await import('../src/coach/lesson/course.js'),{LEAD}=await import('../src/devices/stage-camera/framing.js'),model=await loadCharacter(),pose=prepareStandingCoach(model),env=createAvatarEnvelope(model),stand=new THREE.Group();stand.add(model);
 const walk=early=>{const camera=new THREE.PerspectiveCamera(10,412/840,.1,100),stage=createStageCamera({camera,controls:createAim(camera)}),id='y1-fold';let at=0,n=0;const put=t=>{stand.rotation.y=coachTurn(coachMotionAt(id,t));};
  const fit=createAutoFraming({fill:.97,stageCamera:stage,getPoints:()=>env.update().points,getSize:()=>({width:412,height:840}),getInsets:()=>({left:0,right:0,top:70,bottom:190}),getSoon:()=>{if(!early)return null;if(n++%3)return [];const way=stand.rotation.y;put(at+LEAD);const p=pose.ahead(at+LEAD,id,coachMotionAt(id,at+LEAD),()=>env.update().points.map(q=>q.clone()));stand.rotation.y=way;stand.updateMatrixWorld(true);return p;}});
  const speeds=[];let was=null,least=9;for(at=26;at<39;at+=1/30){put(at);pose(at,id,coachMotionAt(id,at));fit.update(at*1000);const d=fit.diagnostics;if(was!=null)speeds.push((d.distance-was)*30);was=d.distance;least=Math.min(least,d.distance/d.requiredDistance);}
  const from=speeds.findIndex(v=>v>.4),top=speeds.indexOf(Math.max(...speeds)),after=speeds.findLastIndex(v=>v>.4);return {stop:Math.min(...speeds.slice(from,after+1)),fastest:speeds[top],least};};
 const now=walk(true),before=walk(false);assert.ok(before.stop<.2&&before.fastest>3,`as it was: ${JSON.stringify(before)}`);assert.ok(now.stop>.3&&now.fastest<2.5,`once: ${JSON.stringify(now)}`);assert.ok(now.least>.98,`never too near: ${now.least}`);
});
test('issue 2604: her pose a moment ahead is only looked at: she is as she was after it', async () => {
 const {coachMotionAt}=await import('../src/coach/lesson/course.js'),model=await loadCharacter(),pose=prepareStandingCoach(model),all=()=>{const out=[];model.updateMatrixWorld(true);model.traverse(o=>{if(o.isBone)out.push(...o.matrixWorld.elements);});return out;};
 for(const [id,t,later] of [['y1-fold',30,36],['y1-cobra',12,16],['y1-cobra',20,24],['y1-cobra',24,28],['reach',2,5]]){pose(t,id,coachMotionAt(id,t));pose.ahead(later,id,coachMotionAt(id,later),()=>0);pose(t,id,coachMotionAt(id,t));const was=all();let there;pose.ahead(later,id,coachMotionAt(id,later),()=>{there=all();});const is=all();
  assert.ok(Math.max(...was.map((v,i)=>Math.abs(v-is[i])))<1e-6,`${id} ${t}`);assert.ok(Math.max(...was.map((v,i)=>Math.abs(v-there[i])))>.05,`${id}: another pose was looked at`);}
});
