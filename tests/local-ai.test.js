import { createNet } from '../src/devices/net/index.js';
import { APP_VERSION } from '../src/release.js';
import { trackWebGPUCompletion } from '../src/devices/gpu/completion.js';
import { WorkloadScheduler } from '../src/devices/gpu/scheduler.js';
import { trackWebGPU } from '../src/devices/gpu/tracker.js';
import { normalizeContextWindow } from '../src/devices/ai/context-settings.js';
import { aiErrorDetail, aiErrorCode, cleanAIText, aiFailureMessage } from '../src/devices/ai/diagnostics.js';
import { generationOptions } from '../src/devices/ai/native.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalCoachAI,localAIMessages} from '../src/coach/talk/local-ai.js';
function harness({supported=true,adapter=true,scheduler=null,responseDeadlineMs=8000,onGPUCompletion=()=>{}}={}){
  const workers=[],states=[],timers=new Map();let gpuCalls=0;
  const ai=new LocalCoachAI({scheduler,responseDeadlineMs,onGPUCompletion,gpu:supported?{async requestAdapter(){gpuCalls++;return adapter?{features:new Set(['shader-f16'])}:null;}}:null,
    createWorker:()=>{const w={messages:[],postMessage(m){this.messages.push(m);},terminate(){this.terminated=true;}};workers.push(w);return w;},
    onState:s=>states.push(s),setTimer:(fn,ms)=>{timers.set(ms,fn);return ms;},clearTimer:id=>timers.delete(id)});
  return {ai,workers,states,timers,get gpuCalls(){return gpuCalls;},ready(){workers.at(-1).onmessage({data:{type:'ready'}});}};
}
test('AI defaults off and allocates/downloads nothing before explicit enable',()=>{
  const h=harness();assert.equal(h.ai.enabled,false);assert.equal(h.gpuCalls,0);assert.equal(h.workers.length,0);assert.equal(h.timers.size,0);
});
test('unsupported GPU and missing adapter fall back without creating a worker',async()=>{
  for(const options of [{supported:false},{adapter:false}]){const h=harness(options);await h.ai.enable();assert.equal(h.ai.phase,'error');assert.equal(h.workers.length,0);assert.equal(h.ai.enabled,false);}
});
test('enable starts one worker, reports progress, and accepts course-only messages',async()=>{
 const h=harness();await h.ai.enable();const w=h.workers[0];assert.deepEqual(w.messages,[{type:'load',webFailed:[],localModels:[],allowDownload:false,contextWindow:2048}]);
 w.onmessage({data:{type:'progress',progress:.5}});assert.match(h.states.at(-1).message,/50%/);h.ready();assert.equal(h.ai.ready,true);
 const promise=h.ai.ask('手臂應該放哪裡？',{time:20});const ask=w.messages.at(-1);assert.equal(h.ai.phase,'thinking');assert.equal(ask.messages.length,2);
 assert.match(ask.messages[1].content,/左右側伸展/);assert.doesNotMatch(JSON.stringify(ask),/rgba|landmarks|data:image/);
 w.onmessage({data:{type:'reply',id:ask.id+1,text:'stale'}});assert.equal(h.ai.phase,'thinking');
 w.onmessage({data:{type:'reply',id:ask.id,text:'肩膀放鬆。'}});assert.equal(await promise,'肩膀放鬆。');assert.equal(h.ai.ready,true);h.ai.disable();
});
test('disable while loading aborts worker; old ready/progress messages cannot reactivate AI',async()=>{
 const h=harness();await h.ai.enable();const w=h.workers[0],old=w.onmessage;h.ai.disable();assert.equal(w.terminated,true);
 old({data:{type:'ready'}});assert.equal(h.ai.enabled,false);assert.equal(h.timers.size,0);
 await h.ai.enable();assert.equal(h.workers.length,2);old({data:{type:'ready'}});assert.equal(h.ai.phase,'loading');h.ai.disable();
});
test('disable during GPU check cannot create a late worker',async()=>{
 let resolve;const h=harness();h.ai.gpu={requestAdapter:()=>new Promise(r=>resolve=r)};
 const enabling=h.ai.enable();h.ai.disable();resolve({features:new Set()});await enabling;assert.equal(h.workers.length,0);assert.equal(h.ai.enabled,false);
});
test('inference, error and timeout all release resources and settle pending questions',async()=>{
 for(const outcome of ['disable','error','timeout']){
  const h=harness();await h.ai.enable();h.ready();const w=h.workers[0],reply=h.ai.ask('怎麼伸展？',{time:0});
  assert.equal(await h.ai.ask('重複提問',{time:0}),null);
  if(outcome==='disable')h.ai.disable();else if(outcome==='error')w.onmessage({data:{type:'error'}});else h.timers.get(45000)();
  assert.equal(await reply,null);assert.equal(w.terminated,true);assert.equal(h.ai.enabled,false);assert.equal(h.timers.size,0);
 }
 const h=harness();await h.ai.enable();h.timers.get(180000)();assert.equal(h.workers[0].terminated,true);assert.equal(h.ai.phase,'error');
});
test('AI receives bounded text and no invented visual observation or executable action',()=>{
 const messages=localAIMessages('a'.repeat(1000),{time:0},[],null,4096);assert.equal(messages.length,2);
 assert.match(messages[0].content,/真人、教練骨架/);assert.match(messages[1].content,/"available":false/);assert.match(messages[0].content,/不輸出程式/);
 assert.equal(messages[1].content.split('他現在說：「')[1].split('」')[0].length,300);
});

