import { sourceText } from '../devices/language/index.js?v=0.20.125';
import { APP_VERSION } from '../release.js?v=0.20.125';
import { pairedFrame, viewportDiagnostics, reportFiles, reportIsLocal } from './report-core.js?v=0.20.125';
import { nativeSaver, saveFile, savedMessage } from '../devices/platform/save-file.js?v=0.20.125';
import { staleFiles } from '../versioned.js?v=0.20.125';
import { el } from '../devices/display/dom.js?v=0.20.125';
import { hostHeaders, createHost, HOST_FILE, saidBy, untilAnswer } from '../devices/net/host.js?v=0.20.125';

/** The window the screenshot's copy is laid out in: the stage's own size on screen, never the keyboard-shortened window. */
export const stageWindow=rect=>({windowWidth:Math.round(rect.width),windowHeight:Math.round(rect.height)});
const toBlob=canvas=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('截圖編碼失敗')),'image/png'));
// The buttons' pictures are a colour seen through a mask; the screenshot library knows no masks and drew the whole square
// (issue 833). In its copy of the page each becomes a picture in that colour.
/** #1659: what 回報這句 says before it sends: the answer becomes a public GitHub issue; the person's question is not sent. */
export const ANSWER_CONFIRM='只送出教練這句回答，會公開成 GitHub issue；你說的話不會送出。再按一次送出';
export const ANSWER_CONFIRM_MS=8000;
export function drawMasks(clone) {
  for(const el of clone.querySelectorAll?.('html2canvaspseudoelement')||[]){
    const mask=el.style.maskImage||el.style.webkitMaskImage||'',color=el.style.backgroundColor;
    if(!/^url\(.*svg/.test(mask)||!color)continue;
    const fill=color.replace(/[(), ]/g,c=>({'(':'%28',')':'%29',',':'%2C',' ':'%20'})[c]);
    el.style.backgroundImage=mask.replace(/svg(?= |%20)/,`svg width='96' height='96' fill='${fill}'`);
    el.style.backgroundColor='transparent';el.style.backgroundSize='contain';el.style.backgroundPosition='center';el.style.backgroundRepeat='no-repeat';
  }
}
/** The picture is public: a binding code (建築公司, six digits; shown, typed or said) is dots in its copy of the page. */
const CODE=/(?<![0-9０-９])[0-9０-９](?:[ ，、]?[0-9０-９]){5}(?![0-9０-９])|[〇零一二三四五六七八九](?:[ ，、]?[〇零一二三四五六七八九]){5}/g;
export function hideCodes(node) {
  if(node.nodeType===3){const text=node.nodeValue||'',hidden=text.replace(CODE,'●●●●●●');if(hidden!==text)node.nodeValue=hidden;return;}
  if(typeof node.value==='string'&&/^(?:INPUT|TEXTAREA)$/.test(node.tagName||''))node.value=node.value.replace(CODE,'●●●●●●');
  for(const child of node.childNodes||[])hideCodes(child);
}
export async function captureReport({stage, human, render, diagnostics, screenshot, win=window, doc=document, id=crypto.randomUUID(),images=true,camera=false,fallbackReason=null,memory=()=>null}) {
  // No camera picture unless the caller says camera:true (issue 2087): one that forgets it must not send the room. 回報問題 goes to a public issue.
  if(!images){
    const data={schema:1,id,version:APP_VERSION,createdAt:new Date().toISOString(),captureMode:'diagnostics-only',staleFiles:staleFiles(),page:{origin:win.location.origin,path:win.location.pathname},localServer:win.__yoga2LocalServer||null,userAgent:win.navigator.userAgent,viewport:viewportDiagnostics(win,doc,stage,null),...diagnostics(),missingCamera:true,missingScene:true,captureErrors:[fallbackReason==='image-capture-failed'?'Full image capture failed; diagnostic-only fallback without renderer or screenshot.':'Images omitted by user; no renderer or screenshot invoked.']};
    return {id,diagnostics:data,files:await reportFiles(data,null,null,memory())};
  }
  const errors=[], stamp=performance.now(), snapshot=camera?human?.snapshot:null, frame=pairedFrame(snapshot,stamp);
  // Everything up to screenshot()'s synchronous DOM clone uses one accepted
  // inference frame. Never draw a newer live video frame for the input image.
  let input, frozen;
  if(frame) {input=doc.createElement('canvas');input.width=frame.width;input.height=frame.height;const ctx=input.getContext('2d');const pixels=ctx.createImageData(frame.width,frame.height);pixels.data.set(snapshot.frame.rgba);ctx.putImageData(pixels,0,0);}
  let canvas;
  try{canvas=render();if(canvas){frozen=doc.createElement('canvas');frozen.width=canvas.width;frozen.height=canvas.height;frozen.getContext('2d').drawImage(canvas,0,0);}}catch(e){errors.push(`3D: ${e.message}`);}
  if(!input&&camera){const video=el(doc, 'camera-video');if(video?.srcObject&&video.readyState>=2&&video.videoWidth){input=doc.createElement('canvas');const ratio=Math.min(1,512/Math.max(video.videoWidth,video.videoHeight));input.width=Math.round(video.videoWidth*ratio);input.height=Math.round(video.videoHeight*ratio);input.getContext('2d').drawImage(video,0,0,input.width,input.height);}}
  const data={schema:1,id,version:APP_VERSION,createdAt:new Date().toISOString(),captureMode:'full',staleFiles:staleFiles(),captureTime:stamp,page:{origin:win.location.origin,path:win.location.pathname},localServer:win.__yoga2LocalServer||null,userAgent:win.navigator.userAgent,viewport:viewportDiagnostics(win,doc,stage,canvas),frame,cameraSource:!camera?'omitted':frame?'inference-frame':input?'live-fallback-unpaired':'missing',missingCamera:!input,...diagnostics(),captureErrors:errors};
  let scene;
  try {
    const rect=stage.getBoundingClientRect(),view=el(doc,'viewport')?.getBoundingClientRect?.();
    const scale=Math.min(1.5,2048/Math.max(rect.width,rect.height));
    // html2canvas clones DOM synchronously; onclone replaces WebGL with the
    // synchronous frozen raster instead of relying on preserveDrawingBuffer.
    // camera:false: the whole camera preview is left out before anything is drawn. Hiding #camera-video in the clone was
    // not enough: the screenshot library swaps a <video> for a drawn canvas without its id, so it was never found and the
    // camera picture went into a public report (issue 607).
    // The copy is laid out in a window as large as the stage is on screen. With the keyboard up (typing the report) the
    // page's window is half as high (464 of 879): the copy's stage, 100dvh, came out that short and the 3D picture was
    // squeezed into it, so a report showed her 1.9 times too wide (#1544 「手臂粗細怪怪的」: the arms in the picture were not
    // what the screen showed).
    scene=await screenshot(stage,{scale,...stageWindow(rect),backgroundColor:'#e6eee5',logging:false,allowTaint:false,useCORS:true,ignoreElements:node=>!camera&&(node.id==='camera-preview'||node.id==='camera-debug-frame'||node.tagName==='VIDEO'),onclone:clone=>{
      for(const selector of ['#report-local-controls','#practice-settings']){const menu=clone.querySelector(selector);if(menu)menu.open=false;}
      if(!camera)for(const selector of ['#camera-preview','#camera-debug-frame','#camera-video','#camera-overlay','video']){for(const el of clone.querySelectorAll(selector))el.remove();}
      drawMasks(clone);hideCodes(clone.body||clone);
      const notice=clone.querySelector('.report-notice');if(notice){notice.hidden=true;notice.style.setProperty('display','none','important');}
      // The 3D stays where it is on the screen: without the camera picture in the copy, the rule that keeps it above that
      // (style.css :has(.camera-debug-visible)) let go, and she came out 1.8 times too tall.
      const place=clone.querySelector('#viewport');if(place&&view)for(const [k,v] of [['inset','auto'],['left',`${view.left-rect.left}px`],['top',`${view.top-rect.top}px`],['width',`${view.width}px`],['height',`${view.height}px`]])place.style?.setProperty(k,v,'important');
      const target=clone.querySelector('#viewport canvas');if(target&&frozen){const replacement=clone.createElement('canvas');replacement.width=frozen.width;replacement.height=frozen.height;replacement.style.cssText=target.style.cssText;replacement.getContext('2d').drawImage(frozen,0,0);target.replaceWith(replacement);}}});
    data.screenshot={width:scene.width,height:scene.height,scope:'practice-stage-with-controls',omittedTransientUi:['download-menu','settings-menu','report-notice']};
  } catch(e){errors.push(`場景截圖: ${e.message}`);}
  const encoded=await Promise.allSettled([input?toBlob(input):null,scene?toBlob(scene):null]);
  const [cameraBlob,sceneBlob]=encoded.map((r,i)=>{if(r.status==='fulfilled')return r.value;errors.push(`${i===0?'相機':'場景'}編碼失敗: ${r.reason?.message}`);return null;});
  data.missingCamera=!cameraBlob;data.missingScene=!sceneBlob;
  return {id,diagnostics:data,files:await reportFiles(data,cameraBlob,sceneBlob,memory())};
}
// The report server's address changes each time its Quick Tunnel starts (issue 251, the person chose
// it): report-server/tunnel.py writes the new one to report-url.json (on the branch report-url), and
// 回報問題 reads it there when no address is set. A new address needs no new version.
export const REPORT_URL_FILE=HOST_FILE; // the one place the address is published for the app (devices/net/host.js)
export async function publishedEndpoint(win,file=REPORT_URL_FILE){ // the one reading of the published addresses is host.js's (「2 tunnels」)
  return createHost({file,fetch:(...a)=>win.fetch(...a),atob:s=>win.atob(s),player:()=>''}).live();
}
export function setupReportPanel({capture,endpoint,addressFile=REPORT_URL_FILE,win=window,doc=document,onEvent=()=>{},now=()=>Date.now() /* the clock for a server's wait (#1606: tests move it instead of sleeping) */}) {
  const download=el(doc, 'report-download'),link=el(doc, 'report-local-link');
  let localFile=null,localURL=null,capturing=null,capturingId=null,localBusy=false,disposed=false;
  // The answer button's timers end with the panel (#1735: after dispose() one still changed the button 8 s later).
  const timers=new Set(),later=(f,ms)=>{const id=setTimeout(()=>{timers.delete(id);if(!disposed)f();},ms);timers.add(id);};
  const button=el(doc, 'report-problem'),noteBox=el(doc, 'report-note'),status=el(doc, 'report-status'),notice=status.closest('.report-notice'),dismiss=el(doc, 'report-dismiss');
  dismiss?.addEventListener('click',()=>{if(notice)notice.dataset.active='false';dismiss.hidden=true;});
  // No window to close (issue 250, the person: 「畫面要乾淨，不要隨時跑出一個視窗要人點，盡可能使用原有的介面，
  // 要給link 就在原位置給」): the message and its link go right under the button that was pressed,
  // inside its own menu, which stays open.
  let at=null;
  const showNotice=()=>{if(!notice)return;if(at&&notice.previousElementSibling!==at)at.after?.(notice);notice.classList?.add('in-place');notice.dataset.active='true';if(dismiss)dismiss.hidden=true;};
  let report,reportNote='',busy=false,retryAt=0; // report: what was packed and not sent yet, with the line it was written for
  const message=(text,from)=>{if(from)at=from;status.textContent=text;showNotice();};
  const finish=()=>{busy=false;button.disabled=false;if(localURL)download.textContent='重新擷取除錯包';button.textContent=report?'重試回報':'回報問題';};
  const closeMenus=()=>{for(const id of ['report-local-controls','practice-settings']){const menu=el(doc, id);if(menu)menu.open=false;}};
  const getCapture=(id,options)=>{
    if(capturing)return capturing;
    capturingId=id;capturing=Promise.resolve().then(()=>capture(id,options)).finally(()=>{capturing=null;capturingId=null;});return capturing;
  };
  // One bundle, the same for 回報問題 and 下載除錯包 (issue 297, the person: 「回報問題要包含螢幕照，只有當下的
  // 螢幕照，而且螢幕照是關閉相機下獲得的」「下載除錯包也是一樣的，改成一個選項」): the diagnostics and one
  // picture of the screen at the press, drawn without the camera image. If the picture fails, the
  // diagnostics still go, with the reason in captureErrors.
  async function reportPack(){
    try{return await capture(crypto.randomUUID(),{images:true,camera:false});}
    catch{onEvent('report-capture-error',{code:'screen-capture-failed'});return capture(crypto.randomUUID(),{images:false,fallbackReason:'image-capture-failed'});}
  }
  async function saveLocal(){
    if(localBusy||disposed)return;
    localBusy=true;download.disabled=true;at=download;
    try{
      message('正在打包除錯包（日誌和這一刻的螢幕照，不含相機畫面）；只存在本機。');
      onEvent('report-capture',{phase:'bundle'});
      const pack=await reportPack();
      if(disposed)return;
      const zip=pack.files.find(file=>file.name==='report.zip')?.blob;
      if(!zip)throw new Error('除錯包缺少 ZIP');
      localFile=zip;const next=win.URL.createObjectURL(zip);if(localURL)win.URL.revokeObjectURL(localURL);localURL=next;
      const version=/^\d+\.\d+\.\d+$/.test(pack.diagnostics.version)?pack.diagnostics.version:APP_VERSION;
      const safeId=String(pack.id).replace(/[^a-zA-Z0-9-]/g,'').slice(0,64)||'local';
      link.href=localURL;link.download=`yoga2-v${version}-${safeId}.zip`;link.hidden=false;link.textContent=`儲存 ZIP（${(zip.size/1024/1024).toFixed(2)} MB）`;
      message(`除錯包已備妥${pack.diagnostics.captureMode==='diagnostics-only'?'（螢幕照沒拍成，只有日誌）':''}；若未自動下載，請點「儲存 ZIP」。檔案只在本機。`);
      try{link.click();}catch{/* The persistent link permits a fresh trusted click on mobile. */}
      download.textContent='重新擷取除錯包';onEvent('report-download-ready',{phase:pack.diagnostics.captureMode==='diagnostics-only'?'logs':'bundle'});
    }catch(error){onEvent('report-capture-error',{code:'capture-failed'});message(`無法建立除錯包：${error.message}。請再試一次。`);}
    finally{localBusy=false;download.disabled=false;}
  }
  // In the iPhone and Android apps a link cannot download: the app saves the ZIP (save-file.js).
  link.addEventListener('click',async event=>{if(!localFile||!nativeSaver(win))return;event.preventDefault();const name=link.download;try{message(savedMessage(await saveFile(localFile,name,{win,doc}),name));}catch{message(savedMessage('',name));}});
  // 螢幕照: only the picture of the screen, as its own PNG (the person, 2026-12-12: 「可以語音擷取一張
  // 螢幕照，這張照也可以獨立下載」). Voice: 「截圖」「拍一張螢幕照」 press this button (voice-controls.js).
  const shot=el(doc, 'screen-shot');
  async function saveShot(){
    if(localBusy||disposed)return;
    localBusy=true;download.disabled=true;if(shot)shot.disabled=true;at=shot||at;
    try{
      message('正在擷取螢幕照；只存在本機，不會上傳。');onEvent('report-capture',{phase:'screenshot'});
      // The display picture is its own capture (issue 297: 展示用的螢幕截圖要分開設計), never the report's.
      const pack=await getCapture(crypto.randomUUID(),{images:true,camera:true}); // the screen as the person sees it, themselves too: kept on this device
      if(disposed)return;
      const png=pack.files.find(file=>file.name==='scene.png')?.blob;
      if(!png)throw new Error('畫面擷取失敗');
      const now=new Date(),pad=n=>String(n).padStart(2,'0');
      const name=`yoga2-螢幕照-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;
      localFile=png;const next=win.URL.createObjectURL(png);if(localURL)win.URL.revokeObjectURL(localURL);localURL=next;
      link.href=localURL;link.download=name;link.hidden=false;link.textContent=`儲存螢幕照（${Math.max(1,Math.round(png.size/1024))} KB）`;
      message('螢幕照已備妥；若未自動下載，請點「儲存螢幕照」。');
      try{link.click();}catch{/* The link stays for a fresh tap. */}
      onEvent('report-download-ready',{phase:'screenshot'});
    }catch(error){onEvent('report-capture-error',{code:'screenshot-failed'});message(`無法擷取螢幕照：${error.message}。請再試一次。`);}
    finally{localBusy=false;download.disabled=false;if(shot)shot.disabled=false;}
  }
  shot?.addEventListener('click',saveShot);
  noteBox?.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault?.();button.click();}});
  download.addEventListener('click',()=>saveLocal());
  // 回報問題 (issues 250, 251, 297): the bundle (diagnostics + one camera-off screen picture) goes
  // straight to the report server (report-server/server.py), which files the GitHub issue.
  button.addEventListener('click',async()=>{
    if(busy||disposed)return;
    at=button;
    if(now()<retryAt){message(`回報服務要求稍候，請在 ${Math.ceil((retryAt-now())/1000)} 秒後重試。`);return;}
    // One line from the person first (issue 297, 「只有打包沒有主題」): it becomes the issue's title.
    const note=String(noteBox?.value||'').replace(/\s+/g,' ').trim().slice(0,80);
    // Required (issue 348, the person: 「回報整個會消失，所以要確認是一定要說明，如果沒有說明會怎樣那要提醒」): without a
    // line nothing is sent and nothing closes; the box is marked and the reminder says why, right under it.
    if(noteBox&&!note){noteBox.setAttribute?.('aria-invalid','true');noteBox.classList?.add('needs-note');message('還沒送出：回報一定要有一行說明。請在上面的框寫發生什麼事，再按回報問題。');onEvent('report-needs-note',{});return;}
    noteBox?.removeAttribute?.('aria-invalid');noteBox?.classList?.remove('needs-note');
    busy=true;button.disabled=true;button.textContent='回報處理中';
    try{
      // The picture is of the moment of the press: taken first, before finding the server. A retry (the same line)
      // sends the same bundle; another line is another problem: a report of its own, with the picture of now.
      if(report&&reportNote!==note)report=null;
      message(report?'重試同一份回報…':'正在拍這一刻的螢幕照（不含相機畫面）並打包…');
      report ||= await reportPack();reportNote=note;if(disposed){finish();return;}
      let target=endpoint;
      if(!target&&addressFile){message('正在找回報服務…');target=await publishedEndpoint(win,addressFile);}
      if(!target){message('回報服務現在沒有開。請按「下載除錯包」，再自己附到 GitHub issue。');finish();return;}
      const zip=report.files.find(file=>file.name==='report.zip')?.blob;if(!zip)throw new Error('回報缺少 ZIP');
      message(reportIsLocal(target)?`正在傳送回報（測試：送到這台電腦的 ${new URL(target).host}）…`:'正在傳送回報…');onEvent('report-send',{phase:'start'});
      const response=await untilAnswer((...a)=>win.fetch(...a),`${target.replace(/\/$/,'')}/api/report`,{method:'POST',headers:{...hostHeaders(target),'Content-Type':'application/zip','X-Report-Id':report.id,...(note?{'X-Report-Note':encodeURIComponent(note)}:{})},body:zip});
      const result=await saidBy(response);
      if(response.status===429)retryAt=now()+Math.max(1,Number(result.wait)||30)*1000; // as long as the server says (issue 1322: ten minutes each time)
      if(!response.ok)throw new Error(result.error||`HTTP ${response.status}`);
      if(!/^https:\/\/github\.com\/WangChengYeh\/Yoga2\/issues\/\d+$/.test(result.url||''))throw new Error('回報服務沒有回傳 issue 連結');
      showNotice();status.textContent='回報成功 ';const a=doc.createElement('a');a.href=result.url;a.textContent='開啟 GitHub Issue';a.target='_blank';a.rel='noopener';status.append(a);
      onEvent('report-send',{phase:'done'});report=null;if(noteBox)noteBox.value='';finish();
    }catch(error){onEvent('report-send-error',{code:'send-failed'});message(`回報尚未完成：${String(error?.message||error).slice(0,200)}。可按重試回報，或按「下載除錯包」自己附到 issue。`);finish();}
  });
  // 回報這句 (#1576, Google Play: content made by an AI needs an in-app report): one answer of the AI coach,
  // nothing else (not the person's question, #1659; no logs, no picture, no camera, no voice), to the same host as 回報問題.
  async function reportAnswer({answer=''}={}){
    const id=crypto.randomUUID(),text=String(answer||'').trim().slice(0,400);if(!text)return {ok:false,why:'還沒有教練的回答可以回報。'};
    // #1659: only the AI's answer; the person's question may say something about their health and is never sent.
    const data={schema:1,id,version:APP_VERSION,createdAt:new Date().toISOString(),captureMode:'ai-answer',aiAnswer:{answer:text}};
    try{
      const zip=(await reportFiles(data,null,null,null)).find(f=>f.name==='report.zip')?.blob;
      let target=endpoint;if(!target&&addressFile)target=await publishedEndpoint(win,addressFile);
      if(!target)return {ok:false,why:'回報服務現在沒有開，晚一點再試。'};
      const note=`AI 回答回報：${text}`.replace(/\s+/g,' ').slice(0,80);
      const response=await untilAnswer((...a)=>win.fetch(...a),`${target.replace(/\/$/,'')}/api/report`,{method:'POST',headers:{...hostHeaders(target),'Content-Type':'application/zip','X-Report-Id':id,'X-Report-Note':encodeURIComponent(note)},body:zip});
      if(!response.ok)return {ok:false,why:response.status===429?'回報太頻繁，請稍後再試。':'回報沒有送出，晚一點再試。'};
      onEvent('report-answer',{phase:'done'});return {ok:true};
    }catch{onEvent('report-answer',{phase:'failed'});return {ok:false,why:'回報沒有送出，晚一點再試。'};}
  }
  const answerButton=el(doc,'voice-reply-report');
  // #1659: like 回報問題, it says first that the report is public; only a second tap within ANSWER_CONFIRM_MS sends it.
  let confirmUntil=0,confirmed=''; // the answer that was there at the first tap: she may have said something else since (issue 2394)
  const onAnswer=async()=>{
    if(now()>confirmUntil){confirmUntil=now()+ANSWER_CONFIRM_MS;answerButton.textContent=ANSWER_CONFIRM;confirmed=el(doc,'voice-reply')?.textContent;later(()=>{if(now()>=confirmUntil&&sourceText(answerButton)===ANSWER_CONFIRM)answerButton.textContent='回報這句';},ANSWER_CONFIRM_MS);return;}
    confirmUntil=0;answerButton.disabled=true;const got=await reportAnswer({answer:confirmed});if(disposed)return;answerButton.textContent=got.ok?'已回報，謝謝':got.why;later(()=>{answerButton.disabled=false;answerButton.textContent='回報這句';},4000);};
  answerButton?.addEventListener('click',onAnswer); // #1753: taken off in dispose(), and nothing changed once disposed
  /** The line filled in by an AI the person let in (ChengYeh, 2026-12-26: 「公开回报应该是都帮我填好，然后我最后确认」), shown where it stands: nothing is
   *  packed or sent. The press on 回報問題, which makes it public, is the person's alone. → { ok, why } */
  function fill(note){
    const line=String(note||'').replace(/\s+/g,' ').trim();if(!noteBox||disposed)return {ok:false,why:'這裡沒有回報的欄位。'};if(!line)return {ok:false,why:'要寫一行發生什麼事。'};if(line.length>80)return {ok:false,why:'說明最多 80 個字。'};
    if(busy)return {ok:false,why:'上一份回報正在傳送，等一下再填。'};
    noteBox.value=line;noteBox.removeAttribute?.('aria-invalid');noteBox.classList?.remove('needs-note');
    for(let d=noteBox.closest?.('details');d&&'open' in d;d=d.parentElement?.closest('details'))d.open=true;
    message('AI 幫你填好了，還沒送出。看過、改過都可以；按「回報問題」才會連同日誌和螢幕照公開上傳到 GitHub。',button);noteBox.scrollIntoView?.({block:'center'});onEvent('report-filled',{phase:'by-ai'});return {ok:true};
  }
  return {reportAnswer,fill,/** What stands in it now, and what became of it. */get written(){return {note:String(noteBox?.value||''),sending:busy,says:String(status.textContent||'')};},dispose(){disposed=true;answerButton?.removeEventListener?.('click',onAnswer);for(const id of timers)clearTimeout(id);timers.clear();if(localURL)win.URL.revokeObjectURL(localURL);localURL=null;link.hidden=true;link.removeAttribute?.('href');}};
}
