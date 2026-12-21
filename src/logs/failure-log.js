import { APP_VERSION } from '../release.js?v=0.19.118';
import { aiErrorDetail, cleanAIText } from '../devices/ai/diagnostics.js?v=0.19.118';
// Every failure in full (message, stack, stage, what was being loaded, how far), kept across
// reloads, so one debug bundle is enough to fix it (docs/DEBUGGING.md「失敗紀錄」).
// runtime-log.js keeps short codes only; this keeps the error text, cleaned by cleanAIText
// (URL queries and tokens removed). Never pass speech, questions or answers into it.
const KEY='yoga2.failures.v1',LIMIT=12,CONTEXT_CHARS=6000;
function clean(value,depth=0){
 if(value==null||typeof value==='boolean')return value??null;
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value==='string')return cleanAIText(value).slice(0,600);
 if(depth>=4)return '[…]';
 if(Array.isArray(value))return value.slice(-16).map(v=>clean(v,depth+1));
 if(typeof value==='object'){const out={};for(const [k,v] of Object.entries(value).slice(0,40))if(typeof v!=='function'&&v!==undefined)out[String(k).slice(0,60)]=clean(v,depth+1);return out;}
 return String(value).slice(0,200);
}
function context(value){const out=clean(value||{});const text=JSON.stringify(out);return text.length<=CONTEXT_CHARS?out:{truncated:true,text:text.slice(0,CONTEXT_CHARS)};}
function token(value,fallback){return typeof value==='string'&&/^[\w.:-]{1,80}$/.test(value)?value:fallback;}
// error: an Error, or an already-cleaned detail ({name,message,stack}) from aiErrorDetail.
export function failureDetail(error){
 if(error&&typeof error==='object'&&!(error instanceof Error)&&'message' in error&&!('lineno' in error))return clean({name:error.name||'Error',message:error.message,stack:error.stack,location:error.location,cause:error.cause});
 return clean(aiErrorDetail(error));
}
export function setupFailureLog({getStorage=()=>globalThis.localStorage,now=()=>new Date().toISOString(),win=null}={}){
 let storage=null,failures=[],inflight={},persistence=false,interrupted=[];const touched=new Set();
 try{
  storage=getStorage();const raw=storage?.getItem(KEY);
  if(raw&&raw.length<=200000){const old=JSON.parse(raw);if(old?.schema===1){failures=Array.isArray(old.failures)?old.failures.slice(-LIMIT).map(f=>clean(f)):[];interrupted=Object.values(old.inflight||{}).filter(v=>v&&typeof v==='object');}}
 }catch{/* storage off or corrupt: start empty */}
 const key=f=>`${f.at}|${f.module}|${f.code}`;
 // Another tab (or this page's own earlier state) may have written since: merge, don't overwrite.
 function persist(){try{if(storage){let stored=null;try{stored=JSON.parse(storage.getItem(KEY)||'null');}catch{/* corrupt: replaced */}
  if(stored?.schema===1&&Array.isArray(stored.failures)){const seen=new Set(failures.map(key));failures=failures.concat(stored.failures.filter(f=>f&&!seen.has(key(f))).map(f=>clean(f))).sort((a,b)=>String(a.at).localeCompare(String(b.at))).slice(-LIMIT);}
  const others=Object.fromEntries(Object.entries(stored?.inflight||{}).filter(([m])=>!touched.has(m)));
  storage.setItem(KEY,JSON.stringify({schema:1,failures,inflight:{...others,...inflight}}));persistence=true;}}catch{persistence=false;}}
 function record(module,code,{stage=null,error=null,...rest}={}){
  const entry={at:now(),version:APP_VERSION,module:token(module,'unknown'),code:token(code,'UNKNOWN'),stage:stage==null?null:token(String(stage),'unknown'),error:error==null?null:failureDetail(error),context:context(rest.context)};
  // The same failure again (same module, code, stage and message) is counted on the one already kept, not added: issue 627's
  // camera failed every 3 s and pushed the first failure (the cause) out of the twelve.
  const last=failures[failures.length-1];
  if(last&&last.module===entry.module&&last.code===entry.code&&last.stage===entry.stage&&(last.error?.message||'')===(entry.error?.message||'')){last.repeats=(last.repeats||1)+1;last.lastAt=entry.at;persist();return last;}
  failures=failures.concat(entry).slice(-LIMIT);persist();return entry;
 }
 // A load the page may be killed in the middle of (iOS closes the tab without an error):
 // written at each step, cleared on success or failure; found at the next start = interrupted.
 function checkpoint(module,data){touched.add(token(module,'unknown'));inflight[token(module,'unknown')]={at:now(),version:APP_VERSION,module:token(module,'unknown'),...clean(data||{})};persist();}
 function done(module){if(inflight[module]){delete inflight[module];persist();}}
 for(const step of interrupted)record(step.module||'unknown','INTERRUPTED',{stage:step.stage||null,error:{name:'Interrupted',message:`The page closed or was killed during ${step.module||'a load'} (stage ${step.stage||'unknown'}); no error was reported. Last step at ${step.at||'unknown'}, version ${step.version||'unknown'}.`},context:step});
 if(interrupted.length){for(const step of interrupted)touched.add(step.module||'unknown');persist();}
 function onError(event){
  const value=event?.error||event?.reason;
  record('js',event?.type==='unhandledrejection'?'UNHANDLED_REJECTION':'JS_ERROR',{error:value instanceof Error?value:{name:value?.name||'Error',message:String(value?.message||event?.message||value||'no message'),stack:value?.stack,location:event?.filename?`${event.filename}:${event.lineno||0}:${event.colno||0}`:undefined}});
 }
 if(win){win.addEventListener('error',onError);win.addEventListener('unhandledrejection',onError);}
 return {record,checkpoint,done,
  last(module,code){for(let i=failures.length-1;i>=0;i--)if(failures[i].module===module&&(!code||failures[i].code===code))return failures[i];return null;},
  get diagnostics(){return {schema:1,persistence,limit:LIMIT,failures:failures.map(f=>({...f})),inflight:{...inflight},note:'Full failures (message, stack, stage, context) kept across reloads, newest last. URL queries and tokens are removed; speech and answers are never recorded. INTERRUPTED: the page closed during a load with no error.'};},
  dispose(){if(win){win.removeEventListener('error',onError);win.removeEventListener('unhandledrejection',onError);}}};
}