test('diagnostics distinguish absent API, null GPU adapter, thrown GPU error and worker startup',async()=>{
 for(const [options,code] of [[{supported:false},'WEBGPU_UNAVAILABLE'],[{adapter:false},'GPU_ADAPTER_NULL']]){
  const h=harness(options);await h.ai.enable();assert.equal(h.ai.diagnostics.failure.code,code);assert.match(h.states.at(-1).message,new RegExp(code));assert.equal(h.ai.diagnostics.environment.version,APP_VERSION);
 }
 const gpu=harness();gpu.ai.gpu.requestAdapter=async()=>{throw new DOMException('GPU process unavailable','OperationError');};await gpu.ai.enable();
 assert.equal(gpu.ai.diagnostics.failure.code,'GPU_ADAPTER_ERROR');assert.equal(gpu.ai.diagnostics.failure.error.name,'OperationError');assert.match(gpu.states.at(-1).message,/GPU process unavailable/);
 const worker=harness();worker.ai.createWorker=()=>{throw new DOMException('Worker blocked by policy','SecurityError');};await worker.ai.enable();assert.equal(worker.ai.diagnostics.failure.code,'WORKER_START_ERROR');assert.equal(worker.ai.diagnostics.failure.stage,'worker');assert.match(worker.states.at(-1).message,/Worker blocked/);
});
test('worker stage and original SDK/model error survive termination and manual close',async()=>{
 const h=harness();await h.ai.enable();const w=h.workers[0];w.onmessage({data:{type:'stage',stage:'model'}});
 w.onmessage({data:{type:'resource-error',resource:{url:'https://example.com/model.bin',status:403}}});
 w.onmessage({data:{type:'error',stage:'model',code:'RESOURCE_LOAD_ERROR',error:{name:'Error',message:'Download failed HTTP 403'}}});
 const d=h.ai.diagnostics;assert.equal(d.failure.stage,'model');assert.equal(d.failure.resource.status,403);assert.match(h.states.at(-1).message,/HTTP 403/);assert.equal(w.terminated,true);h.ai.disable();assert.equal(h.ai.diagnostics,d);
});
test('GPU null does not claim memory exhaustion; only explicit allocation errors get memory code',()=>{
 assert.equal(aiErrorCode(new Error('unknown failure'),'model'),'MODEL_LOAD_ERROR');assert.equal(aiErrorCode(new Error('out of memory'),'model'),'GPU_MEMORY_ERROR');
 assert.equal(aiErrorCode(new Error('device was lost'),'inference'),'GPU_DEVICE_LOST');
 const m=aiFailureMessage({code:'GPU_ADAPTER_NULL',stage:'adapter',error:{name:'Error',message:'returned null'}});assert.match(m,/不能據此判定記憶體不足/);assert.match(m,/瀏覽器沒有回傳更詳細原因/);
});
test('diagnostic sanitizer removes URL query credentials, fragments and question text',()=>{
 const d=aiErrorDetail({name:'Error',message:'Failed https://host.test/file.bin?token=secret#private Bearer abc123: 肩膀疼痛',cause:new Error('https://host.test/cause?key=hidden')},['肩膀疼痛']);
 const text=JSON.stringify(d);assert.doesNotMatch(text,/secret|private|abc123|hidden|肩膀疼痛/);assert.match(text,/host.test\/file.bin/);assert.ok(text.includes('已省略問答文字'));
});
test('load timeout covers GPU check itself, preserves last stage and prevents late workers',async()=>{
 const h=harness();let resolve;h.ai.gpu.requestAdapter=()=>new Promise(r=>resolve=r);const enabling=h.ai.enable();
 h.timers.get(180000)();assert.equal(h.ai.diagnostics.failure.code,'LOAD_TIMEOUT');assert.equal(h.ai.diagnostics.failure.stage,'adapter');resolve({features:new Set()});await enabling;assert.equal(h.workers.length,0);
});

test('default timers preserve browser host receiver instead of invoking Window functions as AI methods',async()=>{
 const timer=globalThis.setTimeout,clear=globalThis.clearTimeout;let installed=0,cancelled=0;
 globalThis.setTimeout=function(fn,ms){assert.equal(this,globalThis,'Window.setTimeout requires its own receiver');installed++;return 73;};
 globalThis.clearTimeout=function(id){assert.equal(this,globalThis,'Window.clearTimeout requires its own receiver');assert.equal(id,73);cancelled++;};
 try{
  const ai=new LocalCoachAI({gpu:{requestAdapter:async()=>null}});await ai.enable();
  assert.equal(ai.diagnostics.failure.code,'GPU_ADAPTER_NULL');assert.equal(installed,2);assert.equal(cancelled,2);
 }finally{globalThis.setTimeout=timer;globalThis.clearTimeout=clear;}
});


test('GPU checking is bounded to ten seconds and cannot create late workers after timeout',async()=>{
 const h=harness();let resolve;h.ai.gpu.requestAdapter=()=>new Promise(r=>resolve=r);const enabling=h.ai.enable();
 assert.match(h.states.at(-1).message,/10 秒/);assert.match(h.states.at(-1).message,/尚未下載模型/);
 h.timers.get(10000)();await enabling;assert.equal(h.ai.phase,'error');assert.equal(h.ai.diagnostics.failure.code,'GPU_CHECK_TIMEOUT');assert.equal(h.ai.diagnostics.failure.stage,'adapter');assert.equal(h.timers.size,0);
 resolve({features:new Set()});await Promise.resolve();assert.equal(h.workers.length,0);
 h.ai.gpu.requestAdapter=async()=>({features:new Set()});await h.ai.enable();assert.equal(h.workers.length,1);h.ai.disable();
});

test('a spoken command replaces a greeting still being written instead of being dropped',async()=>{
 const h=harness();await h.ai.enable();h.ready();const w=h.workers[0];
 const greeting=h.ai.ask('你好',{time:0});const first=w.messages.at(-1);assert.equal(first.kind,'reply');
 const command=h.ai.command('太快了我跟不上');const second=w.messages.at(-1);
 assert.equal(await greeting,null);assert.equal(w.messages.at(-2).type,'cancel-reply');assert.equal(second.kind,'command');
 w.onmessage({data:{type:'reply',id:first.id,text:'您好'}});w.onmessage({data:{type:'inference-done',id:first.id}});
 w.onmessage({data:{type:'reply',id:second.id,text:'慢一點'}});assert.equal(await command,'慢一點');h.ai.disable();
});

