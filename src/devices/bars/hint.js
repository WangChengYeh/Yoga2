// The bottom bar's hint place (bars.hint, index.js; issue 656: it was a display file of its own that looked its
// elements up itself). 4 Hz display state, independent of rendering, pose inference and speech.
import { english, tr } from '../language/index.js?v=0.20.129';
import { frontOf } from '../display/front.js?v=0.20.129';
import { createBars } from './index.js?v=0.20.129';
/** How long the coach's answer stays on the hint line (#1585: in full screen nothing else showed it). */
export const COACH_LINE_MS = 8000;
/** #1575 (App Store 1.4.1): on the screen before a lesson starts, with who should ask first. The bottom line is what the app's full screen shows,
 *  two lines at most on a phone (a small one too), so it says nothing of 開始: the button is right under it. The side panel says it too. */
export const SAFETY_LINE = '孕期、高血壓、青光眼、最近受傷或手術，請先問醫生。不適就停；本 App 不是醫療建議。';
export const LESSON_TURN_MS=5000,NUMBERS_MS=2000,LINE_CHARS=18;
// A text a phone's one line holds at a time: its sentences (「；」), a long one in pieces at its commas.
export function sentences(text=''){
 if(english())return tr(String(text||'')).split(/; ?/).map(t=>t.trim()).filter(Boolean).map((t,i)=>i?t[0].toUpperCase()+t.slice(1):t); // as wide as the line is: cut() turns it into pages
 const out=[];for(const s of String(text||'').split('；').map(t=>t.trim()).filter(Boolean)){
  if(s.length<=LINE_CHARS){out.push(s);continue;}let cur='';
  for(const piece of s.split(/(?<=，)/)){if(cur&&(cur+piece).length>LINE_CHARS){out.push(cur.replace(/，$/,''));cur='';}cur+=piece;}
  if(cur)out.push(cur);}
 return out;
}
// Whom a pose may hurt (高血壓、青光眼、孕期、有傷、會痛、頭暈) is told before how it is done well: at five to seven seconds a turn the last of six cautions came when the pose was over.
const HURTS=/高血壓|青光眼|孕期|骨質疏鬆|椎間盤|傷|痛|暈|諮詢/;
// 「或…」 is the other half of the piece before it and stays behind it: 左右側伸展's 「或手只舉到肩膀高」 came alone, after 「有疑問先諮詢專業人員」.
const HURTS_EN=/pressure|glaucoma|pregnan|osteoporosis|disc|injur|surgery|hurt|dizz|ask |uncomfortable/i;
const parted=text=>{const all=sentences(text),hurts=(s,i)=>(english()?HURTS_EN:HURTS).test(s)||s.startsWith('或')&&i>0&&HURTS.test(all[i-1]);return {who:all.filter(hurts),how:all.filter((s,i)=>!hurts(s,i))};};
export const cautionsOf=text=>{const {who,how}=parted(text);return [...who,...how];};
/** Two lines on a phone, with 「教練：」 before them, at the usual text size; how long a character stays (41 of them took her 10.5 s, #1633), and a page at least. */
export const COACH_PAGE_CHARS=30,COACH_CHAR_MS=250,COACH_PAGE_LEAST_MS=2500;
/** How long the safety line stands before the camera's own words may have the line: as long as it takes to read. */
export const SAFETY_MS=SAFETY_LINE.length*COACH_CHAR_MS;
/** The characters a page may have where the box is narrower or the text larger: whole lines, less 「教練：」 and one a line that a comma takes along. */
export function pageRoom(el,style=globalThis.getComputedStyle){
 try{const s=style(el),lines=parseInt(s.webkitLineClamp,10)||2,across=Math.floor(el.clientWidth/parseFloat(s.fontSize));return across>0?Math.min(COACH_PAGE_CHARS,Math.max(6,(across-1)*lines-3)):COACH_PAGE_CHARS;}catch{return COACH_PAGE_CHARS;}
}
const wide=text=>[...text].reduce((n,c)=>n+(c<'\u2000'?english()?.52:.6:1),0); // in characters: a Latin letter or a digit is about .6 of one, over a whole English line less
/** How long a text takes to read: 250 ms a character, an English letter a fifth of it. */
const reads=text=>[...text].length*(english()?COACH_CHAR_MS/5:COACH_CHAR_MS);
// In large text a sentence without a comma is cut in as many even pieces as it takes; a list (「孕期、骨質疏鬆、腰椎或椎間盤有傷」) between its words first, never inside one.
// So is it before what to do (「先不要做」「先諮詢…」「不要久停低頭」): 「肩、」 stood alone, and 「…青光眼或頭暈不要」 lost its other half.
const listed=(text,room)=>{const out=[],words=text.split(/(?<=[、：])|(?<!請|雙手|先)(?=請?先|不要)/).reduce((all,w)=>{if(all.length&&/^(請?先|不要)/.test(w)&&!HURTS.test(all.at(-1)))all[all.length-1]+=w;else all.push(w);return all;},[]);for(const w of words){if(out.length&&(out.at(-1)+w).length<=room)out[out.length-1]+=w;else out.push(w);}return out;};
// Cut behind 「肩、頸有傷，」 its other half was a rule for everybody: 「雙手不要舉過頭」, just as she raises both arms: whom it is for stays with it.
const whose=(pieces,room)=>pieces.map((p,i)=>{if(!(i>0&&/有傷，$/.test(pieces[i-1]))||HURTS.test(p))return p;const words=p.replace(/[，。]$/,'');return words.length+3<=room?`有傷，${words}`:words.length<room?`…${words}`:p;});
// …and what is left of such a sentence shows that it goes on: 「先不要做」 and 「放胸前」 alone are said to everybody.
const goesOn=(pieces,room)=>pieces.map((p,i)=>i>0&&!HURTS.test(p)&&!/^[…或]/.test(p)&&p.length<room&&pieces.slice(0,i).some(q=>HURTS.test(q))?`…${p}`:p);
/** Where a full English line is cut: at a comma or before an 「and」, if one is near the end (「… your chest」 alone says little); else at the last word, and a small one goes
 *  along to the next page: 「… raise your own left arm and keep the」 stood there alone. */
