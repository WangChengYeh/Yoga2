import test from 'node:test';
import assert from 'node:assert/strict';
import {setupHintDisplay,sentences,cautionsOf,coachPages,pageRoom,behindSays,COACH_PAGE_CHARS} from '../src/devices/bars/hint.js';
import {courseFrame} from '../src/coach/lesson/course.js';
function harness(interval=250){let now=0,hint=null,frame=courseFrame(8),playing=true;const nodes=new Map(),events={},timers=new Map();let next=0;const document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener:(k,v)=>events[k]=v,removeEventListener(){}};
 const panel=setupHintDisplay({document,getInterval:()=>interval,getHint:()=>hint,getFrame:()=>frame,isPlaying:()=>playing,isCameraActive:()=>true,now:()=>now,setTimer:fn=>{timers.set(++next,fn);return next;},clearTimer:id=>timers.delete(id)});
 return {panel,nodes,document,events,timers,set(at,code='left-elbow-bent',value=140){now=at;hint={id:code,code,kind:'hint',message:'留意手肘。',timestamp:at,context:{scope:'reach',generation:1},values:{measured:value,target:180}};panel.refresh();},tally(t){hint={...hint,tally:t};},clear(at){now=at;hint=null;frame=courseFrame(26);panel.refresh();},poll(at){now=at;const f=timers.values().next().value;timers.clear();f();}};}
test('text identity stays stable while independent 4Hz values update; phase/unknown states are immediate',()=>{
 const h=harness();h.set(0);const n=h.panel.diagnostics.textUpdates;h.set(100,'left-elbow-bent',130);assert.match(h.nodes.get('stage-hint-values').textContent,/140/);h.poll(250);assert.match(h.nodes.get('stage-hint-values').textContent,/130/);assert.equal(h.panel.diagnostics.textUpdates,n);
 h.clear(260);assert.doesNotMatch(h.nodes.get('stage-hint-message').textContent,/留意手肘/);assert.doesNotMatch(h.nodes.get('stage-hint-values').textContent,/影像角度/);h.panel.dispose();assert.equal(h.timers.size,0);
});
test('background hides stale feedback and stops display timer; return restores current state',()=>{
 const h=harness();h.document.hidden=true;h.events.visibilitychange();assert.equal(h.nodes.get('stage-hint').hidden,true);assert.equal(h.timers.size,0);h.document.hidden=false;h.events.visibilitychange();assert.equal(h.nodes.get('stage-hint').hidden,false);assert.equal(h.timers.size,1);h.panel.dispose();
});

test('issue 1585: the same answer given twice is shown twice; it does not come back by itself',()=>{
 let now=0,said='嗨',times=0;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getCoachLine:()=>said,getCoachLines:()=>times,getInterval:()=>250,getHint:()=>null,getFrame:()=>courseFrame(8),isPlaying:()=>false,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 const line=at=>{now=at;panel.refresh();return nodes.get('stage-hint-message').textContent;};
 said='好，我等你。';times=1;assert.equal(line(1000),'教練：好，我等你。');assert.doesNotMatch(line(20000),/^教練：/);assert.doesNotMatch(line(40000),/^教練：/);times=2;assert.equal(line(60000),'教練：好，我等你。');panel.dispose();
});