test('user question preempts an AI hint explanation, stale completion/error cannot steal the newer reply',async()=>{
 const h=harness();await h.ai.enable();h.ready();const w=h.workers[0];
 const guidance=h.ai.explainHint({message:'留意手肘。'},{samples:4},{time:0});const first=w.messages.at(-1);assert.equal(first.kind,'guidance');
 const reply=h.ai.ask('手要怎麼放？',{time:0});const second=w.messages.at(-1);assert.equal(await guidance,null);assert.equal(w.messages.at(-2).type,'cancel-guidance');assert.equal(second.kind,'reply');
 w.onmessage({data:{type:'error',id:first.id,stage:'inference',error:{message:'cancelled'}}});assert.equal(h.ai.phase,'thinking');
 w.onmessage({data:{type:'reply',id:first.id,text:'舊口令'}});assert.equal(h.ai.phase,'thinking');
 w.onmessage({data:{type:'reply',id:second.id,text:'保持自然呼吸。'}});assert.equal(await reply,'保持自然呼吸。');h.ai.disable();
});

test('barge-in cancels pending AI reply without unloading; stale reply/error cannot affect a new question',async()=>{
 const h=harness();await h.ai.enable();h.ready();const w=h.workers[0];
 const old=h.ai.ask('第一個問題',{time:0}),first=w.messages.at(-1);h.ai.cancelReply();
 assert.equal(await old,null);assert.equal(h.ai.ready,true);assert.equal(w.messages.at(-1).type,'cancel-reply');
 const next=h.ai.ask('第二個問題',{time:0}),second=w.messages.at(-1);
 w.onmessage({data:{type:'reply',id:first.id,text:'過時'}});w.onmessage({data:{type:'error',id:first.id,stage:'inference',error:{message:'cancelled'}}});assert.equal(h.ai.phase,'thinking');
 w.onmessage({data:{type:'reply',id:second.id,text:'新答案'}});assert.equal(await next,'新答案');h.ai.disable();
});

test('AI retains only bounded previous exchange in memory, reports playback context, and clears it on disable',async()=>{
 const h=harness();await h.ai.enable();h.ready();const w=h.workers[0];
 const first=h.ai.ask('今天想放鬆肩膀',{time:0,playing:false}),a=w.messages.at(-1);assert.match(a.messages.at(-1).content,/尚未開始/);
 w.onmessage({data:{type:'reply',id:a.id,text:'先放鬆肩膀，我陪你慢慢練。'}});await first;
 const second=h.ai.ask('那第一個動作呢',{time:0,playing:false}),b=w.messages.at(-1);assert.equal(b.messages.length,4);assert.equal(b.messages[1].content,'今天想放鬆肩膀');assert.match(b.messages[2].content,/我陪你/);
 w.onmessage({data:{type:'reply',id:b.id,text:'雙手慢慢上舉。'}});await second;assert.equal(h.ai.history.length,4);
 assert.doesNotMatch(JSON.stringify(h.ai.diagnostics),/今天想放鬆肩膀|第一個動作呢/);h.ai.disable();assert.deepEqual(h.ai.history,[]);
});
test('cancelled AI answers never enter short-term conversation memory',async()=>{
 const h=harness();await h.ai.enable();h.ready();const w=h.workers[0],pending=h.ai.ask('舊問題',{time:0});const id=w.messages.at(-1).id;
 h.ai.cancelReply();assert.equal(await pending,null);w.onmessage({data:{type:'reply',id,text:'取消的回答'}});assert.deepEqual(h.ai.history,[]);h.ai.disable();
});

