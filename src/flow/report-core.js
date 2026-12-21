// Stored ZIP: no network, no third-party upload service and no re-encoding files.
export function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) { crc ^= byte; for (let n=0;n<8;n++) crc=(crc>>>1)^((crc&1)?0xedb88320:0); }
  return (crc^-1)>>>0;
}
export function zipFiles(files) {
  const chunks=[], central=[]; let offset=0, directorySize=0;
  const header=n=>new Uint8Array(n), put=(a,i,v,n=4)=>{const d=new DataView(a.buffer);n===2?d.setUint16(i,v,true):d.setUint32(i,v,true);};
  for (const {name,bytes} of files) {
    if(!/^[a-z0-9.-]+$/.test(name)||!(bytes instanceof Uint8Array))throw new Error('Invalid ZIP entry');
    const filename=new TextEncoder().encode(name), crc=crc32(bytes), h=header(30);
    put(h,0,0x04034b50);put(h,4,20,2);put(h,12,33,2);put(h,14,crc);put(h,18,bytes.length);put(h,22,bytes.length);put(h,26,filename.length,2);
    chunks.push(h,filename,bytes);
    const c=header(46);put(c,0,0x02014b50);put(c,4,20,2);put(c,6,20,2);put(c,14,33,2);put(c,16,crc);put(c,20,bytes.length);put(c,24,bytes.length);put(c,28,filename.length,2);put(c,42,offset);
    central.push(c,filename);directorySize+=c.length+filename.length;offset+=h.length+filename.length+bytes.length;
  }
  const end=header(22);put(end,0,0x06054b50);put(end,8,files.length,2);put(end,10,files.length,2);put(end,12,directorySize);put(end,16,offset);
  return new Blob([...chunks,...central,end],{type:'application/zip'});
}
export function viewportDiagnostics(win, doc, stage, canvas) {
  const rect=stage.getBoundingClientRect(),v=win.visualViewport;
  return {screen:{width:win.screen.width,height:win.screen.height,availWidth:win.screen.availWidth,availHeight:win.screen.availHeight},window:{width:win.innerWidth,height:win.innerHeight},visualViewport:v?{width:v.width,height:v.height,scale:v.scale,offsetLeft:v.offsetLeft,offsetTop:v.offsetTop}:null,dpr:win.devicePixelRatio||1,orientation:win.screen.orientation?.type|| (win.innerWidth>win.innerHeight?'landscape':'portrait'),fullscreen:{native:Boolean(doc.fullscreenElement||doc.webkitFullscreenElement),css:doc.body.classList.contains('practice-fullscreen')},stage:{width:rect.width,height:rect.height},drawingBuffer:canvas?{width:canvas.width,height:canvas.height}:null};
}
export function pairedFrame(snapshot, now) {
  if(!snapshot||now-snapshot.capturedAt>1500||now<snapshot.capturedAt)return null;
  return {inScene:Boolean(snapshot.inScene),id:snapshot.id,capturedAt:snapshot.capturedAt,completedAt:snapshot.completedAt,ageMs:now-snapshot.capturedAt,width:snapshot.frame.width,height:snapshot.frame.height,mirroredInput:false,mirroredScene:true};
}
// A session left open for hours made an 11 MB report that the report server refused three times
// (issue 574): half an hour of one-second task buckets (1.7 MB) and every memory snapshot carrying
// its own copy of the task windows and the scheduler (126 × 26 KB). The newest are kept whole,
// the older ones keep their memory numbers only, and what was left out is counted.
export const REPORT_KEEP=Object.freeze({buckets:600,snapshots:10});
export function slimDiagnostics(diagnostics,keep=REPORT_KEEP.buckets){
  const buckets=diagnostics?.taskPerformance?.buckets;if(!Array.isArray(buckets)||buckets.length<=keep)return diagnostics;
  return {...diagnostics,taskPerformance:{...diagnostics.taskPerformance,buckets:buckets.slice(-keep),bucketsLeftOut:buckets.length-keep}};
}
export function slimMemory(memory,keep=REPORT_KEEP.snapshots){
  if(!memory)return memory;
  const light=snapshot=>{if(!snapshot)return snapshot;const {taskPerformance,scheduler,...rest}=snapshot;return {...rest,slimmed:true};};
  const trim=(list,at)=>Array.isArray(list)?list.map((row,i)=>i>=list.length-keep?row:at(row)):list;
  return {...memory,slimmed:{keptWhole:keep,note:'older snapshots keep memory numbers only (no task windows, no scheduler)'},
    events:trim(memory.events,row=>row?.snapshot?{...row,snapshot:light(row.snapshot)}:row),samples:trim(memory.samples,light)};
}
export async function reportFiles(diagnostics, camera, scene,memory=null) {
  diagnostics=slimDiagnostics(diagnostics);memory=slimMemory(memory);
  const entries=[{name:'diagnostics.json',blob:new Blob([JSON.stringify(diagnostics,null,2)],{type:'application/json'})}];
  if(camera)entries.push({name:'camera.png',blob:camera});
  if(scene)entries.push({name:'scene.png',blob:scene});
  const archived=memory?[...entries,{name:'memory-diagnostics.json',blob:new Blob([JSON.stringify(memory,null,2)],{type:'application/json'})}]:entries;
  const zip=zipFiles(await Promise.all(archived.map(async f=>({name:f.name,bytes:new Uint8Array(await f.blob.arrayBuffer())}))));
  return [...entries,{name:'report.zip',blob:zip}];
}
export function trustedMessage(event, source, origin, id) {return event.source===source&&event.origin===origin&&event.data?.id===id;}
// Where 「回報問題」 sends (report-server/server.py, issue 251). Trusted (issue 685): index.html's data-report-url and
// the address the project's own tunnel publishes (devices/net/host.js: report-url.json through GitHub Pages, the report-url branch as backup). A page
// address can no longer pick or keep another receiver: ?report=<url> is for a test server on this computer only
// (http or https on localhost / 127.0.0.1), for this page load, never remembered; the address older versions
// remembered in this browser is deleted. reportIsLocal(url) tells the panel to show where a test report goes.
export const reportIsLocal=url=>{try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1'].includes(u.hostname);}catch{return false;}};
export function reportEndpoint({search='',fallback='',storage=globalThis.localStorage}={}){
  try{storage?.removeItem('yoga2.reportUrl');}catch{/* storage off */}
  const asked=new URLSearchParams(search).get('report');
  if(asked==='off')return '';
  if(asked&&reportIsLocal(asked))return asked.replace(/\/$/,'');
  try{const u=new URL(fallback);if(u.protocol==='https:')return u.origin;}catch{/* none */}
  return '';
}