test('issue 2150: what she said in a room of the town is gone when the person is out of it; what she says on the way out stays',()=>{
 let now=0,said='',times=0,room=null;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getCoachLine:()=>said,getCoachLines:()=>times,getRoom:()=>room,getInterval:()=>250,getHint:()=>null,getFrame:()=>courseFrame(8),isPlaying:()=>false,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 const line=at=>{now=at;panel.refresh();return nodes.get('stage-hint-message').textContent;};
 line(0);room='pets';said='歡迎來到寵物店！';times++;assert.equal(line(1000),'教練：歡迎來到寵物店！');room=null;assert.doesNotMatch(line(2000),/^教練：/);assert.doesNotMatch(line(3000),/^教練：/);
 said='好，回地圖。';times++;assert.equal(line(4000),'教練：好，回地圖。');assert.equal(line(6000),'教練：好，回地圖。');panel.dispose();
});
test('issue 2150: while she thinks of an answer the lesson stands, and the line says so, over what the camera says too; 「按繼續」 is said once she is done',()=>{
 let now=0,wait='教練正在想，請等一下。',hint=null,playing=false;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getWait:()=>wait,getInterval:()=>250,getHint:()=>hint,getFrame:()=>courseFrame(8),isPlaying:()=>playing,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}}),line=()=>{now+=1000;panel.refresh();return nodes.get('stage-hint-message').textContent;};
 assert.equal(line(),wait);hint={id:'a',message:'主要關節已入鏡',kind:'info',context:{scope:'reach',generation:1}};assert.equal(line(),'教練正在想，請等一下。');hint=null;const said=wait;wait='';assert.match(line(),/按繼續/);playing=true;wait=said;assert.notEqual(line(),said);panel.dispose();
});
test('issue 2150: what she said before the course began does not stand over its first step; an answer given in the lesson has its whole time',()=>{
 let now=0,said='',times=0,time=0,playing=false;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getCoachLine:()=>said,getCoachLines:()=>times,getInterval:()=>250,getHint:()=>null,getFrame:()=>courseFrame(time),isPlaying:()=>playing,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 const run=until=>{for(;now<until;now+=250){if(playing)time+=.25;panel.refresh();}return nodes.get('stage-hint-message').textContent;};
 const cue=courseFrame(3).cue;run(1000);said='好，走去第 1 關：瑜伽館。';times++;assert.equal(run(2000),'教練：好，走去第 1 關：瑜伽館。'); // in the town: at the hall's door already
 playing=true;assert.equal(run(4000),cue,'she is in and teaches: its words, not 「走去」');assert.equal(run(6500),cue);
 said='慢慢來，不急。';times++;assert.equal(run(7000),'教練：慢慢來，不急。');assert.equal(run(14000),'教練：慢慢來，不急。');assert.doesNotMatch(run(15000),/^教練：/);
 playing=false;time=8;run(17000);said='好，繼續。';times++;run(17500);playing=true;assert.equal(run(21500),'教練：好，繼續。','going on is no beginning');panel.dispose();
 // A busy phone draws the line once a second: it first sees her sentence in the same moment as the course begins.
 now=0;said='';times=0;time=0;playing=false;const busy=setupHintDisplay({document,getCoachLine:()=>said,getCoachLines:()=>times,getInterval:()=>1000,getHint:()=>null,getFrame:()=>courseFrame(time),isPlaying:()=>playing,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 said='好，走回瑜伽館。';times++;playing=true;for(;now<=3000;now+=1000,time+=1)busy.refresh();assert.equal(nodes.get('stage-hint-message').textContent,cue);busy.dispose();
});

test('issue 2150: the movement asked for: her answer is read, and its first step has the big line, not the answer for eight seconds',()=>{
 let now=0,said='',times=0,time=8;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getCoachLine:()=>said,getCoachLines:()=>times,getInterval:()=>250,getHint:()=>null,getFrame:()=>courseFrame(time),isPlaying:()=>true,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 const run=until=>{for(;now<until;now+=250){time+=.25;panel.refresh();}return nodes.get('stage-hint-message').textContent;};run(1000);
 for(const [words,to] of [['好，左右側伸展。',16],['好，再做一次左右側伸展。',16],['好，從頭開始。',0]]){
  time=to;const first=courseFrame(to).cue;panel.refresh();said=words;times++;const at=now;assert.equal(run(at+2000),`教練：${words}`);assert.equal(run(at+3750),first,words);run(at+6000);}
 said='肩膀放鬆，慢慢來。';times++;const at=now;assert.equal(run(at+7500),'教練：肩膀放鬆，慢慢來。','an answer in the middle of a movement has its whole time');panel.dispose();
});

test('CPU budget throttles only repeated numeric updates; semantic/unknown transitions remain immediate',()=>{
 const h=harness(1000);h.set(0);h.set(300,'left-elbow-bent',125);assert.match(h.nodes.get('stage-hint-values').textContent,/140/);h.poll(1000);assert.match(h.nodes.get('stage-hint-values').textContent,/125/);h.clear(1001);assert.doesNotMatch(h.nodes.get('stage-hint-values').textContent,/影像角度/);h.panel.dispose();
});
// 「吻合度、保持秒數…都在下面文字」: 吻合 and 保持 are the bar's second line; the hint's words stay, so it is not a new hint each frame.
test('the comparison\'s 吻合 and 保持 go on the second line; the hint text is not rewritten',()=>{
 const h=harness();h.set(0);const n=h.panel.diagnostics.textUpdates;
 h.tally('吻合 71%・保持 2.0 秒');h.poll(300);
 assert.match(h.nodes.get('stage-hint-values').textContent,/^吻合 71%・保持 2\.0 秒/);assert.equal(h.panel.diagnostics.textUpdates,n);h.panel.dispose();
});

// 「口令，呼吸，都寫在下方文字」: the second line has the step's 口令 (when a hint stands in the first line) and the lesson's 呼吸.
test('口令 and 呼吸 are written on the second line while the lesson plays', async ()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');
 for(const l of Object.values(ALL_LESSONS))assert.ok(l.breath&&l.breath.length<=30,`${l.name}: 呼吸`);
 const h=harness(),frame=courseFrame(8),values=()=>h.nodes.get('stage-hint-values').textContent;
 h.poll(0);assert.match(values(),/^注意事項：肩頸傷、高血壓：手放胸前，不要舉過頭/);h.poll(5000);assert.match(values(),new RegExp(`呼吸：${frame.lesson.breath}`));assert.doesNotMatch(values(),/口令/);  // no hint: the cue is the first line
 h.set(5300);assert.match(values(),new RegExp(`呼吸：${frame.lesson.breath}`));  // a turn begun is kept to its end
 h.set(10300);assert.match(values(),new RegExp(`口令：${frame.cue}`));assert.doesNotMatch(values(),/呼吸：/);  // with a hint: 口令 and 呼吸 take turns on the one line
 h.set(15300);assert.doesNotMatch(values(),/口令/);
 h.panel.dispose();
});

// 「補建議保持、主要訓練、注意事項」: the eight poses' cards take their turns on the second line.
test('建議保持, 主要訓練 and 注意事項 take their turns on the second line in the eight poses', async ()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');
 const cards=Object.values(ALL_LESSONS).filter(l=>l.hold&&l.muscle&&l.caution&&l.poseCue).map(l=>l.name).sort();
 assert.deepEqual(cards,['三角式','下犬式','嬰兒式','山式暖身','晨光山式','樹式','眼鏡蛇式','戰士二式','貓牛式'].sort());
 const tree=ALL_LESSONS['y1-tree'],seen=new Set();let now=0;const nodes=new Map();
 const document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},title:''});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getHint:()=>null,getFrame:()=>({lesson:tree,localTime:3,complete:false,cue:'單腳站穩。',label:'停留'}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
 for(now=0;now<60000;now+=5000){panel.refresh();seen.add(nodes.get('stage-hint-values').textContent);}
 assert.ok(seen.has('建議保持：20 秒'),[...seen].join(' | '));assert.ok(seen.has('口令：單腳站穩，雙手放胸前；可以的話往上延伸，手心相對。'));assert.ok(seen.has('主要訓練：單腳平衡、臀中肌、核心'));
 assert.ok(seen.has('注意事項：腳掌貼大腿內側或小腿，避開膝蓋關節')&&seen.has('注意事項：站不穩先扶牆，左右各做一次。'));assert.ok([...seen].some(t=>t.startsWith('呼吸：')));
 panel.dispose();
});

// 「這個動作練到哪裡」 (issue 2593): the coach's AI answers from the lesson's 主要訓練; eleven lessons had none.
test('issue 2593: every lesson says what it trains, and each part of it is whole on a phone\'s second line',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');
 for(const l of Object.values(ALL_LESSONS)){assert.ok(l.muscle&&l.muscle.length<=30,`${l.name}: 主要訓練`);for(const m of l.muscle.split('、'))assert.ok(`主要訓練：${m}`.length<=18,`${l.name}: ${m}`);}
 for(const id of ['reach','side','open','cactus','alternate','star','arm-circles','forearm-turn','lunge','reach-behind','wide-fold'])assert.ok(`主要訓練：${ALL_LESSONS[id].muscle}`.length<=18,`${ALL_LESSONS[id].name}: more than one line`);
});

