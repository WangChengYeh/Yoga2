import test from 'node:test';
import assert from 'node:assert/strict';
import { setupFailureLog } from '../src/logs/failure-log.js';
import { LocalCoachAI } from '../src/coach/talk/local-ai.js';
import { cachedModel } from '../src/devices/ai/litert-web.js';
import { aiFailureMessage } from '../src/devices/ai/diagnostics.js';
function memoryStorage(values=new Map()){return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};}

test('a failure keeps message, stack, stage and context across a reload, cleaned of URL queries and tokens',()=>{
 const storage=memoryStorage();const first=setupFailureLog({getStorage:()=>storage,now:()=>'2026-12-13T00:00:00Z'});
 const error=new TypeError('fetch https://cdn.test/model.litertlm?token=secret failed Bearer abc.def');
 first.record('ai','MODEL_LOAD_ERROR',{stage:'model',error,context:{modelStore:{cache:'download-failed',received:812e6,wanted:2008432640},url:'https://x.test/a?key=1'}});
 const next=setupFailureLog({getStorage:()=>storage});const f=next.diagnostics.failures.at(-1);
 assert.equal(f.module,'ai');assert.equal(f.code,'MODEL_LOAD_ERROR');assert.equal(f.stage,'model');assert.equal(f.error.name,'TypeError');
 assert.match(f.error.message,/model\.litertlm failed/);assert.ok(f.error.stack);assert.equal(f.context.modelStore.received,812e6);
 assert.doesNotMatch(storage.values.get('yoga2.failures.v1'),/secret|abc\.def|key=1/);
 for(let i=0;i<30;i++)next.record('js','JS_ERROR',{error:new Error('e'+i)});assert.equal(next.diagnostics.failures.length,12);
});

test('a load the page was killed in is reported as INTERRUPTED at the next start, with how far it got',()=>{
 const storage=memoryStorage();const first=setupFailureLog({getStorage:()=>storage});
 first.checkpoint('ai',{stage:'model',model:'gemma-4-E2B-it-web',modelStore:{cache:'downloading',received:640e6,wanted:2008432640}});
 const next=setupFailureLog({getStorage:()=>storage});const f=next.diagnostics.failures.at(-1);
 assert.equal(f.code,'INTERRUPTED');assert.equal(f.stage,'model');assert.equal(f.context.modelStore.received,640e6);assert.deepEqual(next.diagnostics.inflight,{});
 next.checkpoint('ai',{stage:'model'});next.done('ai');assert.equal(setupFailureLog({getStorage:()=>storage}).diagnostics.failures.filter(x=>x.code==='INTERRUPTED').length,1);
});

test('page errors keep message and stack; denied or corrupt storage cannot stop the app',()=>{
 const events={},win={addEventListener:(t,f)=>events[t]=f,removeEventListener:t=>delete events[t]};
 const log=setupFailureLog({getStorage:()=>{throw new Error('denied');},win});
 events.error({type:'error',error:new RangeError('Invalid array length'),filename:'https://x.test/src/app.js',lineno:3,colno:9});
 events.unhandledrejection({type:'unhandledrejection',reason:'plain text reason'});
 const [a,b]=log.diagnostics.failures;assert.equal(a.code,'JS_ERROR');assert.equal(a.error.message,'Invalid array length');assert.ok(a.error.stack);
 assert.equal(b.code,'UNHANDLED_REJECTION');assert.equal(b.error.message,'plain text reason');assert.equal(log.diagnostics.persistence,false);log.dispose();assert.deepEqual(Object.keys(events),[]);
 assert.deepEqual(setupFailureLog({getStorage:()=>memoryStorage(new Map([['yoga2.failures.v1','{bad']]))}).diagnostics.failures,[]);
});

test('Gemma failing keeps the first failure, so a later GEMMA_FAILED_BEFORE bundle still says why',async()=>{
 const storage=memoryStorage(),saved=globalThis.localStorage;globalThis.localStorage=storage;
 try{
  const log=setupFailureLog({getStorage:()=>storage});const workers=[];
  const make=()=>new LocalCoachAI({failureLog:log,gpu:{async requestAdapter(){return {features:new Set(['shader-f16'])};}},createWorker:()=>{const w={messages:[],postMessage(m){this.messages.push(m);},terminate(){}};workers.push(w);return w;},setTimer:()=>0,clearTimer:()=>{}});
  const ai=make();await ai.enable({allowDownload:true});const w=workers[0];
  w.onmessage({data:{type:'model-info',modelId:'gemma-4-E2B-it-web',size:'Gemma 4 E2B'}});w.onmessage({data:{type:'stage',stage:'model'}});
  w.onmessage({data:{type:'model-store',cache:'download-failed',received:812e6,wanted:2008432640}});
  assert.equal(ai.memoryStatus.downloadedShardBytes,812e6);
  const error={name:'Error',message:'Tensor upload stopped (812000000 of 2008432640 bytes received)'};
  w.onmessage({data:{type:'engine-failed',id:'gemma-4-E2B-it-web',error}});w.onmessage({data:{type:'error',stage:'model',code:'MODEL_LOAD_ERROR',error}});
  const first=log.diagnostics.failures.at(-1);assert.equal(first.code,'MODEL_LOAD_ERROR');assert.equal(first.context.model.id,'gemma-4-E2B-it-web');assert.equal(first.context.modelStore.received,812e6);assert.match(first.error.message,/812000000 of/);
  assert.deepEqual(log.diagnostics.inflight,{});
  const again=make();await again.enable();workers.at(-1).onmessage({data:{type:'error',stage:'sdk',code:'GEMMA_FAILED_BEFORE',error:{name:'Error',message:'Gemma 4 failed in this browser before'}}});
  assert.match(again.diagnostics.firstFailure.error.message,/812000000 of/);assert.equal(again.diagnostics.firstFailure.modelStore.received,812e6);
  assert.match(aiFailureMessage(again.diagnostics.failure),/第一次失敗.*812000000 of/);
  assert.match(log.diagnostics.failures.at(-1).context.firstFailure.error.message,/812000000 of/);
 }finally{globalThis.localStorage=saved;}
});

