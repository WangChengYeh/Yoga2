import { ALL_LESSONS, COURSE_DURATION, courseFrame, lessonStart } from './course.js?v=0.20.117';

// Spoken cues and tips come from each lesson file (src/courses/lessons/). Keep cues brief;
// a newer phase replaces an older automatic cue. They describe the lesson, never claim the
// camera verified a person's posture or safety.
export const GUIDANCE=Object.freeze(Object.fromEntries(Object.values(ALL_LESSONS).map(l=>[l.id,Object.freeze(l.guidance.map(([time,text])=>Object.freeze([time,text])))])));
export const GUIDANCE_TIPS=Object.freeze(Object.fromEntries(Object.values(ALL_LESSONS).map(l=>[l.id,l.tip])));
export function guidanceAt(time){
  const frame=courseFrame(time);
  if(frame.complete)return {key:'complete',at:COURSE_DURATION,until:Infinity,text:'完成了，放鬆肩膀，休息一下。'};
  const cues=GUIDANCE[frame.lesson.id];let cue=cues[0];
  for(const item of cues)if(item[0]<=frame.localTime)cue=item;
  const next=cues[cues.indexOf(cue)+1]?.[0]??frame.lesson.duration;
  return {key:`${frame.lesson.id}:${cue[0]}`,at:lessonStart(frame.index)+cue[0],until:lessonStart(frame.index)+next,text:cue[1]};
}
/** The latest a cue may begin, in seconds of the course: past the middle of its time her pose has gone on, and its words are no longer true. */
const latest=cue=>(cue.at+cue.until)/2;
/** Until when (seconds of the course) something else may be said: the next cue can still begin in its time. */
export const freeUntil=time=>{const {until}=guidanceAt(time);return until===Infinity?Infinity:latest(guidanceAt(until));};
export class CourseNarrator {
  constructor({speak=()=>{},cancel=()=>{},canSpeak=()=>true,enabled=true}={}){Object.assign(this,{speak,cancel,canSpeak,enabled});this.running=false;this.lastTime=0;this.lastKey=null;}
  suspend(){this.cancel();this.running=false;this.lastKey=null;}
  setEnabled(value,state){this.enabled=Boolean(value);this.suspend();if(this.enabled&&state)this.update(state,{type:'enable'});}
  update(state,{type='tick'}={}){
    if(!this.enabled||!state.ready||!Number.isFinite(state.time)){if(this.running)this.suspend();return;}
    const wasRunning=this.running,previousTime=this.lastTime;
    this.lastTime=state.time;
    if(!state.playing){
      if(wasRunning||type==='seek')this.cancel();this.running=false;
      if(type==='seek')this.lastKey=null;
      if(wasRunning&&type==='tick'&&state.time>=COURSE_DURATION&&previousTime<COURSE_DURATION){
        const cue=guidanceAt(COURSE_DURATION);this.lastKey=cue.key;
        if(this.canSpeak())this.speak(cue.text,{kind:'guidance',rate:1});
      }
      return;
    }
    const cue=guidanceAt(state.time),fresh=!wasRunning||['seek','restart','repeat','enable'].includes(type)||state.time<previousTime||cue.key!==this.lastKey;
    this.running=true;
    if(!fresh)return;
    // Consume skipped cues too: after a question or a seek, do not queue a
    // backlog of directions which no longer match the coach's current pose.
    this.lastKey=cue.key;
    // within: how long it may wait for a sentence she is on.
    if(this.canSpeak())this.speak(cue.text,{kind:'guidance',within:Math.max(0,latest(cue)-state.time)*1000/(state.speed||1),rate:Math.min(1.2,.95+Math.max(0,(state.speed||1)-1)*.5)});
  }
}