test('注意事項 a sentence at a time, a long one in pieces that fit a phone\'s line', async ()=>{
 assert.deepEqual(sentences('額頭可墊毛巾；膝蓋不舒服在小腿下墊枕頭，孕期或膝傷請先諮詢專業人員。'),['額頭可墊毛巾','膝蓋不舒服在小腿下墊枕頭','孕期或膝傷請先諮詢專業人員。']);
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');
 for(const l of Object.values(ALL_LESSONS))for(const t of sentences(l.caution))assert.ok(t.length<=24,`${l.name}: ${t}`);
});

// #1585: in full screen nothing showed what the coach answered; it goes on the hint line for COACH_LINE_MS.
test('what the coach just answered shows on the hint line, then the lesson again',async()=>{
 const {COACH_LINE_MS}=await import('../src/devices/bars/hint.js');
 let now=0,said='嗨，想先聊聊？';const nodes=new Map();
 const document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({getCoachLine:()=>said,document,getInterval:()=>250,getHint:()=>null,getFrame:()=>courseFrame(8),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
 panel.refresh();assert.doesNotMatch(nodes.get('stage-hint-message').textContent,/教練：/,'the line there at the start is not news');
 now=1000;said='慢慢吐氣，肩膀放鬆。';panel.refresh();assert.equal(nodes.get('stage-hint-message').textContent,'教練：慢慢吐氣，肩膀放鬆。');
 now=1000+COACH_LINE_MS+1;panel.refresh();assert.doesNotMatch(nodes.get('stage-hint-message').textContent,/教練：/);panel.dispose();
});

test('issue 1575: before a lesson the safety line is whole in large text too: it is marked, and the style gives it the lines it needs',async()=>{
 const {SAFETY_LINE}=await import('../src/devices/bars/hint.js'),{readFileSync}=await import('node:fs'),nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getInterval:()=>250,getHint:()=>null,getFrame:()=>courseFrame(0),isPlaying:()=>false,isCameraActive:()=>false,now:()=>0,setTimer:()=>1,clearTimer(){}});
 assert.equal(nodes.get('stage-hint-message').textContent,SAFETY_LINE);assert.equal(nodes.get('stage-hint').dataset.kind,'safety');panel.dispose();
 const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');assert.match(css,/\[data-kind=safety\] #stage-hint-message\{-webkit-line-clamp:7\}/);assert.match(css,/\[data-kind=safety\]\{height:auto/);
});

test('issue 1013: a room on a wide screen: the choices are on the right, the room goes on behind them, and what the room says is no warning',async()=>{
 const {readFileSync}=await import('node:fs'),css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.doesNotMatch(css,/data-level-phase="choose"\] #viewport/,'the yoga hall\'s pale green showed beside the picture');assert.match(css,/html\[data-level-phase="choose"\] \.choice-warning\{color:inherit\}/);assert.match(css,/@media\(orientation:landscape\)\{html\[data-level-phase="choose"\] \.show-choices\{left:auto/);
});
test('issue 1981: the camera is on, its models still loading: the line does not say to turn it on',async()=>{
 const {readFileSync}=await import('node:fs');
 assert.match(readFileSync('src/app.js','utf8'),/isCameraActive:\(\)=>Boolean\(posePanel\?\.mediaStatus\.open\)/);
});

// The person, 2026-12-23: 「文字遠遠看不到」. The cue was 13 px, cut off with 「…」 by a sentence about the camera behind it, over a line of 11 px.
test('issue 605: the cue is whole and alone on the message line, camera on or off; the camera\'s sentence takes a turn on the second line',()=>{
 let now=0;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}},frame=courseFrame(8);
 const panel=setupHintDisplay({document,getHint:()=>null,getFrame:()=>frame,isPlaying:()=>true,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}}),seen=new Set();
 for(;now<90000;now+=5000){panel.refresh();assert.equal(nodes.get('stage-hint-message').textContent,frame.cue);seen.add(nodes.get('stage-hint-values').textContent);}
 assert.ok([...seen].some(t=>/開啟相機/.test(t)));panel.dispose();
});
test('issue 605: on an upright phone every cue fits its two lines, and no text of the lesson is under 13 px',async()=>{
 const {readFileSync}=await import('node:fs'),css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8'),{ALL_LESSONS}=await import('../src/courses/index.js');
 const px=rule=>{const m=css.match(rule);assert.ok(m,String(rule));return Number(m[1])*16;},upright=css.slice(css.indexOf('Two bars only'));
 const size=Number(upright.match(/\.stage-hint,body\.practice-fullscreen \.show-caption\{[^}]*font-size:([\d.]+)rem/)[1])*16,under=Number(upright.match(/#stage-hint-values\{font-size:([\d.]+)rem/)[1])*16;
 assert.ok(size>=17&&under>=13,`${size} ${under}`);assert.ok(px(/\.stage-hint\{position:absolute[^}]*font-size:([\d.]+)rem/)>=16);
 const line=Number(upright.match(/--bar-line:max\((\d+)px/)[1]);assert.ok(2*size*1.3+under*1.3+1+6<=line,'the message in two lines and the line under it');
 const room=Math.floor((360-24-28-2)/size)*2,cues=new Set(Object.values(ALL_LESSONS).flatMap(l=>Array.from({length:Math.ceil(l.duration)},(_,t)=>l.cue(t).cue)));assert.ok(cues.size>50,`${cues.size}`);
 for(const cue of cues)assert.ok(cue.length<=room,`${cue.length} > ${room}: ${cue}`);
});

test('issue 2150: in English the line under the cue has two rows on an upright phone: whom 站姿上舉 may hurt is there whole at the start, not in pieces till the arms are up',async t=>{
 const {readFileSync}=await import('node:fs'),css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8'),V=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
 assert.match(css,/orientation:portrait\)\{:lang\(en\) #stage-hint-values\{[^}]*-webkit-line-clamp:2/);assert.ok(Number(css.match(/html:lang\(en\) body\.practice-fullscreen \.studio\{--bar-line:max\((\d+)px/)[1])>=2*17*1.3+2*13*1.3+7,'the bar has the height for it');
 const L=await import(`../src/devices/language/index.js?v=${V}`),{BOOKS}=await import(`../src/devices/language/en/index.js?v=${V}`),H=await import(`../src/devices/bars/hint.js?v=${V}`),before=globalThis.getComputedStyle;
 t.after(()=>{L.learn(null);if(before)globalThis.getComputedStyle=before;else delete globalThis.getComputedStyle;});L.learn(...BOOKS);
 const shown=rows=>{globalThis.getComputedStyle=()=>({fontSize:'13px',webkitLineClamp:rows?String(rows):'none'});let now=0;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},clientWidth:306});return nodes.get(id);},addEventListener(){},removeEventListener(){}},all=[];
  const panel=H.setupHintDisplay({document,getHint:()=>null,getFrame:()=>courseFrame(now/1000),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});for(;now<9000;now+=250){panel.refresh();const text=L.tr(nodes.get('stage-hint-values').textContent);if(text&&text!==all.at(-1))all.push(text);}panel.dispose();return all;};
 const care=all=>all.filter(s=>/^Take care/.test(s));assert.deepEqual(care(shown(2)),['Take care: Hurt neck or shoulder, high blood pressure: hands at chest, not overhead']);assert.ok(care(shown(0)).length>=2,'on one row');
});

