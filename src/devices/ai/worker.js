import { net } from '../net/index.js?v=0.20.105';
import { trackWebGPUCompletion } from '../gpu/completion.js?v=0.20.105';
import { trackWebGPU } from '../gpu/tracker.js?v=0.20.105';
import { normalizeContextWindow } from './context-settings.js?v=0.20.105';
import { aiErrorDetail, aiErrorCode, cleanAIText } from './diagnostics.js?v=0.20.105';
import { generationOptions } from './native.js?v=0.20.105';
import { webCandidates } from './choice.js?v=0.20.105';
import { loadLitert, litertGenerate, importModelFile, corruptModel, forgetModel } from './litert-web.js?v=0.20.105';
const gpuCompletion=trackWebGPUCompletion({onEvent:event=>self.postMessage({type:'gpu-completion',event})});
const gpuMemory=trackWebGPU({onEvent:event=>{sendMemory();self.postMessage({type:'gpu-event',event});}});
function sendMemory(){gpuCompletion.flush();self.postMessage({type:'gpu-memory',snapshot:{at:new Date().toISOString(),stage,completion:gpuCompletion.snapshot,buffers:gpuMemory.snapshot,workerHeap:globalThis.performance?.memory?{usedBytes:performance.memory.usedJSHeapSize,totalBytes:performance.memory.totalJSHeapSize}:null}});}
// The browser AI: the web page's model (llm-models.json, now Qwen3.5 0.8B) through LiteRT-LM.js (the apps run their AI natively, native-llm.js).
let engine,stage='worker',resource=null;
// One engine: serialize generations so an interrupted old turn cannot overlap a new one.
let inferenceQueue=Promise.resolve(),activeInference=null,activeConversation=null;
const cancelledInference=new Set();
const enter=value=>{stage=value;self.postMessage({type:'stage',stage});};
// Record only failed resource locations/status, never request bodies or URL queries.
if(globalThis.fetch){
 const nativeFetch=globalThis.fetch.bind(globalThis);
 globalThis.fetch=async(input,options)=>{
  let url;try{const u=new URL(typeof input==='string'?input:input.url||input.href);url=u.origin+u.pathname;}catch{url='unavailable';}
  try{
   const response=await nativeFetch(input,options);
   if(!response.ok){resource={url,status:response.status};self.postMessage({type:'resource-error',resource});return response;}
   return response;
  }
  catch(error){resource={url,status:null,error:aiErrorDetail(error)};self.postMessage({type:'resource-error',resource});throw error;}
 };
}
self.onmessage=async({data})=>{
 let redactions=[];
 if(data.type==='memory-snapshot'){sendMemory();return;}
 if(data.type==='cancel-guidance'||data.type==='cancel-reply'){
  if(Number.isInteger(data.id))cancelledInference.add(data.id);
  // #1590: the one running now stops at once (LiteRT cancel), not at its last word.
  if(data.id===activeInference){try{activeConversation?.cancel?.();}catch{/* already finished */}}
  return;
 }
 try{
  if(data.type==='load'){
   resource=null;enter('workerGpu');
   if(!globalThis.navigator?.gpu){self.postMessage({type:'error',stage,code:'WORKER_GPU_UNAVAILABLE',error:aiErrorDetail(new Error('Worker navigator.gpu is unavailable'))});return;}
   let timer,adapter;
   try{adapter=await Promise.race([navigator.gpu.requestAdapter(),new Promise((_,reject)=>{timer=globalThis.setTimeout(()=>reject(Object.assign(new Error('Worker requestAdapter() did not settle within 10000 ms'),{code:'GPU_CHECK_TIMEOUT'})),10000);})]);}
   finally{globalThis.clearTimeout(timer);}
   if(!adapter){self.postMessage({type:'error',stage,code:'WORKER_GPU_ADAPTER_NULL',error:aiErrorDetail(new Error('Worker requestAdapter() returned null'))});return;}
   enter('sdk');
   // Gemma 4 when the GPU has 16-bit math and it has not failed here before (llm-choice.js);
   // otherwise there is no AI in the browser.
   // With the version and no cached copy (issue 359: v0.16.39 got the old list, still Gemma 4, and never tried Qwen).
   const manifest=await net.json(new URL('./llm-models.json?v=0.20.105',self.location.href),{init:{cache:'no-cache'}}).then(m=>{if(!m)throw new Error('llm-models.json is not there');return m;}).catch(error=>({web:[],unread:error}));
   const unread=()=>self.postMessage({type:'error',stage,code:'MODEL_LIST_UNREAD',error:aiErrorDetail(manifest.unread),resource}); // no list: nothing can be said of a model or a file
   if(data.modelFile&&manifest.unread){unread();return;}
   if(data.modelFile){
    try{await importModelFile(data.modelFile,manifest,{progress:(progress,text)=>self.postMessage({type:'progress',progress,detail:cleanAIText(text||'')})});}
    catch(error){self.postMessage({type:'error',stage,code:error?.code==='MODEL_FILE_WRONG'?'MODEL_FILE_WRONG':'MODEL_FILE_SAVE',error:aiErrorDetail(error)});return;}
   }
   const first=webCandidates(manifest,{features:[...adapter.features],failed:data.webFailed||[],local:data.localModels||[]})[0];
   if(!first&&manifest.unread){unread();return;}
   if(!first){const listed=(manifest.web||[]).map(m=>m.id);self.postMessage({type:'error',stage,listed,failed:data.webFailed||[],code:adapter.features.has('shader-f16')?'GEMMA_FAILED_BEFORE':'GEMMA_NO_F16',error:aiErrorDetail(new Error(adapter.features.has('shader-f16')?'The web AI model failed in this browser before':'The web AI model needs WebGPU shader-f16'))});return;}
   const contextWindow=normalizeContextWindow(data.contextWindow);
   if(data.reset&&!first.local)try{await forgetModel(first);}catch{/* storage off */} // 「重新下載模型」: the kept file goes first, or it was read again
   self.postMessage({type:'model-info',modelId:first.id,cacheBackend:'cache-api',contextWindow,size:first.label});enter('model');
   try{
    engine=await loadLitert(first,{contextWindow,app:data.app||'',allowDownload:Boolean(data.allowDownload),note:info=>self.postMessage({type:'model-store',...info}),step:name=>self.postMessage({type:'model-step',step:name}),engineRead:read=>self.postMessage({type:'model-step',step:'engine-create',read}),progress:(progress,text)=>self.postMessage({type:'progress',progress,detail:cleanAIText(text||'')})});
    resource=null;sendMemory();self.postMessage({type:'ready'});
   }catch(error){
    try{await engine?.close?.();}catch{/* nothing loaded */}engine=null;
    if(error?.code==='MODEL_NEEDS_OK'){self.postMessage({type:'error',stage,code:'MODEL_NEEDS_OK',bytes:error.bytes,error:aiErrorDetail(error)});return;}
    // Remembered by the page (localStorage), so the 2 GB model is not tried again on every visit.
    const corrupt=!first.local&&corruptModel(error);
    if(corrupt){let removed=0;try{removed=await forgetModel(first);}catch{/* storage off */}self.postMessage({type:'model-store',cache:'corrupt-removed',removed,error:aiErrorDetail(error).message});}
    self.postMessage({type:'engine-failed',id:first.id,corrupt,error:aiErrorDetail(error)});
    self.postMessage({type:'error',stage,code:aiErrorCode(error,stage,resource),error:aiErrorDetail(error),resource});
   }
  }else if(data.type==='ask'&&engine){
   resource=null;redactions=(data.messages||[]).flatMap(m=>[m.content,/他現在說：「([\s\S]*)」\n/.exec(String(m.content||''))?.[1] /* what the person said, by itself (coach/talk/local-ai.js theirWords): kept out of an error's words */]).filter(Boolean);enter('inference');
   const run=async()=>{
    if(cancelledInference.delete(data.id)){self.postMessage({type:'inference-done',id:data.id});return;}
    activeInference=data.id;let finished=false;sendMemory();
    try{
     let text;try{text=await litertGenerate(engine,data.messages,generationOptions(data.kind),{started:c=>{activeConversation=c;}});}finally{activeConversation=null;}
     sendMemory();self.postMessage({type:'inference-done',id:data.id});finished=true;if(!cancelledInference.has(data.id))self.postMessage({type:'reply',id:data.id,text,usage:null});
    }catch(error){
     if(!cancelledInference.has(data.id))throw error;
    }finally{if(!finished)self.postMessage({type:'inference-done',id:data.id});activeInference=null;cancelledInference.delete(data.id);}
   };
   const next=inferenceQueue.then(run);
   inferenceQueue=next.catch(()=>{});
   await next;
  }
 }catch(error){self.postMessage({type:'error',...(data.type==='ask'?{id:data.id}:{}),stage,code:aiErrorCode(error,stage,resource),error:aiErrorDetail(error,redactions),resource});}
 finally{redactions=[];}
};
