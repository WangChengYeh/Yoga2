// The camera panel on a clock of its own, for tests (coach/watch/pose-panel.js).
import { setupPosePanel } from '../../src/coach/watch/pose-panel.js';
import { courseFrame } from '../../src/coach/lesson/course.js';
import { poseSample, bonesOf } from './pose-samples.js';
export function harness(caps={camera:60,analysis:15},view=null /* any lesson: at → { frame, coach, data } (helpers/lesson-camera.js) */,more={} /* other ports of the panel */){
 let time=0,courseTime=8,playing=true,options;const timers=new Map(),nodes=new Map(),saved={document:globalThis.document,window:globalThis.window};
 const context={clearRect(){}};
 const document={documentElement:{dataset:{visionRoot:"https://example.invalid/vision/",poseModelUrl:"https://example.invalid/pose.task"}},getElementById(id){if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:false,style:{},dataset:{},textContent:'',listeners:{},videoWidth:480,videoHeight:640,width:480,height:640,classList:{toggle(){}},setAttribute(){},getContext:()=>context,addEventListener(type,fn){this.listeners[type]=fn;}});return nodes.get(id);},createElement:()=>({getContext:()=>null}),querySelector:()=>({classList:{toggle(){}}}),addEventListener(){}};
 globalThis.document=document;globalThis.window={isSecureContext:true,addEventListener(){}};
 const session={phase:'active',stream:null,fpsDiagnostics:{requested:20,negotiated:20,status:'active'},diagnostics:{},setFPS(){},start(){},stop(){}};
 const panel=setupPosePanel({coachPoints:()=>view?{points:view(time).coach}:({points:bonesOf(poseSample(courseTime).landmarks[0])}) /* the coach doing the course (issue 1445) */,getCaps:()=>caps,createSession:opts=>{options=opts;return session;},getFrame:()=>view?view(time).frame:courseFrame(courseTime),isPlaying:()=>playing,isPowerSaving:()=>false,now:()=>time,setTimer:(fn,delay)=>{const id=Symbol();timers.set(id,{fn,at:time+delay});return id;},clearTimer:id=>timers.delete(id),...more});
 if(view)nodes.get('camera-video').videoWidth=640*8/7;  // the picture lesson-camera.js draws (its ASPECT)
 options.onState({phase:'active',message:'active',preview:true});
 return {panel,session,nodes,timers,options,setCourse(value){courseTime=value;panel.contextChanged();},pause(){playing=false;panel.contextChanged();},send(at,{ghost=false,nobody=false,half=false /* the legs out of the picture */,late=0 /* how long the detection took */,...settings}={}){time=at;const data=view?{...view(at).data,capturedAt:at-late}:poseSample(courseTime,{...settings,capturedAt:at-late});if(nobody)data.landmarks=[],data.worldLandmarks=[];if(half)for(const i of [25,26,27,28,31,32])if(data.landmarks[0])data.landmarks[0][i].visibility=.1;if(ghost)data.landmarks.push(data.landmarks[0].map(p=>({...p})));data.context=options.getContext();options.onResult(data,time);},expire(at){time=at;for(const [id,timer] of [...timers])if(timer.at<=time){timers.delete(id);timer.fn();}},dispose(){globalThis.document=saved.document;globalThis.window=saved.window;}};
}