test('activated AI generates welcome through its model without recording synthetic prompts as user dialogue',async()=>{
 const h=harness();await h.ai.enable();h.ready();const w=h.workers[0];const greeting=h.ai.greet({time:0,playing:false}),request=w.messages.at(-1);
 assert.equal(request.kind,'reply');assert.match(request.messages.at(-1).content,/主動.*打招呼/);assert.match(request.messages.at(-1).content,/等待回答/);
 w.onmessage({data:{type:'reply',id:request.id,text:'嗨，我是 Luna，想先聊聊嗎？'}});assert.equal(await greeting,'嗨，我是 Luna，想先聊聊嗎？');assert.deepEqual(h.ai.history,[]);h.ai.disable();
});
test('real AI transport includes sensors for greetings, answers and hint explanations and reports only consumed snapshot',async()=>{
 const h=harness();await h.ai.enable({contextWindow:4096});h.ready();const w=h.workers[0],context={capturedAtMs:200,human:{fresh:true,camera:'active',joints:[[100,200,0,900]],observation:{code:'reach-seen'}},coach:{ready:true,order:['Hips'],joints:[[0,1000,0]],edges:[]}};
 for(const start of [()=>h.ai.greet({time:0},context),()=>h.ai.ask('我的動作如何',{time:7},context),()=>h.ai.explainHint({message:'留意手肘。'},{samples:4},{time:7},context)]){
  const response=start(),request=w.messages.at(-1);assert.equal(request.type,'ask');assert.match(JSON.stringify(request.messages),/reach-seen/);assert.match(JSON.stringify(request.messages),/Hips/);assert.match(JSON.stringify(request.messages),/100,200,0,900/);
  if(request.kind==='reply'){const snapshot=JSON.stringify(h.ai.diagnostics.sensors);await h.ai.ask('busy',{time:0},{human:{fresh:false}});assert.equal(JSON.stringify(h.ai.diagnostics.sensors),snapshot);}
  w.onmessage({data:{type:'reply',id:request.id,text:'保持自然呼吸。'}});await response;
 }
 h.ai.disable();
});
test('16K conversation keeps six bounded exchanges without retaining old sensor snapshots in history',async()=>{
 const h=harness();await h.ai.enable({contextWindow:16384});h.ready();const w=h.workers[0];
 for(let i=0;i<8;i++){
  const response=h.ai.ask('問題'+i+'x'.repeat(600),{time:0},{human:{fresh:false},coach:{ready:true,order:['Hips'],joints:[[0,1000,0]]}}),request=w.messages.at(-1);
  w.onmessage({data:{type:'reply',id:request.id,text:'回答'+i}});await response;
 }
 assert.equal(h.ai.history.length,12);assert.match(h.ai.history[0].content,/問題2/);assert.equal(h.ai.history[0].content.length,300);assert.doesNotMatch(JSON.stringify(h.ai.history),/Hips|joints|感知資料/);
 h.ai.disable();assert.deepEqual(h.ai.history,[]);
});
test('switching context terminates old worker and records selected/loading/active accurately, ignoring late ready',async()=>{
 const h=harness();await h.ai.enable({contextWindow:16384});const first=h.workers.at(-1),late=first.onmessage;
 assert.deepEqual(h.ai.diagnostics.context,{selected:16384,loading:16384,active:null,status:'loading'});assert.equal(first.messages[0].contextWindow,16384);
 first.onmessage({data:{type:'model-info',modelId:'gemma-4-e2b',contextWindow:16384}});h.ready();assert.equal(h.ai.diagnostics.context.active,16384);
 const pending=h.ai.ask('舊問題',{time:0});await h.ai.enable({contextWindow:4096});assert.equal(await pending,null);assert.equal(first.terminated,true);late({data:{type:'ready'}});assert.equal(h.ai.phase,'loading');assert.equal(h.ai.diagnostics.context.active,null);
 const second=h.workers.at(-1);second.onmessage({data:{type:'model-info',modelId:'gemma-4-e2b',contextWindow:4096}});h.ready();assert.equal(h.ai.diagnostics.context.active,4096);h.ai.disable();assert.equal(h.ai.diagnostics.context.active,null);assert.equal(h.ai.diagnostics.context.selected,4096);
});
test('failed context load records error and does not claim the selected window is active',async()=>{
 const h=harness();await h.ai.enable({contextWindow:16384});h.workers[0].onmessage({data:{type:'error',code:'GPU_MEMORY_ERROR',stage:'model',error:{message:'allocation failed'}}});assert.equal(h.ai.diagnostics.context.status,'error');assert.equal(h.ai.diagnostics.context.selected,16384);assert.equal(h.ai.diagnostics.context.active,null);assert.equal(h.ai.diagnostics.context.loading,null);
});
test('1K worker receives summary but debug report retains full source bones separately',async()=>{
 const h=harness();await h.ai.enable({contextWindow:1024});h.ready();const w=h.workers[0],c={human:{fresh:true,joints:Array.from({length:33},()=>[400,200,0,900]),observation:{code:'reach-seen',valid:true}},coach:{ready:true,order:['Hips'],joints:[[0,1000,0]]}};
 const pending=h.ai.ask('姿勢如何',{time:0},c),request=w.messages.at(-1);assert.match(JSON.stringify(request.messages),/skeleton-summary/);assert.doesNotMatch(JSON.stringify(request.messages),/Hips/);assert.equal(h.ai.diagnostics.sensors.representation,'skeleton-summary');assert.equal(h.ai.diagnostics.sourceSensors.human.joints.length,33);w.onmessage({data:{type:'reply',id:request.id,text:'請保持舒適幅度。'}});await pending;h.ai.disable();
});
test('memory task hooks bracket model and inference, retain GPU samples, and observe cleanup without altering replies',async()=>{
 const h=harness(),events=[];h.ai.onMemoryEvent=e=>events.push({...e,state:h.ai.memoryStatus});await h.ai.enable();const w=h.workers[0];w.onmessage({data:{type:'model-info',modelId:'gemma-4-e2b',contextWindow:1024}});h.ready();assert.equal(events.find(e=>e.phase==='model-load-after').state.phase,'ready');
 w.onmessage({data:{type:'gpu-memory',snapshot:{at:new Date().toISOString(),buffers:{outstandingDeclaredBytes:1234}}}});const p=h.ai.ask('你好',{time:0}),id=w.messages.at(-1).id;assert.equal(events.at(-1).phase,'inference-before');w.onmessage({data:{type:'reply',id,text:'你好',usage:{totalTokens:200}}});assert.equal(await p,'你好');assert.equal(events.at(-1).phase,'inference-after');assert.equal(h.ai.memoryStatus.gpu.buffers.outstandingDeclaredBytes,1234);assert.equal(h.ai.memoryStatus.usage.totalTokens,200);h.ai.requestMemory();assert.equal(w.messages.at(-1).type,'memory-snapshot');h.ai.disable();assert.equal(events.at(-1).phase,'worker-stop-after');assert.equal(events.at(-1).state.context.active,null);
});

