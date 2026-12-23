// The voice panel on a page of its own: what is said lands in `spoken`, what is typed is asked with ask().
import {reducePlayback} from '../../src/coach/lesson/course.js';
import {setupVoicePanel} from '../../src/coach/talk/voice-panel.js';
export function harness(createAI,getPose=()=>null,getContext=()=>null,onRuntime=()=>{},extra={}){
 const oldDocument=globalThis.document,oldWindow=globalThis.window,elements=new Map(),spoken=[],primers=[],events={};let microphones=0,cancelled=0;const recognitions=[];
 const element=id=>{if(!elements.has(id))elements.set(id,{id,checked:['guidance-toggle','voice-output'].includes(id),dataset:{},value:'',listeners:{},textContent:'',addEventListener(type,fn){this.listeners[type]=fn;},setAttribute(){}});return elements.get(id);};
 globalThis.document={hidden:false,getElementById:element,querySelectorAll:()=>[],addEventListener:(type,fn)=>events[type]=fn};
 globalThis.window={SpeechRecognition:class{constructor(){microphones++;recognitions.push(this);}start(){this.onstart?.();}abort(){}},SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},speechSynthesis:{getVoices:()=>[{lang:'zh-TW',localService:true}],/* A browser starts a sentence before it ends it (an end with no start was never said, #1482). */speak:u=>{(u.volume===0?primers:spoken).push(u);const start=u.onstart,end=u.onend;let begun=false;u.onstart=()=>{begun=true;start?.();};u.onend=()=>{if(!begun){begun=true;start?.();}end?.();};},cancel:()=>cancelled++},addEventListener:(type,fn)=>events[type]=fn,...(extra.window||{})};
 const state={ready:true,time:0,playing:false,speed:1};let panel;
 const dispatch=action=>{Object.assign(state,reducePlayback(state,action));panel.playbackChanged(action);};
 panel=setupVoicePanel({mic:{Recognition:globalThis.window.SpeechRecognition,supported:true},speech:{synthesis:globalThis.window.speechSynthesis,Utterance:globalThis.window.SpeechSynthesisUtterance,supported:true},getState:()=>state,dispatch,getPose,getContext,onRuntime,...extra,...(createAI?{createAI}:{})});
 return {state,panel,spoken,primers,element,events,dispatch,recognitions,get microphones(){return microphones;},get cancelled(){return cancelled;},close(){panel.silence();globalThis.document=oldDocument;globalThis.window=oldWindow;}};
}
export const ask=(h,text)=>{h.element('voice-input').value=text;h.element('voice-form').listeners.submit({preventDefault(){}});};
