// What the app does with a reading of the camera (pose-panel.js), for the pages that let the coach's own picture be read: loop-qa and score-check (issue 2664).
// Their page is written into dist/, so this is source text and not a module of its own. person.standing is learnt from the readings; clock in ms.
export const JUDGE = `import {createPoseCompare,withCompare} from './coach/watch/pose-compare.js';
import {createLunaFrame} from './coach/watch/luna-frame.js';
import {bodyNow} from './coach/watch/pose-evaluation.js';
import {learnStanding} from './coach/watch/pose-score.js';
import {Standing} from './coach/watch/pose-body.js';
import {FLOOR_TURN} from './coach/lesson/course.js';
const lunaAt=createLunaFrame();
// Her stage turns and not she herself: the rig poses her facing its front. A floor lesson is filmed from the side, and she lies in the middle of the picture.
const stageIn=(scene,coach)=>{const stage=new THREE.Group();stage.add(coach);scene.add(stage);return (lesson,pose)=>{stage.rotation.y=0;stage.position.x=0;stage.updateMatrixWorld(true);pose();stage.rotation.y=lesson.side?FLOOR_TURN:0;stage.updateMatrixWorld(true);if(lesson.side){const box=new THREE.Box3().setFromObject(coach,true);stage.position.x=-(box.min.x+box.max.x)/2;stage.updateMatrixWorld(true);}};};
function createJudge(standing=new Standing()){
  let clock=0;const compare=createPoseCompare({now:()=>clock});
  return {standing,scores:withCompare,read(data,frame,aspect){clock=data.capturedAt;const people=data.landmarks;if(people.length!==1)return null;
    learnStanding(standing,people[0],frame,aspect);
    return compare.update(people[0],lunaAt(frame.lesson.id,frame.localTime).points,frame.lesson.id,clock,aspect,clock,Boolean(frame.lesson.side),true,bodyNow(data,frame,{aspect,standing}));}};
}
// --wrong: the person's arms hang where the lesson lifts them, and are lifted where it lets them hang. The check must then fail.
const wrongArms=m=>{const up=Math.max(m.left.arm,m.right.arm)>.9,a=up?.1:2.6;return {...m,behind:{left:0,right:0},armAngle:a,left:{...m.left,arm:a,forearm:a,depth:0,forearmDepth:0},right:{...m.right,arm:a,forearm:a,depth:0,forearmDepth:0}};};
`;

/** The holds the coach did not get through, in words. rows: { lesson, phase, status, code, hints } in time order. A hold fails when she was put right in
 *  three readings running (fewer are not told in the app: PoseEvaluationEngine; all of them where a hold has fewer), or when no reading of it was right. No holds at all is a failure too: nothing was judged. */
export function failedHolds(rows) {
  const holds = Map.groupBy(rows.filter(r => !r.phase.endsWith('transition')), r => `${r.lesson} ${r.phase}`), out = [];
  for (const [hold, list] of holds) {
    const need = Math.min(3, list.length), told = list.filter((r, i) => i >= need - 1 && list.slice(i - need + 1, i + 1).every(x => x.status === 'correction')), right = list.some(r => r.status === 'matched');
    if (told.length) out.push(`${hold}: ${[...new Set(told.flatMap(r => r.hints))].join(', ')}`); else if (!right) out.push(`${hold}: ${[...new Set(list.map(r => r.code))].join(', ')}`);
  }
  return holds.size ? out : ['nothing was judged'];
}