test('response deadline includes queue wait, cancels unsent job and preserves working model',async()=>{
 const scheduler=new WorkloadScheduler(),h=harness({scheduler});await h.ai.enable();h.ready();const release=await scheduler.acquire('vision-frame');const p=h.ai.ask('hello',{time:0});assert.equal(scheduler.diagnostics.queued.length,1);h.timers.get(8000)();assert.equal(await p,null);await Promise.resolve();assert.equal(h.ai.diagnostics.response.outcome,'deadline');assert.equal(scheduler.diagnostics.queued.length,0);assert.equal(h.workers[0].messages.filter(m=>m.type==='ask'||m.type==='cancel-reply').length,0);assert.equal(h.ai.ready,true);release();h.ai.disable();assert.equal(h.timers.size,0);
});
test('deadline resolves fallback but holds active lane until native completion acknowledgement',async()=>{
 const scheduler=new WorkloadScheduler(),h=harness({scheduler});await h.ai.enable();h.ready();const p=h.ai.ask('hello',{time:0});await Promise.resolve();const w=h.workers[0],id=w.messages.at(-1).id;h.timers.get(8000)();assert.equal(await p,null);assert.equal(scheduler.diagnostics.active.kind,'ai-inference');assert.equal(h.timers.has(45000),true);let admitted=false;const next=scheduler.acquire('vision-load').then(r=>{admitted=true;return r;});await Promise.resolve();assert.equal(admitted,false);w.onmessage({data:{type:'reply',id,text:'late'}});assert.equal(h.ai.diagnostics.response.outcome,'deadline');w.onmessage({data:{type:'inference-done',id}});const release=await next;assert.equal(h.timers.has(45000),false);release();h.ai.disable();
});
test('native cancellation that never acknowledges terminates worker before releasing lane, then starts the AI again (issue 653)',async()=>{
 const scheduler=new WorkloadScheduler(),h=harness({scheduler,responseDeadlineMs:3000});await h.ai.enable();h.ready();
 for(let round=1;round<=3;round++){
  const p=h.ai.ask('hello',{time:0});await Promise.resolve();h.timers.get(3000)();await p;assert.equal(scheduler.diagnostics.active.kind,'ai-inference');
  const stuck=h.workers.at(-1);const again=h.timers.get(45000)();assert.equal(stuck.terminated,true);assert.equal(scheduler.diagnostics.active,null);
  if(round<3){await again;assert.equal(h.workers.at(-1)!==stuck,true,'a new worker');assert.equal(h.ai.diagnostics.cancelRestarts,round);h.ready();assert.equal(h.ai.ready,true);}
  else{assert.equal(h.ai.phase,'error');assert.equal(h.ai.diagnostics.failure.code,'INFERENCE_CANCEL_TIMEOUT');assert.equal(h.timers.size,0);}
 }
});
test('a load timeout set after the scheduler wait belongs to its own load (issue 653)',async()=>{
 const scheduler=new WorkloadScheduler(),h=harness({scheduler});await h.ai.enable();const late=h.timers.get(180000);h.ai.disable();await h.ai.enable();h.ready();late?.();assert.equal(h.ai.ready,true);h.ai.disable();
});
test('successful replies clear deadline, use fresh context after admission, and future limits are configurable',async()=>{
 const scheduler=new WorkloadScheduler(),h=harness({scheduler});await h.ai.enable();h.ready();const release=await scheduler.acquire('vision-frame');let refreshed=0;const p=h.ai.ask('hello',{time:0},null,()=>{refreshed++;return null;});h.ai.setResponseDeadline(15000);assert.equal(h.timers.has(8000),true);assert.equal(refreshed,0);release();await Promise.resolve();assert.equal(refreshed,1);const w=h.workers[0],id=w.messages.at(-1).id;w.onmessage({data:{type:'inference-done',id}});w.onmessage({data:{type:'reply',id,text:'hello'}});assert.equal(await p,'hello');assert.equal(h.timers.size,0);const next=h.ai.ask('next',{time:0});assert.equal(h.timers.has(15000),true);h.ai.disable();await next;assert.equal(h.timers.size,0);
});
test('worker completion telemetry is forwarded without delaying reply and stale workers cannot append',async()=>{const events=[],h=harness({onGPUCompletion:e=>events.push(e)});await h.ai.enable();h.ready();const w=h.workers[0],late=w.onmessage;w.onmessage({data:{type:'gpu-completion',event:{type:'completed',clock:'epoch-ms',samples:[{startMs:1,submittedMs:2,completedMs:3}],status:{supported:true,pending:0,status:'observing'}}}});assert.equal(events.length,1);assert.equal(h.ai.memoryStatus.gpuCompletion.supported,true);h.ai.disable();assert.equal(h.ai.memoryStatus.gpuCompletion.status,'worker-stopped');late({data:{type:'gpu-completion',event:{}}});assert.equal(events.length,1);});

test('aggregated hint explanation uses cancellable guidance lane; a user question takes priority',async()=>{
 const h=harness();await h.ai.enable();h.ready();const worker=h.workers[0];
 const explanation=h.ai.explainHint({message:'留意手肘。'},{samples:12,durationMs:3200,errorMin:30,errorMax:40},{time:8});const auto=worker.messages.at(-1);
 assert.equal(auto.kind,'guidance');assert.match(auto.messages[1].content,/samples/);assert.match(auto.messages[1].content,/留意手肘/);
 const answer=h.ai.ask('如何呼吸？',{time:8});assert.equal(await explanation,null);const request=worker.messages.at(-1);assert.equal(request.kind,'reply');assert.notEqual(request.id,auto.id);
 worker.onmessage({data:{type:'reply',id:auto.id,text:'stale'}});assert.equal(h.ai.pending.id,request.id);worker.onmessage({data:{type:'reply',id:request.id,text:'保持自然呼吸。'}});assert.equal(await answer,'保持自然呼吸。');h.ai.disable();
});

