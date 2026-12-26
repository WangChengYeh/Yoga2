import { APP_VERSION } from '../../release.js?v=0.20.111';
import { downloadStop } from '../net/model-file.js?v=0.20.111';
export const AI_STAGE_NAMES={idle:'尚未啟動',environment:'瀏覽器環境',adapter:'取得 GPU',worker:'啟動背景執行緒',workerGpu:'背景 GPU 檢查（最多 10 秒）',sdk:'下載 AI 程式',model:'下載／載入模型',repair:'清除此模型快取並重新下載（只重試一次）',ready:'模型就緒',inference:'產生回答'};
const descriptions={
 INSECURE_CONTEXT:'頁面不是安全環境，瀏覽器可能不開放 WebGPU。請用 HTTPS 開啟正式網站。',
 WEBGPU_UNAVAILABLE:'瀏覽器沒有提供 navigator.gpu（WebGPU），無法在瀏覽器裡執行本機 AI。',
 NATIVE_LLM_PICK_CANCELLED:'沒有選模型檔。要用手機裡的模型檔，再按「從本機檔案載入模型」；也可以按「允許下載 AI 模型」。',
 NATIVE_LLM_PICK_FAILED:'選的檔案不能用（不是這個 AI 模型，或檔案不完整）。請選從本 App 說明下載的模型檔，或按「允許下載 AI 模型」。',
 MODEL_NEEDS_OK:'本機 AI 需要先下載 AI 模型（檔案很大，按鈕上有寫多大；建議用 Wi-Fi，只下載一次）。按「允許下載 AI 模型」才會開始；已經有模型檔可以按「從本機檔案載入」。基本語音指令現在就能用。',
 MODEL_LIST_UNREAD:'網路連不上，讀不到 AI 模型的清單，所以還沒開始載入；不是模型或檔案的問題。網路好了再按「重試 AI 教練」，要用檔案就再選一次；基本語音指令仍可使用。',
 MODEL_CUT:'下載 AI 模型時斷線，或伺服器太忙。不是模型壞掉，下載好的都留著；網路好了按「重試 AI 教練」，會從斷的地方接著下載。基本語音指令仍可使用。',
 MODEL_NO_ROOM:'這個瀏覽器的空間不夠，AI 模型存不下。清出一點空間再按「重試 AI 教練」，會從停的地方接著下載。基本語音指令仍可使用。',
 MODEL_FILE_WRONG:'這個檔案不是網頁版的 AI 模型檔。',
 MODEL_FILE_SAVE:'模型檔存不進這個瀏覽器（空間可能不夠）。',
 GEMMA_NO_F16:'本機 AI 需要顯示晶片支援 WebGPU 的 16 位元運算（shader-f16），這個瀏覽器或裝置沒有，所以不使用 AI；基本語音指令仍可使用。',
 GPU_NO_ROOM:'3D 畫面已經用掉大部分顯示記憶體，這台裝置放不下 AI 模型；基本語音指令仍可使用。離開目前的場地後可以再按「重試 AI 教練」。',
 IOS_USE_APP:'iPhone 的網頁版不能下載 AI：模型太大，載入後 Safari 會被系統關掉。AI 對話教練要用 iPhone App；網頁版的課程、關卡、語音帶練和基本語音指令都照常可以用。',
 WEB_PHONE_UNFIT:'這支手機的瀏覽器跑不動 AI 對話，還可能讓畫面系統重開，所以不自動開。AI 對話教練請用 Android App；網頁版的課程、關卡、語音帶練和基本語音指令都照常可以用。',
 NATIVE_LLM_FAILED_BEFORE:'本機 AI 之前載入到一半就停了，所以沒有自動再試；模型檔不用重新下載。按「重試 AI 教練」再試一次；基本語音指令仍可使用。',
 NATIVE_LLM_NO_MODEL:'這台裝置的記憶體或剩餘空間不夠放 AI 模型；基本語音指令仍可使用。',
 GEMMA_FAILED_BEFORE:'本機 AI 之前在這個瀏覽器載入失敗，不再自動重試；基本語音指令仍可使用。',
 GPU_ADAPTER_NULL:'WebGPU API 存在，但 requestAdapter() 回傳 null，瀏覽器未提供可用 GPU。瀏覽器沒有回傳更詳細原因；不能據此判定記憶體不足。',
 GPU_CHECK_TIMEOUT:'取得 GPU 超過 10 秒，瀏覽器未完成 requestAdapter()。尚未開始下載模型；這不能證明記憶體不足。已取消本次啟動，可稍後重試。',
 GPU_ADAPTER_ERROR:'瀏覽器在取得 GPU 時拋出錯誤；詳見原始錯誤。',
 WORKER_UNAVAILABLE:'瀏覽器沒有提供 Worker，無法啟動本機 AI 背景執行緒。',
 WORKER_START_ERROR:'背景執行緒建立或啟動失敗；可能涉及執行環境或載入限制，實際證據見原始錯誤。',
 WORKER_RUNTIME_ERROR:'背景執行緒發生未捕捉錯誤；詳見原始錯誤。',
 WORKER_MESSAGE_ERROR:'瀏覽器無法傳送或解碼背景執行緒訊息。',
 WORKER_GPU_UNAVAILABLE:'主頁可使用 WebGPU，但背景執行緒沒有 navigator.gpu。',
 WORKER_GPU_ADAPTER_NULL:'背景執行緒的 requestAdapter() 回傳 null；瀏覽器未提供更詳細原因。',
 SDK_LOAD_ERROR:'AI 程式下載或初始化失敗；不是模型推論失敗。',
 MODEL_SHARD_INVALID:'模型權重分片為空或長度不符，無法使用。這是權重資料讀取問題，不能據此判定 DRAM 不足。可按「重新下載模型」重試。',
 MODEL_CACHE_ERROR:'無法清除此模型快取，請查看原始儲存錯誤。',
 MODEL_LOAD_ERROR:'模型下載、編譯或 GPU 配置失敗；若無明確錯誤，不能判定是記憶體不足。',
 GPU_MEMORY_ERROR:'瀏覽器或 AI 執行器明確回報記憶體配置失敗。',
 RESOURCE_LOAD_ERROR:'程式或模型資源請求失敗；請查看失敗資源與 HTTP 狀態。',
 GPU_VALIDATION_ERROR:'瀏覽器回報 GPU 驗證失敗，請查看原始錯誤與 GPU 限制。',
 GPU_DEVICE_LOST:'瀏覽器或 AI 執行器回報 GPU 裝置已遺失。',
 GPU_PROCESS_GONE:'AI 回答時，瀏覽器把顯示卡的程序關掉了：這台裝置的這個瀏覽器跑不動 AI 對話，所以之後不自動開。課程、關卡、語音帶練和基本語音指令都照常可以用；想再試，按「重試 AI 教練」。',
 INFERENCE_ERROR:'模型已啟動，但產生回答時失敗。',
 LOAD_TIMEOUT:'載入超過 180 秒，已終止。逾時本身不能證明網路或記憶體是哪一項出問題。',
 INFERENCE_TIMEOUT:'產生回答超過 45 秒，已終止；瀏覽器未提供明確根因。',
};
export function cleanAIText(value,redactions=[]) {
 let text=String(value??'');
 for(const secret of redactions)if(secret)text=text.split(String(secret)).join('[已省略問答文字]');
 text=text.replace(/https?:\/\/[^\s<>"']+/g,url=>{try{const u=new URL(url);return u.origin+u.pathname;}catch{return '[URL]';}});
 text=text.replace(/(?:Bearer\s+)[\w.-]+/gi,'Bearer [redacted]');
 return text.length>1600?text.slice(0,1600)+' [已截短]':text;
}
export function aiErrorDetail(error,redactions=[]) {
 return {name:cleanAIText(error?.name||'Error'),message:cleanAIText(error?.message||error||'瀏覽器未提供錯誤訊息。',redactions),...(error?.stack?{stack:cleanAIText(error.stack,redactions)}:{}),...(error?.filename?{location:cleanAIText(error.filename)+':'+(error.lineno||0)+':'+(error.colno||0)}:{}),...(Array.isArray(error?.expected)?{expected:error.expected.map(e=>({file:cleanAIText(String(e.file)),bytes:Number(e.bytes)||0}))}:{}),...(error?.cause?{cause:cleanAIText(error.cause?.message||error.cause,redactions)}:{})};
}
export function aiErrorCode(error,stage,resource) {
 if(['WORKER_UNAVAILABLE','GPU_CHECK_TIMEOUT','MODEL_SHARD_INVALID','MODEL_CACHE_ERROR'].includes(error?.code))return error.code;
 const text=String(error?.message||error||'');
 const stop=stage==='model'&&downloadStop(error);if(stop)return stop;
 if(/Tensor-cache record range .*exceeds shard size|AI_SHARD_SIZE_MISMATCH/i.test(text))return 'MODEL_SHARD_INVALID';
 if(error?.name==='GPUOutOfMemoryError'||/out of memory|failed to allocate|allocation failed/i.test(text))return 'GPU_MEMORY_ERROR';
 if(error?.name==='GPUValidationError')return 'GPU_VALIDATION_ERROR';
 if(/external Instance reference no longer exists|Instance dropped/i.test(text))return 'GPU_PROCESS_GONE';
 if(error?.name==='GPUDeviceLostError'||/device.*lost|lost.*device/i.test(text))return 'GPU_DEVICE_LOST';
 if(resource&&/fetch|network|http|download/i.test(text))return 'RESOURCE_LOAD_ERROR';
 return ({adapter:'GPU_ADAPTER_ERROR',worker:'WORKER_START_ERROR',workerGpu:'GPU_ADAPTER_ERROR',sdk:'SDK_LOAD_ERROR',model:'MODEL_LOAD_ERROR',inference:'INFERENCE_ERROR'})[stage]||'WORKER_RUNTIME_ERROR';
}
export function aiEnvironment(nav=globalThis.navigator,win=globalThis.window) {
 return {version:APP_VERSION,userAgent:nav?.userAgent||'unavailable',secureContext:globalThis.isSecureContext??null,webgpu:Boolean(nav?.gpu),worker:typeof globalThis.Worker==='function',online:nav?.onLine??null,deviceMemoryGB:nav?.deviceMemory??null,screen:win?{width:win.innerWidth,height:win.innerHeight,dpr:win.devicePixelRatio}:null};
}
export function aiFailureMessage(failure) {
 // Not a failure: the page is waiting for the person to allow the model download.
 // Nor is an iPhone's web page, where the AI never runs (issue 775).
 if(['MODEL_NEEDS_OK','IOS_USE_APP','WEB_PHONE_UNFIT','NATIVE_LLM_PICK_CANCELLED'].includes(failure.code))return descriptions[failure.code];
 // Which file to pick comes from the model list (llm-models.json, its web file), never a name written here (issue 676).
 const wanted=failure.code==='MODEL_FILE_WRONG'&&failure.error?.expected?.length?`請選 ${failure.error.expected.map(e=>`${e.file}（${e.bytes.toLocaleString('en-US')} bytes）`).join(' 或 ')}。`:'';
 return `AI 啟動／執行失敗 [${failure.code}]\n失敗階段：${AI_STAGE_NAMES[failure.stage]||failure.stage}\n${descriptions[failure.code]||'未分類錯誤，請查看診斷。'}${wanted}\n原始錯誤：${failure.error?.name||'Error'}: ${failure.error?.message||'未提供'}${failure.firstFailure?`\n第一次失敗（${failure.firstFailure.version||'?'}，${failure.firstFailure.at||'?'}）：${failure.firstFailure.error?.name||'Error'}: ${failure.firstFailure.error?.message||'未提供'}`:''}${failure.resource?`\n最近失敗資源：${failure.resource.url}（HTTP ${failure.resource.status??'無回應'}）`:''}\n基本指令仍可使用。`;
}
