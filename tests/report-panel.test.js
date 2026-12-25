import test from 'node:test';
import assert from 'node:assert/strict';
import {setupReportPanel,captureReport} from '../src/flow/report-panel.js';
import {reportFiles} from '../src/flow/report-core.js';
const id='1d490f3a-22e3-4e7a-b40b-62b45c14a539';
async function pack(id,images=true,options={}){const diagnostics={schema:1,id,version:'0.9.12',captureMode:images?'full':'diagnostics-only',voice:{lastAudioError:'start-timeout'}};return {id,diagnostics,files:await reportFiles(diagnostics,images&&options.camera!==false?new Blob(['camera']):null,images?new Blob(['scene']):null)};}
function harness({now=()=>Date.now(),note='教練不見了',addressFile='',endpoint='',capture=pack,popupBlocked=false,fetch=async()=>({ok:true,status:200,json:async()=>({url:'https://github.com/WangChengYeh/Yoga2/issues/300'})})}={}){
 const nodes=new Map(),notice={dataset:{}},events={},created=[],revoked=[],calls=[];let opened=0;
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,hidden:false,disabled:false,listeners:{},clicks:0,textContent:'',closest:()=>notice,addEventListener(t,f){this.listeners[t]=f;},removeEventListener(t,f){if(this.listeners[t]===f)delete this.listeners[t];},click(){this.clicks++;},append(n){this.child=n;},removeAttribute(n){delete this[n];},setAttribute(n,v){this[n]=String(v);}});return nodes.get(id);};
 const popup={closed:false,postMessage(data){calls.push(data);}},win={URL:{createObjectURL:b=>{created.push(b);return 'blob:test-'+created.length;},revokeObjectURL:u=>revoked.push(u)},open(){opened++;return popupBlocked?null:popup;},addEventListener:(t,f)=>events[t]=f,removeEventListener:t=>delete events[t],fetch};
 const doc={getElementById:node,createElement:()=>({})};const captures=[];
 node('report-note').value=note;
 const panel=setupReportPanel({now,win,doc,endpoint,addressFile,capture:async(id,options)=>{captures.push({id,options});return capture(id,options?.images!==false,options||{});}});
 return {win,node,events,created,revoked,captures,popup,panel,click:async id=>node(id).listeners.click(),get opened(){return opened;}};
}
test('local full ZIP download needs no backend or popup, retains a mobile fallback link and revokes URLs on replacement/dispose',async()=>{
 const h=harness();try{
  await h.click('report-download');assert.equal(h.opened,0);assert.equal(h.created.length,1);assert.equal(h.node('report-local-link').clicks,1);assert.match(h.node('report-local-link').download,/^yoga2-v0\.9\.12-[a-zA-Z0-9-]+\.zip$/);assert.equal(h.node('report-local-link').hidden,false);
  assert.equal(h.captures[0].options.images,true);assert.match(h.node('report-status').textContent,/若未自動下載/);assert.deepEqual(h.node('report-download').disabled,false);
  await h.click('report-download');assert.deepEqual(h.revoked,['blob:test-1']);assert.equal(h.created.length,2);
 }finally{h.panel.dispose();}assert.deepEqual(h.revoked,['blob:test-1','blob:test-2']);
});
test('issue 297: 下載除錯包 is the report bundle: diagnostics and the screen picture without the camera; a failed picture leaves the diagnostics',async()=>{
 const ok=harness();try{
  await ok.click('report-download');assert.deepEqual(ok.captures[0].options,{images:true,camera:false});
  const bytes=await ok.created[0].text();assert.match(bytes,/scene\.png/);assert.doesNotMatch(bytes,/camera\.png/);
 }finally{ok.panel.dispose();}
 const h=harness({capture:(id,images)=>{if(images)throw Error('GPU unavailable');return pack(id,false);}});try{
  await h.click('report-download');assert.deepEqual(h.captures.map(c=>c.options.images),[true,false]);assert.equal(h.captures[1].options.fallbackReason,'image-capture-failed');assert.equal(h.created.length,1);assert.match(h.node('report-status').textContent,/螢幕照沒拍成/);
  const bytes=await h.created[0].text();assert.match(bytes,/diagnostics.json/);assert.doesNotMatch(bytes,/camera.png|scene.png/);
 }finally{h.panel.dispose();}
});
test('local capture failure is retryable, duplicate clicks share one operation, and disposal prevents late download',async()=>{
 let resolve;const h=harness({capture:id=>new Promise(r=>resolve=()=>pack(id).then(r))});const a=h.click('report-download');await Promise.resolve();await h.click('report-download');assert.equal(h.captures.length,1);h.panel.dispose();await resolve();await a;assert.equal(h.created.length,0);
 const failed=harness({capture:()=>{throw Error('unavailable');}});try{await failed.click('report-download');assert.match(failed.node('report-status').textContent,/無法建立/);assert.equal(failed.node('report-download').disabled,false);}finally{failed.panel.dispose();}
});
test('回報問題 sends the diagnostics and the camera-off screen picture to the report server and shows the issue link (issues 250, 251, 297)',async()=>{
 const sent=[];const h=harness({endpoint:'https://reports.example/',fetch:async(url,init)=>{sent.push({url,init});return {ok:true,status:200,json:async()=>({url:'https://github.com/WangChengYeh/Yoga2/issues/300'})};}});try{
  await h.click('report-problem');assert.equal(h.opened,0);assert.deepEqual(h.captures[0].options,{images:true,camera:false});
  assert.equal(sent[0].url,'https://reports.example/api/report');assert.equal(sent[0].init.headers['X-Report-Id'],h.captures[0].id);
  const body=await sent[0].init.body.text();assert.match(body,/diagnostics\.json/);assert.match(body,/scene\.png/);assert.doesNotMatch(body,/camera\.png/);
  assert.match(h.node('report-status').textContent,/回報成功/);assert.equal(h.node('report-status').child.href,'https://github.com/WangChengYeh/Yoga2/issues/300');
 }finally{h.panel.dispose();}
});
test('a server error keeps the same report for retry, and local download still works',async()=>{
 let fail=true;const ids=[];const h=harness({endpoint:'https://reports.example',fetch:async(url,init)=>{ids.push(init.headers['X-Report-Id']);return fail?{ok:false,status:502,json:async()=>({error:'GitHub down'})}:{ok:true,status:200,json:async()=>({url:'https://github.com/WangChengYeh/Yoga2/issues/301'})};}});try{
  await h.click('report-problem');assert.match(h.node('report-status').textContent,/GitHub down/);assert.equal(h.node('report-problem').textContent,'重試回報');
  fail=false;await h.click('report-problem');assert.equal(ids[0],ids[1]);assert.equal(h.captures.length,1);assert.match(h.node('report-status').textContent,/回報成功/);
  await h.click('report-download');assert.equal(h.created.length,1);
 }finally{h.panel.dispose();}
});
test('issue 297: after a failed send another line is another problem: its own bundle and picture, and its own words reach the issue',async()=>{
 // The host filed the first one and its answer was lost: sent under the same number, the new words were answered with the old issue.
 let up=false;const filed=new Map(),h=harness({endpoint:'https://reports.example',note:'教練不見了',fetch:async(url,{headers})=>{const id=headers['X-Report-Id'];if(!filed.has(id))filed.set(id,decodeURIComponent(headers['X-Report-Note']));if(!up)throw new TypeError('Load failed');return {ok:true,status:200,json:async()=>({url:`https://github.com/WangChengYeh/Yoga2/issues/${[...filed.keys()].indexOf(id)+300}`})};}});try{
  await h.click('report-problem');await h.click('report-problem');assert.equal(h.captures.length,1,'the same line: the same bundle');
  up=true;h.node('report-note').value='小鎮的計程車卡住了';await h.click('report-problem');
  assert.equal(h.captures.length,2);assert.deepEqual([...filed.values()],['教練不見了','小鎮的計程車卡住了']);assert.match(h.node('report-status').child.href,/issues\/301$/);
 }finally{h.panel.dispose();}
});
test('without a report server it says to download the bundle, and a non-GitHub link is refused',async()=>{
 const none=harness();try{await none.click('report-problem');assert.match(none.node('report-status').textContent,/沒有開.*下載除錯包/);assert.equal(none.captures.length,1,'the picture was taken at the press');assert.equal(none.node('report-problem').disabled,false);}finally{none.panel.dispose();}
 const bad=harness({endpoint:'https://reports.example',fetch:async()=>({ok:true,status:200,json:async()=>({url:'https://evil.example/x'})})});try{await bad.click('report-problem');assert.match(bad.node('report-status').textContent,/沒有回傳 issue 連結/);}finally{bad.panel.dispose();}
});
test('diagnostic-only capture includes runtime and voice evidence without touching camera, renderer or screenshot',async()=>{
 let renders=0,screenshots=0;const result=await captureReport({id,images:false,stage:{getBoundingClientRect:()=>({width:844,height:390})},human:{get snapshot(){throw Error('must not access');}},render:()=>{renders++;},screenshot:()=>{screenshots++;},diagnostics:()=>({runtime:{previousSessionUnclean:true},voice:{lastAudioError:'start-timeout'}}),doc:{body:{classList:{contains:()=>false}}},win:{screen:{},innerWidth:844,innerHeight:390,location:{},navigator:{}}});
 assert.equal(renders,0);assert.equal(screenshots,0);assert.equal(result.diagnostics.runtime.previousSessionUnclean,true);assert.deepEqual(result.files.map(f=>f.name),['diagnostics.json','report.zip']);
});

