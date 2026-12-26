// The apps run the AI in native code (LiteRT-LM) and give the page `window.__yoga2NativeLLM`.
// This module makes that bridge look like the browser AI worker (local-ai-worker.js), so LocalCoachAI drives both the same way.
//
// Bridge contract (each app's page script implements it on top of its own native messaging):
//   probe() -> Promise<{soc, ramMB, freeBytes, present, failed, remembered}>  (see llm-choice.js)
//   load({contextWindow, candidates}, onProgress(fraction 0..1, text))
//     The app tries the candidates in order (downloading a file only with the person's OK)
//     and keeps the first that loads.
//     -> Promise<{file, backend, contextWindow}>   // which candidate it is running
//   generate({id, kind, messages, prefix, prompt, maxTokens, temperature})
//     prefix/prompt: the messages in the model's own chat format (null for a file with its own template).
//     -> Promise<{text, usage?: {promptTokens, completionTokens, totalTokens}}>
//   cancel(id)  // stop generation `id` if it is running; the generate promise still settles
// A rejected promise carries {code, message}; codes without the NATIVE_LLM_ prefix get it added.

// The same limits the browser worker uses, so answers have the same length on every engine.
import { net } from '../net/index.js?v=0.20.114';
import { nativeCandidates, renderMessages } from './choice.js?v=0.20.114';

export function generationOptions(kind){
  // tools (娛樂模式): up to three short lines such as "walk forward 120; turn left 90".
  return {maxTokens:kind==='command'?12:kind==='tools'?32:kind==='guidance'?64:160,temperature:['command','tools'].includes(kind)?0:.3};
}

export function nativeLLM(win=globalThis){
  const bridge=win?.__yoga2NativeLLM;
  return bridge&&typeof bridge.load==='function'&&typeof bridge.generate==='function'?bridge:null;
}

const nativeCode=(error,fallback)=>{
  const code=String(error?.code||'');
  if(code==='MODEL_NEEDS_OK')return code; // the page's own question (voice-panel.js 「允許下載 AI 模型」), the same code as on the web
  return code?(code.startsWith('NATIVE_LLM_')?code:`NATIVE_LLM_${code}`):fallback;
};
const nativeDetail=error=>({name:error?.name||'NativeLLMError',message:String(error?.message||error||'The app did not give a reason.').slice(0,400)});

