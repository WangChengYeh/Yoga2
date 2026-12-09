// The apps run the AI in native code (LiteRT-LM) and give the page `window.__yoga2NativeLLM`.
// This module makes that bridge look like the WebLLM worker, so LocalCoachAI drives both the same way.
//
// Bridge contract (each app's page script implements it on top of its own native messaging):
//   load({contextWindow}, onProgress(fraction 0..1, text))
//     -> Promise<{modelId, size, backend, contextWindow}>  // size is the label shown to people, e.g. "0.6B"
//   generate({id, kind, messages, maxTokens, temperature})
//     -> Promise<{text, usage?: {promptTokens, completionTokens, totalTokens}}>
//     The app turns any "thinking" off (Qwen3) and returns only the answer.
//   cancel(id)  // stop generation `id` if it is running; the generate promise still settles
// A rejected promise carries {code, message}; codes without the NATIVE_LLM_ prefix get it added.

// The same limits the WebLLM worker uses, so answers have the same length on every engine.
export function generationOptions(kind){
  return {maxTokens:kind==='command'?12:kind==='guidance'?64:160,temperature:kind==='command'?0:.3};
}

export function nativeLLM(win=globalThis){
  const bridge=win?.__yoga2NativeLLM;
  return bridge&&typeof bridge.load==='function'&&typeof bridge.generate==='function'?bridge:null;
}

const nativeCode=(error,fallback)=>{
  const code=String(error?.code||'');
  return code?(code.startsWith('NATIVE_LLM_')?code:`NATIVE_LLM_${code}`):fallback;
};
const nativeDetail=error=>({name:error?.name||'NativeLLMError',message:String(error?.message||error||'The app did not give a reason.').slice(0,400)});

// A Worker-shaped object: postMessage in, onmessage out, with the worker's message types.
export function createNativeWorker(bridge){
  let stopped=false;
  const worker={onmessage:null,onerror:null,onmessageerror:null,
    terminate(){stopped=true;},
    postMessage(data){Promise.resolve().then(()=>handle(data));}};
  const send=data=>{if(!stopped)worker.onmessage?.({data});};
  async function handle(data){
    if(stopped)return;
    if(data.type==='memory-snapshot')return;
    if(data.type==='cancel-reply'||data.type==='cancel-guidance'){try{bridge.cancel?.(data.id);}catch{/* already finished */}return;}
    if(data.type==='load'){
      send({type:'stage',stage:'model'});
      try{
        const info=await bridge.load({contextWindow:data.contextWindow},(progress,text='')=>send({type:'progress',progress,detail:String(text).slice(0,200)}));
        send({type:'model-info',modelId:info?.modelId||'native',cacheBackend:`native:${info?.backend||'unknown'}`,contextWindow:info?.contextWindow||data.contextWindow,size:info?.size||null});
        send({type:'ready'});
      }catch(error){send({type:'error',stage:'model',code:nativeCode(error,'NATIVE_LLM_LOAD_FAILED'),error:nativeDetail(error)});}
      return;
    }
    if(data.type==='ask'){
      send({type:'stage',stage:'inference'});
      try{
        const result=await bridge.generate({id:data.id,kind:data.kind,messages:data.messages,...generationOptions(data.kind)});
        send({type:'inference-done',id:data.id});
        send({type:'reply',id:data.id,text:String(result?.text??result??''),usage:result?.usage||null});
      }catch(error){
        send({type:'inference-done',id:data.id});
        send({type:'error',id:data.id,stage:'inference',code:nativeCode(error,'NATIVE_LLM_GENERATE_FAILED'),error:nativeDetail(error)});
      }
    }
  }
  return worker;
}