test('issue 2150: a caution in English does not end on a page of a word or two (「… less」), and the doctor\'s line before a lesson is whole on a narrow phone',async t=>{
 const {readFileSync}=await import('node:fs'),css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8'),V=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
 assert.match(css,/:lang\(en\) \.stage-hint:not\(\[data-kind=safety\]\)\{max-height/);
 const L=await import(`../src/devices/language/index.js?v=${V}`),{BOOKS}=await import(`../src/devices/language/en/index.js?v=${V}`),H=await import(`../src/devices/bars/hint.js?v=${V}`),{ALL_LESSONS}=await import(`../src/coach/lesson/course.js?v=${V}`);t.after(()=>L.learn(null));L.learn(...BOOKS);
 for(const l of Object.values(ALL_LESSONS))for(const said of H.cautionsOf(l.caution)){const pages=H.coachPages(said,60);if(pages.length<2)continue;assert.ok(pages.at(-1).split(' ').length>3,`${l.id}: ${pages.join(' / ')}`);assert.equal(pages.join(' ').replace(/… /g,''),L.tr(said));}
});

test('issue 1585, 2026-12-25 (the phone cut off an answer of 90 characters): a long answer turns its pages, each fits two lines, and nothing of it is lost',()=>{
 const long='你做得很好，肩膀可以再放鬆一點。吸氣的時候把手慢慢往上延伸，吐氣的時候讓肩膀沉下來！如果覺得手舉得很累，可以先放下來休息一下，等一下我們再繼續。你想要先休息，還是跟我再做一次呢？';
 const pages=coachPages(long);assert.ok(pages.length>=3);assert.equal(pages.join(''),long);for(const p of pages)assert.ok(p.length<=COACH_PAGE_CHARS,p);
 assert.ok(coachPages('好'.repeat(95)).every(p=>p.length<=COACH_PAGE_CHARS),'no comma at all');assert.deepEqual(coachPages('好，我等你。'),['好，我等你。']);assert.deepEqual(coachPages(''),[]);
 // A narrower box or larger text: shorter pages, nothing lost (390 wide at 26 px and 320 wide cut the third line off).
 const at=(w,px,lines='2')=>pageRoom({clientWidth:w},()=>({webkitLineClamp:lines,fontSize:`${px}px`}));assert.equal(at(336,17),COACH_PAGE_CHARS);assert.equal(at(336,27.625),19);assert.equal(at(266,17),25);assert.equal(pageRoom({}),COACH_PAGE_CHARS);
 for(const room of [19,25])assert.ok(coachPages(long,room).every(p=>p.length<=room)&&coachPages(long,room).join('')===long);
 let now=0,said='',times=0;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getCoachLine:()=>said,getCoachLines:()=>times,getHint:()=>null,getFrame:()=>courseFrame(8),isPlaying:()=>false,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 said=long;times=1;const seen=[];for(now=1000;now<1000+long.length*250;now+=500){panel.refresh();const t=nodes.get('stage-hint-message').textContent;if(seen.at(-1)!==t)seen.push(t);}
 assert.deepEqual(seen,pages.map(p=>`教練：${p}`));panel.refresh();assert.doesNotMatch(nodes.get('stage-hint-message').textContent,/^教練：/,'gone after its last page');panel.dispose();
});

// Found by a tracer, 2026-12-25: with the camera on 「吻合 79%・保持 0.0 秒 · 注意事項：後腳踩穩、腳尖斜…」: on a phone no caution, breath or cue of the second line could be read whole.
test('issue 605: with the camera on, the second line of a phone cuts nothing: the numbers and the lesson\'s texts take turns where they do not fit side by side; a wide one has both',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js'),lesson=ALL_LESSONS['y1-warrior-1'],was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'13px',webkitLineClamp:'2'});
 const run=width=>{let now=0;const seen=new Set(),nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},title:'',clientWidth:width});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
  const hint={id:'x',message:'左手抬高一點。',kind:'hint',timestamp:0,tally:'吻合 79%・保持 0.0 秒',supplement:{message:'手臂再往上延伸，肩膀放鬆，不要聳肩。'}},panel=setupHintDisplay({document,getHint:()=>hint,getFrame:()=>({lesson,localTime:9,complete:false,cue:'保持胸口向前提起，後腿持續發力，穩定呼吸，肩膀放鬆。',label:'停留'}),isPlaying:()=>true,isCameraActive:()=>true,getEffort:()=>'現在用力：右膝股四頭肌（中）、右髖臀中肌（中）　伸展：小腿後側、髂腰肌',now:()=>now,setTimer:()=>1,clearTimer(){}});
  for(;now<120000;now+=500){panel.refresh();seen.add(nodes.get('stage-hint-values').textContent);}panel.dispose();return [...seen];};
 try{
  const phone=run(336),all=phone.join('\n');for(const line of phone)assert.ok([...line].reduce((n,c)=>n+(c<'\u2000'?.6:1),0)*13<=336,line);
  assert.ok(phone.includes('吻合 79%・保持 0.0 秒'));for(const c of sentences(lesson.caution))assert.ok(phone.includes(`注意事項：${c}`),`${c}\n${all}`);assert.ok(phone.includes(`呼吸：${lesson.breath}`));assert.ok(phone.includes('口令：保持胸口向前提起，後腿持續發力')&&phone.includes('口令：穩定呼吸，肩膀放鬆。')&&phone.includes('伸展：小腿後側、髂腰肌'),all);assert.match(all,/^AI：手臂再往上延伸/m);
  for(const line of run(1200))assert.match(line,/^吻合 79%・保持 0\.0 秒 · .+AI：/);
 }finally{globalThis.getComputedStyle=was;}
});

