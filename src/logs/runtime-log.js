import { frontOf } from '../devices/display/front.js?v=0.20.115';
import { APP_VERSION } from '../release.js?v=0.20.115';
const KEY='yoga2.runtime.v1',LIMIT=300,LATELY=60,SAVE_MS=3000;
/** Events that come many times a second or minute (#1591: written together every SAVE_MS); every other one is written at once (#1670). */
export const FREQUENT=/^(tap|touch|sound|voice-play|camera-fps|keyboard|net|awake|photo|foreground|hint|pose)$/; // 32 held 20 seconds of events: the show that vanished (issue 575) was no longer in the report
// Persist only allowlisted breadcrumbs, never error messages, stack, transcripts or images.
// The full error text of a failure is kept by failure-log.js (the bundle's `failures`).
const token=value=>typeof value==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(value)?value:'unknown';
function entry(type,data,at){
 const out={at,type:token(type)};
 for(const key of ['phase','code','name','source','hint'])if(data?.[key]!=null)out[key]=token(data[key]);
 for(const key of ['line','column'])if(Number.isSafeInteger(data?.[key])&&data[key]>=0)out[key]=data[key];
 for(const key of ['selected','loading','active'])if(data&&key in data&&[null,1024,2048,4096,16384].includes(data[key]))out[key]=data[key];
 for(const key of ['requestedFPS','negotiatedFPS','analysisFPS'])if(Number.isFinite(data?.[key])&&data[key]>=0&&data[key]<=240)out[key]=data[key];
 return out;
}
// Issue 1433 (「Crash」: the page began again 0.3 s after it was left, and the bundle could not tell who reloaded it).
// code: the browser's navigation type (navigate, reload, back_forward, prerender); source: the app's own reloads it can name:
// 'update' (the version button: a refresh= in the address), 'missing-file' (index.html, a file had not come: yoga2.restarts
// within 10 s), else 'none' (the person, or the browser itself: iPhone Safari reloads a page it took the memory of as 'reload').
export function startedBy(win){
 let code='unknown',source='none';
 try{code=win.performance?.getEntriesByType?.('navigation')?.[0]?.type||'unknown';}catch{/* no timing */}
 try{if(new URL(win.location.href).searchParams.has('refresh'))source='update';}catch{/* no address */}
 try{const at=(JSON.parse(win.sessionStorage?.getItem('yoga2.restarts')||'null')||{}).at||0;if(source==='none'&&Date.now()-at<10000)source='missing-file';}catch{/* no session storage */}
 return {code,source};
}
export function setupRuntimeLog({win=window,doc=document,getStorage=()=>win.localStorage,now=()=>new Date().toISOString(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}={}){
 let storage,previous=null,events=[],dropped={frequent:0,steps:0},active=!doc.hidden,disposed=false,persistence=false,lastFingerprint='';
 try{
  storage=getStorage();const raw=storage?.getItem(KEY);
  if(raw&&raw.length<=150000){const old=JSON.parse(raw);if(old.schema===1&&Array.isArray(old.events))previous={version:token(old.version),unclean:old.active===true,dropped:{frequent:Number(old.dropped?.frequent)||0,steps:Number(old.dropped?.steps)||0},events:old.events.slice(-LIMIT).map(e=>entry(e.type,e,typeof e.at==='string'?e.at.slice(0,32):''))};}
 }catch{/* Storage denial/corrupt records cannot prevent app startup. */}
 function persist(){pending=null;try{if(storage){storage.setItem(KEY,JSON.stringify({schema:1,version:APP_VERSION,active,dropped,events}));persistence=true;}}catch{persistence=false;}}
 // #1591: written together once every SAVE_MS, not 300 events turned to text on each one; at once when the page may go
 // (background, pagehide) or something failed, so the last steps before iOS takes the page are still there (issue 1433).
 let pending=null;
 // #1670: iOS closing the page for memory sends no pagehide: the steps that load something (a level, a show, the AI, the 3D,
 // a coach) are rare and are written at once; only the frequent ones (FREQUENT) wait for the next SAVE_MS.
 const soon=type=>{if(!FREQUENT.test(type)){if(pending!==null)clearTimer(pending);persist();return;}if(pending===null){pending=true;const id=setTimer(persist,SAVE_MS);if(pending!==null)pending=id;}};
 function record(type,data={}){if(disposed)return;const fingerprint=JSON.stringify(entry(type,data,''));if(fingerprint===lastFingerprint)return;lastFingerprint=fingerprint;events=events.concat(entry(type,data,now()));if(events.length>LIMIT)drop();soon(token(type));}
 // Full (issue 2444): the oldest of the frequent ones goes first, a level, a failure or a load only when there is none; how the page began stays (issue 1972), and so do the last LATELY, all of them.
 function drop(){const first=events[0].type==='app-start'?1:0,often=events.findIndex((e,i)=>i>=first&&i<events.length-LATELY&&FREQUENT.test(e.type)),at=often<0?first:often;dropped[often<0?'steps':'frequent']++;events=events.filter((_,i)=>i!==at);}
 function error(event){
  const value=event.error||event.reason,description=String(value?.message||event.message||value||'');
  const hint=/out of memory|failed to allocate|allocation failed/i.test(description)?'memory-allocation-text':/device.*lost/i.test(description)?'gpu-device-lost-text':/webgl/i.test(description)?'webgl-text':/network|fetch/i.test(description)?'network-text':'unknown';
  let source='unknown';try{const name=new URL(event.filename||'',win.location?.href).pathname.split('/').pop();if(/^[\w.-]+\.(?:m?js|wasm|html)$/.test(name))source=name;}catch{/* no source */}
  record(event.type==='unhandledrejection'?'unhandled-rejection':'js-error',{name:value?.name||'Error',hint,source,line:event.lineno,column:event.colno});
 }
 const unwatch=frontOf(doc,win).on({away(){active=false;record('background');},back(){active=true;record('foreground');},gone(event){active=false;record('pagehide',{phase:event?.persisted?'kept':'dropped'});}});
 win.addEventListener('error',error);win.addEventListener('unhandledrejection',error);
 record('app-start',startedBy(win)); // how this page began: opened, reloaded (by whom, when the app knows), or back (issue 1433)
 return {record,get diagnostics(){return {schema:1,persistence,previousSessionUnclean:Boolean(previous?.unclean),previous,current:{version:APP_VERSION,active,dropped:{...dropped},events:events.map(e=>({...e}))},note:'Unclean does not prove a crash. Browser/OS termination may leave no final event; no dump or image can be captured after termination.'};},dispose(){if(disposed)return;active=false;record('disposed');disposed=true;win.removeEventListener('error',error);win.removeEventListener('unhandledrejection',error);unwatch();}};
}