test('queued automatic explanations expire before inference; explicit user questions retain their normal deadline',async()=>{
 let time=0;const s=new WorkloadScheduler({now:()=>time,setTimer:()=>0,clearTimer:()=>{}}),h=harness({scheduler:s});await h.ai.enable();h.ready();const release=await s.acquire('vision-frame');
 const p=h.ai.explainHint({message:'留意手肘。'},{samples:4},{time:8});assert.equal(s.diagnostics.queued[0].kind,'ai-guidance');time=1100;release();assert.equal(await p,null);assert.equal(h.workers[0].messages.some(m=>m.type==='ask'),false);assert.equal(h.ai.ready,true);
 const answer=h.ai.ask('如何呼吸？',{time:8});await Promise.resolve();assert.equal(s.diagnostics.active.kind,'ai-inference');assert.equal(h.timers.has(8000),true);h.ai.disable();await answer;
});
test('a cancel gets the full 45 s generation limit to settle (prefill on a slow phone cannot be interrupted)',async()=>{
 const h=harness();await h.ai.enable();h.ready();assert.equal(h.ai.cancelDeadlineMs(),45000);h.ai.disable();
});
async function litertWorker({webCandidates=()=>candidates,importModelFile=async()=>{},forgetModel=async()=>0,adapter={features:new Set(['shader-f16'])},gpu=true,engine=null,load=null,candidates=[{id:'gemma-4-e2b',label:'Gemma 4 E2B'}],fetch=null}={}){
 const {readFile}=await import('node:fs/promises');const {runInNewContext}=await import('node:vm');
 const source=(await readFile(new URL('../src/devices/ai/worker.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
 const sent=[],loads=[],self={postMessage:m=>sent.push(m),location:{href:'https://app.test/local-ai-worker.js'}};
 const context={self,URL,setTimeout,clearTimeout,navigator:gpu?{gpu:{requestAdapter:async()=>adapter}}:{},aiErrorDetail,aiErrorCode,cleanAIText,normalizeContextWindow,trackWebGPU,trackWebGPUCompletion,generationOptions,
  webCandidates,importModelFile,corruptModel:()=>false,forgetModel,
  loadLitert:async(entry,options)=>{loads.push([entry,options]);return load?load(context.fetch):engine;},
  litertGenerate:(e,messages,options)=>e.generate(messages,options),
  fetch:fetch||(async()=>({ok:true,json:async()=>({web:[]})}))};
 context.net=createNet({caches:null,fetch:(...a)=>context.fetch(...a)});
 runInNewContext(source,context);
 return {self,sent,loads};
}
test('production worker loads Gemma 4 with the chosen context, returns bounded text replies and errors',async()=>{
 for(const contextWindow of [1024,4096,16384]){
  const requests=[];let fail=false;
  const engine={generate:async(messages,options)=>{requests.push(options);if(fail)throw Error('GPU lost');return '自然呼吸。';}};
  const {self,sent,loads}=await litertWorker({engine});
  await self.onmessage({data:{type:'load',contextWindow}});
  assert.equal(loads[0][1].contextWindow,contextWindow);assert.equal(sent.find(m=>m.type==='model-info').contextWindow,contextWindow);assert.equal(sent.at(-1).type,'ready');
  await self.onmessage({data:{type:'ask',id:8,messages:localAIMessages('肩膀怎麼放？',{time:0})}});
  assert.equal(sent.at(-1).id,8);assert.equal(sent.at(-1).text,'自然呼吸。');assert.equal(requests[0].maxTokens,160);
  fail=true;await self.onmessage({data:{type:'ask',id:9,messages:[]}});assert.equal(sent.at(-1).type,'error');
 }
});
test('issue 2593: an engine\'s error that repeats what the person said is told without it, as the messages are written now',async()=>{
 const said='我的膝蓋「昨天」扭到了',{self,sent}=await litertWorker({engine:{generate:async()=>{throw Error(`token limit at: ${said}`);}}});await self.onmessage({data:{type:'load',contextWindow:4096}});
 for(const size of [1024,4096]){await self.onmessage({data:{type:'ask',id:3,messages:localAIMessages(said,{time:0},[],null,size)}});const error=sent.at(-1);assert.equal(error.type,'error');assert.doesNotMatch(JSON.stringify(error),/膝蓋|扭到/);assert.match(error.error.message,/已省略問答文字/);}
});
test('worker separately diagnoses GPU availability, no 16-bit GPU, memory and download failures',async()=>{
 for(const scenario of ['no-api','null-adapter','no-f16','memory','download']){
  const {self,sent}=await litertWorker({gpu:scenario!=='no-api',adapter:scenario==='null-adapter'?null:{features:new Set(scenario==='no-f16'?[]:['shader-f16'])},candidates:scenario==='no-f16'?[]:undefined,
   load:async fetch=>{if(scenario==='download'){await fetch('https://models.test/weights.bin?token=secret');throw Error('Failed download HTTP 403');}throw Object.assign(new Error('Failed to allocate GPU buffer'),{name:'GPUOutOfMemoryError'});},
   fetch:async url=>String(url).includes('llm-models.json')?{ok:true,json:async()=>({web:[]})}:{ok:false,status:403}});
  await self.onmessage({data:{type:'load'}});const error=sent.at(-1);
  assert.equal(error.type,'error');assert.equal(error.code,({'no-api':'WORKER_GPU_UNAVAILABLE','null-adapter':'WORKER_GPU_ADAPTER_NULL','no-f16':'GEMMA_NO_F16',memory:'GPU_MEMORY_ERROR',download:'RESOURCE_LOAD_ERROR'})[scenario],scenario);
  if(['memory','download'].includes(scenario))assert.ok(sent.some(m=>m.type==='engine-failed'),'a failed engine is remembered');
  if(scenario==='download'){assert.equal(error.resource.status,403);assert.equal(error.resource.url,'https://models.test/weights.bin');assert.doesNotMatch(JSON.stringify(error),/token=secret/);}
 }
});
test('worker serializes overlapping inference and ignores cancelled replies',async()=>{
 const requests=[];let resolveFirst,active=0,peak=0;
 const engine={generate:()=>{active++;peak=Math.max(peak,active);const index=requests.length;requests.push(index);if(index===0)return new Promise(resolve=>{resolveFirst=()=>{active--;resolve('old');};});active--;return Promise.resolve('new');}};
 const {self,sent}=await litertWorker({engine});
 await self.onmessage({data:{type:'load'}});
 const first=self.onmessage({data:{type:'ask',id:1,kind:'guidance',messages:[]}});
 await Promise.resolve();await Promise.resolve();
 await self.onmessage({data:{type:'cancel-guidance',id:1}});
 const second=self.onmessage({data:{type:'ask',id:2,kind:'reply',messages:[]}});
 assert.equal(requests.length,1,'second request waits until first completes');
 resolveFirst();await Promise.all([first,second]);
 assert.equal(peak,1,'the engine never generates concurrently');
 assert.deepEqual(sent.filter(m=>m.type==='reply').map(m=>m.id),[2]);
});
test('worker skips a queued request cancelled before it starts',async()=>{
 let release,calls=0;
 const engine={generate:()=>{calls++;return calls===1?new Promise(resolve=>{release=()=>resolve('first');}):Promise.resolve('unexpected');}};
 const {self,sent}=await litertWorker({engine});
 await self.onmessage({data:{type:'load'}});
 const first=self.onmessage({data:{type:'ask',id:1,messages:[]}});
 await Promise.resolve();await Promise.resolve();
 const queued=self.onmessage({data:{type:'ask',id:2,messages:[]}});
 await self.onmessage({data:{type:'cancel-reply',id:2}});
 release();await Promise.all([first,queued]);
 assert.equal(calls,1);
 assert.deepEqual(sent.filter(m=>m.type==='reply').map(m=>m.id),[1]);
});

test('a web Gemma failure is kept per app version, and the retry button clears it', async () => {
  const { webFailures, clearWebFailures } = await import('../src/coach/talk/local-ai.js');
  const { APP_VERSION } = await import('../src/release.js');
  const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  data.set('yoga2.llm.webFailed', JSON.stringify(['gemma-old', 'gemma@0.0.1', `gemma@${APP_VERSION}`]));
  assert.deepEqual(webFailures(storage), ['gemma'], 'an older version failure, or one without a version, is tried again');
  clearWebFailures(storage); assert.deepEqual(webFailures(storage), []);
});

test('v0.17.0: on the iPhone web page the AI is not loaded, it says to use the app', async () => {
  const saved = globalThis.window; let asked = false;
  globalThis.window = { navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', maxTouchPoints: 5 } };
  try {
    const h = harness(); h.ai.gpu.requestAdapter = async () => { asked = true; return null; };
    await h.ai.enable();
    assert.equal(h.ai.diagnostics.failure.code, 'IOS_USE_APP'); assert.equal(asked, false, 'no WebGPU, no download');
    assert.match(h.states.at(-1).message, /App/);
    globalThis.window.__yoga2App = true; const app = harness(); await app.ai.enable();
    assert.notEqual(app.ai.diagnostics.failure?.code, 'IOS_USE_APP');
  } finally { if (saved === undefined) delete globalThis.window; else globalThis.window = saved; }
});

// Issue 676: the wrong-file message names the file of the model list, not a model that was replaced.
test('issue 676: MODEL_FILE_WRONG names the web file of llm-models.json', async () => {
  const { importModelFile } = await import('../src/devices/ai/litert-web.js');
  const { aiErrorDetail, aiFailureMessage } = await import('../src/devices/ai/diagnostics.js');
  const { readFileSync } = await import('node:fs');
  const manifest = JSON.parse(readFileSync(new URL('../src/devices/ai/llm-models.json', import.meta.url), 'utf8'));
  const error = await importModelFile({ name: 'x.bin', size: 5 }, manifest).catch(e => e);
  assert.equal(error.code, 'MODEL_FILE_WRONG');
  const text = aiFailureMessage({ code: 'MODEL_FILE_WRONG', stage: 'model', error: aiErrorDetail(error) });
  const web = manifest.web[0];
  assert.match(text, new RegExp(web.file.replace(/\./g, '\\.'))); assert.match(text, new RegExp(web.bytes.toLocaleString('en-US')));
  assert.doesNotMatch(text, /gemma-4-E2B-it-web|2,008,432,640/);
  const plain = aiFailureMessage({ code: 'MODEL_FILE_WRONG', stage: 'model', error: { name: 'Error', message: 'x' } });
  assert.match(plain, /不是網頁版的 AI 模型檔/, 'without the list it still says what is wrong');
});

// Issue 686: a download stopped with the AI does not keep the version button waiting.
test('issue 686: the downloading flag: set by the current load, cleared by stopping it; an old load cannot set it again', async () => {
  globalThis.yoga2ModelDownloading = false;
  const h = harness(); await h.ai.enable(); const old = h.workers[0];
  old.onmessage({ data: { type: 'model-store', cache: 'downloading' } }); assert.equal(globalThis.yoga2ModelDownloading, true);
  h.ai.disable(); assert.equal(globalThis.yoga2ModelDownloading, false, 'stopped: the update may go on');
  await h.ai.enable(); const fresh = h.workers.at(-1); assert.notEqual(fresh, old);
  old.onmessage?.({ data: { type: 'model-store', cache: 'downloading' } }); assert.equal(globalThis.yoga2ModelDownloading, false, 'the stopped load says nothing');
  fresh.onmessage({ data: { type: 'model-store', cache: 'downloading' } }); assert.equal(globalThis.yoga2ModelDownloading, true);
  fresh.onmessage({ data: { type: 'ready' } }); assert.equal(globalThis.yoga2ModelDownloading, false, 'done: cleared');
  fresh.onmessage({ data: { type: 'model-store', cache: 'downloading' } }); fresh.onmessage({ data: { type: 'error', stage: 'model', code: 'X', error: { name: 'Error', message: 'x' } } });
  assert.equal(globalThis.yoga2ModelDownloading, false, 'failed: cleared'); h.ai.disable();
  const { readFileSync } = await import('node:fs');
  assert.equal((readFileSync(new URL('../src/devices/ai/runner.js', import.meta.url), 'utf8').match(/globalThis\.yoga2ModelDownloading/g) || []).length, 1, 'one place sets it');
});

// Logic round 1: the download of the AI held the one place for heavy work: the camera could not start and the 3D ran at 15 FPS for all of it.
test('issue 1854: the AI holds the scheduler while it is read and made, not while its bytes come down',async()=>{
 const scheduler=new WorkloadScheduler(),h=harness({scheduler}),settle=()=>new Promise(r=>setTimeout(r)),say=progress=>h.workers[0].onmessage({data:{type:'progress',progress}});
 await h.ai.enable();assert.equal(scheduler.diagnostics.active.kind,'ai-load');assert.equal(scheduler.profile().visionPaused,false,'the camera is read beside it (issue 2267)');
 say(0);assert.equal(scheduler.diagnostics.active,null);assert.equal(scheduler.profile().visionPaused,false);assert.equal(scheduler.profile().renderFPS,30);
 const camera=await scheduler.acquire('vision-load');say(.5);say(1);say(1);await settle();assert.deepEqual(scheduler.diagnostics.queued.map(j=>j.kind),['ai-load'],'the bytes are here: it waits its turn, once');
 camera();await settle();assert.equal(scheduler.diagnostics.active.kind,'ai-load');h.ready();assert.equal(scheduler.diagnostics.active,null);assert.equal(scheduler.diagnostics.queued.length,0);
 h.ai.disable();await h.ai.enable();h.workers[1].onmessage({data:{type:'progress',progress:.2}});const other=await scheduler.acquire('vision-frame');h.workers[1].onmessage({data:{type:'progress',progress:1}});
 h.ai.disable();other();await settle();assert.equal(scheduler.diagnostics.active,null,'shut off while it waited: nothing is left holding');
});

test('issue 1751: 「從本機檔案載入模型」 on the web page: the chosen file goes to the worker, is kept first and then loaded; one that is no model says which file is meant',async()=>{
 const h=harness(),file={name:'m-web.litertlm',size:5};await h.ai.enable({modelFile:file});assert.equal(h.workers[0].messages[0].modelFile,file);assert.equal(h.workers[0].messages[0].allowDownload,false,'the choice of a file is no yes to a download');h.ai.disable();
 const did=[];let {self,sent,loads}=await litertWorker({engine:{},importModelFile:async(f,manifest,{progress})=>{did.push(f);assert.equal(loads.length,0);progress(1,'存入');}});
 await self.onmessage({data:{type:'load',modelFile:file,contextWindow:2048}});assert.deepEqual(did,[file]);assert.equal(loads.length,1);assert.equal(sent.at(-1).type,'ready');assert.ok(sent.some(m=>m.type==='progress'&&m.detail==='存入'));
 for(const [error,code] of [[Object.assign(new Error('wrong'),{code:'MODEL_FILE_WRONG'}),'MODEL_FILE_WRONG'],[new Error('no space'),'MODEL_FILE_SAVE']]){
  ({self,sent,loads}=await litertWorker({engine:{},importModelFile:async()=>{throw error;}}));await self.onmessage({data:{type:'load',modelFile:file}});assert.equal(sent.at(-1).code,code);assert.equal(loads.length,0);
 }
});

test('issue 1751: 「重新下載模型」 removes the kept file before the model is read again; any other start keeps it',async()=>{
 const gone=[],entry={id:'web',label:'x'};const {self,loads}=await litertWorker({engine:{},candidates:[entry],forgetModel:async e=>{gone.push(e);assert.equal(loads.length,1);return 1;}});
 await self.onmessage({data:{type:'load'}});assert.deepEqual(gone,[]);await self.onmessage({data:{type:'load',reset:true}});assert.deepEqual(gone,[entry]);assert.equal(loads.length,2);
});
test('issue 1445: how long this device takes over an answer is measured on its own: a sentence said, or one stopped later than the last took; a command is no measure', async t => {
 t.mock.timers.enable({ apis: ['Date'], now: 1e12 }); const h = harness({ responseDeadlineMs: 30000 }); await h.ai.enable(); h.ready(); const w = h.workers[0], state = { time: 8 }; assert.equal(h.ai.answerMs, null);
 const reply = ms => { t.mock.timers.tick(ms); w.onmessage({ data: { type: 'reply', id: w.messages.at(-1).id, text: '慢慢來。' } }); };
 const hint = () => h.ai.explainHint({ message: '留意手肘。' }, { samples: 3 }, state);
 let p = hint(); t.mock.timers.tick(200); h.ai.cancelGuidance(); await p; assert.equal(h.ai.answerMs, null, 'stopped before the first: nothing known');
 p = h.ai.command('慢一點'); reply(300); await p; assert.equal(h.ai.answerMs, null);
 p = h.ai.greet(state); reply(700); await p; assert.equal(h.ai.answerMs, 700);
 p = hint(); t.mock.timers.tick(200); h.ai.cancelGuidance(); await p; assert.equal(h.ai.answerMs, 700);
 p = hint(); t.mock.timers.tick(2500); h.ai.cancelGuidance(); await p; assert.equal(h.ai.answerMs, 2500); h.ai.disable();
});

test('issue 1585, 2026-12-25: what the AI writes that she does (in brackets) is neither said nor shown; an answer of nothing else stays',async()=>{
 const {saidOnly}=await import('../src/coach/talk/local-ai.js');
 assert.equal(saidOnly('（微笑著點點頭）你好！(揮手)今天想伸展嗎？'),'你好！今天想伸展嗎？');assert.equal(saidOnly('*輕輕點頭* 好，我們慢慢來。'),'好，我們慢慢來。');
 assert.equal(saidOnly('（點頭）'),'（點頭）');assert.equal(saidOnly('樹式可以扶牆。'),'樹式可以扶牆。');assert.equal(saidOnly(null),null);
});

test('issue 2288: a Pixel 7\'s browser does not try the AI by itself; the person\'s 「重試 AI 教練」 does', async () => {
  const { notByItself, clearWebFailures } = await import('../src/devices/ai/runner.js');
  const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  const hints = model => ({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/161.0.0.0 Mobile Safari/537.36', userAgentData: { getHighEntropyValues: async () => ({ model }) } });
  for (const m of ['Pixel 7', 'Pixel 7 Pro', 'Pixel 7a']) assert.equal(await notByItself(hints(m), store()), true, m);
  for (const m of ['PJZ110', 'Pixel 8', 'Pixel 70', '']) assert.equal(await notByItself(hints(m), store()), false, m);
  assert.equal(await notByItself({ userAgent: 'Mozilla/5.0 (Linux; Android 17; Pixel 7 Build/CP4A.261205.008.B2) Chrome/161' }, store()), true);
  assert.equal(await notByItself({ userAgent: 'x', userAgentData: { getHighEntropyValues: async () => { throw new Error('NotAllowed'); } } }, store()), false, 'not told which phone: as before');
  const s = store(); clearWebFailures(s); assert.equal(await notByItself(hints('Pixel 7'), s), false, 'asked for by the person');
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); let asked = false; Object.defineProperty(globalThis, 'navigator', { value: hints('Pixel 7'), configurable: true });
  try {
    const h = harness(); h.ai.gpu.requestAdapter = async () => { asked = true; return null; }; await h.ai.enable();
    assert.equal(h.ai.diagnostics.failure.code, 'WEB_PHONE_UNFIT'); assert.equal(asked, false, 'the graphics card is not touched'); assert.match(h.states.at(-1).message, /^這支手機的瀏覽器跑不動 AI 對話/);
  } finally { if (saved) Object.defineProperty(globalThis, 'navigator', saved); else delete globalThis.navigator; }
});