// Round 68: which text stood on the second line was counted off the clock over a list that changes several times a second (the muscles at work, a hint that comes and goes, the
// numbers of a hold): on the page 24 of 43 texts stood under 1.4 s in one minute of 基本課程一, and none could be read.
test('issue 605: a text of the second line is there for its whole turn, whatever else there is to say meanwhile; what was not there yet comes first',()=>{
 let now=0,n=0;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},title:'',clientWidth:336});return nodes.get(id);},addEventListener(){},removeEventListener(){}},frame=courseFrame(8),was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'13px',webkitLineClamp:'2'});
 const hints=[null,{id:'a',message:'左手抬高一點。',kind:'hint',timestamp:0,tally:'吻合 79%・保持 0.0 秒',values:{measured:120,target:165}},{id:'b',message:'很接近。',kind:'observed',timestamp:0}],efforts=['','現在用力：右肩三角肌中束（中）','現在用力：左肩三角肌中束（中）、右腰腹斜肌（中）　伸展：背闊肌'];
 try{
  const panel=setupHintDisplay({document,getHint:()=>hints[n%3],getEffort:()=>efforts[n%5%3],getFrame:()=>frame,isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}}),turns=[];
  for(;now<60000;now+=250,n++){panel.refresh();const t=nodes.get('stage-hint-values').textContent.replace(/吻合.*|影像角度.*/,'#');if(turns.at(-1)?.t!==t)turns.push({t,at:now});}
  // Up to the first 「現在用力」, and that one too, as long as it takes to read (issue 2631: her first hold is over at 10 s), after that 5 s each.
  const round=turns.findIndex(x=>/^(現在用力|伸展)/.test(x.t)),reads=t=>Math.min(5000,Math.max(2500,t.replace(/^[^：]*：/,'').length*250));
  for(let i=1;i<turns.length;i++)if(turns[i-1].t!=='#')assert.ok(turns[i].at-turns[i-1].at>=(i-1<=round?reads(turns[i-1].t):5000),JSON.stringify(turns.slice(i-1,i+1)));
  assert.ok(sentences(frame.lesson.caution).every(c=>turns.slice(0,8).some(x=>x.t===`注意事項：${c}`)),JSON.stringify(turns));panel.dispose();
 }finally{globalThis.getComputedStyle=was;}
});

// Round 69: 戰士一式 raises the arms at 3 s, and 「高血壓雙手不要高舉，放胸前」 was the fifth caution: with the camera on it stood there at 28 s, both sides done; 下犬式「高血壓、青光眼…不要做」 at 35 s of 45.
test('issue 605: whom a pose may hurt is told before it is held, on a phone with the camera on',async()=>{
 const {ALL_LESSONS,courseFrame:at}=await import('../src/coach/lesson/course.js'),was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'13px',webkitLineClamp:'2'});
 try{for(const lesson of Object.values(ALL_LESSONS).filter(l=>/高血壓|青光眼|孕期|傷|痛|暈/.test(l.caution||''))){
  let now=0;const seen=[],nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},title:'',clientWidth:336});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
  const panel=setupHintDisplay({document,getHint:()=>({id:'x',message:'左手抬高一點。',kind:'hint',timestamp:0,tally:'吻合 79%・保持 0.0 秒'}),getFrame:()=>({...at(8),lesson}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
  for(;now<60000;now+=500){panel.refresh();const c=nodes.get('stage-hint-values').textContent.match(/^注意事項：(.*)/)?.[1];if(c&&!seen.includes(c))seen.push(c);}panel.dispose();
  assert.match(seen.slice(0,1).join(),/高血壓|青光眼|孕期|傷|痛|暈|諮詢/,`${lesson.name}: ${seen.join(' | ')}`);
 }}finally{globalThis.getComputedStyle=was;}
});

// Round 70: 骨質疏鬆 put one more into the twists' list (#2287), and every upright phone read 「孕期、骨質疏鬆、腰椎或椎」 and then 「間盤有傷、腹部剛動過手術」.
test('issue 2150: a list too long for a phone\'s line is cut between its words, never inside one',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js'),was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'13px',webkitLineClamp:'2'});
 try{for(const id of ['y1-twist','y1-twist-both','y1-twist-deep','y1-fold','wide-fold'])for(const width of [286,324,340,380]){
  let now=0;const lesson=ALL_LESSONS[id],seen=[],nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{},title:'',clientWidth:width});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
  const panel=setupHintDisplay({document,getHint:()=>null,getFrame:()=>({...courseFrame(8),lesson}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
  for(;now<90000;now+=500){panel.refresh();const c=nodes.get('stage-hint-values').textContent.match(/^注意事項：(.*)/)?.[1];if(c&&!seen.includes(c))seen.push(c);}panel.dispose();
  for(const c of seen)assert.ok(('注意事項：'+c).length*13<=width,`${id} at ${width}: ${c}`);
  for(const word of ['骨質疏鬆','椎間盤','青光眼'].filter(w=>lesson.caution.includes(w)))assert.ok(seen.some(c=>c.includes(word)),`${id} at ${width}: ${word} in ${seen.join(' | ')}`);
 }}finally{globalThis.getComputedStyle=was;}
});