test('disposing during online capture prevents late timers and leaves local controls inert',async()=>{
 let resolve;const h=harness({endpoint:'https://reports.example',capture:id=>new Promise(r=>resolve=()=>pack(id).then(r))});const pending=h.click('report-problem');await Promise.resolve();h.panel.dispose();await resolve();await pending;
 await h.click('report-download');assert.equal(h.created.length,0);assert.equal(h.node('report-problem').disabled,false);
});

test('downloads keep the menu open: message and ZIP link in place, no window to close (issue 250)',async()=>{
 let h;h=harness({capture:(id,images)=>{assert.equal(h.node('report-local-controls').open,true);return pack(id,images);}});try{
  h.node('report-local-controls').open=true;h.node('practice-settings').open=true;await h.click('report-download');assert.equal(h.node('report-local-link').hidden,false);assert.equal(h.node('report-local-link').clicks,1);
 }finally{h.panel.dispose();}
});
test('scene clone hides report progress and closes menus without hiding normal controls or altering live DOM',async()=>{
 const liveNotice={hidden:false},cloneNotice={hidden:false,style:{setProperty(name,value,priority){this[name]=value;this.priority=priority;}}},downloadMenu={open:true},settingsMenu={open:true},normalControl={hidden:false};
 const canvas={width:500,height:400,toBlob:fn=>fn(new Blob(['png']))};
 const result=await captureReport({id,camera:true,stage:{getBoundingClientRect:()=>({width:500,height:400})},human:{},render:()=>null,diagnostics:()=>({}),doc:{getElementById:()=>null,body:{classList:{contains:()=>false}}},win:{screen:{},innerWidth:500,innerHeight:400,location:{},navigator:{}},screenshot:async(stage,options)=>{
  options.onclone({querySelector:selector=>({'#report-local-controls':downloadMenu,'#practice-settings':settingsMenu,'.report-notice':cloneNotice,'#stage-play':normalControl}[selector]||null)});
  assert.equal(downloadMenu.open,false);assert.equal(settingsMenu.open,false);assert.equal(cloneNotice.style.display,'none');assert.equal(cloneNotice.style.priority,'important');assert.equal(normalControl.hidden,false);assert.equal(liveNotice.hidden,false);return canvas;
 }});
 assert.equal(result.diagnostics.missingScene,false);assert.deepEqual(result.diagnostics.screenshot.omittedTransientUi,['download-menu','settings-menu','report-notice']);
});
test('compact capture includes memory diagnostics in ZIP without camera or GPU access',async()=>{
 let read=0;const result=await captureReport({id,images:false,memory:()=>{read++;return {schema:1,samples:[{timeMs:123}]};},stage:{getBoundingClientRect:()=>({width:844,height:390})},human:{get snapshot(){throw Error('no images');}},render:()=>{throw Error('no render');},screenshot:()=>{throw Error('no screenshot');},diagnostics:()=>({}),doc:{body:{classList:{contains:()=>false}}},win:{screen:{},location:{},navigator:{}}});assert.equal(read,1);assert.match(await result.files.at(-1).blob.text(),/memory-diagnostics.json/);assert.doesNotMatch(await result.files.at(-1).blob.text(),/camera.png/);
});
for(const said of [{camera:false},{}/* issue 2087: not said is no */])test(`issue 2087: ${said.camera===false?'an online report (camera:false)':'a capture that says nothing of the camera'} never reads the camera frame or video, and the camera preview is not in the screenshot (issue 607)`,async()=>{
 // Issue 607: the screenshot library swaps a <video> for a canvas without its id, so hiding #camera-video in the copy
 // never found it and a camera picture reached a public report. The whole preview is now left out before drawing
 // (ignoreElements) and taken out of the copy.
 const removed=[],node=name=>({remove(){removed.push(name);}});let ignore=null;
 const canvas={width:500,height:400,toBlob:fn=>fn(new Blob(['png']))};
 const result=await captureReport({id,...said,stage:{getBoundingClientRect:()=>({width:500,height:400})},human:{get snapshot(){throw Error('must not read the camera');}},render:()=>null,diagnostics:()=>({}),doc:{getElementById:id=>{if(id==='camera-video')throw Error('must not read the video');return null;},createElement:()=>({}),body:{classList:{contains:()=>false}}},win:{screen:{},innerWidth:500,innerHeight:400,location:{},navigator:{}},screenshot:async(stage,options)=>{
  ignore=options.ignoreElements;options.onclone({querySelector:()=>null,querySelectorAll:selector=>['#camera-preview','video'].includes(selector)?[node(selector)]:[]});return canvas;}});
 assert.deepEqual(removed,['#camera-preview','video']);
 assert.equal(ignore({id:'camera-preview'}),true);assert.equal(ignore({id:'camera-debug-frame'}),true);assert.equal(ignore({id:'',tagName:'VIDEO'}),true);assert.equal(ignore({id:'viewport',tagName:'DIV'}),false);
 assert.equal(result.diagnostics.cameraSource,'omitted');assert.equal(result.diagnostics.missingCamera,true);
 assert.doesNotMatch(await result.files.at(-1).blob.text(),/camera.png/);
});