test('a download that breaks off says how many bytes arrived',async()=>{
 const entry={url:'https://x.test/m.bin',bytes:10,label:'m'},notes=[];
 const caches={open:async()=>({match:async()=>undefined,delete:async()=>{},put:async(_,response)=>{await response.arrayBuffer();}})};
 let pulls=0;const body=new ReadableStream({pull(c){if(pulls++===0)c.enqueue(new Uint8Array(6));else c.error(new TypeError('Load failed'));}});
 await assert.rejects(cachedModel(entry,{caches,allowDownload:true,retries:0,note:n=>notes.push(n),fetch:async()=>new Response(body)}),/Load failed \(6 of 10 bytes received\)/);
 assert.deepEqual(notes.at(-1),{cache:'download-failed',wanted:10,received:6,status:200,error:'TypeError: Load failed'});
});

test('a cut-off download is not remembered as Gemma failing here: the next start tries again',async()=>{
 const storage=memoryStorage(),saved=globalThis.localStorage;globalThis.localStorage=storage;
 try{
  const workers=[];const ai=new LocalCoachAI({failureLog:setupFailureLog({getStorage:()=>storage}),gpu:{async requestAdapter(){return {features:new Set(['shader-f16'])};}},createWorker:()=>{const w={messages:[],postMessage(m){this.messages.push(m);},terminate(){}};workers.push(w);return w;},setTimer:()=>0,clearTimer:()=>{}});
  await ai.enable();const error={name:'TypeError',message:'Load failed (640000000 of 2008432640 bytes received)'};
  workers[0].onmessage({data:{type:'engine-failed',id:'gemma-4-E2B-it-web',error}});workers[0].onmessage({data:{type:'error',stage:'model',code:'MODEL_LOAD_ERROR',error}});
  assert.equal(storage.values.get('yoga2.llm.webFailed'),undefined);assert.equal(ai.diagnostics.webEngineFailure.transient,true);
  await ai.enable();assert.deepEqual(workers.at(-1).messages[0].webFailed,[]);
 }finally{globalThis.localStorage=saved;}
});

test('two pages writing at once keep each other\'s failures',()=>{
 const storage=memoryStorage();const a=setupFailureLog({getStorage:()=>storage,now:()=>'2026-12-13T01:00:00Z'}),b=setupFailureLog({getStorage:()=>storage,now:()=>'2026-12-13T01:00:01Z'});
 a.record('camera','NotReadableError');b.record('ai','MODEL_LOAD_ERROR');b.checkpoint('ai',{stage:'model'});a.record('js','JS_ERROR');
 const saved=JSON.parse(storage.values.get('yoga2.failures.v1'));assert.deepEqual(saved.failures.map(f=>f.code),['NotReadableError','JS_ERROR','MODEL_LOAD_ERROR']);assert.equal(saved.inflight.ai.stage,'model');
});

// Issue 627: the camera failed every 3 s and pushed the first failure (the cause) out of the twelve kept.
test('the same failure again is counted on the one kept, so the first one stays', () => {
  const storage = memoryStorage(); let t = 0; const log = setupFailureLog({ getStorage: () => storage, now: () => `2026-12-15T00:00:${String(t++).padStart(2, '0')}Z` });
  log.record('code', 'LOAD_REMEMBERED', { stage: 'venue:gym', error: new TypeError('first cause') });
  for (let i = 0; i < 40; i++) log.record('camera', 'TypeError', { stage: 'start', error: new TypeError('Importing a module script failed.') });
  const f = log.diagnostics.failures;
  assert.equal(f.length, 2); assert.equal(f[0].error.message, 'first cause'); assert.equal(f[1].repeats, 40); assert.ok(f[1].lastAt > f[1].at);
});

// Logic round 1: a second tab opened while the first loads the AI: its note was read as a killed page, and the web AI stayed off for good.
test('issue 1855: another tab\'s load under way is not a killed page; the same tab\'s, or one gone quiet, is',()=>{
 const shared=memoryStorage();let at=1000;const beats=[];
 const tab=()=>{const session=memoryStorage();return ()=>setupFailureLog({getStorage:()=>shared,getSession:()=>session,clock:()=>at,every:fn=>{beats.push(fn);return beats.length;},stop:()=>{}});};
 const killed=log=>log.diagnostics.failures.filter(f=>f.code==='INTERRUPTED').length,openFirst=tab(),first=openFirst();
 first.checkpoint('ai',{stage:'model',model:'qwen3.5-0.8b-web'});at+=60000;beats.forEach(f=>f()); // a long step, the note is kept fresh
 at+=4000;assert.equal(killed(tab()()),0,'the first tab lives');assert.ok(JSON.parse(shared.values.get('yoga2.failures.v1')).inflight.ai,'and its note stays');
 assert.equal(killed(openFirst()),1,'the same tab, opened again by iOS seconds later: killed');
 const other=tab()();other.checkpoint('ai',{stage:'sdk'});at+=16000;assert.equal(killed(tab()()),2,'a tab that said nothing for 15 s was killed');
});