// Round 71: from the second visit on the camera opens by itself, and 「主要關節已入鏡。按開始／繼續後…」, or why it does not open, had the line before the page was seen: who should ask a doctor first was never read again.
test('issue 2150: before a lesson who should ask a doctor first is on the line for the time it takes to read, whatever the camera says; then the camera\'s words, and in the lesson at once', async () => {
 const {SAFETY_LINE,SAFETY_MS}=await import('../src/devices/bars/hint.js');let now=0,playing=false,at=0,ready=false;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},title:''});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 const seen=()=>{panel.refresh();return nodes.get('stage-hint-message').textContent;},camera={id:'c',kind:'info',message:'主要關節已入鏡。',timestamp:0};
 const panel=setupHintDisplay({document,getHint:()=>camera,getFrame:()=>courseFrame(at),isPlaying:()=>playing,isCameraActive:()=>true,isReady:()=>ready,now:()=>now,setTimer:()=>1,clearTimer(){}});
 now=60000;assert.equal(seen(),SAFETY_LINE);ready=true;assert.equal(seen(),SAFETY_LINE);assert.ok(SAFETY_MS>=SAFETY_LINE.length*250);
 now+=SAFETY_MS-500;assert.equal(seen(),SAFETY_LINE,'its whole time, counted from when the page is seen');now+=1000;assert.equal(seen(),camera.message);
 playing=true;at=.5;now+=500;assert.equal(seen(),camera.message);panel.dispose();
});
// 基本課程一's second movement: 「有疑問先諮詢專業人員」 stood between 「肩、頸或背有傷先不要做」 and its other half, and 「或手只舉到肩膀高」 came alone.
test('issue 2150: on the narrow line 「或…」 comes right after what it is the other way of',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');
 assert.deepEqual(cautionsOf('有疑問先看說明；肩、頸或背有傷先不要做，或手只舉到肩膀高；膝蓋痛就停。'),['肩、頸或背有傷先不要做','或手只舉到肩膀高','膝蓋痛就停。','有疑問先看說明']);
 for(const l of Object.values(ALL_LESSONS)){const said=sentences(l.caution),told=cautionsOf(l.caution);assert.deepEqual([...told].sort(),[...said].sort(),l.name);said.forEach((s,i)=>{if(i&&s.startsWith('或'))assert.equal(told[told.indexOf(s)-1],said[i-1],l.name);});}
});

// With the phone's text at 150 % 「肩、頸有傷，雙手不要舉過頭」 is two turns: for five seconds of her raised arms the line said 「注意事項：雙手不要舉過頭」 to everybody.
// 嬰兒式 read 「注意事項：膝蓋不舒服」 for five seconds, and only then what to do about it.
test('issue 2150: a caution in two turns says in the second one too whom it is for',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');for(const l of Object.values(ALL_LESSONS))for(const c of cautionsOf(l.caution))assert.doesNotMatch(c,/^[^，]*不舒服$/,`${l.name}: ${c}`);
 const was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'19.5px',webkitLineClamp:'2'});
 try{for(const id of ['reach','alternate','y1-morning-sun']){let now=0;const lesson=ALL_LESSONS[id],seen=new Set(),nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{},title:'',clientWidth:336});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
  const panel=setupHintDisplay({document,getHint:()=>null,getFrame:()=>({index:0,lesson,localTime:now/1000,complete:false,...lesson.cue(now/1000)}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
  for(;now<15000;now+=250){panel.refresh();seen.add(nodes.get('stage-hint-values').textContent);}panel.dispose();
  assert.ok(seen.has('注意事項：肩頸傷、高血壓：')&&seen.has('注意事項：…手放胸前'),id);assert.ok(seen.has('注意事項：…不要舉過頭'),`${id}: ${[...seen].join(' | ')}`);}}finally{globalThis.getComputedStyle=was;}
});

test('issue 2150: a caution in pieces: whom it is for stands together, and what is left of it shows that it goes on',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js'),was=globalThis.getComputedStyle;
 const turns=(id,width,size)=>{globalThis.getComputedStyle=()=>({fontSize:`${size}px`,webkitLineClamp:'2'});let now=0;const nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{},clientWidth:width});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
  const panel=setupHintDisplay({document,getInterval:()=>250,getHint:()=>null,getFrame:()=>({index:0,localTime:1,lesson:ALL_LESSONS[id],cue:'站穩。',label:'a'}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}}),out=[];
  for(;now<60000;now+=250){panel.refresh();const t=nodes.get('stage-hint-values').textContent;if(t.startsWith('注意事項：')&&!out.includes(t.slice(5)))out.push(t.slice(5));}panel.dispose();return out;};
 try{
  assert.deepEqual(turns('side',286,19.5).slice(0,3),['背傷別做','肩頸傷、高血壓：','…手放胸前']);assert.deepEqual(turns('y1-down-dog',286,13).slice(0,2),['高血壓、青光眼或頭暈','…不要做或縮短停留。']);
  assert.deepEqual(turns('y1-tree',286,19.5).slice(0,2),['高血壓雙手不要高舉','…放胸前']);
  for(const id of Object.keys(ALL_LESSONS))for(const [w,px] of [[286,13],[286,19.5],[356,19.5]])for(const t of turns(id,w,px)){assert.doesNotMatch(t,/^.{1,2}、$/,`${id} ${w} ${px}`);assert.doesNotMatch(t,/^(先不要做|放胸前|不要久停)/,`${id} ${w} ${px}: ${t}`);assert.ok(t.length+5<=w/px/1.03+.01,`${id} ${w} ${px}: ${t}`);}
 }finally{globalThis.getComputedStyle=was;}
});

