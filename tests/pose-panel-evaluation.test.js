import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_ANALYSIS_FPS, BUSY, BUSY_SAID_MS } from '../src/coach/watch/pose-panel.js';
import { courseFrame, COURSE_DURATION } from '../src/coach/lesson/course.js';
import { feedbackKey } from '../src/coach/watch/pose-rules.js';
import { poseSample } from './helpers/pose-samples.js';
import { harness } from './helpers/pose-panel.js';
import { setupHintDisplay, COACH_CHAR_MS, COACH_PAGE_LEAST_MS } from '../src/devices/bars/hint.js';
import { whereToAllow } from '../src/devices/platform/permission-help.js';
test('camera integration exposes stable structured evaluation, expires UI and stops stale praise',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-2.4});assert.equal(h.panel.diagnostics.evaluation.status,'correction');assert.equal(h.nodes.get('camera-feedback').dataset.kind,'hint');assert.equal(h.panel.summary.valid,true);
  h.expire(2000);assert.equal(h.panel.summary.valid,false);assert.equal(h.nodes.get('camera-feedback').dataset.kind,'info');assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
  // Its smoothing (0.38 a sample) takes a few samples to come back from the mistake.
  for(let t=2100;t<=4100;t+=250)h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched');
  assert.match(h.nodes.get('camera-feedback').textContent,/（吻合 \d+%・保持 \d+\.\d 秒）$/,'吻合 and 保持 in the words under the camera');
  assert.match(h.panel.displayHint.tally,/^吻合 \d+%・保持 \d+\.\d 秒$/,'and in the bar under the coach, its second line');
  h.pause();assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
 }finally{h.dispose();}
});
test('a previous course result clears feedback; camera stale and off reset structured state',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-1});h.setCourse(80);
  const old=poseSample(8,{capturedAt:600});old.context.key=feedbackKey(courseFrame(8),true);h.options.onResult(old,600);
  assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);
  for(const t of [700,950,1200])h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched');
  h.options.onStale();assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);
  for(const t of [1300,1550,1800])h.send(t);h.options.onState({phase:'off',message:'off',preview:false});
  assert.equal(h.panel.summary.valid,false);assert.equal(h.timers.size,0);assert.deepEqual(h.panel.diagnostics.evaluation.hints,[]);
 }finally{h.dispose();}
});

test('issue 1965: a show begins: the last numbers and words are taken back; a mouth reading alone changes none of them',()=>{
 const h=harness();try{
  for(const t of [0,250,500])h.send(t,{armOffset:-1});assert.equal(h.panel.summary.valid,true);assert.ok(h.panel.latestScores);
  h.options.onPoseRest();assert.equal(h.panel.summary.valid,false);assert.equal(h.panel.latestScores,null);assert.equal(h.timers.size,0);
  const words=h.nodes.get('camera-feedback').textContent,mouth=h.panel.mouth.samples;h.options.onResult({pose:false,landmarks:[],jawOpen:.2,context:null,capturedAt:900},1000);
  assert.equal(h.nodes.get('camera-feedback').textContent,words);assert.equal(h.panel.mouth.samples,mouth+1);assert.equal(h.panel.latestScores,null);
  for(const t of [1300,1550,1800])h.send(t);assert.equal(h.panel.diagnostics.evaluation.status,'matched','and the lesson after it is judged again');
 }finally{h.dispose();}
});

test('CPU factor scales camera/pose budgets from user settings, including initial camera request',()=>{
 const h=harness({camera:60,analysis:15,cpuFactor:.25});try{assert.equal(h.options.requestedFPS,5);assert.equal(h.options.minInterval(),1000/MIN_ANALYSIS_FPS,'but a lesson is read often enough to say something');assert.equal(h.panel.diagnostics.effective.analysis,MIN_ANALYSIS_FPS);}finally{h.dispose();}
});