const SMALL=/ (?:an?|the|your|you|and|or|of|to|in|on|at|as|by|for|from|with|into|is|are|not|don’t|don't|keep|then|so|if|it)$/i;
const breakAt=cur=>{
 const near=Math.max(...[...cur.matchAll(/[,;](?= )/g)].map(m=>m.index+1),...[...cur.matchAll(/ (?=(?:and|or|while|until|so|then) )/g)].map(m=>m.index));if(near>cur.length*.6)return near;
 let head=cur;while(SMALL.test(head))head=head.replace(SMALL,'');return head.length>cur.length*.5?head.length:cur.length;
};
/** The last page would be a word or two (「… less」): it and the one before it are cut in the middle, at a comma or before an 「or」 if one is near. */
const evenly=(last,before,on)=>{const all=`${before} ${last.slice(on.length)}`,middle=all.length/2,cuts=[...all.matchAll(/ /g)].map(m=>m.index),far=i=>Math.abs(i-middle)-(/[,:;]/.test(all[i-1])||/^ (?:or|and) /.test(all.slice(i))?all.length*.15:0)+(SMALL.test(all.slice(0,i))?all.length*.15:0),at=cuts.reduce((a,b)=>far(b)<far(a)?b:a);return [all.slice(0,at),`${on}${all.slice(at+1)}`];};
/** English in pages of at most room characters' width: whole sentences, else whole words; a page that goes on shows it. */
const wordPages=(text,room,on='')=>{const out=[];for(const piece of String(text).trim().split(/(?<=[.!?;]”?) /)){if(out.length&&wide(`${out.at(-1)} ${piece}`)<=room){out[out.length-1]+=` ${piece}`;continue;}let cur='';const from=out.length;for(const w of piece.split(/ +/)){if(cur&&wide(`${cur} ${w}`)>room){const at=breakAt(cur),rest=cur.slice(at).trim();out.push(cur.slice(0,at));cur=`${on}${rest?`${rest} `:''}${w}`;}else cur=cur?`${cur} ${w}`:w;}if(cur)out.push(cur);if(out.length>from+1&&wide(out.at(-1))<room*.4)out.push(...evenly(out.pop(),out.pop(),on));}return out;};
const cut=(text,room)=>english()?wordPages(text,Math.max(room,14),'… '):goesOn(whose(text.split(/(?<=，)/),room).flatMap(p=>p.replace(/，$/,'').length<=room?[p.replace(/，$/,'')]:listed(p,room)),room).flatMap(p=>{const c=[...p.replace(/，$/,'')],each=Math.ceil(c.length/Math.ceil(c.length/room));return Array.from({length:Math.ceil(c.length/each)},(_,i)=>c.slice(i*each,(i+1)*each).join(''));});
// How many of them a line of this box holds; a line that is longer is cut.
const roomOf=(el,style=globalThis.getComputedStyle,width=el.clientWidth)=>{try{const across=width/parseFloat(style(el).fontSize);return across>0?across:Infinity;}catch{return Infinity;}};
/** The coach's answer in pages the box can hold: as many whole sentences as fit, a long one at its commas, one without commas by length.
 *  A long answer of the AI was cut off at the box's edge (2026-12-25, 90 characters on the phone). */
export function coachPages(text='',room=COACH_PAGE_CHARS){
 if(english())return wordPages(tr(String(text||'')),room);
 const out=[];let cur='';
 for(const piece of String(text||'').trim().split(/(?<=[。！？!?；\n])|(?<=[，、,：])/).flatMap(p=>p.match(new RegExp(`[\\s\\S]{1,${room}}`,'gu'))||[])){
  if(cur&&(cur+piece).trim().length>room){out.push(cur.trim());cur='';}cur+=piece;}
 if(cur.trim())out.push(cur.trim());
 return out;
}
/** 「像照鏡子」, 「和教練在畫面的同一邊」 are true from the front only (a standing coach is the person's mirror image): from behind her the other side is said. */
export const behindSays=words=>String(words||'').replace(/：像照鏡子，和教練在畫面的同一邊|（和教練在畫面的同一邊）/,'').replace(/像照鏡子(?:一樣)?(?:跟著教練)?[：，]/,'從背面看，左右相反：');
export function setupHintDisplay({getWait=()=>'' /* the lesson stands still because she is thinking of an answer */,getCoachLine=()=>'' /* #1585: what the coach just said or answered (voice-panel.js), shown on this line for COACH_LINE_MS */,getCoachLines=()=>0 /* how many she has said: the same words again are news too */,getEffort=()=>'' /* 現在用力 (#1498, coach/body/effort.js) */,document,getHint,getRoom=()=>null /* the room of the town she is in (寵物店, Cosplay 館…): what she said there is not said of the town */,getWent=()=>null /* how the move went, as she comes out of it (pose-panel.js) */,getFrame,isPlaying,isCameraActive,fromBehind=()=>false /* the coach is seen from behind: her mirror image is so from the front alone */,noCamera=()=>false /* there is none: it is not asked for */,isReady=()=>true /* the loading card is gone: the line is seen */,now=()=>performance.now(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id),onEvent=()=>{},getInterval=()=>250}){
 const place=createBars(document).hint,box=place.box(),text=place.message(),values=place.values();
 const seen=words=>fromBehind()?behindSays(words):words;
 let timer=null,stopped=false,lastPaint=-Infinity,identity=null,lastMessage='',lastValues='',lastKind='',started=now(),lastSaid=tr(String(getCoachLine()||'')),lastLines=getCoachLines(),saidAt=-Infinity,saidIn=null; // the line already there at the start is not news
 let began=-Infinity,ran=false,moved=-Infinity,index=null,local=0; // when the course last began from its start; when a movement did (the next one, one asked for, 再一次)
 let paged=null; // the answer now on the line, in pages: { key, pages: [[text, until (ms)]] }
 // Each page as long as she takes to say it: the lesson's own words are back when she is done.
 const readingMs=said=>coachPages(said,pageRoom(text)).reduce((ms,p)=>ms+Math.max(COACH_PAGE_LEAST_MS,reads(p)),0);
 function coachPage(said,at){
  const room=pageRoom(text),key=`${at}:${room}:${said}`;
  if(paged?.key!==key){let until=0;const pages=coachPages(said,room).map(p=>[p,until+=Math.max(COACH_PAGE_LEAST_MS,reads(p))]);if(pages.length)pages.at(-1)[1]=Math.max(until,COACH_LINE_MS);paged={key,pages};}
  const n=paged.pages.findIndex(([,until])=>now()-at<until);return n<0?null:{n,text:paged.pages[n][0]};
 }
 const turn={text:'',from:0,until:-1,numbers:false,set:-1,told:new Map(),ms:LESSON_TURN_MS /* how long this turn is */,round:false /* the first round of this movement is over */,step:'',lesson:'',went:''}; // whose turn it is on the second line, and when each text was last there
 let messageAt=0,lastShown='',safeAt=null; // safeAt: since when the safety line is seen before a lesson
 function pageOf(message,ms,once=false /* why the camera does not open: told once, its last page stays */){message=tr(message);
  const across=roomOf(text),lines=parseInt(globalThis.getComputedStyle?.(text)?.webkitLineClamp,10)||2;
  if(!(across<Infinity)||wide(message)<=across*lines-(lines-1))return message;
  const pages=coachPages(message,Math.max(6,Math.floor(across-1)*lines)),times=pages.map(p=>Math.max(COACH_PAGE_LEAST_MS,reads(p)));const whole=times.reduce((a,b)=>a+b,0);let left=once?Math.min(ms,whole-1):ms%whole;
  return pages[times.findIndex(t=>(left-=t)<0)]||message;
 }
 const counts={updates:0,textUpdates:0,valueUpdates:0,expired:0,lastLatencyMs:null,maxLatencyMs:0,lastCameraLatencyMs:null};
 function refresh(){
  if(!box||document.hidden||stopped)return;
  const frame=getFrame(),playing=isPlaying(),before=!frame.complete&&!playing&&!(frame.index>0||frame.localTime>0);
  // From the second visit on the camera opens by itself, and 「主要關節已入鏡」, or why it does not open, took the line from who should ask a doctor first.
  safeAt=before&&isReady()?safeAt??now():null;const hint=before&&(safeAt===null||now()-safeAt<SAFETY_MS)?null:getHint();
  const fallback=frame.complete?frame.done||'今天的練習完成了，可以休息或再練一次。':!playing?(frame.index>0||frame.localTime>0?'準備好時按繼續，跟著教練練習。':SAFETY_LINE):seen(frame.cue);
  const said=tr(String(getCoachLine()||''));const lines=getCoachLines();if(said!==lastSaid||lines!==lastLines){lastSaid=said;lastLines=lines;saidAt=now();saidIn=getRoom();}
  if(saidIn!==null&&getRoom()!==saidIn)saidAt=-Infinity;
  // What she said before the course began (「好，走去第 1 關：瑜伽館。」, 「好，走回瑜伽館。」: the walk is over) stood on over the first movement's own words, its whole first step.
  if(playing&&!ran&&frame.index===0&&frame.localTime<1)began=now();ran=playing;
  // 「好，左右側伸展。」「好，再做一次站姿上舉伸展。」: the movement she was asked for is on already, and her answer stood over its first step's words to their end.
  if(index!==null&&(frame.index!==index||frame.localTime<local-1))moved=now();index=frame.index;local=frame.localTime;
  const past=saidAt<=began&&now()-saidAt>=COACH_PAGE_LEAST_MS||playing&&saidAt<=moved+1000&&now()-saidAt>=readingMs(said);
  const page=said&&Number.isFinite(saidAt)&&!past?coachPage(said,saidAt):null,coach=page?`教練：${page.text}`:'',wait=!playing&&!frame.complete&&getWait()||'';
  const message=coach||wait||hint?.message&&seen(hint.message)||fallback,kind=coach?'coach':wait?'info':hint?.kind||(message===SAFETY_LINE?'safety':'info') /* whole, also in large text (style.css) */,id=coach?`coach:${saidAt}:${page.n}`:wait?`wait:${wait}`:hint?`${hint.context?.scope}:${hint.context?.generation}:${hint.id}:${kind}`:`course:${frame.lesson.id}:${frame.label}:${playing}:${fromBehind()}`;
  if(id===identity&&now()-lastPaint<getInterval())return;
  // What stands there is measured below: as the line it is now, not as the safety line before it, which has seven rows (the first cue came whole for a moment, its end cut off).
  if(kind!==lastKind){box.dataset.kind=kind;lastKind=kind;}
  box.hidden=false;
  const numeric=hint?.values,metric=numeric&&Number.isFinite(numeric.measured)?`影像角度 ${Math.round(numeric.measured)}° · 參考 ${Math.round(numeric.target)}°`:'';
  // 「口令，呼吸，都寫在下方文字」: the step's cue (when the first line is a hint, not the cue itself) and the lesson's breath.
  // One line is narrow on a phone, so they take turns, LESSON_TURN_MS each: first what was not there yet, then what was there longest ago.
  // 「補建議保持、主要訓練、注意事項」「確保她提供的資訊都進來」: a lesson's card (its whole-pose 口令 too) (the eight poses of the original page) takes its turns too, 注意事項 a sentence at a time.
  const rows=english()&&parseInt(globalThis.getComputedStyle?.(values)?.webkitLineClamp,10)||1; // in English this line has two rows on an upright phone (style.css): a caution in five pieces came when the arms were up
  const across=roomOf(values,undefined,values.clientWidth||text.clientWidth /* empty, it is not there: as wide as the message over it */)/1.03 /* a browser may draw a character up to 3 % wider at some sizes: the last one was cut off */*rows-(rows-1)*2 /* a word that goes to the next row */,fits=t=>wide(tr(t))<=across;
  const l=frame.lesson,named=(name,words)=>!words?[]:fits(`${name}：${words}`)?[`${name}：${words}`]:sentences(words).flatMap(w=>fits(`${name}：${w}`)?[w]:cut(w,Math.max(4,Math.floor(across)-(english()?wide(tr(name))+1:name.length+1)))).map(w=>`${name}：${w}`);
  const effort=String(getEffort()||''),{who,how:well}=parted(l.caution),efforts=(fits(effort)?[effort]:effort.split('　').flatMap(e=>{const [name,words]=e.split('：');return !words||fits(e)?[e]:words.split('、').flatMap(w=>named(name,w));})),
   /* 深蹲 was over before its breath had come, and in 13 lessons 「現在用力」 came after the first hold: they come right behind whom it may hurt, how it is done well after them */
   parts=!frame.complete&&playing?[...who.flatMap(c=>named('注意事項',c)),...named('呼吸',l.breath),...efforts,...well.flatMap(c=>named('注意事項',c)),...named('口令',hint&&message!==frame.cue&&frame.cue),...named('口令',l.poseCue&&l.poseCue!==message&&l.poseCue),l.hold?`建議保持：${l.hold} 秒`:'',...named('主要訓練',l.muscle),!isCameraActive()&&!noCamera()?(fits('開啟相機後可觀察你的動作')?'開啟相機後可觀察你的動作':'開啟相機可觀察動作'):'' /* a turn of its own: behind the cue it cut the cue off */].filter(Boolean):[];
  // Where the first hold is over before 5 s a line would have shown all of these once (站姿上舉: at 10 s, 「現在用力」 came at 15), the first round gives each as long as its words take to read, and the numbers wait for it.
  const due=frame.complete||!playing?[]:[...who.flatMap(c=>named('注意事項',c)),...named('呼吸',l.breath),...efforts.slice(0,1)],quick=due.length*LESSON_TURN_MS>((l.holds?.[0]?.[1]??Infinity)-(turn.lesson===l.id?Math.min(turn.from,frame.localTime):frame.localTime) /* a floor lesson after another is joined at its middle */)*1000&&!turn.round;
  const turnMs=t=>quick&&due.includes(t)?Math.min(LESSON_TURN_MS,Math.max(COACH_PAGE_LEAST_MS,reads(tr(t.replace(/^[^：]*：/,''))))):LESSON_TURN_MS;
  const metrics=!metric||fits(metric)?[metric]:metric.split(' · '),numbers=[hint?.tally,metric].filter(Boolean).join(' · '),ai=hint?.supplement?.message?`AI：${hint.supplement.message}`:'';
  // With the camera on the numbers stand on this line too, and on a phone 「注意事項」 was cut off after a few characters, every time. Where the two do not fit side by side they take turns.
  const beside=p=>[hint?.tally||'',p,metric,ai].filter(Boolean).join(' · '),tight=Boolean(numbers||ai)&&[...parts,turn.text,''].some(p=>!fits(beside(p)));
  const sets=!numbers?[]:fits(numbers)?[numbers]:[hint?.tally,...metrics].filter(Boolean),texts=tight?[...parts,...coachPages(ai,Math.min(LINE_CHARS,Math.floor(across)))]:parts;
  // A turn once begun is kept to its end. What there is to say changes several times a second (a muscle more, a hint gone, the numbers of a hold), and counting the turns off the clock put another text there each time: most stood under a second.
  const at=now(),step=`${l.id}:${frame.cue}`;
  if(turn.step!==step){if(turn.lesson!==l.id){turn.told.clear();turn.round=false;turn.until=-1;}else if(turn.text.startsWith('口令：')&&!texts.includes(turn.text))turn.until=-1;if(turn.lesson!==l.id)turn.from=frame.localTime;turn.step=step;turn.lesson=l.id;}
  // How the move went comes at once, for one turn: a few seconds later the next one's cautions have the line.
  const went=playing&&getWent(),how=went?went.find(fits)||went.at(-1):'';if(how&&turn.went!==l.id){if(!turn.numbers&&turn.until-at>turn.ms/2)turn.told.delete(turn.text); /* cut short too: with no camera its line came 0.1 s after the first caution */turn.numbers=false;turn.ms=LESSON_TURN_MS;turn.until=at+turn.ms;turn.text=how;}else if(how&&turn.text.includes('做完：'))turn.text=how;turn.went=how?l.id:'';
  if((!how||turn.text!==how)&&(!texts.length||(!texts.includes(turn.text)&&(!/^(現在用力|伸展|口令)：/.test(turn.text)||!fits(turn.text))))){if(!turn.numbers&&turn.until-at>turn.ms/2)turn.told.delete(turn.text); /* cut short before it could be read (「下一個動作」: she stands still to answer, a pause): it comes again, first */turn.until=-1;} // no longer so (the camera is on now), or the phone was turned
  if(turn.numbers?!(tight&&sets.length)||at>=turn.until:at>=turn.until){
   if(!turn.numbers&&turn.text&&tight&&sets.length&&turn.until>=0&&!quick){turn.numbers=true;turn.set=(turn.set+1)%sets.length;turn.until=at+NUMBERS_MS;}
   else{turn.numbers=false;turn.text=texts.reduce((best,t)=>best===null||(turn.told.get(t)??-1)<(turn.told.get(best)??-1)?t:best,null)||'';turn.ms=turnMs(turn.text);turn.until=at+turn.ms;if(turn.text)turn.told.set(turn.text,at);if(turn.text&&(turn.text===due.filter(Boolean).at(-1)||efforts.includes(turn.text)))turn.round=true; /* standing still before the start there is no text and no effort: that is no round */}
  }
  const detail=!tight?beside(turn.numbers?'':turn.text):turn.numbers||!turn.text?sets[turn.set%sets.length]||'':turn.text;
  if(message!==lastMessage){lastMessage=message;messageAt=at;counts.textUpdates++;onEvent('hint_displayed',{code:hint?.code||'course',kind});}
  // In large text, or on a very narrow phone, two lines do not hold a whole cue: it turns its pages, over and over, as long as it is there.
  const shown=coach||kind==='safety'?message:pageOf(message,at-messageAt,kind==='setup');
  if(shown!==lastShown){text.textContent=shown;lastShown=shown;}
  if(detail!==lastValues){values.textContent=detail;values.title=detail;lastValues=detail;counts.valueUpdates++;}
  if(identity&&identity!==id&&!hint)counts.expired++;
  identity=id;lastPaint=now();counts.updates++;
  const latency=hint?Math.max(0,now()-hint.timestamp):null;counts.lastCameraLatencyMs=Number.isFinite(hint?.capturedAt)?Math.max(0,now()-hint.capturedAt):null;counts.lastLatencyMs=latency;if(latency!==null)counts.maxLatencyMs=Math.max(counts.maxLatencyMs,latency);
 }
 function schedule(){if(stopped||document.hidden||timer!==null)return;timer=setTimer(()=>{timer=null;refresh();schedule();},getInterval());timer?.unref?.();}
 const still=()=>{clearTimer(timer);timer=null;identity=null;},unwatch=frontOf(document).on({away(){still();if(box)box.hidden=true;},back(){still();refresh();schedule();}});
 refresh();schedule();
 return {refresh,get diagnostics(){return {...counts,rateHz:counts.updates*1000/Math.max(1,now()-started),cadenceMs:getInterval(),queueSize:0};},dispose(){stopped=true;clearTimer(timer);unwatch();if(box)box.hidden=true;}};
}