// 「下一個動作」: the movement changes, and she stands still while she answers. 「肩、頸或背有傷先不要做」 was there for a quarter of a second, and the line went on with 「或手只舉到肩膀高」.
test('issue 2150: a text cut short by her answer or a pause was not read: it comes again, first',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');let now=0,playing=true,id='reach';const nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{}});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getInterval:()=>250,getHint:()=>null,getFrame:()=>({index:0,localTime:1,lesson:ALL_LESSONS[id],cue:'站穩。',label:'a'}),isPlaying:()=>playing,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
 const run=ms=>{const till=now+ms;for(;now<till;now+=250)panel.refresh();return nodes.get('stage-hint-values').textContent;};
 run(3000);id='side';assert.match(run(250),/背傷別做，肩頸傷、高血壓：手放胸前/);playing=false;run(1750);playing=true;
 assert.match(run(4500),/高血壓：手放胸前/,'whom it may hurt first');assert.match(run(1000),/有疑問先諮詢/);
 playing=false;run(1000);playing=true;assert.match(run(500),/有疑問先諮詢/);run(4000);assert.match(run(1500),/^呼吸/);
 playing=false;run(1000);playing=true;run(4750);playing=false;run(1000);playing=true;assert.doesNotMatch(run(500),/^呼吸/,'read to its end: the next one');panel.dispose();
});

// 貓牛式 read 「注意事項：先諮詢專業人員。」 by itself, and whom it is for (「骨質疏鬆、椎間盤突出」) half a minute later, when the back had been round and hollow twice.
test('issue 2150: 「先諮詢專業人員」 comes right after whom it is for, before how the move is done, in every lesson',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');
 assert.deepEqual(cautionsOf(ALL_LESSONS['y1-cat-cow'].caution).slice(0,3),['脖子有傷，頭跟背成一直線','骨質疏鬆、椎間盤突出','先諮詢專業人員。']);
 for(const l of Object.values(ALL_LESSONS)){const said=sentences(l.caution),told=cautionsOf(l.caution);said.forEach((s,i)=>{if(i&&/^先諮詢(?!.*：)/.test(s))assert.equal(told[told.indexOf(s)-1],said[i-1],`${l.name}: ${told.join(' | ')}`);});}
});
// Issue 2386 asked it of 嬰兒式 too, whose back is round for 45 seconds: only 貓牛式 had it.
test('issue 2150: 嬰兒式 says of weak bones and a slipped disc what 貓牛式 says, first of all',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');assert.deepEqual(cautionsOf(ALL_LESSONS['y1-child'].caution).slice(0,2),['孕期、膝傷、骨質疏鬆、椎間盤突出','先諮詢專業人員。']);
});

// The line's first text stands 5 s: 左右側伸展 had both arms over the head at 2.1 s, and 「高血壓雙手不要高舉」 came at 10 s; the twists had turned before 「先諮詢」.
test('issue 2625: who is not to raise the arms, and who asks first, is on the line before the arms are up or the chest turns, in every lesson',async()=>{
 const {ALL_LESSONS,motionAt}=await import('../src/coach/lesson/course.js');let up=0,turned=0;
 const when=(l,is)=>{for(let t=0;t<l.duration;t+=.1)if(is(motionAt(l.id,t)))return t;return null;},was=globalThis.getComputedStyle;
 try{const px=14;for(const l of Object.values(ALL_LESSONS)){
  globalThis.getComputedStyle=()=>({fontSize:`${px}px`,webkitLineClamp:'2'});let now=0;const nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{},clientWidth:330});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
  const panel=setupHintDisplay({document,getHint:()=>null,getFrame:()=>({index:0,lesson:l,localTime:now/1000,complete:false,...l.cue(now/1000)}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}});
  const by=t=>{const out=[];for(;now<t*1000;now+=100){panel.refresh();out.push(nodes.get('stage-hint-values').textContent);}panel.dispose();return out.join(' ');};
  const arms=l.holds.some(([a,b])=>{const m=motionAt(l.id,(a+b)/2);return !l.side&&!m.behind?.left&&!m.behind?.right&&!m.tilt&&Math.max(m.left?.arm||0,m.right?.arm||0)>2.4;})?when(l,m=>Math.max(m.left?.arm||0,m.right?.arm||0)>1.75):null,turn=when(l,m=>Math.abs(m.twist||0)>.1);
  if(arms!==null){up++;const said=by(arms);assert.match(said,/高血壓.*放胸前/,`${l.name} ${px}: arms up at ${arms.toFixed(1)} s, said ${said.slice(0,60)}`);if(/肩頸傷/.test(l.caution))assert.match(said,/肩頸傷.*放胸前/,l.name);}
  else if(turn!==null){turned++;assert.match(by(turn),/先諮詢/,`${l.name} ${px}: turns at ${turn.toFixed(1)} s`);}else panel.dispose();}}finally{globalThis.getComputedStyle=was;}
 assert.ok(up>=6&&turned>=3,`${up} ${turned}`);
});
test('issue 2642: on the town map the line is there while it holds what the coach says, and only then', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /html\[data-play-mode="on"\]\[data-level-phase="map"\] :is\(\.stage-playback,\.stage-hint:not\(\[data-kind="coach"\]\),#stage-hint-values\)/);
});

// 深蹲 was over before its breath had come; in 13 lessons 「現在用力」 came after the first hold.
test('issue 2631: whom it may hurt first, then 呼吸 and 現在用力, before how the move is done well; both have been there before the first hold of every lesson is over',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js'),was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'14px',webkitLineClamp:'2'});
 try{for(const l of Object.values(ALL_LESSONS)){let now=0;const nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{},clientWidth:330});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
  const panel=setupHintDisplay({document,getHint:()=>null,getEffort:()=>'現在用力：股四頭肌、臀大肌',getFrame:()=>({index:0,lesson:l,localTime:now/1000,complete:false,...l.cue(now/1000)}),isPlaying:()=>true,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}}),turns=[];
  for(;now<l.duration*1000;now+=250){panel.refresh();const t=nodes.get('stage-hint-values').textContent;if(turns.at(-1)?.t!==t)turns.push({t,at:now/1000});}panel.dispose();
  const at=k=>turns.find(x=>x.t.startsWith(k))?.at??Infinity,who=cautionsOf(l.caution).find(c=>/高血壓|孕期|諮詢|傷|痛/.test(c));
  if(who)assert.ok(at('注意事項')<at('呼吸')&&at('呼吸')<at('現在用力'),l.name);
  const well=/膝蓋朝腳尖|重量在腳跟|後腳踩穩|手肘微彎/;assert.ok(!turns.some(x=>well.test(x.t)&&x.at<at('現在用力')),l.name);
  assert.ok(Math.max(at('現在用力'),at('呼吸'))<l.holds[0][1],`${l.name}: 呼吸 ${at('呼吸')} s, 現在用力 ${at('現在用力')} s, the hold ends at ${l.holds[0][1]}`);}}finally{globalThis.getComputedStyle=was;}
});