test('issue 1835: a busy phone (the load control at 25 %) still says how the person does, not 「正在確認動作」 for the whole hold',()=>{
 const h=harness({camera:60,analysis:15,cpuFactor:.25});try{
  const gap=h.options.minInterval()+120+33,seen={};  // a detection of 120 ms and the wait for the next picture
  for(let t=0;t<12000;t+=gap){h.expire(t);h.send(t);const s=h.panel.diagnostics.evaluation.status;seen[s]=(seen[s]||0)+1;}
  assert.ok(seen.matched>15&&seen.stabilizing<=2,JSON.stringify(seen));
 }finally{h.dispose();}
});
// A slow phone: [how long a detection takes, the least time between two (its reading speed)]; it rests half as long as it worked (devices/body-camera/session.js).
const SLOW=[[500,500],[600,333],[700,333],[1000,333],[1400,333]],pace=([took,least])=>took+Math.max(least,took/2)+30;
test('issue 1835: a detection of half a second to 1.4 s still tells how the person does, and the words do not come and go',()=>{
 for(const phone of SLOW){const h=harness();try{
  const [took]=phone,gap=pace(phone),fb=()=>h.nodes.get('camera-feedback').textContent;let told=false,n=0;
  for(let t=0;t<30000;t+=gap){h.expire(t+took-1);if(told)assert.match(fb(),/很接近/,`${took} ms: before reading ${n}`);h.send(t+took,{late:took});n++;told||=/很接近/.test(fb());if(n>=5)assert.ok(told,`${took} ms: told after ${n} readings`);}
  assert.ok(h.panel.diagnostics.compare.held>15,`held ${h.panel.diagnostics.compare.held}`);
  h.expire(60000);assert.equal(fb(),BUSY,'no reading at all: the words go');assert.equal(h.panel.summary.valid,false);
 }finally{h.dispose();}}
});
test('issue 1748: on a slow phone too a foot on the standing knee is told, and its mark on her does not flicker',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();
 const move=p=>{const down=p[27][1]-(p[26][1]+.06);for(const i of [27,29,31])p[i][1]-=down;};
 for(const phone of SLOW.filter((_,i)=>i%2===0)){const h=harness(undefined,at=>see('y1-tree',{at,move}));try{
  const [took]=phone,gap=pace(phone);let n=0,drawn=false;
  for(let t=0;t<9000;t+=gap){if(drawn)for(let u=t+took-gap+50;u<t+took;u+=50){h.expire(u);assert.equal(h.panel.warning?.key,'tree-foot-knee',`${took} ms, reading ${n}`);assert.match(h.nodes.get('camera-feedback').textContent,/避開膝蓋/);}
   h.expire(t+took-1);h.send(t+took,{late:took});n++;drawn||=Boolean(h.panel.warning);if(n>=4)assert.ok(drawn,`${took} ms`);}
 }finally{h.dispose();}}
});
test('issue 1837: a reading without the person lets their points go, not the seconds held; one result for each move, with all of it',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent,held=()=>h.panel.diagnostics.compare.held,name=courseFrame(8).lesson.name;let t=0;
  for(let i=0;i<12;i++)h.send(t+=333);const was=held();assert.ok(was>3);
  h.send(t+=333,{nobody:true});assert.doesNotMatch(fb(),/做完/);assert.equal(h.panel.scores.match,0);assert.equal(h.panel.shownScores.match,0,'issue 2539: as it is shown');
  h.send(t+=20000);assert.equal(held(),was,'the time away is not held');for(let i=0;i<3;i++)h.send(t+=333);assert.ok(held()>was+.9&&held()<was+1.1,`it goes on: ${was} → ${held()}`);
  const all=held();h.send(t+=333,{nobody:true});h.setCourse(30);h.send(t+=333,{nobody:true});h.pause();h.send(t+=333);
  assert.match(fb(),new RegExp(`^${name}做完：吻合平均\\d+%，最高\\d+%，保持${all}秒`),'the next move began while nobody was seen');
 }finally{h.dispose();}
});
test('issue 1837: the last move of a course says its result when the course ends, and once',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent,first=courseFrame(COURSE_DURATION-10).lesson;let t=0;
  for(let c=COURSE_DURATION-10;c<COURSE_DURATION;c+=.333){h.setCourse(c);h.send(t+=333);}
  h.setCourse(COURSE_DURATION);h.pause();h.send(t+=333);
  assert.match(fb(),new RegExp(`^${first.name}做完：吻合平均\\d+%`));
  const said=fb();h.send(t+=333);assert.equal(fb(),said);
 }finally{h.dispose();}
});
test('issue 1797: a ghost for a frame or two changes nothing; a second person who stays is told',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent;let t=0;for(let i=0;i<6;i++)h.send(t+=333);
  const held=h.panel.diagnostics.compare.held,scores=h.panel.scores;assert.ok(held>0);
  for(let i=0;i<2;i++){h.send(t+=333,{ghost:true});assert.doesNotMatch(fb(),/只留一位/);assert.match(fb(),/很接近/);}
  assert.ok(h.panel.diagnostics.compare.held>held,'the seconds go on');assert.equal(h.panel.scores.match,scores.match);
  h.send(t+=333);for(let i=0;i<5;i++)h.send(t+=333,{ghost:true});assert.match(fb(),/只留一位/,'over a second of two');
  h.send(t+=333);assert.doesNotMatch(fb(),/只留一位/,'gone, gone at once');
  const p=h.panel.diagnostics.people;assert.equal(p.foundTwo,7);assert.equal(p.together,1);assert.equal(p.last.kept,1);
 }finally{h.dispose();}
});
test('issue 1748: on the page, a foot on the standing knee is the words shown and the voice\'s hint, and 保持 stays at 0',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();
 const move=p=>{const down=p[27][1]-(p[26][1]+.06);for(const i of [27,29,31])p[i][1]-=down;};
 const h=harness(undefined,at=>see('y1-tree',{at,move}));try{
  for(let t=0;t<=3000;t+=300)h.send(t);
  assert.match(h.nodes.get('camera-feedback').textContent,/^腳掌放在大腿內側或小腿，避開膝蓋。（保持 0\.0 秒）$/); assert.equal(h.panel.shownScores.wrong,true); // no score for a wrong pose (issue 2614)
  const hint=h.panel.displayHint;assert.equal(hint.message,'腳掌放在大腿內側或小腿，避開膝蓋。');assert.equal(hint.kind,'hint');assert.ok(!Number.isFinite(hint.values.measured),'no 「影像角度」 for it');
  assert.equal(h.panel.scores.worst.advice,'腳掌放在大腿內側或小腿，避開膝蓋','and what the AI is told');
 }finally{h.dispose();}
});
test('issue 1748: on the page, the warning to draw on her comes with the words, stays through a missed reading, goes when put right, on pause and with the camera',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();let wrong=true;
 const move=p=>{if(!wrong)return;const down=p[27][1]-(p[26][1]+.06);for(const i of [27,29,31])p[i][1]-=down;},on={key:'tree-foot-knee',sides:['Left']}; // his right knee: her left
 const h=harness(undefined,at=>see('y1-tree',{at,move}));try{
  let t=0;const send=(n,w)=>{wrong=w;for(let i=0;i<n;i++)h.send(t+=300);return h.panel.warning;};
  assert.equal(send(1,true),null);assert.equal(send(1,true),null);assert.deepEqual(send(2,true),on);assert.match(h.panel.displayHint.message,/避開膝蓋/);
  assert.deepEqual(send(1,false),on);assert.deepEqual(send(1,true),on);assert.equal(send(5,false),null,'put right');
  assert.deepEqual(send(4,true),on);h.expire(t+1600);assert.equal(h.panel.warning,null,'no new reading');t+=1600;
  assert.deepEqual(send(4,true),on);h.options.onState({phase:'off',message:'off',preview:false});assert.equal(h.panel.warning,null);
  h.options.onState({phase:'active',message:'active',preview:true});assert.deepEqual(send(4,true),on);h.pause();assert.equal(h.panel.warning,null,'paused, the words have none either');assert.equal(send(5,true),null);
 }finally{h.dispose();}
});
test('issue 1782: on the page, half of the deep fold in 晚間放鬆前彎 is right and its seconds are held',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera(),change=m=>({...m,fold:1.4});
 const h=harness(undefined,at=>see('y1-evening',{at,change}));try{
  for(let t=0;t<=3000;t+=300)h.send(t);
  assert.match(h.nodes.get('camera-feedback').textContent,/^很接近教練示範，保持呼吸與穩定。（吻合 (9\d|100)%・保持 [23]\.\d 秒）$/);
 }finally{h.dispose();}
});
test('issue 1836: 「保持」 is real seconds on a slow phone too (a reading every 2 s and more); the time nobody was seen is not held',()=>{
 for(const [took,gap] of [[120,333],[900,1700],[1400,2250]]){const h=harness();try{
  const held=()=>h.panel.diagnostics.compare.held;let t=took;for(;t<=30000;t+=gap)h.send(t,{late:took});t-=gap;
  assert.ok(Math.abs(held()-(t-took)/1000)<.2,`${took} ms: held ${held()} of ${(t-took)/1000}`);
  const was=held();h.send(t+=gap,{nobody:true,late:took});h.send(t+=gap,{late:took});assert.equal(held(),was);h.send(t+=20000,{late:took});assert.ok(held()-was<=3,`a camera that stood still 20 s: ${held()-was}`);
 }finally{h.dispose();}}
});