test('no address set: 回報問題 reads the server address the tunnel published, and sends there (issue 251)',async()=>{
 const asked=[],file='https://api.github.test/report-url.json';
 const content=Buffer.from(JSON.stringify({url:'https://abc-def.trycloudflare.com',at:'2026-12-13T00:00:00Z'})).toString('base64');
 const fetch=async url=>{asked.push(url);if(url===file)return {ok:true,status:200,json:async()=>({content})};return {ok:true,status:200,json:async()=>({url:'https://github.com/WangChengYeh/Yoga2/issues/302'})};};
 const h=harness({addressFile:file,fetch});h.win.atob=s=>Buffer.from(s,'base64').toString('binary');
 try{await h.click('report-problem');assert.deepEqual(asked,[file,'https://abc-def.trycloudflare.com/api/status','https://abc-def.trycloudflare.com/api/report'],'the one that answers (「2 tunnels」: the first may be gone)');}finally{h.panel.dispose();}
 const off=harness({addressFile:file,fetch:async()=>({ok:false,status:404,json:async()=>({})})});
 try{await off.click('report-problem');assert.match(off.node('report-status').textContent,/沒有開/);}finally{off.panel.dispose();}
});
test('issue 297: 回報問題 asks for one line first, and sends it as the issue title', async () => {
  const sent = [];
  const fetch = async (url, init) => { sent.push(init); return { ok: true, status: 200, json: async () => ({ url: 'https://github.com/WangChengYeh/Yoga2/issues/303' }) }; };
  const empty = harness({ note: '  ', endpoint: 'https://reports.example', fetch });
  try { await empty.click('report-problem'); assert.equal(sent.length, 0, 'nothing sent without a line'); assert.match(empty.node('report-status').textContent, /還沒送出：回報一定要有一行說明/, 'issue 348: says it was not sent and why'); assert.equal(empty.node('report-note')['aria-invalid'] ?? empty.node('report-note').attrs?.['aria-invalid'], 'true', 'issue 348: the box is marked'); } finally { empty.panel.dispose(); }
  const h = harness({ note: '教練  跑到畫面\n外面', endpoint: 'https://reports.example', fetch });
  try {
    await h.click('report-problem');
    assert.equal(decodeURIComponent(sent[0].headers['X-Report-Note']), '教練 跑到畫面 外面');
    assert.equal(h.node('report-note').value, '', 'cleared after it was filed');
  } finally { h.panel.dispose(); }
});