// On a computer without a camera 「這台沒有相機」 came 0.1 s after the first move's caution, which never came back in that move.
test('issue 2150: a caution cut short by a word that comes at once is said again after it',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js');let now=0,went=null;const nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{}});return nodes.get(i);},addEventListener(){},removeEventListener(){}};
 const panel=setupHintDisplay({document,getInterval:()=>250,getHint:()=>null,getWent:()=>went,getFrame:()=>({index:0,localTime:1,lesson:ALL_LESSONS['y1-squat'],cue:'站穩。',label:'a'}),isPlaying:()=>true,isCameraActive:()=>false,now:()=>now,setTimer:()=>1,clearTimer(){}});
 const run=ms=>{const till=now+ms;for(;now<till;now+=250)panel.refresh();return nodes.get('stage-hint-values').textContent;};
 const first=run(500);assert.match(first,/^注意事項：/);went=['這台沒有相機，跟著教練做就好。'];assert.match(run(1000),/沒有相機/);went=null;assert.equal(run(2000),first);panel.dispose();
});

// Pressed from rest the line was empty before the start, and that counted as the first round: 站姿上舉's 「伸展」 came after its hold.
test('issue 2150: begun from rest, or joined in the middle of a floor lesson, the first round is as quick as after another movement',async()=>{
 const {ALL_LESSONS}=await import('../src/coach/lesson/course.js'),was=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({fontSize:'14px',webkitLineClamp:'2'});
 try{for(const [id,from,width] of [['reach',0,330],['y1-cobra',18,260]]){const l=ALL_LESSONS[id];let now=0,playing=false;const nodes=new Map(),document={hidden:false,getElementById(i){if(!nodes.has(i))nodes.set(i,{textContent:'',hidden:true,dataset:{},clientWidth:width});return nodes.get(i);},addEventListener(){},removeEventListener(){}},t=()=>from+(playing?now/1000-2:0);
  const panel=setupHintDisplay({document,getHint:()=>null,getEffort:()=>playing?'現在用力：背部':'',getFrame:()=>({index:0,lesson:l,localTime:t(),complete:false,...l.cue(t())}),isPlaying:()=>playing,isCameraActive:()=>true,now:()=>now,setTimer:()=>1,clearTimer(){}}),seen={};
  for(;t()<l.holds[0][1];now+=250){if(now>=2000)playing=true;panel.refresh();const k=nodes.get('stage-hint-values').textContent.split('：')[0];if(playing)seen[k]??=t();}panel.dispose();
  assert.ok(seen['呼吸']&&seen['現在用力'],`${l.name}: ${JSON.stringify(seen)}`);}}finally{globalThis.getComputedStyle=was;}
});

test('issue 2150: 「像照鏡子」 stands on the line from the front only; from behind the coach it says that left and right are the other way round',()=>{
 let behind=false,hint=null;const nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{}});return nodes.get(id);},addEventListener(){},removeEventListener(){}},frame={...courseFrame(8),cue:'像照鏡子一樣跟著教練：舉你自己的左手，右手放在身側。'};
 const panel=setupHintDisplay({document,fromBehind:()=>behind,getInterval:()=>250,getHint:()=>hint,getFrame:()=>frame,isPlaying:()=>true,isCameraActive:()=>false,now:()=>0,setTimer:()=>1,clearTimer(){}}),line=()=>{panel.refresh();return nodes.get('stage-hint-message').textContent;};
 assert.equal(line(),frame.cue);behind=true;assert.equal(line(),'從背面看，左右相反：舉你自己的左手，右手放在身側。');behind=false;assert.equal(line(),frame.cue);panel.dispose();
 assert.equal(behindSays('請舉起你自己的左手：像照鏡子，和教練在畫面的同一邊。'),'請舉起你自己的左手。');assert.equal(behindSays('像照鏡子一樣跟著教練：向你的右側側彎（和教練在畫面的同一邊）。'),'從背面看，左右相反：向你的右側側彎。');assert.equal(behindSays('肩膀放鬆。'),'肩膀放鬆。');
});

test('issue 2868: the first words of a lesson are measured as the line they stand on, not as the safety line before them, which has seven rows',()=>{
 const was=globalThis.getComputedStyle,nodes=new Map(),document={hidden:false,getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true,dataset:{},clientWidth:330});return nodes.get(id);},addEventListener(){},removeEventListener(){}};
 let box=null,playing=false,t=0;globalThis.getComputedStyle=()=>({fontSize:'16px',webkitLineClamp:box?.dataset.kind==='safety'?'7':'2'});
 try{const cue='吸氣，雙臂從身體兩側慢慢往上舉到頭頂，肩膀放鬆，不要聳起來，手指往天花板伸長，再慢慢把手放回身體兩側。';
  const panel=setupHintDisplay({document,getHint:()=>null,getFrame:()=>({...courseFrame(0),index:0,localTime:playing?1:0,cue}),isPlaying:()=>playing,isCameraActive:()=>false,now:()=>t,setTimer:()=>1,clearTimer(){}});
  box=[...nodes.values()].find(n=>n.dataset.kind);assert.equal(box.dataset.kind,'safety');playing=true;t=1000;panel.refresh();const line=nodes.get('stage-hint-message').textContent;
  assert.equal(box.dataset.kind,'info');assert.ok(line.length<cue.length&&cue.includes(line.slice(0,8)),line);panel.dispose();}finally{globalThis.getComputedStyle=was;}
});
