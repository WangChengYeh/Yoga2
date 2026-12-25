// AI・載入和推論 (docs/MODULES.md): the language model as a device: choose and load it (the apps' own bridge, or
// Gemma in the browser's worker), send it messages, give back its answer, cancel, time out, and remember what
// failed on this phone. It does not know what is asked or why: coach/talk (local-ai.js) does.
import { DEFAULT_CONTEXT_WINDOW, normalizeContextWindow, iosWeb } from './context-settings.js?v=0.20.65';
import { aiEnvironment, aiErrorDetail, aiErrorCode, aiFailureMessage, AI_STAGE_NAMES } from './diagnostics.js?v=0.20.65';
import { nativeLLM, createNativeWorker } from './native.js?v=0.20.65';
import { webGpu } from './index.js?v=0.20.65';
import { APP_VERSION } from '../../release.js?v=0.20.65';
import { appOf } from '../platform/index.js?v=0.20.65';
// Gemma failures in this browser, as 'model@version': a new version tries once more,
// and the person's 「重試 AI 教練」 clears them.
const FAILED_KEY='yoga2.llm.webFailed';
// A load the phone killed is kept as 'model@killed' for every later version (issue 347: each new version
// tried the 2 GB model again and the iPhone killed the page again, 「系統崩潰」); only 「重試 AI 教練」 clears it.
// So is a model that ended the browser's graphics process: each new version ended it once more, and on a Pixel 7 the
// phone's own screen program went down half a minute after one of them (issue 2288).
const KILLED='killed';
const kept=e=>typeof e==='string'&&(e.endsWith(`@${APP_VERSION}`)||e.endsWith(`@${KILLED}`));
export function webFailures(storage=globalThis.localStorage){try{return [...new Set(JSON.parse(storage?.getItem(FAILED_KEY)||'[]').filter(kept).map(e=>e.slice(0,e.lastIndexOf('@'))))];}catch{return [];}}
export function clearWebFailures(storage=globalThis.localStorage){try{storage?.removeItem(FAILED_KEY);storage?.setItem(ASKED_KEY,'1');}catch{/* storage off */}}
// Phones whose browser never got an answer out of the AI: its graphics process ended at every try (issue 2254, Pixel 7), and once the phone's own
// screen system went down half a minute later (issue 2288). There the first try is the person's too (「重試 AI 教練」), not the page's by itself.
// The 7 Pro and the 7a have the same chip. The app runs the AI another way and is not meant here.
const ASKED_KEY='yoga2.llm.askedHere',NOT_BY_ITSELF=/^Pixel 7( Pro|a)?$/;
/** true / false, or a promise of it where the browser has to be asked which phone it is. */
export function notByItself(nav=globalThis.navigator,storage=globalThis.localStorage){
  try{if(storage?.getItem(ASKED_KEY)==='1')return false;}catch{/* storage off */}
  const named=NOT_BY_ITSELF.test(/; (Pixel 7[^;)]*?)(?: Build\/[^;)]*)?[;)]/.exec(nav?.userAgent||'')?.[1]||'');
  if(named||typeof nav?.userAgentData?.getHighEntropyValues!=='function')return named;
  return nav.userAgentData.getHighEntropyValues(['model']).then(said=>NOT_BY_ITSELF.test(said?.model||''),()=>false);
}
// Why Gemma failed here (the full first failure): kept after 「重試 AI 教練」 too, so a later
// GEMMA_FAILED_BEFORE bundle still says what went wrong the first time.
const FIRST_FAILURE_KEY='yoga2.llm.webFailedDetail';
// A cut-off download (network drop, page reload or close: Safari says 「Load failed」) is not
// Gemma failing in this browser: it is tried again next time (bundle d4d9960d, 0.16.12: the page
// reloaded mid-load and AI stayed off for good).
export function transientFailure(error){return error?.name==='AbortError'||/\bLoad failed\b|Failed to fetch|NetworkError|network (?:connection|error)|The (?:network )?connection was lost|aborted|model download: HTTP 5\d\d/i.test(String(error?.message||''));}
// iOS kills the page without an error when loading the 2 GB model runs it out of memory (issue 251:
// the page froze, was killed, reloaded and loaded again). A kill at stage model counts as Gemma
// failing here once: not loaded again by itself; 「重試 AI 教練」 tries again (each kill counted once).
const KILL_SEEN_KEY='yoga2.llm.killSeen';
export function rememberKilledLoad(failureLog,storage=globalThis.localStorage){
 try{const kill=failureLog?.last?.('ai','INTERRUPTED');const c=kill?.context;
  if(c?.away)return false; // closed in the background, as a phone does with a page nobody sees (or a hand that sweeps the browser away): no fault of the model
  // Only after the file was all there (loading it, not downloading: a cut download resumes).
  const loading=c?.step?['model-read','engine-create'].includes(c.step)&&['hit','downloaded'].includes(c.modelStore?.cache):['hit','downloaded'].includes(c?.modelStore?.cache);
  if(!kill||kill.stage!=='model'||!c?.model||!loading||storage?.getItem(KILL_SEEN_KEY)===kill.at)return false;
  storage?.setItem(KILL_SEEN_KEY,kill.at);
  const entry=`${c.model}@${KILLED}`,list=JSON.parse(storage?.getItem(FAILED_KEY)||'[]').filter(kept);
  if(!list.includes(entry))storage?.setItem(FAILED_KEY,JSON.stringify([...list,entry]));
  storage?.setItem(FIRST_FAILURE_KEY,JSON.stringify({at:kill.at,version:c.version||kill.version,id:c.model,stage:'model',step:c.step||null,error:{name:'Interrupted',message:`The page was killed while loading ${c.model} (step ${c.step||'unknown'}${c.engineRead?`, ${Math.round(c.engineRead.read/1e6)} of ${Math.round(c.engineRead.total/1e6)} MB copied in ${Math.round(c.engineRead.ms/1000)} s`:''}); on iPhone this is most likely running out of memory`},engineRead:c.engineRead||null,modelStore:c.modelStore||null,lastProgress:c.lastProgress||null}));
  return true;}catch{return false;}
}
export function firstWebFailure(storage=globalThis.localStorage){try{const v=JSON.parse(storage?.getItem(FIRST_FAILURE_KEY)||'null');return v&&typeof v==='object'?v:null;}catch{return null;}}