test('issue 1966: with the legs out of the picture nothing is judged and no 保持 is counted, though the arms are right; back in it, it goes on',()=>{
 const h=harness(),held=()=>h.panel.diagnostics.compare?.held??0;try{
  h.send(0,{half:true});for(let t=250;t<=4000;t+=250)h.send(t,{half:true});assert.ok(held()<=.5,`${held()} s`);assert.match(h.nodes.get('camera-feedback').textContent,/暫停動作判斷/);
  for(let t=4250;t<=8000;t+=250)h.send(t);assert.ok(held()>=3,`${held()} s`);
 }finally{h.dispose();}
});
test('issue 1966: a move with short holds gets its result on a slow phone too: the way in and out of a hold can be judged, half a body cannot',()=>{
 const h=harness(),name=courseFrame(8).lesson.name;let told='';try{
  for(let t=0;t<=30000&&!told;t+=900){h.setCourse(t/1000);h.send(t,{late:600});const text=h.nodes.get('camera-feedback').textContent;if(text.includes('做完'))told=text;}
  assert.ok(told.startsWith(`${name}做完`),told||'no result');
 }finally{h.dispose();}
});
test('issue 2122: a camera that does not open is said for some seconds, then the lesson\'s own words have the big line; a try every few seconds does not say it again', () => {
 const h=harness(),fail=(message)=>h.options.onState({phase:'error',message,preview:false}),shown=()=>h.panel.displayHint?.message??null;try{
  h.expire(1000);fail('找不到可用相機。');assert.equal(shown(),'找不到可用相機。');h.expire(8900);assert.equal(shown(),'找不到可用相機。');h.expire(9100);assert.equal(shown(),null);
  h.expire(16000);h.options.onState({phase:'requesting',message:'請允許使用相機；不需要麥克風。',preview:false});fail('找不到可用相機。');assert.equal(shown(),null);
  h.expire(17000);fail('相機可能正被其他 App 使用，請關閉後再試。');assert.match(shown(),/其他 App/,'another reason is news');h.expire(60000);assert.equal(shown(),null);fail('相機可能正被其他 App 使用，請關閉後再試。');assert.match(shown(),/其他 App/,'tried again much later');
 }finally{h.dispose();}
});
// Round 71: refused the camera at the first lesson, on every upright phone the reason's second page (「或繼續使用不開相機的帶練。」) flashed for 1.2 s and was gone; the Android app's was cut in 「設定 > 應用程式 > Yoga 3D」.
test('issue 2150: why the camera does not open is on a phone\'s big line to its last page, each page its whole time, then the lesson\'s own words are back', () => {
 for(const win of [{},{__yoga2App:'ios'},{__yoga2App:'android'}])for(const width of [336,266]){
  const h=harness(),was=globalThis.getComputedStyle;let now=0;const own=new Map(),box={hidden:false,getElementById(id){if(!own.has(id))own.set(id,{textContent:'',hidden:true,dataset:{},title:'',clientWidth:width});return own.get(id);},addEventListener(){},removeEventListener(){}};
  try{globalThis.getComputedStyle=()=>({fontSize:'17px',webkitLineClamp:'2'});
   const words=`未取得相機權限。${whereToAllow('相機',win)}，或繼續使用不開相機的帶練。`,seen=[];now=1000;h.expire(1000);h.options.onState({phase:'error',message:words,preview:false});
   const line=setupHintDisplay({document:box,getHint:()=>h.panel.displayHint,getFrame:()=>courseFrame(8),isPlaying:()=>true,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
   for(now=1000;now<30000;now+=250){h.expire(now);line.refresh();const t=own.get('stage-hint-message').textContent;if(seen.at(-1)?.t!==t)seen.push({t,at:now});}
   const pages=seen.slice(0,-1);assert.equal(pages.map(x=>x.t).join('').replace(/ /g,''),words.replace(/ /g,''),'all of it, once');
   pages.forEach((x,i)=>assert.ok(seen[i+1].at-x.at>=Math.max(COACH_PAGE_LEAST_MS,x.t.length*COACH_CHAR_MS)-250,`${x.t} ${seen[i+1].at-x.at} ms`));assert.equal(seen.at(-1).t,courseFrame(8).cue);line.dispose();
  }finally{globalThis.getComputedStyle=was;h.dispose();}
 }
});
test('issue 2150: a camera refused on an earlier visit: before the lesson the line is the safety line\'s; why there is no camera is told once the lesson has begun, and not again at the next one', () => {
 let playing=false;const h=harness(undefined,null,{isPlaying:()=>playing});try{
  h.session.phase='error';h.setCourse(0);h.expire(1000);h.options.onState({phase:'error',message:'找不到可用相機，仍可使用一般帶練。',preview:false});assert.equal(h.panel.displayHint,null);h.expire(40000);assert.equal(h.panel.displayHint,null);
  playing=true;h.setCourse(.5);h.expire(40250);assert.match(h.panel.displayHint?.message||'',/找不到可用相機/);h.expire(47500);assert.ok(h.panel.displayHint);h.expire(60000);assert.equal(h.panel.displayHint,null);
  playing=false;h.setCourse(0);h.expire(61000);assert.equal(h.panel.displayHint,null);h.expire(90000);playing=true;h.setCourse(.5);assert.equal(h.panel.displayHint,null,'told already');
 }finally{h.dispose();}
});
// Round 72: the camera refused on an earlier visit fails while the page still loads. With 「開始帶練」 pressed in the safety line's ten seconds its eight seconds were over: the reason was never on the big line.
test('issue 2150: 「開始帶練」 pressed while the safety line stands: why there is no camera is told in the lesson, its whole time, however long ago it failed', () => {
 for(const [ready,press] of [[500,4000],[4000,7000],[4000,13500],[9000,12000],[1000,30000]]){let playing=false,now=0,at=0;const h=harness(undefined,null,{isPlaying:()=>playing}),own=new Map(),box={hidden:false,getElementById(id){if(!own.has(id))own.set(id,{textContent:'',hidden:true,dataset:{},title:''});return own.get(id);},addEventListener(){},removeEventListener(){}};
  try{h.setCourse(0);const words='找不到可用相機，仍可使用一般帶練。',line=setupHintDisplay({document:box,getHint:()=>h.panel.displayHint,getFrame:()=>courseFrame(at),isPlaying:()=>playing,isCameraActive:()=>false,isReady:()=>now>=ready,now:()=>now,setTimer:()=>1,clearTimer(){}});let shown=0;
   for(;now<press+20000;now+=250){if(now===500){h.expire(now);h.session.phase='error';h.options.onState({phase:'error',message:words,preview:false});}
    if(now>=press){playing=true;h.setCourse(at=(now-press)/1000+.01);}h.expire(now);line.refresh();if(own.get('stage-hint-message').textContent===words){assert.ok(playing,'not before the lesson');shown+=250;}}
   assert.ok(shown>=7750&&shown<=8500,`page seen at ${ready}, 開始 at ${press}: ${shown} ms`);line.dispose();
  }finally{h.dispose();}}
});
test('issue 2137: on the way into a pose, with the camera on, the big line is the step\'s own words, not 「動作銜接中」', () => {
 const h=harness();try{h.setCourse(12);for(let t=250;t<=3000;t+=250)h.send(t);assert.equal(h.panel.summary.message,'動作銜接中，停留時再比較。','the menu\'s own line still says it');assert.equal(h.panel.displayHint,null);}finally{h.dispose();}
});

test('issue 2267: no reading while the picture moves is the phone\'s doing, said as that and on the big line only after a while; a picture that stands still is the camera\'s',()=>{
 const h=harness();try{
  const fb=()=>h.nodes.get('camera-feedback').textContent;for(const t of [0,250,500])h.send(t);
  h.expire(1900);h.options.onStale({frozen:false});assert.equal(fb(),BUSY);assert.equal(h.panel.displayHint,null,'the lesson\'s own words stay');
  h.expire(1900+BUSY_SAID_MS);h.options.onStale({frozen:false});assert.equal(h.panel.displayHint?.message,BUSY);
  h.send(8000);assert.notEqual(h.panel.displayHint?.message,BUSY);
  h.options.onStale({frozen:true});assert.match(fb(),/相機畫面未及時更新/);assert.equal(h.panel.displayHint.kind,'setup');
 }finally{h.dispose();}
});
// Who carries the phone to the mat's side is not in its picture: 「還沒看清楚你」 stood there for the twelve seconds, and where the phone goes was said once and never shown.
test('issue 2150: 地板課: while the phone is put down the big line keeps where it goes; once it is down, who is not seen is told so',async()=>{
 const {lessonCamera}=await import('./helpers/lesson-camera.js'),see=await lessonCamera();
 for(const id of ['y1-cat-cow','y1-child','y1-cobra','y1-down-dog']){let from=0;const h=harness(undefined,at=>see(id,{t:from+at/1000}));try{
  for(let t=250;t<=4000;t+=250)h.send(t,{nobody:true});assert.match(h.panel.summary.message,/還沒看清楚你/);assert.equal(h.panel.displayHint,null,id);
  from=12.5;for(let t=4250;t<=5000;t+=250)h.send(t,{nobody:true});assert.match(h.panel.displayHint?.message||'',/還沒看清楚你/,id);
 }finally{h.dispose();}}
 const h=harness(undefined,at=>see('y1-mountain',{t:.5+at/9000}));try{for(let t=250;t<=2000;t+=250)h.send(t,{nobody:true});assert.match(h.panel.displayHint?.message||'',/還沒看清楚你/,'standing lessons as ever');}finally{h.dispose();}
});