// A Worker-shaped object: postMessage in, onmessage out, with the worker's message types.
const loadManifest=()=>net.small(new URL('./llm-models.json?v=0.20.114',import.meta.url),{init:{cache:'no-cache'}}).then(r=>{if(!r.ok)throw Object.assign(new Error(`llm-models.json: HTTP ${r.status}`),{code:'MANIFEST'});return r.json();});
export function createNativeWorker(bridge,{manifest=loadManifest}={}){
  let stopped=false,running=null;
  const worker={onmessage:null,onerror:null,onmessageerror:null,
    terminate(){stopped=true;try{bridge.unload?.();}catch{/* an older app keeps it until the next load */}}, // issue 1189: the app lets go of the model
    postMessage(data){Promise.resolve().then(()=>handle(data));}};
  const send=data=>{if(!stopped)worker.onmessage?.({data});};
  async function handle(data){
    if(stopped)return;
    if(data.type==='memory-snapshot')return;
    if(data.type==='cancel-reply'||data.type==='cancel-guidance'){try{bridge.cancel?.(data.id);}catch{/* already finished */}return;}
    if(data.type==='load'){
      send({type:'stage',stage:'model'});
      try{
        const facts=await bridge.probe?.()||{};
        if(stopped)return; // shut off meanwhile (she left the hall): `unload` went out already, a `load` after it would keep the model in the town (issue 1189)
        const list=await manifest(),candidates=nativeCandidates(list,facts);
        if(stopped)return;
        // One would fit, but every way to run it is marked as failed (a load that did not end: a crash, or the app stopped in the middle): the file
        // may well be here. 「重試 AI 教練」 clears the marks (issue 1986: it said that no model fits).
        if(!candidates.length&&facts.failed?.length&&nativeCandidates(list,{...facts,failed:[]}).length)throw Object.assign(new Error(`did not finish loading before: ${facts.failed.join(', ')}`),{code:'FAILED_BEFORE'});
        if(!candidates.length)throw Object.assign(new Error('No model fits this device (memory or free space).'),{code:'NO_MODEL'});
        // iPhone and Mac (the quality check, 2026-12-21: 「第一次打開連跳權限…按「先不要」也不會被記住」): a model that has to be
        // downloaded is asked for in the page, with the 「允許下載 AI 模型」 button, and not by a question of the system's at
        // every start. Until that button is pressed only what is on the device is tried (a model already here, the
        // system's own AI); with nothing here the load stops with MODEL_NEEDS_OK, the button's code. Pressed once it is
        // remembered (runner.js yoga2.llm.allowDownload) and the app downloads without asking again.
        // #1661: the same on all four apps (Android and Windows had a dialog of their own, and 「先不要」 was asked again at every start).
        // 「從本機檔案載入模型」 in an app (pickFile): the app's own picker copies a model file the person has into the app's folder
        // (the page never holds the 2.6 GB file), then the load goes on with it present.
        if(data.pickFile){
          if(typeof bridge.pickFile!=='function')throw Object.assign(new Error('this app cannot pick a model file'),{code:'PICK_FAILED'});
          const want=candidates.find(c=>c.backend!=='system'&&c.file)||null;if(!want)throw Object.assign(new Error('no model file fits this device'),{code:'NO_MODEL'});
          send({type:'stage',stage:'pick'});
          const got=await bridge.pickFile({file:want.file,bytes:want.bytes,sha256:want.sha256,label:want.label},(progress,text='')=>send({type:'progress',progress,detail:String(text).slice(0,200)}));
          if(stopped)return;
          for(const c of candidates)if(c.file===(got?.file||want.file))c.present=true;
        }
        const ask=!data.allowDownload,here=ask?candidates.filter(c=>c.present||c.backend==='system'):candidates;
        const needsOK=()=>Object.assign(new Error('the model download needs the person\'s OK'),{code:'MODEL_NEEDS_OK',bytes:candidates.find(c=>!c.present&&c.bytes)?.bytes||0});
        if(ask&&!here.length)throw needsOK();
        let info;
        try{info=await bridge.load({contextWindow:data.contextWindow,candidates:here,allowDownload:Boolean(data.allowDownload)},(progress,text='')=>send({type:'progress',progress,detail:String(text).slice(0,200)}));}
        catch(error){if(ask&&here.length<candidates.length&&!here.some(c=>c.present))throw needsOK();throw error;} // only the system's AI was tried and it is not there
        running=candidates.find(c=>c.file===info?.file&&c.backend===info?.backend)||candidates.find(c=>c.file===info?.file)||null;
        // The system's own AI shows only its name (「Apple 內建 AI」); Gemma shows where it runs (· GPU).
        const label=running?(running.backend==='system'?running.label:`${running.label} · ${String(info?.backend||running.backend).toUpperCase()}`):(info?.size||null);
        send({type:'model-info',modelId:running?.model||info?.modelId||'native',cacheBackend:`native:${info?.backend||'unknown'}`,contextWindow:info?.contextWindow||data.contextWindow,size:label,bytes:running&&running.backend!=='system'?Number(info?.bytes)||Number(running.bytes)||0:0}); // what the app measured, else the list's size (issue 1189)
        send({type:'ready'});
      }catch(error){send({type:'error',stage:'model',code:nativeCode(error,'NATIVE_LLM_LOAD_FAILED'),error:nativeDetail(error),...(error?.bytes?{bytes:Number(error.bytes)}:{})});} // bytes: the download the button asks for (#1571)
      return;
    }
    if(data.type==='ask'){
      send({type:'stage',stage:'inference'});
      try{
        const rendered=running?.template?renderMessages(running.template,data.messages):{prefix:null,prompt:null};
        const result=await bridge.generate({id:data.id,kind:data.kind,messages:data.messages,...rendered,...generationOptions(data.kind)});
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