// No worker, library, weights, GPU request or storage access before enable().
// Terminating the dedicated worker cancels downloads/inference and releases its GPU resources.
export class LocalAIRunner {
  constructor({mayLoad=()=>true,native=nativeLLM(),nativeManifest=null,responseDeadlineMs=30000,scheduler=null,onGPUCompletion=()=>{},onMemoryEvent=()=>{},failureLog=null,gpu=webGpu(),createWorker=()=>{if(typeof Worker!=='function')throw Object.assign(new Error('Worker API is unavailable'),{code:'WORKER_UNAVAILABLE'});return new Worker(new URL('./worker.js?v=0.20.65',import.meta.url),{type:'module'});},onState=()=>{},setTimer=(fn,ms)=>globalThis.setTimeout(fn,ms),clearTimer=id=>globalThis.clearTimeout(id)}={}) {
    // What a request's context looks like in the diagnostics: whoever asks knows (coach/talk); here it is opaque.
    this.describe={model:()=>null,source:()=>null};
    // mayLoad(): asked before the browser's model is loaded (devices/gpu's ledger: is there room on the graphics
    // card?). The apps' AI runs outside the page and is not asked.
    Object.assign(this,{mayLoad,native,nativeManifest,scheduler,onGPUCompletion,onMemoryEvent,failureLog,gpu,createWorker,onState,setTimer,clearTimer});
    this.diagnostics={environment:aiEnvironment(),stage:'idle',events:[],context:{selected:DEFAULT_CONTEXT_WINDOW,loading:null,active:null,status:'off'}};this.phase='off';this.generation=0;this.serial=0;this.pending=null;this.worker=null;this.history=[];this.contextWindow=DEFAULT_CONTEXT_WINDOW;this.inferenceLeases=new Map();this.retireTimers=new Map();this.setResponseDeadline(responseDeadlineMs);
    /** How long this device took over its last answer in words (ms); null: not measured yet. One stopped later than that counts for as long as it ran. */
    this.answerMs=null;
  }
  took(pending,answered){const ms=pending.sentAt?Date.now()-pending.sentAt:null;if(ms!=null&&['reply','guidance'].includes(pending.kind)&&(answered||(this.answerMs!=null&&ms>this.answerMs)))this.answerMs=ms;}
  setResponseDeadline(ms){this.responseDeadlineMs=[3000,5000,8000,10000,15000,30000].includes(Number(ms))?Number(ms):30000;}
  // A cancel stops at the next decode step, but reading a long prompt (prefill) cannot be interrupted, and a
  // slow phone (Pixel 4: Adreno 640) needs many seconds for it: allow the same 45 s as a whole generation.
  modelLabel(){return this.diagnostics.model?.size||'AI';} // the model's own label (llm-models.json); issue 659
  cancelDeadlineMs(){return 45000;}
  // A cancelled answer that has not stopped within the limit: the worker is stopped and the AI started again (the
  // model is already on the device), so one slow prefill does not switch the AI off for good (issue 653). Two such
  // restarts in a visit and the third time it is an error, as before.
  retire(pending){if(!pending.sent||pending.nativeDone)return;const ms=this.cancelDeadlineMs();this.retireTimers.set(pending.id,this.setTimer(()=>{return this.restartStuck(new Error(`Cancelled inference did not settle within ${ms} ms`));},ms));}
  restartStuck(error){
    this.cancelRestarts=(this.cancelRestarts||0)+1;const started=this.restart('INFERENCE_CANCEL_TIMEOUT',error,this.cancelRestarts,'AI 一句沒有停下來，重新啟動 AI。');
    this.diagnostics.cancelRestarts=this.cancelRestarts;return started;
  }
  // The app let go of the model (iPhone short of memory, #1586: NativeLLM.swift) and says so at the next question: loaded
  // again, the model is on the device. The AI stayed off with an error instead. Twice in a visit, then it is an error.
  loadAgain(error){this.goneRestarts=(this.goneRestarts||0)+1;return this.restart('NATIVE_LLM_NOT_LOADED',error,this.goneRestarts,'手機收回了 AI 用的記憶體，重新載入 AI。');}
  // The page was left while the model loads (that goes on, issue 213): a phone ends the graphics process of a page nobody sees, and the
  // engine then fails with the words of a browser that cannot run the AI. That says nothing of this browser: loaded again, not kept as failed.
  left(){if(this.phase==='loading'){this.leftLoading=true;this.checkpoint();}}
  /** In view again while it loads: from here on a page that ends is the model's doing (rememberKilledLoad). */
  back(){if(this.phase==='loading')this.checkpoint();}
  gone(code){return code==='GPU_PROCESS_GONE'&&!this.native&&this.phase==='loading'&&Boolean(this.leftLoading);}
  restart(code,error,times,message){
    if(times>2){this.fail(code,error);return;}
    try{this.failureLog?.record('ai',code,{stage:this.diagnostics.stage,error:aiErrorDetail(error),context:{...this.failureContext(),restart:times}});}catch{/* diagnostics cannot affect the app */}
    const contextWindow=this.contextWindow;this.disable(message);return this.enable({contextWindow});
  }
  selectContextWindow(value){this.contextWindow=normalizeContextWindow(value);this.diagnostics.context.selected=this.contextWindow;}
  memoryEvent(phase,code){try{this.onMemoryEvent({phase,code});}catch{/* diagnostics cannot affect inference */}}
  requestMemory(){try{this.worker?.postMessage({type:'memory-snapshot'});}catch{/* Worker may be terminating. */}}
  get memoryStatus(){const d=this.diagnostics;return {phase:this.phase,stage:d.stage,context:{...d.context},modelId:d.model?.id||null,downloadedShardBytes:d.modelStore?.received??d.modelStore?.bytes??0,modelBytes:d.model?.bytes||0,gpu:d.gpuMemory||null,gpuSnapshotAgeMs:d.gpuMemory?.at?Math.max(0,Date.now()-Date.parse(d.gpuMemory.at)):null,usage:d.usage||null,gpuCompletion:d.gpuCompletion||null,responseDeadlineMs:this.responseDeadlineMs,response:d.response||null,failureCode:d.failure?.code||null};}
  get ready(){return this.phase==='ready';}
  get enabled(){return this.phase!=='off'&&this.phase!=='error';}
  emit(phase,message){this.phase=phase;this.onState({phase,message});}
  clearPending(){if(this.pending?.responseTimer)this.clearTimer(this.pending.responseTimer);if(this.timer)this.clearTimer(this.timer);this.timer=null;}
  // The one place in the scheduler is for reading the model and making the engine, not for the bytes coming down (progress
  // under 1, on the web and in the apps alike): a download of 0.5 to 2.6 GB held it, and the camera could not start meanwhile.
  seat(computing){
    if(!this.scheduler)return;
    if(!computing){this.seatQueue?.abort();this.seatQueue=null;this.loadRelease?.();this.loadRelease=null;return;}
    if(this.loadRelease||this.seatQueue)return;
    const queue=this.seatQueue=new AbortController();
    this.scheduler.acquire('ai-load',{signal:queue.signal}).then(release=>{if(this.seatQueue!==queue){release();return;}this.seatQueue=null;this.loadRelease=release;},()=>{if(this.seatQueue===queue)this.seatQueue=null;});
  }
  // Whether a model is downloading now (update.js waits for it: a reload would stop it). Only this runner sets it,
  // only from its current load (onmessage checks the generation), and stopping the AI clears it (issue 686: a
  // stopped download kept the version button waiting until the page was opened again).
  downloading(on){globalThis.yoga2ModelDownloading=Boolean(on);}
  disable(message='AI 對話已關閉；基本指令仍可使用。'){
    ++this.generation;this.downloading(false);this.loadAbort?.abort();this.loadAbort=null;this.pending?.queueAbort?.abort();this.history=[];this.cancelGPU?.();this.cancelGPU=null;this.clearPending();this.pending?.resolve(null);this.pending=null;
    const hadWorker=Boolean(this.worker);if(this.worker){this.memoryEvent('worker-stop-before');this.worker.onmessage=this.worker.onerror=this.worker.onmessageerror=null;this.worker.terminate();this.worker=null;}
    if(hadWorker&&this.diagnostics.gpuCompletion)this.diagnostics.gpuCompletion={...this.diagnostics.gpuCompletion,status:'worker-stopped',pending:0};
    this.seat(false);for(const release of this.inferenceLeases.values())release();this.inferenceLeases.clear();for(const timer of this.retireTimers.values())this.clearTimer(timer);this.retireTimers.clear();
    if(this.diagnostics.context)this.diagnostics.context={...this.diagnostics.context,loading:null,active:null,status:'off'};
    this.logDone();
    this.emit('off',message);if(hadWorker)this.memoryEvent('worker-stop-after');
  }
  record(stage,extra={}){this.diagnostics.stage=stage;Object.assign(this.diagnostics,extra);this.diagnostics.events.push({stage,at:new Date().toISOString()});this.diagnostics.events=this.diagnostics.events.slice(-16);if(this.phase==='loading'||stage==='environment')this.checkpoint();}
  /** This model does not run in this browser: this version (killed: no version) does not start it by itself again, and why is kept. */
  rememberWebFailure(id,error,{killed=false}={}){
    if(!id)return;
    try{const entry=`${id}@${killed?KILLED:APP_VERSION}`,list=JSON.parse(globalThis.localStorage?.getItem(FAILED_KEY)||'[]').filter(kept);if(!list.includes(entry))globalThis.localStorage?.setItem(FAILED_KEY,JSON.stringify([...list,entry]));
      globalThis.localStorage?.setItem(FIRST_FAILURE_KEY,JSON.stringify({at:new Date().toISOString(),version:APP_VERSION,id,stage:this.diagnostics.stage,error,modelStore:this.diagnostics.modelStore||null,lastProgress:this.diagnostics.lastProgress||null,failedResource:this.diagnostics.failedResource||null,gpu:this.diagnostics.gpu||null,online:globalThis.navigator?.onLine??null}));}catch{/* storage off: it is tried again next time */}
  }
  // What is being loaded and how far it got: kept with every failure, and as a checkpoint while
  // loading so a page killed mid-load still leaves evidence (failure-log.js).
  failureContext(){const d=this.diagnostics;return {model:d.model||null,modelStore:d.modelStore||null,lastProgress:d.lastProgress||null,failedResource:d.failedResource||null,webChoice:d.webChoice||null,webEngineFailure:d.webEngineFailure||null,firstFailure:d.firstFailure||null,context:d.context||null,gpu:d.gpu||null,events:d.events||[],online:globalThis.navigator?.onLine??null,native:Boolean(this.native)};}
  checkpoint(){try{const d=this.diagnostics;this.failureLog?.checkpoint('ai',{stage:d.stage,model:d.model?.id||null,step:d.modelStep||null,engineRead:d.engineRead||null,modelStore:d.modelStore||null,lastProgress:d.lastProgress||null,context:d.context?.loading??null,away:Boolean(globalThis.document?.hidden)});}catch{/* diagnostics cannot affect loading */}}
  logDone(){try{this.failureLog?.done('ai');}catch{/* diagnostics cannot affect loading */}}
  fail(code,error,stage=this.diagnostics.stage){
    this.downloading(false);
    const failure={code,stage,error:aiErrorDetail(error),resource:this.diagnostics.failedResource||null};
    if(code==='GEMMA_FAILED_BEFORE'){this.diagnostics.firstFailure=firstWebFailure();failure.firstFailure=this.diagnostics.firstFailure;}
    this.diagnostics.failure=failure;
    if(!['MODEL_NEEDS_OK','IOS_USE_APP','WEB_PHONE_UNFIT','NATIVE_LLM_PICK_CANCELLED'].includes(code))try{this.failureLog?.record('ai',code,{stage,error:failure.error,context:this.failureContext()});}catch{/* diagnostics cannot affect the app */}this.record(stage);this.memoryEvent('error',code);this.disable();this.diagnostics.context.status='error';this.emit('error',aiFailureMessage(failure));
  }
  async checkAdapter(){
    let timer,cancel;
    const checked=new Promise((resolve,reject)=>{
      cancel=()=>resolve(null);this.cancelGPU=cancel;
      timer=this.setTimer(()=>reject(Object.assign(new Error('WebGPU requestAdapter() did not settle within 10000 ms'),{code:'GPU_CHECK_TIMEOUT'})),10000);
      try{Promise.resolve(this.gpu.requestAdapter()).then(resolve,reject);}catch(error){reject(error);}
    });
    try{return await checked;}finally{this.clearTimer(timer);if(this.cancelGPU===cancel)this.cancelGPU=null;}
  }
  // allowDownload: the person clicked 「允許下載」 (remembered); until then the model is not downloaded.
  async enable({reset=false,contextWindow=this.contextWindow,allowDownload=false,modelFile=null,pickFile=false /* #1661: the app's own file picker (native.js) */}={}){
    if(allowDownload)try{globalThis.localStorage?.setItem('yoga2.llm.allowDownload','1');}catch{/* private mode */}
    this.disable();this.leftLoading=Boolean(globalThis.document?.hidden);this.contextWindow=normalizeContextWindow(contextWindow);const generation=this.generation;
    this.diagnostics={environment:aiEnvironment(),stage:'environment',events:[],context:{selected:this.contextWindow,loading:this.contextWindow,active:null,status:'loading'}};this.record('environment');this.memoryEvent('model-load-before');
    // In the apps the AI runs in native code (devices/ai/native.js): no WebGPU check, no browser worker.
    // iPhone: the AI runs in the app only (v0.17.0). In Safari the page with the AI loaded sat at 1.46–1.70 GB
    // and iOS closed it at ~1.7 GB; the AI's first answer crashed Safari's GPU process (2026-12-13, iPhone 13 Pro Max).
    if(!this.native&&iosWeb(globalThis.window||globalThis)){this.fail('IOS_USE_APP',new Error('iPhone web: the AI runs in the Yoga2 app'),'environment');return;}
    { let room=true;try{room=this.mayLoad()!==false;}catch{room=true;} if(!this.native&&!room){this.fail('GPU_NO_ROOM',new Error('The graphics card ledger has no room for the model'),'environment');return;} }
    if(!this.native&&!this.gpu){this.fail(globalThis.isSecureContext===false?'INSECURE_CONTEXT':'WEBGPU_UNAVAILABLE',new Error('WebGPU is unavailable'),'environment');return;}
    this.emit('loading',this.native?'正在載入 app 內的本機 AI。':'正在檢查 WebGPU（最多 10 秒，尚未下載模型）。');
    this.timer=this.setTimer(()=>{if(generation===this.generation)this.fail('LOAD_TIMEOUT',new Error('Initialization exceeded 180000 ms'));},180000);
    try{
      if(!this.native){
      let shy=notByItself();if(shy?.then){shy=await shy;if(generation!==this.generation)return;}
      if(shy){this.fail('WEB_PHONE_UNFIT',new Error('The AI has ended this phone\'s graphics process at every try in a browser'),'environment');return;}
      this.record('adapter');
      const adapter=await this.checkAdapter();
      if(generation!==this.generation)return;
      if(!adapter){this.fail('GPU_ADAPTER_NULL',new Error('WebGPU requestAdapter() returned null'),'adapter');return;}
      this.diagnostics.gpu={features:Array.from(adapter.features||[]),limits:{maxBufferSize:adapter.limits?.maxBufferSize??null,maxStorageBufferBindingSize:adapter.limits?.maxStorageBufferBindingSize??null}};
      }
      if(this.scheduler){this.record('scheduler-wait');this.emit('loading','等待其他運算完成，再載入 AI。');const controller=this.loadAbort=new AbortController();const release=await this.scheduler.acquire('ai-load',{signal:controller.signal});if(generation!==this.generation){release();return;}this.loadRelease=release;this.clearPending();this.timer=this.setTimer(()=>{if(generation===this.generation)this.fail('LOAD_TIMEOUT',new Error('Model load exceeded 180000 ms'));},180000);}
      this.record('worker');this.emit('loading',this.native?'正在啟動 app 內的本機 AI。':'GPU 檢查通過，正在啟動 AI 背景執行緒。');
      const worker=this.native?createNativeWorker(this.native,this.nativeManifest?{manifest:this.nativeManifest}:{}):this.createWorker();this.worker=worker;
      const current=()=>generation===this.generation&&this.worker===worker;
      worker.onerror=event=>{if(current())this.fail('WORKER_RUNTIME_ERROR',{name:event?.error?.name||'WorkerError',message:event?.message||event?.error?.message||'瀏覽器未提供背景執行緒錯誤細節。',filename:event?.filename,lineno:event?.lineno,colno:event?.colno});};
      worker.onmessageerror=()=>{if(current())this.fail('WORKER_MESSAGE_ERROR',new Error('Worker message could not be decoded'));};
      worker.onmessage=({data})=>{
        if(!current())return;
        if(data.type==='inference-done'){if(this.pending?.id===data.id)this.pending.nativeDone=true;const timer=this.retireTimers.get(data.id);if(timer)this.clearTimer(timer);this.retireTimers.delete(data.id);this.inferenceLeases.get(data.id)?.();this.inferenceLeases.delete(data.id);}
        if(data.type==='gpu-memory'){this.diagnostics.gpuMemory=data.snapshot;this.diagnostics.gpuCompletion=data.snapshot?.completion||this.diagnostics.gpuCompletion;}
        if(data.type==='gpu-completion'){this.diagnostics.gpuCompletion=data.event?.status||null;try{this.onGPUCompletion(data.event);}catch{/* Optional telemetry cannot affect replies. */}}
        if(data.type==='gpu-event')this.memoryEvent(data.event?.type==='device-lost'&&data.event?.code==='destroyed'?'device-destroyed':'error',data.event?.type==='device-lost'?'GPU_DEVICE_LOST':data.event?.code==='GPUOutOfMemoryError'?'GPU_OUT_OF_MEMORY':data.event?.type==='device-error'?'GPU_DEVICE_ERROR':'GPU_ALLOCATION_FAILURE');
        if(data.type==='stage'){this.record(data.stage);if(this.phase==='loading')this.emit('loading',`正在${AI_STAGE_NAMES[data.stage]||data.stage}…`);}
        if(data.type==='engine-failed'){this.diagnostics.webEngineFailure={id:data.id,error:data.error,corrupt:Boolean(data.corrupt),transient:Boolean(data.corrupt)||transientFailure(data.error)||this.gone(aiErrorCode(data.error,'model'))};if(!this.diagnostics.webEngineFailure.transient)this.rememberWebFailure(data.id,data.error);}
        if(data.type==='model-info')this.diagnostics.model={id:data.modelId,cacheBackend:data.cacheBackend,contextWindow:data.contextWindow,size:data.size||null,bytes:Number(data.bytes)||0};
        // The stored model (litert-web.js note): kept in the diagnostics; while it downloads the version
        // button waits (an update reloads the page and would stop the 2 GB download).
        if(data.type==='model-step'){this.diagnostics.modelStep=data.step;this.diagnostics.engineRead=data.read||null;this.checkpoint();}
        if(data.type==='model-store'){this.diagnostics.modelStore={...data,type:undefined};this.downloading(data.cache==='downloading');}
        if(data.type==='resource-error')this.diagnostics.failedResource=data.resource;
        if(data.type==='progress'&&data.detail){this.diagnostics.lastProgress=data.detail;this.checkpoint();}
        // A 2 GB download takes longer than the load's 3 minutes: the limit counts from the last progress (issue 213).
        if(data.type==='progress'&&this.phase==='loading'&&this.timer){this.clearTimer(this.timer);this.timer=this.setTimer(()=>{if(current())this.fail('LOAD_TIMEOUT',new Error('No load progress for 180000 ms'));},180000);}
        if(data.type==='progress'&&this.phase==='loading')this.seat(!(Number(data.progress)<1));
        if(data.type==='progress'&&this.phase==='loading')this.emit('loading',`正在下載／載入本機 AI：${Math.round(Math.max(0,Math.min(1,Number(data.progress)||0))*100)}%`);
        if(data.type==='ready'||data.type==='error')this.downloading(false);
        if(data.type==='ready'){this.seat(false);this.loadAbort=null;this.diagnostics.context={selected:this.contextWindow,loading:null,active:this.diagnostics.model?.contextWindow||null,status:'ready'};this.record('ready');this.logDone();this.clearPending();this.emit('ready',`AI 對話已開啟 · 本機 ${this.modelLabel()}`);this.memoryEvent('model-load-after');}
        if(data.type==='error'){if(data.id&&data.id!==this.pending?.id)return;if(data.resource)this.diagnostics.failedResource=data.resource;if(data.listed)this.diagnostics.webChoice={listed:data.listed,failed:data.failed||[]};this.diagnostics.downloadBytes=Number(data.bytes)||0;if(data.code==='NATIVE_LLM_NOT_LOADED'&&data.id){void this.loadAgain(data.error);return;}const code=data.code||aiErrorCode(data.error,data.stage);/* The browser's whole graphics process ended as the model answered (issue 2254, a Pixel 7: the 3D picture went with it): the next visit would end it again. */if(this.gone(code)){this.leftRestarts=(this.leftRestarts||0)+1;void this.restart(code,data.error,this.leftRestarts,'離開頁面時，手機收回了 AI 用的顯示卡，重新載入 AI。');return;}if(code==='GPU_PROCESS_GONE'&&!this.native)this.rememberWebFailure(this.diagnostics.model?.id,data.error,{killed:true});this.fail(code,data.error,data.stage||this.diagnostics.stage);return;}
        if(data.type==='reply'&&this.pending?.id===data.id){
          const pending=this.pending;this.clearPending();this.pending=null;this.took(pending,true);this.diagnostics.response={...this.diagnostics.response,outcome:'reply',elapsedMs:Date.now()-pending.startedAt};
          this.diagnostics.usage=data.usage||null;
          const text=String(data.text||'').trim().slice(0,240);
          this.emit('ready',`AI 對話已開啟 · 本機 ${this.modelLabel()}`);this.memoryEvent('inference-after');pending.resolve(text||null);
        }
      };
      if(rememberKilledLoad(this.failureLog))this.diagnostics.killedLoad=firstWebFailure();
      const webFailed=webFailures();
      const localModels=(Array.isArray(globalThis.__yoga2LocalModels)?globalThis.__yoga2LocalModels:[]).flatMap(m=>{try{return [{file:String(m.file),url:new URL(m.url,globalThis.location?.href).href}];}catch{return [];}});
      let allowed=false;try{allowed=globalThis.localStorage?.getItem('yoga2.llm.allowDownload')==='1';}catch{/* private mode */}
      worker.postMessage({type:'load',...(appOf()?{app:appOf()}:{}),webFailed,localModels,allowDownload:allowed,...(modelFile?{modelFile}:{}),...(pickFile?{pickFile:true}:{}),contextWindow:this.contextWindow,...(reset?{reset:true}:{})});
    }catch(error){if(generation===this.generation){if(error.name==='AbortError')this.disable();else this.fail(aiErrorCode(error,this.diagnostics.stage),error);}}
  }
  cancelReply(reason='cancelled'){
    if(!['reply','command','tools'].includes(this.pending?.kind))return;
    const pending=this.pending;this.clearPending();this.pending=null;pending.queueAbort?.abort();this.diagnostics.response={...this.diagnostics.response,outcome:reason,elapsedMs:Date.now()-pending.startedAt};this.took(pending);this.retire(pending);pending.resolve(null);
    if(pending.sent)try{this.worker?.postMessage({type:'cancel-reply',id:pending.id});}catch{/* stale worker */}
    this.emit('ready',`AI 對話已開啟 · 本機 ${this.modelLabel()}`);
  }
  cancelGuidance(reason='cancelled'){
    if(this.pending?.kind!=='guidance')return;
    const pending=this.pending;this.clearPending();this.pending=null;pending.queueAbort?.abort();this.diagnostics.response={...this.diagnostics.response,outcome:reason,elapsedMs:Date.now()-pending.startedAt};this.took(pending);this.retire(pending);pending.resolve(null);
    if(pending.sent)try{this.worker?.postMessage({type:'cancel-guidance',id:pending.id});}catch{/* stale worker */}
    this.emit('ready',`AI 對話已開啟 · 本機 ${this.modelLabel()}`);
  }
  request(messages,kind,context=null,refreshContext=null,buildMessages=null){
    if(!this.ready||this.pending)return Promise.resolve(null);
    const id=++this.serial,generation=this.generation;this.record('inference');this.diagnostics.failedResource=null;
    this.emit('thinking',this.scheduler?'等待運算排程，正在準備教練回覆。':kind==='guidance'?'AI 正在準備帶練口令。':'AI 正在想，基本控制仍可使用。');
    return new Promise(resolve=>{
      const pending={id,resolve,kind,startedAt:Date.now(),queueAbort:new AbortController()};this.pending=pending;this.diagnostics.response={id,limitMs:this.responseDeadlineMs,outcome:'waiting'};pending.responseTimer=this.setTimer(()=>{if(this.pending!==pending)return;if(kind==='guidance')this.cancelGuidance('deadline');else this.cancelReply('deadline');this.memoryEvent('response-deadline','LLM_RESPONSE_DEADLINE');},this.responseDeadlineMs);
      const send=release=>{
        if(this.pending!==pending||generation!==this.generation){release?.();return;}
        if(release)this.inferenceLeases.set(id,release);
        if(refreshContext&&buildMessages){try{context=refreshContext();}catch{context=null;}try{messages=buildMessages(context);}catch(error){this.fail('CONTEXT_ERROR',error);return;}}
        this.diagnostics.sensors=this.describe.model(context,this.contextWindow);
        if(this.contextWindow===1024)this.diagnostics.sourceSensors=this.describe.source(context);else delete this.diagnostics.sourceSensors;
        this.diagnostics.sensorsRequest={id,kind,at:new Date().toISOString()};
        this.timer=this.setTimer(()=>this.fail('INFERENCE_TIMEOUT',new Error('Generation exceeded 45000 ms')),45000);
        try{this.memoryEvent('inference-before');pending.sent=true;pending.sentAt=Date.now();this.worker.postMessage({type:'ask',id,kind,messages});}catch(error){this.fail('WORKER_MESSAGE_ERROR',error);}
      };
      if(this.scheduler)this.scheduler.acquire(kind==='guidance'?'ai-guidance':'ai-inference',{signal:pending.queueAbort.signal,...(kind==='guidance'?{key:'automatic-explanation',ttlMs:1000}:{})}).then(send,error=>{if(this.pending!==pending)return;this.clearPending();this.pending=null;resolve(null);if(error.name==='AbortError')this.emit('ready','運算排程已取消。');else this.fail('SCHEDULER_ERROR',error);});else send();
    });
  }
}