test('issue 297: the picture is taken at the press, before the server address is looked up',async()=>{
 const order=[],file='https://api.github.test/report-url.json';
 const h=harness({addressFile:file,capture:(id,images,o)=>{order.push('capture');return pack(id,images,o);},fetch:async url=>{order.push(url===file?'address':'send');return {ok:false,status:404,json:async()=>({})};}});
 try{await h.click('report-problem');assert.deepEqual(order.slice(0,2),['capture','address']);assert.ok(!order.includes('send'));}finally{h.panel.dispose();}
});
test('issue 297: the display screen picture is its own capture, not the report bundle',async()=>{
 const h=harness();try{await h.click('screen-shot');assert.deepEqual(h.captures[0].options,{images:true,camera:true},'the screen as the person sees it, kept on the device: said, not by default (issue 2087)');}finally{h.panel.dispose();}
});
test('issue 833: in the screenshot a button\'s picture is drawn in its colour, not as a square',async()=>{
 const {drawMasks}=await import('../src/flow/report-panel.js');
 const icon={style:{maskImage:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3C/svg%3E")`,backgroundColor:'rgb(255, 255, 255)'}},plain={style:{maskImage:'none',backgroundColor:'red'}};
 drawMasks({querySelectorAll:()=>[icon,plain]});
 assert.equal(icon.style.backgroundImage,`url("data:image/svg+xml,%3Csvg width='96' height='96' fill='rgb%28255%2C%20255%2C%20255%29' xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3C/svg%3E")`);
 assert.equal(icon.style.backgroundColor,'transparent');assert.equal(plain.style.backgroundColor,'red');assert.doesNotThrow(()=>drawMasks({}));
});

test('issue 1322 (「回報太慢」): too many reports, the app waits as long as the server says, not ten minutes', async () => {
  let calls = 0; const fetch = async () => { calls++; return calls === 1 ? { ok: false, status: 429, json: async () => ({ error: 'too many', wait: 2 }) } : { ok: true, status: 200, json: async () => ({ url: 'https://github.com/WangChengYeh/Yoga2/issues/1322' }) }; };
  let clock = 1e12; const h = harness({ now: () => clock, note: '回報', endpoint: 'https://reports.example', fetch }); // #1606: the clock moves, no 2 s sleep
  try {
    await h.click('report-problem'); assert.match(h.node('report-status').textContent, /回報尚未完成/);
    await h.click('report-problem'); assert.match(h.node('report-status').textContent, /請在 [12] 秒後重試/, 'the wait the server gave');
    clock += 2100; await h.click('report-problem'); assert.equal(calls, 2, 'sent again after it'); assert.match(h.node('report-status').textContent, /回報成功/);
  } finally { h.panel.dispose(); }
});

// Issue 1544 「手臂粗細怪怪的」: with the keyboard up the page's window is half as high as the stage; the screenshot's copy
// was laid out in that window and the 3D picture squeezed into it (her arms 1.9 times too wide in the report).
test('the screenshot is laid out in the stage\'s own size, not the keyboard-shortened window', async () => {
  const { stageWindow } = await import('../src/flow/report-panel.js');
  assert.deepEqual(stageWindow({ width: 428, height: 879.4 }), { windowWidth: 428, windowHeight: 879 });
});

// The host's address is read from a plain JSON file on its own branch (issue 2079: not on main), not from api.github.com (60 an hour for each address
// without a token; the person, 2026-12-21, App Store review 2.1).
test('issue 2079: the host\'s address: a plain file on its own branch, none on main; the API\'s wrapped answer still read', async () => {
  const { HOST_FILE, publishedIn, createHost } = await import('../src/devices/net/host.js');
  assert.equal(HOST_FILE, 'https://raw.githubusercontent.com/WangChengYeh/Yoga2/report-url/report-url.json');
  assert.doesNotMatch(HOST_FILE, /api\.github\.com/);
  assert.deepEqual(publishedIn({ url: 'https://a.test', urls: ['https://a.test'] }).urls, ['https://a.test']);
  assert.equal(publishedIn({ content: btoa(JSON.stringify({ url: 'https://b.test' })) }).url, 'https://b.test');
  const asked = [], host = createHost({ fetch: async (u) => { asked.push(String(u)); return String(u) === HOST_FILE ? new Response(JSON.stringify({ url: 'https://one.trycloudflare.com', urls: ['https://one.trycloudflare.com', 'https://two.trycloudflare.com'], at: 'now' })) : new Response('{}', { status: 200 }); }, player: () => '' });
  assert.equal(await host.address(), 'https://one.trycloudflare.com');
  assert.equal(asked[0], HOST_FILE);
  const file = JSON.parse((await import('node:fs')).readFileSync(new URL('../report-url.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(file.urls) && file.urls.every(u => u.startsWith('https://')), 'the file on main that Pages serves');
});

// #1608: the Pages file old or missing (the host could not write main): the branch's copy, through the API, is read.
test('the host\'s address: the backup file when the Pages file has none, or none of its addresses answers', async () => {
  const { createHost, HOST_FILE, HOST_FILE_BACKUP } = await import('../src/devices/net/host.js');
  const wrapped = (j) => ({ content: Buffer.from(JSON.stringify(j)).toString('base64') });
  const asked = [], up = new Set(['https://new.trycloudflare.com']);
  const host = createHost({ atob: s => Buffer.from(s, 'base64').toString('binary'), player: () => '', fetch: async (u) => { u = String(u); asked.push(u);
    if (u === HOST_FILE) return new Response(JSON.stringify({ urls: ['https://old.trycloudflare.com'] }));
    if (u === HOST_FILE_BACKUP) return new Response(JSON.stringify(wrapped({ urls: ['https://new.trycloudflare.com'] })));
    const base = new URL(u).origin; if (!up.has(base)) throw new TypeError('Failed to fetch'); return new Response('{"ok":1}'); } });
  assert.equal((await host.ask('/api/status')).status, 200);
  assert.ok(asked.includes(HOST_FILE_BACKUP), 'the old Pages address did not answer: the backup was read');
  assert.ok(asked.includes('https://new.trycloudflare.com/api/status'));
  const quiet = [], h2 = createHost({ player: () => '', fetch: async (u) => { quiet.push(String(u)); return String(u) === HOST_FILE ? new Response(JSON.stringify({ urls: ['https://a.trycloudflare.com'] })) : new Response('{}'); } });
  await h2.ask('/api/status'); assert.ok(!quiet.includes(HOST_FILE_BACKUP), 'the Pages file answers: the API is not asked');
});

// #1576 (Google Play: content made by an AI needs an in-app report): 回報這句 sends that answer and its question, nothing else.
test('回報這句: only the AI\'s answer goes to the host, at the second tap (issue 1659)', async (t) => {
  // The button's words go back after 8 s (ANSWER_CONFIRM_MS) on a real timer: a fake one, so the file does not wait 8 s.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = []; const h = harness({ endpoint: 'https://reports.example/', fetch: async (url, init) => { sent.push({ url, init }); return { ok: true, status: 200, json: async () => ({}) }; } });
  try {
    h.node('voice-transcript').textContent = '怎麼呼吸？'; h.node('voice-reply').textContent = '吸氣上舉，吐氣放下。';
    await h.click('voice-reply-report'); assert.equal(sent.length, 0, 'the first tap only says it is public');
    h.node('voice-reply').textContent = '好，我等你。'; // she says something else meanwhile (issue 2394)
    await h.click('voice-reply-report');
    assert.equal(sent.length, 1); assert.equal(sent[0].url, 'https://reports.example/api/report');
    assert.match(decodeURIComponent(sent[0].init.headers['X-Report-Note']), /^AI 回答回報：吸氣上舉，吐氣放下。/);
    const bytes = new Uint8Array(await sent[0].init.body.arrayBuffer()), text = new TextDecoder().decode(bytes);
    assert.match(text, /"captureMode": "ai-answer"/); assert.doesNotMatch(text, /怎麼呼吸/, 'what the person said is never sent (#1659)');
    assert.doesNotMatch(text, /scene\.png|camera\.png|memory-diagnostics/, 'no picture, no logs'); assert.equal(h.captures.length, 0, 'nothing captured');
    const none = await h.panel.reportAnswer({ answer: '' }); assert.equal(none.ok, false);
  } finally { h.panel.dispose(); }
});

// issue 1659: 回報這句 sent the person's question too (it may say something about their health) and sent at the first tap.
test('issue 1659: 回報這句 sends only the AI answer, and only at a second tap after saying it is public', async () => {
  const { ANSWER_CONFIRM } = await import('../src/flow/report-panel.js');
  const src = (await import('node:fs')).readFileSync(new URL('../src/flow/report-panel.js', import.meta.url), 'utf8');
  assert.match(src, /aiAnswer:\{answer:text\}/, 'no question in the report');
  assert.doesNotMatch(src, /reportAnswer\(\{question:el/);
  assert.match(ANSWER_CONFIRM, /公開成 GitHub issue/); assert.match(ANSWER_CONFIRM, /你說的話不會送出/);
  assert.match(src, /if\(now\(\)>confirmUntil\)\{confirmUntil=now\(\)\+ANSWER_CONFIRM_MS;answerButton\.textContent=ANSWER_CONFIRM;[^\n]*return;\}/, 'the first tap only says it');
  const privacy = (await import('node:fs')).readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
  assert.match(privacy, /只有你按「回報這句」時才會送出的資料/); assert.doesNotMatch(privacy, /對話不會離開裝置。/);
});

// issue 1735: dispose() left the 8 s timer of 回報這句 running; it changed the button after the panel was gone and kept Node waiting.
test('issue 1735: closing the panel ends the answer button\'s timer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = harness({ endpoint: 'https://reports.example/', fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) });
  h.node('voice-reply').textContent = '吸氣上舉。';
  await h.click('voice-reply-report'); const said = h.node('voice-reply-report').textContent; assert.notEqual(said, '回報這句');
  h.panel.dispose(); t.mock.timers.tick(9000);
  assert.equal(h.node('voice-reply-report').textContent, said, 'nothing changes after the panel is closed');
});

// issue 1753: 回報這句 changed the button after its send came back even when the panel was closed meanwhile, and its click
// listener stayed on the button.
test('issue 1753: closed while 回報這句 is sending: the button is left alone and its listener taken off', async () => {
  let answer; const h = harness({ endpoint: 'https://reports.example/', fetch: () => new Promise(r => { answer = () => r({ ok: true, status: 200, json: async () => ({}) }); }) });
  h.node('voice-reply').textContent = '吸氣上舉。';
  await h.click('voice-reply-report'); const sending = h.click('voice-reply-report'); const said = h.node('voice-reply-report').textContent;
  h.panel.dispose(); for (let i = 0; i < 20 && !answer; i++) await new Promise(r => setImmediate(r)); answer?.(); await sending;
  assert.equal(h.node('voice-reply-report').textContent, said);
  assert.equal(h.node('voice-reply-report').listeners.click, undefined);
});
test('issue 2042: with the camera open and left out, the 3D in the picture is where it is on the screen, not stretched over the whole stage', async () => {
  const canvas = { width: 390, height: 844, toBlob: fn => fn(new Blob(['png'])) }, set = {}, node = { style: { setProperty: (k, v, p) => { set[k] = [v, p]; } } };
  const viewport = { getBoundingClientRect: () => ({ left: 10, top: 60, width: 390, height: 466 }) };
  await captureReport({ id, camera: false, stage: { getBoundingClientRect: () => ({ left: 10, top: 20, width: 390, height: 844 }) }, human: {}, render: () => null, diagnostics: () => ({}), doc: { getElementById: k => (k === 'viewport' ? viewport : null), body: { classList: { contains: () => false } } }, win: { screen: {}, innerWidth: 390, innerHeight: 844, location: {}, navigator: {} },
    screenshot: async (_, o) => { o.onclone({ querySelector: s => (s === '#viewport' ? node : null), querySelectorAll: () => [] }); return canvas; } });
  assert.deepEqual(set, { inset: ['auto', 'important'], left: ['0px', 'important'], top: ['40px', 'important'], width: ['390px', 'important'], height: ['466px', 'important'] });
});
test('issue 2138: a report\'s picture leaves out the binding code: shown, typed or said, in the copy the picture is drawn from', async () => {
  const text = (nodeValue) => ({ nodeType: 3, nodeValue }), box = (...childNodes) => ({ nodeType: 1, tagName: 'DIV', childNodes });
  const shown = text('綁定碼：482913（10 分鐘內有效，只能用一次）。'), said = text('四八二九一三'), spaced = text('4 8 2 9 1 3'), wide = text('４８２９１３'), typed = { nodeType: 1, tagName: 'INPUT', value: '482913', childNodes: [] };
  const left = ['站姿前彎 · 02:29', 'v0.20.36', '2026-12-24', '做完：平均 96%，最高 100%，保持 25 秒', '向前走兩公尺，再跳三下', 'LUNA 83　95　84 NOVA'].map(text), before = left.map((n) => n.nodeValue);
  const clone = { body: box(box(shown, said), spaced, wide, typed, ...left), querySelector: () => null, querySelectorAll: () => [] };
  await captureReport({ id: crypto.randomUUID(), camera: false, stage: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }) }, human: {}, render: () => null, diagnostics: () => ({}), screenshot: async (_, options) => { options.onclone(clone); return { width: 1, height: 1, toBlob: (done) => done(new Blob(['x'])) }; }, doc: { getElementById: () => null, body: { classList: { contains: () => false } } }, win: { screen: {}, innerWidth: 390, innerHeight: 844, location: {}, navigator: {} } });
  for (const [what, now] of [['shown', shown.nodeValue], ['said', said.nodeValue], ['spaced', spaced.nodeValue], ['wide', wide.nodeValue], ['typed', typed.value]]) assert.match(now, /●●●●●●/, what);
  assert.equal(shown.nodeValue, '綁定碼：●●●●●●（10 分鐘內有效，只能用一次）。'); assert.deepEqual(left.map((n) => n.nodeValue), before, 'nothing else is touched');
});

// ChengYeh, 2026-12-26: 「公开回报应该是都帮我填好，然后我最后确认，就好了吧？」
test('issue 2477: an AI fills the report in and reads it; nothing is packed or sent until the person presses, and then it is the line as they left it',async()=>{
 const sent=[],h=harness({note:'',endpoint:'https://host.test',fetch:async(url,init)=>{sent.push(decodeURIComponent(init.headers['X-Report-Note']));return {ok:true,status:200,json:async()=>({url:'https://github.com/WangChengYeh/Yoga2/issues/300'})};}});try{
  assert.equal(h.panel.fill('  ').ok,false);assert.equal(h.panel.fill('字'.repeat(81)).ok,false);assert.equal(h.panel.written.note,'');
  assert.deepEqual(h.panel.fill('樹式的左腳\n 陷進地板'),{ok:true});await new Promise(r=>setTimeout(r,5));assert.equal(h.captures.length,0);assert.deepEqual(sent,[]);
  assert.equal(h.panel.written.note,'樹式的左腳 陷進地板');assert.match(h.panel.written.says,/還沒送出.*公開上傳/);
  h.node('report-note').value+='，樹式';await h.click('report-problem');assert.deepEqual(sent,['樹式的左腳 陷進地板，樹式']);assert.equal(h.panel.written.note,'');assert.match(h.panel.written.says,/回報成功/);
 }finally{h.panel.dispose();}
});
