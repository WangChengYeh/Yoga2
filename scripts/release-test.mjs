// Release test: the whole web app, end to end
// (docs/RULES.md 「工作方式」 6 and 12; the person, 2026-12-12:
// 「create a stable release test, add test to cover full」). The repo root served the way GitHub
// Pages serves it (packs, public/shows, the stamped index.html), in a fresh headless Chrome sized
// and touched like a phone (so the phone-size pictures and .s.bin packs are used).
//
// The walk, the way a person goes (the person: 「Web 進去，做動作，離開，進到地圖，每一關都要表演、
// 後面的瑜伽、離開」), checked at each step:
//   in the 瑜伽館: 開始帶練, the course runs → 離開瑜伽館 (out of its door onto the map) → every level
//   in order: walk to its door, its whole show with its own sound (the coach driven, 回地圖 at the
//   top, no course bar), then its yoga lesson to the end (the course bar), the result, and out:
//   by 回地圖 at the top (out of its door) or by 下一關 (through the map) → 回瑜伽館 walks into the
//   hall → the levels' own self-test → 「基本檢查」 (scripts/basic-checks.mjs: camera, looks, poses, sound, of every coach; phone size only, once is enough). All along: no exception, no failed request, one pack per
//   place and no loose pool files, the page's version is the release's.
// Runs after a release, behind the work; a version sent to a store needs its result (docs/RULES.md 「工作方式」 6 and 12);
// no release waits for it. About 15 minutes.
//
//   node scripts/release-test.mjs              phone (390 × 844, touch)
//   node scripts/release-test.mjs --desktop    desktop window (full-size pictures, .bin packs)
//   node scripts/release-test.mjs --issues     only up to the issue checks (a few minutes), for a new issue case
//   node scripts/release-test.mjs --attach=9333 the installed app's own page instead (Android: adb forward
//                                              tcp:9333 to the app's WebView, see scripts/android-release-test.sh)
//   --no-basic: without 「基本檢查」 (they run alone with npm run test:basic); such a run is not the whole test
//   node scripts/release-test.mjs --memory     only whether the memory comes back (docs/BUILD-TEST.md 「記憶體有沒有放掉」)
//   --level=<id>: of the levels only this one (after the rest of the checks).
//   CHROMIUM_BIN=… to pick Chrome. Writes test-results/release/<device>/ (result.json, one picture
//   per step) and exits 1 on any failure.
import { closeWithTool } from './close-with-tool.mjs';
import { basicChecks } from './basic-checks.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { EARS, FACE } from './stand-in-media.mjs';
import { openSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { findChrome, freePort } from './chrome.mjs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { LEVELS, SHOWS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { levelOrder, isLesson, chapterMap, doorFront } from '../src/coach/roam/level-layout.js';
import { loadCharacter } from '../tests/helpers/character.js';
import { wristNotches } from '../tests/helpers/wrist.js';
import { bellyDepth } from '../tests/helpers/belly.js';
import { slimness } from '../tests/helpers/slim.js';
import { earSpread } from '../tests/helpers/ears.js';
import { armBumps, elbowBlend, armSection } from '../tests/helpers/arms.js';
import { coachOk } from '../tests/helpers/coach-ok.js';
import { looseFiles } from '../tests/helpers/file-versions.js';
import { backFlaps } from '../tests/helpers/back-top.js';

const attach = Number(process.argv.find(a => a.startsWith('--attach='))?.slice(9)) || 0;
const issuesOnly = process.argv.includes('--issues'), memoryOnly = process.argv.includes('--memory');
// --no-download: the web page asks before it downloads the AI's model; the test does not say yes, and leaves the AI out.
// ATTACH_TAB: text in the address of the tab to test, in a browser where someone's own tabs are open too.
// --stand-in-media: a picture and a deaf microphone in place of the phone's own; the report says so.
const standIn = process.argv.includes('--stand-in-media');
const mayDownload = !process.argv.includes('--no-download'), attachTab = process.env.ATTACH_TAB || '';
const desktop = process.argv.includes('--desktop'), device = attach ? 'app' : desktop ? 'desktop' : 'phone';
const root = resolve('.'), out = resolve('test-results/release', device);
const port = await freePort(), debugPort = await freePort();
const chrome = findChrome();
if (!chrome && !attach) { console.error('Set CHROMIUM_BIN to an installed Chrome/Chromium.'); process.exit(2); }

const order = levelOrder(LEVELS, CHAPTERS), only = process.argv.find(a => a.startsWith('--level='))?.slice(8), levels = order.filter(l => isLesson(l) && (!only || l.id === only)), hall = order.find(l => l.kind === 'hall');
const music = new Set(), asks = new Set(); for (const l of levels) if (l.show) { const show = (await SHOWS[l.show]()).default; if (show.assets?.audio) music.add(l.show); if (show.interactive) asks.add(l.show); }
const spots = new Map(chapterMap(order, order[0].chapter, {}, { all: true }).gates.map(g => [g.id, g.spot]));
const version = JSON.parse(await readFile(join(root, 'version.json'), 'utf8')).version;

// The Pages layout: the repo root as it is on main.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.task': 'application/octet-stream' };
const server = attach ? null : createServer(async (q, r) => {
  let path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html';
  if (path.includes('..')) { r.writeHead(400); r.end(); return; }
  try { const data = await readFile(join(root, path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(data); }
  catch { r.writeHead(404); r.end(); }
});
server?.listen(port, '127.0.0.1');

const fullRequests = [], checks = [], fail = [], requests = [], badResponses = [], exceptions = [];
// Each check carries when it was decided (the event chart of a run: scripts/test-timeline.py, issue 338).
const startedAt = new Date().toISOString();
let lastCheck = "start", away = false, wasAway = false; const aways = [];
// The line on the lesson's panel that this is no medical advice: kept with the start button's word the first time it is really seen, nothing over it. Fingers go through the line in the full screen (every phone), so for the look it takes them.
const SAFETY_SEEN = `if(window===top&&!window.__safetyLook)window.__safetyLook=setInterval(()=>{const e=document.getElementById('stage-hint-message'),load=document.getElementById('loading');
  if(!e||!load?.hidden||!/不是醫療建議/.test(e.textContent))return;const b=e.getBoundingClientRect(),was=e.style.pointerEvents;e.style.pointerEvents='auto';const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);e.style.pointerEvents=was;
  if(!b.height||b.top<0||b.bottom>innerHeight||!(e.contains(top)||top?.contains(e)))return;
  window.__safetySeen={line:e.textContent,button:document.getElementById('play-label')?.textContent||''};clearInterval(window.__safetyLook);},200);`;
const AWAY = `if(!window.__yoga2AwayTold){window.__yoga2AwayTold=true;const h=Object.getOwnPropertyDescriptor(Document.prototype,'hidden').get;let was=false;
  document.addEventListener('visibilitychange',()=>{const now=h.call(document);if(now!==was){was=now;window.__yoga2Away(now?'away':'back');}},true);}`;
const check = (name, ok, detail) => { lastCheck = name.slice(0, 60); const gone = wasAway; wasAway = away; checks.push({ name, ok: Boolean(ok), at: new Date().toISOString(), ...(gone ? { away: true } : {}), ...(detail !== undefined ? { detail } : {}) }); if (!ok) fail.push(name); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${gone && !ok ? ' [the page was in the background: test again]' : ''}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = await mkdtemp(join(tmpdir(), 'yoga2-release-test-'));
const browser = attach ? null : spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, '--no-first-run', '--no-sandbox', '--disable-dev-shm-usage',
  // YOGA2_GPU=1: this computer's own graphics card. On software drawing (the default, also where there is no card) a frame
  // of a show can take over a second; issue 579's and 618's checks then look before the next frame and fail by it.
  // On a Mac the desktop run uses its card unless YOGA2_SOFTWARE=1: with the camera on, software drawing stalled a show's start 15 s (0.19.64).
  ...(process.env.YOGA2_GPU || (desktop && process.platform === 'darwin' && !process.env.YOGA2_SOFTWARE) ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--js-flags=--stack-size=500', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', /* a page Chrome counts as behind another has its timers run once a minute: 50 ms took 34 s (issue 1298's run, 2026-12-20) */
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', // a camera for the checks that need one (297): a // comment above had them out of the list from 0.19.54 on
  desktop ? '--window-size=1280,900' : '--window-size=390,844', ...(process.env.YOGA2_CHROME_LOG ? ['--enable-logging=stderr', '--v=0'] : []), 'about:blank'],
  // YOGA2_CHROME_LOG=<file>: Chrome's own messages (a renderer or GPU process gone, and why) kept in that file.
  { stdio: process.env.YOGA2_CHROME_LOG ? ['ignore', 'ignore', openSync(process.env.YOGA2_CHROME_LOG, 'w')] : 'ignore' });
closeWithTool(browser);
let shotN = 0;
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${attach || debugPort}/json`)).json()).find(t => t.type === 'page' && (!attach || /appassets|^file:|^https?:/.test(t.url)) && t.url.includes(attachTab)); } catch { /* starting */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  let id = 0; const waiting = new Map();
  let pageGone = '', navigations = 0;
  // Why the page went (it starts itself again after a code file failed: devices/code restart): the reason and the last
  // failures it kept are still there on the page that came back (sessionStorage, localStorage).
  const whyWent = () => send('Runtime.evaluate', { expression: `JSON.stringify({resume:sessionStorage.getItem('yoga2.resume'),failures:(JSON.parse(localStorage.getItem('yoga2.failures.v1')||'{}').failures||[]).slice(-4).map(f=>({at:f.at,module:f.module,code:f.code,stage:f.stage,error:f.error&&String(f.error.message||f.error.name||'').slice(0,200)}))})`, returnByValue: true })
    .then(r => console.log(`  why: ${r.result?.result?.value}`), () => {});
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data); if (m.id) waiting.get(m.id)?.(m);
    // A page gone under a check is said as what it was: the tab crashed, or it went to another address (and which).
    if (m.method === 'Inspector.targetCrashed') { pageGone = 'the tab crashed (renderer gone; memory?)'; console.log(`page gone: ${pageGone}`);
      for (const [n, answer] of waiting) answer({ id: n, error: { message: 'no answer' } }); } // Chrome never answers a call to a crashed tab: the run would wait for good
    if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId) { const to = m.params.frame.url; if (navigations++ > 0) { pageGone = `the page went to ${to}`; setTimeout(whyWent, 3000); console.log(`page went to ${to.replace(/^https?:\/\/[^/]+/, "")} (after: ${lastCheck})`); } }
    // The first line, where it was thrown, and the check that ran then (Android 0.19.136: 「matrixWorld」 ×5 with no place to look).
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails, lines = String(d?.exception?.description || d?.text || '').split('\n'), frame = d?.stackTrace?.callFrames?.[0];
      exceptions.push([lines[0], (lines.find((l, i) => i && /^\s*at |@/.test(l)) || (frame ? `at ${frame.functionName || '?'} (${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1})` : '')).trim(), `after: ${lastCheck || 'start'}`].filter(Boolean).join(' | ')); }
    if (m.method === 'Runtime.bindingCalled' && m.params.name === '__yoga2Away') { away = m.params.payload === 'away'; if (away) wasAway = true; const at = new Date().toISOString(); aways.push({ at, away, after: lastCheck }); console.log(`note: ${at} ${away ? 'the page went to the background' : 'the page is in front again'} (after: ${lastCheck})`); }
    if (m.method === 'Network.requestWillBeSent') requests.push(new URL(m.params.request.url).pathname.replace(/^\//, '')); if (m.method === 'Network.requestWillBeSent') fullRequests.push({ url: m.params.request.url, initiator: m.params.initiator });
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) badResponses.push(`${m.params.response.status} ${m.params.response.url}`);
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) badResponses.push(`failed ${m.params.errorText} ${m.params.requestId}`);
  });
  const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  // Runs an async body in the page and returns its value (JSON-able).
  const page = async (body, timeout = 240000) => {
    // Every page script has sleep (the checks for 1598 and 1600 used it without defining it: the whole run stopped there,
    // 0.19.145). A script that defines its own still may: it is in an inner function.
    const r = await send('Runtime.evaluate', { expression: `(async () => { const sleep = ms => new Promise(r => setTimeout(r, ms)); return (async () => { ${body} })(); })()`, awaitPromise: true, returnByValue: true, timeout });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    // Chrome's own refusal (the page reloaded under the call, a timeout): said as it is, not an undefined that fails a later line.
    // Chrome answers the call a moment before it tells where the page went: a few seconds for that, and for whyWent.
    if (r.error && !pageGone) await sleep(5000);
    if (r.error) throw new Error(`page: ${r.error.message}${r.error.data ? ` (${r.error.data})` : ''}${pageGone ? ` — ${pageGone}` : ''} — while: ${body.slice(0, 120)}`);
    return r.result?.result?.value;
  };
  const shot = async name => { const d = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 })).result?.data; if (d) await writeFile(join(out, `${String(++shotN).padStart(2, '0')}-${name}.jpg`), Buffer.from(d, 'base64')); };
  await mkdir(out, { recursive: true });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Inspector.enable');
  // YOGA2_PROBE=1 (listens beside the page's own handlers, never in their place): every recognition event and every line spoken, and the call stack of each course action, kept
  // in the page and printed when a lesson does not end (the 沙灘排球 stall, 2026-12-14).
  if (process.env.YOGA2_PROBE) await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__yoga2Probe=true;window.__probe=[];const P=(k,d)=>{window.__probe.push([Math.round(performance.now()),k,d]);if(window.__probe.length>400)window.__probe.shift();};
    const R=window.webkitSpeechRecognition||window.SpeechRecognition; if(R){const W=class extends R{constructor(){super();P('rec-new','');for(const t of ['speechstart','result','end','error','audiostart','nomatch'])this.addEventListener(t,e=>{let d='';try{if(t==='result'){const r=e.results[e.results.length-1];d=JSON.stringify([r[0].transcript,r.isFinal,r[0].confidence]);}if(t==='error')d=e.error;}catch{}P(t,d);});}};window.webkitSpeechRecognition=W;window.SpeechRecognition=W;}
    const sp=window.speechSynthesis?.speak?.bind(window.speechSynthesis); if(sp)window.speechSynthesis.speak=u=>{P('speak',(u.text||'').slice(0,30));return sp(u);};` });
  if (!desktop && !attach) { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
  // Every play() of a sound, and whether it started.
  // Chrome's --mute-audio does not reach the speaker of an app or a phone's browser (--attach), nor surely her voice on a Mac, which
  // the system speaks (ChengYeh at 5:47 in the morning, 2026-12-25: 「有听到声音吗？」): silent in the page itself, always.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE });
  if (standIn) { await send('Page.addScriptToEvaluateOnNewDocument', { source: `${FACE};${EARS}` }); console.log("note: the camera and the microphone are stand-ins, not the phone's own"); }
  // Someone took the phone or went to another app: the 3D stands still, and what is checked meanwhile says nothing about the
  // app. Said with its time, and beside each check that failed in it. The browser's own answer: a check below plays at being away.
  await send('Runtime.addBinding', { name: '__yoga2Away' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: AWAY });
  // Issue 1575's line, as the person has it on the screen before the first lesson begins (#2429: the check read the program's own words, never the screen).
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SAFETY_SEEN });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__plays=[];{const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const s=String(this.src),r=p.call(this),e={src:s.slice(-60),state:'asked'};window.__plays.push(e);r?.then?.(()=>e.state='playing',x=>e.state=x?.name||'refused');return r;};}` });
  // An app page reloads in place; a question sent before the new page is up is never answered (iPhone app through
  // pymobiledevice3's inspector bridge: the test sat at its first step). Wait for the new page's load first.
  // The checks are about Luna: a coach the person imported on this phone before (換教練, kept in the app) is put back to
  // Luna first, or 下犬式's hands and the palms are measured on someone else (a cat with no finger bones, 0.19.145's Android run).
  if (attach) { const was = await page(`const v=new URL(document.querySelector('script[src*="app.js?v="]').src),s=(await import(new URL('./coach/model/coach-store.js'+v.search,v).href)).createCoachStore();
      const saved=await s.load().catch(()=>null); if(saved)await s.remove(); return saved?String(saved.name||'a model'):null;`).catch(e => `not read: ${e.message}`);
    if (was) console.log(`note: the app's own coach (${was}) was put back to Luna for this run`); }
  if (attach) { const loaded = new Promise(ok => { const f = e => { if (JSON.parse(e.data).method === 'Page.loadEventFired') { ws.removeEventListener('message', f); ok(); } }; ws.addEventListener('message', f); });
    await send('Page.reload', { ignoreCache: false }); await Promise.race([loaded, sleep(30000)]); await sleep(1000); } else await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });

  // Helpers inside the page.
  const H = `const L=window.__yoga2Levels,T=window.__yoga2Tools,sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(f,ms)=>{const end=performance.now()+ms;while(performance.now()<end){if(f())return true;await sleep(200);}return f();};
    const shown=s=>{const e=document.querySelector(s);return !!e&&!e.hidden&&getComputedStyle(e).display!=='none';};
    const bar=()=>shown('.stage-playback')||shown('.stage-hint:not([data-kind="coach"])') /* what the coach says is there on the map too (issue 2642) */;
    const top=()=>document.getElementById('play-mode')?.textContent;
    const panel=()=>[...document.querySelectorAll('#level-panel [data-level-action]')].map(b=>b.textContent);
    const me=()=>({x:T.state.x,z:T.state.z});`;

  // 1. The page comes up.
  const up = await page(`for(let i=0;i<180&&!(window.__yoga2Tools&&window.__yoga2Levels);i++)await new Promise(r=>setTimeout(r,500)); await new Promise(r=>setTimeout(r,3000));
    return {ready:!!(window.__yoga2Tools&&window.__yoga2Levels),version:document.getElementById('app-version')?.textContent,phone:matchMedia('(pointer:coarse)').matches};`);
  check('the app starts', up?.ready);
  if (!up?.ready) throw new Error('not ready');
  check('the page is the release version', up.version === `v${version}`, `${up.version} / v${version}`);
  // The page is no wider than the phone (0.19.92: the course list made it 444 px on a 390 px phone; the browser zoomed out, and
  // issues 583, 585, 1434 failed on the sizes and taps that followed).
  if (device === 'phone') { const pw = await page(`return {inner:innerWidth,page:document.documentElement.scrollWidth,wide:[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>391&&getComputedStyle(e).position!=='fixed').slice(0,3).map(e=>e.className||e.id||e.tagName)};`);
    check('phone: the page is as wide as the screen (390), nothing wider', pw.inner === 390 && pw.page <= 390 && !pw.wide.length, pw); }
  await shot('practice');
  // A browser on a phone (Android Chrome): the first tap hides the browser's bars (「也不是全螢幕」, 2026-12-13).
  if (attach && (await page(`return /^https?:/.test(location.href) && !window.__yoga2App;`))) { // an app has no browser bars (issue 380)
    const w = await page(`return {x:innerWidth/2,y:innerHeight/2};`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: w.x, y: w.y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const fs = await page(`for(let i=0;i<20&&!document.fullscreenElement;i++)await new Promise(r=>setTimeout(r,100)); return {native:Boolean(document.fullscreenElement),h:innerHeight,screen:screen.height};`);
    check('phone browser: the first tap goes full screen (no browser bars)', fs.native, fs);
  }
  // The AI (the person, 2026-12-12: 「why test not test with LLM model?」). In an app (--attach) the
  // model on the phone loads and a few spoken sentences go through it; every level after runs with
  // the model still loaded (the iPhone lost its 3D with the AI and a level together). The headless
  // Chrome here draws with the CPU and has no WebGPU: the web AI is tested by run-voice-ai-qa.mjs.
  if (attach) {
    // The web (Android Chrome) asks before downloading the model: the test says yes, like the person would.
    const ai = await page(`const $=id=>document.getElementById(id),t0=performance.now();
      for(let i=0;i<20&&$('local-ai-retry')?.dataset.allow!=='1'&&!($('local-ai-status')?.textContent||'').startsWith('AI 對話已開啟');i++)await new Promise(r=>setTimeout(r,500));
      if($('local-ai-retry')?.dataset.allow==='1'){if(!${mayDownload})return {left:true};$('local-ai-retry').click();}
      // A load the phone killed in an earlier run is remembered and not tried again by itself (issue 347);
      // on the test phone that was the last run's browser, not this version (issue 388): try again, as 重試 does.
      else if(/FAILED_BEFORE/.test($('local-ai-status')?.textContent||'')&&!$('local-ai-retry').hidden)$('local-ai-retry').click();
      for(let i=0;i<600&&!/^AI 對話已開啟|GPU_PROCESS_GONE|瀏覽器跑不動 AI 對話/.test($('local-ai-status')?.textContent||'');i++)await new Promise(r=>setTimeout(r,500));
      return {web:!window.__yoga2App,said:$('local-ai-status')?.textContent||'',status:($('local-ai-status')?.textContent||'').slice(0,80),s:Math.round((performance.now()-t0)/1000)};`, 330000);
    if (ai.left) { ai.status = ''; console.log('SKIP the AI on the phone: its model is not downloaded (--no-download)'); }
    // Issue 2254: a browser that ends its graphics process as the model answers (Chromium on the Pixel 7) cannot run it, and a page cannot
    // change that: said plainly, with the basic commands still working, is right there; in an app it is not.
    // Since issue 2288 the page does not even try by itself on such a phone (WEB_PHONE_UNFIT), and the test does not press 重試: it once took the phone's
    // whole screen system down.
    else if (ai.web && /\[GPU_PROCESS_GONE\]|瀏覽器跑不動 AI 對話/.test(ai.said)) {
      console.log('note the AI does not run in this browser: its graphics process ends as the model answers, or the page knows and did not try (issues 2254, 2288)');
      check('issue 2254: the page says plainly that this browser cannot run the AI', /瀏覽器跑不動 AI 對話/.test(ai.said) && /基本語音指令/.test(ai.said), `${ai.s} s: ${ai.said.slice(0, 160)}`);
      const r = await page(`const $=id=>document.getElementById(id);$('voice-transcript').textContent='';$('voice-input').value='慢一點';$('voice-form').requestSubmit();
        for(let i=0;i<40&&!$('voice-transcript').textContent.includes(' → ');i++)await new Promise(r=>setTimeout(r,250)); const heard=$('voice-transcript').textContent; document.querySelector('[data-speed="1"]')?.click(); return heard;`);
      check('issue 2254: without the AI a basic command still works (「慢一點」)', r.startsWith('慢一點 → '), r);
    }
    else check('the AI loads on the phone', ai.status.startsWith('AI 對話已開啟'), `${ai.s} s: ${ai.status}`);
    if (ai.status.startsWith('AI 對話已開啟')) {
      // What sound and camera were before the sentences: the camera wish is saved, so a phone whose
      // last session turned it off starts with it off (not the AI's doing).
      const was = await page(`const $=id=>document.getElementById(id); return {soundOff:$('sound-toggle')?.getAttribute('aria-pressed')==='false',cameraOff:$('camera-toggle')?.getAttribute('aria-pressed')!=='true'};`);
      for (const [text, expect, setup] of [['太快了我跟不上', '慢一點'], ['我累了想休息一下', '暫停', 'play'], ['好了我們繼續吧', '繼續'], ['我想從旁邊看教練', '看側面'], ['今天天氣真好', null]]) {
        const r = await page(`const $=id=>document.getElementById(id),sleep=ms=>new Promise(r=>setTimeout(r,ms));
          ${setup === 'play' ? "if($('play-label').textContent!=='暫停課程')$('play').click(); for(let i=0;i<40&&$('play-label').textContent!=='暫停課程';i++)await sleep(250); await sleep(500);" : ''}
          $('voice-transcript').textContent='';$('voice-reply').textContent='';const t0=performance.now();
          $('voice-input').value=${JSON.stringify(text)};$('voice-form').requestSubmit();
          for(let i=0;i<240;i++){await sleep(250);const r=$('voice-reply').textContent;if(r&&!r.startsWith('AI 還在準備'))break;}
          const ran=($('voice-transcript').textContent||'').split(' → ')[1]||null;
          return {ran,reply:($('voice-reply').textContent||'').slice(0,60),ms:Math.round(performance.now()-t0)};`, 90000);
        check(`AI: 「${text}」 → ${expect ?? '(answers)'}`, (r.ran || null) === expect, `${r.ran ?? '(answer)'} in ${(r.ms / 1000).toFixed(1)} s: ${r.reply}`);
      }
      // Back to where the walk starts: paused, normal speed, the front.
      // The AI may have run other commands on the way (issue 391/401: 「向南走 1 公尺」, 「停下來」, then sound and
      // camera were off for the checks after it): put sound and camera back on, and say what it had changed.
      const left = await page(`const $=id=>document.getElementById(id),sleep=ms=>new Promise(r=>setTimeout(r,ms)); if($('play-label').textContent==='暫停課程')$('play').click();
        document.querySelector('[data-speed="1"]')?.click(); document.querySelector('[data-view="front"]')?.click(); await sleep(500);
        const soundOff=$('sound-toggle')?.getAttribute('aria-pressed')==='false', cameraOff=$('camera-toggle')?.getAttribute('aria-pressed')!=='true';
        if(soundOff)$('sound-toggle').click(); if(cameraOff){$('camera-toggle').click(); for(let i=0;i<40&&!$('camera-video')?.srcObject;i++)await sleep(250);}
        return {soundOff,cameraOff,cameraBack:Boolean($('camera-video')?.srcObject)};`);
      check('the AI sentences leave sound and camera as they were', (!left.soundOff || was.soundOff) && (!left.cameraOff || was.cameraOff), { was, ...left });
    }
  }
  const practice = await page(`${H} return {top:top(),play:document.documentElement.dataset.playMode||'off',phase:L.state.phase,levels:L.state.levels.map(l=>l.number+' '+l.name)};`);
  check('practice: top button 離開瑜伽館', practice.top === '離開瑜伽館', practice.top);
  // Since 0.19.113 (「第一次打開不連跳權限」, #1581) the camera and the microphone wait for the person: turned on here the way a
  // person does before practising (the camera button), and with them on the page may also play sound without a tap.
  const mediaOn = await page(`const $=id=>document.getElementById(id), sleep=ms=>new Promise(r=>setTimeout(r,ms)); const was=$('camera-toggle')?.dataset.look;
    if(was!=='on'){$('camera-toggle').click(); for(let i=0;i<60&&!(window.__yoga2Camera?.()?.debugView?.shown);i++)await sleep(250);}
    const micWas=$('mic-toggle')?.dataset.look; if(micWas==='off'){$('mic-toggle').click(); for(let i=0;i<20&&$('mic-toggle').dataset.look==='off';i++)await sleep(100);}
    return {was, micWas, camera:$('camera-toggle')?.dataset.look, mic:$('mic-toggle')?.dataset.look, sound:$('sound-toggle')?.dataset.look};`);
  // The microphone's own button keeps what was last chosen on this phone (issue 1428): left off, it is not the app's fault (the Pixel 7, 2026-12-25).
  if (mediaOn.micWas === 'off') console.log("note: the microphone's button was left off on this device before this test; turned on for it");
  check('the person turns the camera on: camera and microphone on', mediaOn.camera === 'on' && mediaOn.mic === 'on', mediaOn);
  // Issue 1427 「瑜伽動作除錯預設要開啟」: in a lesson the camera/skeleton view is open by itself, the menu's 強制打開 not ticked (debug-view.js).
  // Read again for up to 5 s: the view opens at its next update after the camera comes on (0.19.150's Android run read it
  // the moment the camera came on: shown false, open 1.5 s later).
  const i1427 = await page(`const v=()=>window.__yoga2Camera?.()?.debugView||null; const end=performance.now()+5000;
    while(performance.now()<end&&!(v()?.shown))await new Promise(r=>setTimeout(r,250)); return v();`);
  check('issue 1427: in a lesson the camera/skeleton view is open by itself, not forced', Boolean(i1427?.shown && i1427.lesson && !i1427.forced), i1427);
  // Issue 1445 (骨架對齊比對, copied with its owner's permission): her skeleton now against a person, in the skeleton view's own drawing.
  const i1445 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/watch/pose-compare.js' + v.search, v).href), d = await import(new URL('./coach/watch/pose-debug.js' + v.search, v).href);
    const her = window.__yoga2CoachSkeleton?.()?.points; if (!her) return { her: false }; const pts = m.coachPointsOf(her), lm = []; for (const k in pts) lm[k] = { x: pts[k][0] * .3 + .5, y: pts[k][1] * .3 + .5, visibility: 1 };
    const c = m.createPoseCompare(); const x = c.update(lm, her, 'check', 0); const cv = document.createElement('canvas'); cv.width = 600; cv.height = 800;
    d.drawPoseCompare(cv.getContext('2d'), cv, x, 0, {}); return { her: true, joints: x.rows.filter(r => r.cur != null).length, rows: x.rows.length, away: [...m.awayOf(her)].length, score: Math.round(x.score) };`);
  // Joints whose bones point at the phone in her pose, and the ankles from the front, are not judged by the picture (#1949): the rest are, and match.
  check('issue 1445: 骨架對齊比對 — her own pose compared with itself scores 100 on every joint it judges', i1445.her && i1445.joints >= 6 && i1445.score >= 99, i1445);
  // 「也換成它的」: 像教練 is its score in tenths, the hint and the voice its joint most off with its cue.
  const i1445b = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/watch/pose-compare.js' + v.search, v).href);
    const j = m.JOINTS[2], off = m.withCompare({ inFrame: 9 }, { score: 50, worst: { j, diff: 30 } }), on = m.withCompare({ inFrame: 9 }, { score: 100, worst: null }); return { off, on, cue: j.cue };`);
  check('issue 1445: 像教練 is its score (100 % → 9), the AI hint its joint most off with its cue', i1445b.on.match === 9 && i1445b.off.match === 5 && i1445b.off.worst?.advice === i1445b.cue, i1445b);
  const i1445c = await page(`const s = document.getElementById('hint-speech-interval'); return { options: [...(s?.options || [])].map(o => o.value), value: s?.value };`);
  check('issue 1445: the pose voice says its cue every 7 s by default; 10, 15, 20, 30 s stay to choose', i1445c.value === '7' && i1445c.options.join() === '7,10,15,20,30', i1445c);
  // 「改成理想骨架」: the green skeleton is the person's own build at her angles: who does her pose lies on it.
  const iIdeal = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/watch/pose-compare.js' + v.search, v).href);
    const her = { 0: [.5, .1], 11: [.42, .2], 12: [.58, .2], 13: [.36, .35], 15: [.33, .5], 14: [.64, .35], 16: [.67, .5], 23: [.45, .5], 24: [.55, .5], 25: [.45, .7], 27: [.45, .9], 26: [.55, .7], 28: [.55, .9] };
    const u = {}; for (const k in her) u[k] = [her[k][0], her[k][1]]; for (const [a, b] of m.LIMBS) if (u[a] && her[b]) u[b] = [u[a][0] + (her[b][0] - her[a][0]) * 1.25, u[a][1] + (her[b][1] - her[a][1]) * 1.25];
    const g = m.idealCoach(her, u); return { off: Math.max(...Object.keys(u).map(k => Math.hypot(g[k][0] - u[k][0], g[k][1] - u[k][1]))) };`);
  check('ideal skeleton: a person with longer arms and legs doing her pose lies on the green skeleton', iIdeal.off < 1e-6, iIdeal);
  // Issue 1464: 樹式 and 三角式 (standing, before the floor poses filmed from the side).
  const i1464 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/lesson/course.js' + v.search, v).href);
    const c = m.COURSES.find(x => x.name === '平衡與側伸課程'); return { course: c ? c.lessons.map(id => m.ALL_LESSONS[id]?.name) : null };`);
  check('issue 1464: 平衡與側伸課程 teaches 樹式 and 三角式', JSON.stringify(i1464.course) === JSON.stringify(['樹式', '三角式']), i1464);
  // 「開始做側面拍的地板四個」(issue 1464): in the app, the coach in 下犬式 turned to her side: hips highest, hands and feet on the mat.
  const iFloor = await page(`const THREE = await import('three'), { clone } = await import('three/addons/utils/SkeletonUtils.js'), v = new URL(document.querySelector('script[src*="app.js?v="]').src);
    const rig = await import(new URL('./coach/lesson/rig.js' + v.search, v).href), m = await import(new URL('./coach/lesson/course.js' + v.search, v).href);
    const c = clone(window.__yoga2Coach()), pose = rig.prepareStandingCoach(c); pose(0, 'reach'); c.updateMatrixWorld(true);
    const y = n => c.getObjectByName(n).getWorldPosition(new THREE.Vector3()).y, floor = y('LeftToeBase'), l = m.ALL_LESSONS['y1-down-dog'], [s, e] = l.holds[0];
    pose((s + e) / 2, l.id, l.motion((s + e) / 2)); c.updateMatrixWorld(true);
    const course = m.COURSES.find(x => x.name === '地板課程');
    return { hips: y('Hips') - floor, head: y('Head') - floor, hand: y('LeftHand') - floor, toe: y('LeftToeBase') - floor, turn: Math.round(m.coachTurn(l.motion((s + e) / 2)) * 180 / Math.PI), side: l.side,
      course: course ? course.lessons.map(id => m.ALL_LESSONS[id]?.name) : null };`);
  check('issue 1464: 地板課程 (貓牛式、嬰兒式、眼鏡蛇式、下犬式); in 下犬式 she turns 90°, hips highest, hands and feet on the mat',
    JSON.stringify(iFloor.course) === JSON.stringify(['貓牛式', '嬰兒式', '眼鏡蛇式', '下犬式']) && iFloor.side === true && iFloor.turn === 90 && iFloor.hips > iFloor.head + .3 && iFloor.hand < .08 && iFloor.toe < .08, iFloor);
  // 「口令，呼吸，都寫在下方文字」: every lesson has its 呼吸, and on the phone's full screen the second line is shown.
  const iBreath = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/lesson/course.js' + v.search, v).href);
    const none = Object.values(m.ALL_LESSONS).filter(l => !l.breath).map(l => l.name), cards = Object.values(m.ALL_LESSONS).filter(l => l.hold && l.muscle && l.caution && l.poseCue).length, el = document.getElementById('stage-hint-values');
    const was = document.body.classList.contains('practice-fullscreen'); document.body.classList.add('practice-fullscreen'); const prev = el.textContent; el.textContent = '呼吸：test'; const shown = getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    /* put back as it was: the app is always full screen (fullscreen.js only), and taking it off moved the lesson bar and 跳過 for every check after (issues 1434, 583 failed in 0.19.95's phone test) */
    el.textContent = prev; document.body.classList.toggle('practice-fullscreen', was); return { none, cards, shown, was };`);
  check('every lesson has 呼吸, the eight poses 建議保持・主要訓練・注意事項, and the second line shows on the full screen', iBreath.none.length === 0 && iBreath.cards === 9 && iBreath.shown, iBreath);
  check('the page is still full screen after that check (the app has no other mode)', (await page(`return document.body.classList.contains('practice-fullscreen');`)) === true, iBreath);
  { // Issue 1544: typing a report, the keyboard halves the window; the report's picture must still be the stage as the screen shows it.
    const shot = await page(`const stage=document.querySelector('.studio').getBoundingClientRect(),real=innerHeight,was=Object.getOwnPropertyDescriptor(window,'innerHeight');Object.defineProperty(window,'innerHeight',{get:()=>Math.round(real/2),configurable:true});try{const r=await window.__yoga2Capture({images:true});return {real,stage:{w:Math.round(stage.width),h:Math.round(stage.height)},shot:r.diagnostics.screenshot};}finally{Object.defineProperty(window,'innerHeight',was);}`);
    check('issue 1544: a report typed with the keyboard up shows the stage in its own shape (not squeezed)', shot.shot && Math.abs(shot.shot.width / shot.shot.height - shot.stage.w / shot.stage.h) < .01, shot);
    check('issue 1544: the window is as high as before that check', (await page(`return innerHeight`)) === shot.real, shot);
  }
  { // Issue 1575 (App Store 1.4.1): before a lesson starts the screen says it is not medical advice.
    const cue = await page(`return window.__safetySeen||null;`);
    check('issue 1575: the lesson panel has the not-medical-advice line before the lesson starts', /不是醫療建議/.test(cue?.line || '') && /開始/.test(cue.button), cue);
  }
  { // #1669: the 0.19.112 review's issues (#1585–#1600, #1627–#1637) as a person meets them on the web page.
    // Issue 1597: the page starts without jsDelivr (three.js, MediaPipe and html2canvas come from vendor/).
    const cdn = fullRequests.filter((r) => /cdn\.jsdelivr\.net/.test(r.url)).map((r) => r.url);
    check('issue 1597: nothing is asked of jsDelivr; the libraries come from the site itself', cdn.length === 0, cdn.slice(0, 3));
    // Issue 1598: the text follows the reader's size (rem from a 100 % root) and the page can be zoomed.
    const i1598 = await page(`const root=document.documentElement,was=root.style.fontSize,e=[...document.querySelectorAll('.view-tools button, #stage-hint, .stage-hint')].find(x=>x.getClientRects().length);
      const meta=document.querySelector('meta[name=viewport]')?.content||'',size=()=>e?parseFloat(getComputedStyle(e).fontSize):0,a=size();root.style.fontSize='20px';await sleep(100);const b=size();root.style.fontSize=was;await sleep(100);
      return {meta,what:e&&(e.id||e.className),a,b,back:size()};`);
    check('issue 1598: a bigger reader size makes the words bigger; the page may be zoomed', i1598.a > 0 && i1598.b / i1598.a > 1.15 && i1598.back === i1598.a && !/maximum-scale|user-scalable=no/.test(i1598.meta), i1598);
    // 「文字遠遠看不到」: the lesson's message is 16 px or more, the line under it 13, and nothing of the message is cut off.
    const cue = await page(`const m=document.getElementById('stage-hint-message'),v=document.getElementById('stage-hint-values'),size=e=>parseFloat(getComputedStyle(e).fontSize);return {text:m.textContent,shown:m.getClientRects().length>0,size:size(m),under:size(v),cut:m.scrollHeight>m.clientHeight+2};`);
    check('the lesson\'s message can be read from the mat: 16 px or more, whole', cue.size >= 16 && cue.under >= 13 && !(cue.shown && cue.cut), cue);
    // Issue 1599: the buttons on the screen are 44 px at least.
    const i1599 = await page(`return [...document.querySelectorAll('.studio-actions button, .view-tools button')].filter(b=>b.getClientRects().length).map(b=>({id:b.id||b.textContent.trim().slice(0,8),h:Math.round(b.getBoundingClientRect().height)}));`);
    check('issue 1599: every button in the top bar is at least 44 px high (the view buttons too)', i1599.length > 0 && i1599.every((b) => b.h >= 44), i1599);
    // Issue 1600: 「減少動態效果」 on the phone: what moves on the page jumps, it does not slide.
    // The scene fade (.level-fade, 0.25 s) is measured with and without it: without, it slides; with, it jumps.
    const fade = `const e=document.querySelector('.level-fade');await sleep(100);return {reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,transition:e&&getComputedStyle(e).transitionDuration};`;
    const i1600a = await page(fade);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const i1600 = await page(fade);
    await send('Emulation.setEmulatedMedia', { features: [] });
    check('issue 1600: with 減少動態效果 the page knows it and the scene fade jumps instead of sliding', !i1600a.reduce && parseFloat(i1600a.transition) >= 0.1 && i1600.reduce && parseFloat(i1600.transition) < 0.01, { without: i1600a, with: i1600 });
    // Not a browser step here, and where each is tested instead:
    //  1585 controls under the full-screen 3D: npm run test:settings-layout (every menu button can be pressed), tests/fullscreen-tools.test.js.
    //  1586 a 6 GB iPhone's memory: a phone's, tests/native-llm.test.js.   1587 the camera after a pose error: tests/camera-session.test.js.
    //  1588 a refused permission: refusing in this Chrome would refuse it for every later check; tests/permission-help.test.js runs the flow (#1707).
    //  1589 iPad and the oldest iPhone: devices (Avatar agent).   1590 a cancelled AI answer: no AI model here, tests/litert-web.test.js.
    //  1591/1592 diagnostics and the face model's pace: tests/runtime-log.test.js, tests/face-when-listening.test.js.
    //  1593 a phone's shadow size: the renderer's settings, tests/shadow-quality.test.js.   1594 per-frame objects: not seen from outside.
    //  1595 network timeouts, 1596 the model's sha256: tests/net-timeout.test.js, tests/model-sha256.test.js (no model download here).
    //  1627–1637 the Android app's voice, echo, audio focus and WebView: the Android app only (Agent 2), tests/android-voice.test.js,
    //  tests/app-shims.test.js, tests/pcm-ring.test.js, tests/phone-call.test.js, tests/speech-length-android.test.js, tests/own-mic-retry.test.js.
  }
  // 「完美骨架的每段長度…要記錄，好debugging」: the shipped comparison logs each limb once a second, for the debug bundle.
  const iLen = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/watch/pose-compare.js' + v.search, v).href);
    const P = {0:[.5,.08],11:[.42,.18],12:[.58,.18],13:[.40,.34],14:[.60,.34],15:[.41,.50],16:[.59,.50],19:[.41,.56],20:[.59,.56],23:[.45,.48],24:[.55,.48],25:[.45,.68],26:[.55,.68],27:[.45,.88],28:[.55,.88],31:[.43,.92],32:[.57,.92]};
    const lm = Array.from({ length: 33 }, (_, i) => P[i] ? { x: P[i][0], y: P[i][1], visibility: .9 } : null), coach = []; for (const i in P) coach[i] = [P[i][0], -P[i][1], 0];
    const c = m.createPoseCompare({ now: () => 0 }); for (let t = 0; t <= 3000; t += 500) c.update(lm, coach, 'k', t, 1);
    const d = c.diagnostics; return { rows: d.lengthLog?.length, limbs: d.limbs?.length, spread: d.lengthSpread?.ideal?.length };`);
  check('the ideal skeleton\'s limb lengths are logged once a second for debugging', iLen.rows === 4 && iLen.limbs === 12 && iLen.spread === 12, iLen);
  // Issues 1484, 1486, 1487, 1488 (the person's reports on the iPhone, 2026-12-21): in the app's coach, 三角式 keeps both
  // feet on the floor; 樹式's lifted foot is on the inner standing thigh, toes down; in 下犬式 and 眼鏡蛇式 the palms lie flat.
  const iShapes = await page(`const THREE = await import('three'), { clone } = await import('three/addons/utils/SkeletonUtils.js'), v = new URL(document.querySelector('script[src*="app.js?v="]').src);
    const rig = await import(new URL('./coach/lesson/rig.js' + v.search, v).href), m = await import(new URL('./coach/lesson/course.js' + v.search, v).href);
    const c = clone(window.__yoga2Coach()), pose = rig.prepareStandingCoach(c); pose(0, 'reach'); c.updateMatrixWorld(true);
    const at = n => c.getObjectByName(n).getWorldPosition(new THREE.Vector3()), floor = at('LeftFoot').y, mid = id => { const l = m.ALL_LESSONS[id], [s, e] = l.holds[0], t = (s + e) / 2; pose(t, id, l.motion(t)); c.updateMatrixWorld(true); return l.motion(t); };
    mid('y1-triangle'); const feet = Math.round(Math.max(Math.abs(at('LeftFoot').y - floor), Math.abs(at('RightFoot').y - floor)) * 1000) / 10;
    const tr = mid('y1-tree').tree, up = tr.left > tr.right ? 'Left' : 'Right', st = up === 'Left' ? 'Right' : 'Left';
    const tree = { aboveKnee: at(up + 'Foot').y > at(st + 'Leg').y + .1, atThigh: Math.hypot(at(up + 'Foot').x - at(st + 'UpLeg').x, at(up + 'Foot').z - at(st + 'UpLeg').z) < .22 /* as tests/rig-2.test.js: at .14 the sole was 6.7 cm inside the standing leg (issue 1820) */, toesDown: at(up + 'ToeBase').y < at(up + 'Foot').y - .05 };
    const flat = {}; for (const id of ['y1-down-dog', 'y1-cobra']) { mid(id); flat[id] = Math.round(Math.max(...['Left', 'Right'].map(s => Math.abs(at(s + 'HandIndex1').y - at(s + 'HandPinky1').y))) * 1000) / 10; }
    return { feet, tree, flat };`);
  check('issues 1484, 1486, 1487, 1488: 三角式 feet on the floor, 樹式 foot on the inner thigh toes down, floor palms flat',
    iShapes.feet < 1 && iShapes.tree.aboveKnee && iShapes.tree.atThigh && iShapes.tree.toesDown && iShapes.flat['y1-down-dog'] < 2.5 && iShapes.flat['y1-cobra'] < 2.5, iShapes);
  // Issue 1482 「聲音斷斷續續」: the shipped speaker waits after cutting a line and says again a line that ended unsaid.
  const i1482 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), sp = await import(new URL('./devices/sound-out/speaker.js' + v.search, v).href);
    const said = [], timers = []; let speaking = false; const synthesis = { get speaking() { return speaking; }, pending: false, cancel() { speaking = false; }, speak(u) { said.push(u); }, getVoices: () => [], resume() {} };
    const p = { synthesis, Utterance: class { constructor(t) { this.text = t; } }, epoch: 1, timer: (f, ms) => { timers.push([f, ms]); return timers.length; }, cancelTimer() {}, audioEnabled: () => true, getActivation: () => ({ hasBeenActive: true }), echo: { remember() {}, expire() {} },
      onSpeaking() {}, onReply() {}, onAudioState() {}, onSpeechEnd() {}, onSpeechError() {}, onFailure() {}, emit() {}, listen() {}, scheduleListen() {}, refreshListeningAfterOutput() {}, finishInput() {}, cancelInput() {}, nextTurn() {} };
    const s = new sp.Speaker(p); s.speak('一', { kind: 'guidance' }); said[0].onstart(); s.speak('口令二', { kind: 'guidance' });
    const queued = said.length === 1 && s.queuedKind === 'guidance'; said[0].onend(); const next = said.at(-1).text === '口令二';
    said.at(-1).onstart(); s.speak('二', { kind: 'reply' });
    const waited = said.at(-1).text === '口令二' && timers.some(([, ms]) => ms === sp.SPEECH_SETTLE_MS); timers.find(([, ms]) => ms === sp.SPEECH_SETTLE_MS)[0]();
    said.at(-1).onend(); const before = said.length; timers.filter(([, ms]) => ms === sp.SPEECH_SETTLE_MS).at(-1)[0]();
    return { queued, next, waited, again: said.length === before + 1 && said.at(-1).text === '二' };`);
  check('issue 1482: a course line waits for the one being said; a reply that cuts one waits a moment; one that ended unsaid is said again', i1482.queued && i1482.next && i1482.waited && i1482.again, i1482);
  // 「雙手向上，手掌朝內，不是朝外」: in 站姿上舉伸展 her palms face each other (the hand's own side, from its knuckles).
  const iPalms = await page(`const THREE = await import('three'), { clone } = await import('three/addons/utils/SkeletonUtils.js'), v = new URL(document.querySelector('script[src*="app.js?v="]').src);
    const rig = await import(new URL('./coach/lesson/rig.js' + v.search, v).href), c = clone(window.__yoga2Coach()), pose = rig.prepareStandingCoach(c); pose(8, 'reach'); c.updateMatrixWorld(true);
    const at = n => c.getObjectByName(n).getWorldPosition(new THREE.Vector3()), out = {};
    for (const [side, sign] of [['Left', 1], ['Right', -1]]) { const w = at(side + 'Hand'), f = at(side + 'HandMiddle1').sub(w).normalize(), k = at(side + 'HandIndex1').sub(at(side + 'HandPinky1')); k.addScaledVector(f, -k.dot(f)).normalize();
      const n = f.clone().cross(k).multiplyScalar(sign).normalize(), inv = c.getWorldQuaternion(new THREE.Quaternion()).invert(); out[side] = Math.round(n.applyQuaternion(inv).x * -sign * 100) / 100; }
    return out;`);
  check('「雙手向上，手掌朝內」: in 站姿上舉伸展 both palms face each other', iPalms.Left > .8 && iPalms.Right > .8, iPalms);
  // 「及時的分數就一個：像教練」「吻合度、保持秒數、曲線和提示框，都在下面文字」「時間軸的分數也是做完給的」.
  const iWords = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/watch/pose-compare.js' + v.search, v).href);
    return { live: m.compareText('左手肘伸直。', { score: 70, held: 1 }), done: m.finishedText(m.tally([90, 90, 90], 2), '山式') };`);
  check('the words under the camera: 吻合 and 保持 while doing, the curve after the move', /（吻合 70%・保持 1\.0 秒）$/.test(iWords.live) && /^山式做完：.*█/.test(iWords.done), iWords);
  // Issue 1434 「除錯的還在？可是camera 關閉」: the camera turned off closes it; on again, open.
  const i1434 = await page(`const $=id=>document.getElementById(id), d=()=>window.__yoga2Camera?.()?.debugView||{}, sleep=ms=>new Promise(r=>setTimeout(r,ms)); $('camera-toggle').click(); for(let i=0;i<30&&d().shown;i++)await sleep(100); const off=d(); $('camera-toggle').click(); for(let i=0;i<80&&!d().shown;i++)await sleep(100); return {off, on:d()};`);
  check('issue 1434: in a lesson the camera off closes the camera/skeleton view, on again opens it', i1434.off.shown === false && i1434.on.shown === true, i1434);
  // Issue 1433 (「Crash」): the bundle says how the page began (the browser's navigation type) and who reloaded it.
  const i1433 = await page(`const ev=(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>e.type==='app-start').pop()||null; return ev;`);
  check('issue 1433: the bundle records how the page began (navigate, reload, ...) and who reloaded it', Boolean(i1433 && i1433.code && i1433.code !== 'unknown' && i1433.source), i1433);
  // Issue 1428 「Camera 開，麥克風開或關，camera 關，麥克風就關」: the microphone's button turns the microphone alone, then back.
  const i1428 = await page(`const $=id=>document.getElementById(id), look=id=>$(id)?.dataset.look, sleep=ms=>new Promise(r=>setTimeout(r,ms)); const before={camera:look('camera-toggle'),mic:look('mic-toggle')};
    $('mic-toggle').click(); await sleep(400); const off={camera:look('camera-toggle'),mic:look('mic-toggle')}; $('mic-toggle').click(); await sleep(400); return {before,off,after:{camera:look('camera-toggle'),mic:look('mic-toggle')}};`);
  check('issue 1428: the microphone turns off alone, the camera stays on, and it turns back on', i1428.off.mic === 'off' && i1428.off.camera !== 'off' && i1428.after.mic !== 'off' && i1428.after.camera === i1428.before.camera, i1428);
  check('levels numbered, 第 1 關 is the 瑜伽館', practice.levels[0] === `1 ${hall?.name}` && practice.levels.length === order.length, practice.levels);
  // 做動作: the course in the hall runs (its clock moves), then pauses.
  // 「好了我們繼續吧」 above lets the course go on once her last answer is said: with a short answer it runs already here (0.20.49, OnePlus), so it is paused first.
  const course = await page(`${H} const clock=()=>document.getElementById('stage-lesson')?.textContent||''; const lead=document.getElementById('play-label');
    if(lead?.textContent==='暫停課程'){document.getElementById('play').click(); await sleep(500);} const before=clock();
    document.getElementById('play').click(); await sleep(8000); const during=clock(), label=document.getElementById('play-label')?.textContent;
    document.getElementById('play').click(); await sleep(500);
    return {before,during,label,after:document.getElementById('play-label')?.textContent};`);
  check('in the hall: 開始帶練 runs the course', course.before !== course.during && course.label === '暫停課程', course);

  // Issues: every fixed issue adds its case here, done the way a person does it (CLAUDE.md 「改程式」).
  // Issues 483, 491: the coach's wrists have no notch or step (「手腕不正常」「不是很順」「這隻手也歪歪的」), measured
  // on the model the page serves: how far any slice of either wrist's outline sits in from its neighbours 2 cm away.
  const wrist = wristNotches(await loadCharacter(join(root, 'public/models/luna-v2.glb')));
  check('issues 483, 491: neither wrist\'s outline dips more than 4 mm', wrist.Left.mm < 4 && wrist.Right.mm < 4, wrist);
  // The person, 2026-12-14: 「腹部那邊要瘦一點」, then the goal 「把她變成20歲」 (「教練有點老、身材也不好」): the belly's depth,
  // the hips' and a calf's width, as shares of her height, on the model the page serves.
  const coachPath = join(root, 'public/models/luna-v2.glb');
  const shape = await loadCharacter(coachPath); const slim = { belly: bellyDepth(shape), ...slimness(shape) };
  check('the coach is slim: belly under 11.5 %, hips under 21.5 %, calf under 5.3 % of her height', slim.belly < .115 && slim.hips < .215 && slim.calf < .053, slim);
  check('「背部太厚」: the upper back under 1.5 % of her height behind the small of the back', slim.back < .015, slim.back);
  // The person, 2026-12-14: 「正面的耳朵不夠漂亮」: the ears do not stand out past the face by more than 13 %.
  const ear = earSpread(shape); check('the ears stay close to the head (under 1.13 of the face\'s width)', ear < 1.13, ear);
  // The person, 2026-12-14: 「手的形狀不順，特別是做動作的時候」: the forearm's outline under 0.89 of the upper arm's.
  const arms = armBumps(shape); check('the arms are even: forearm under 0.89 of the upper arm, no bump over 5.5 mm', ['Left', 'Right'].every(k => arms[k].forearm < .89 && arms[k].mm < 5.5), arms);
  // The person, 2026-12-14: 「要有彎曲的看」: the elbow's skin goes from the upper arm to the forearm evenly.
  const elbow = elbowBlend(shape); check('the elbows bend round: an even hand-over across the joint', ['Left', 'Right'].every(k => elbow[k].after < .88 && Math.abs(elbow[k].before + elbow[k].after - 1) < .08), elbow);
  // The person, 2026-12-14: 「手臂不是圓形」: the upper arm's section, front to back over up and down, near 1.
  const sect = armSection(shape); check('the upper arms are round in section (0.87 to 1.15)', ['Left', 'Right'].every(k => sect[k].ratio < 1.15 && sect[k].ratio > .87), sect);
  // The coach's GLB is OK (docs/COACH_GLB_OK.md): every rule the mesh can answer, in one list.
  const notOk = coachOk(shape, await readFile(coachPath)).filter(r => !r.ok); check('the coach\'s GLB is OK (docs/COACH_GLB_OK.md)', notOk.length === 0, notOk);
  // Issue 488: the top is a racerback (「衣服很奇怪」): no flaps of it on the back's sides, measured on the GLB the
  // page serves, its texture decoded by the browser.
  const i488 = await page(`${H} const f=${backFlaps.toString()}; const res=await fetch(new URL(document.documentElement.dataset.modelUrl||'./models/luna-v2.glb',location.href).href.split('?')[0]+'?check=1'); if(!res.ok) throw new Error('the coach GLB: HTTP '+res.status); const glb=await res.arrayBuffer();
    return await f(glb, async d=>{const bm=await createImageBitmap(new Blob([d],{type:'image/jpeg'})); const c=new OffscreenCanvas(bm.width,bm.height), x=c.getContext('2d'); x.drawImage(bm,0,0); return {width:bm.width,height:bm.height,data:x.getImageData(0,0,bm.width,bm.height).data};});`);
  check('issue 488: no flaps of the top on the back\'s sides', i488 && i488.points > 200 && i488.topShare < .15, i488);
  check('the top\'s hem is level and under the bust\'s fold (front and back within 5 mm, at 1.073 m or lower)', i488 && i488.hemFront < 1.073 && i488.hemBack < 1.073 && Math.abs(i488.hemFront - i488.hemBack) < .005, i488);
  // Issue 219: no 重試聲音 button on screen; saying 重試聲音 still works.
  const i219 = await page(`${H} const $=id=>document.getElementById(id); $('voice-reply').textContent='';
    $('voice-input').value='重試聲音'; $('voice-form').requestSubmit(); await until(()=>$('voice-reply').textContent,8000);
    return {button:shown('#audio-retry'),reply:$('voice-reply').textContent.slice(0,40)};`);
  check('issue 219: no 重試聲音 button; the voice command still works', !i219.button && !/沒有出現/.test(i219.reply), i219);
  // Issue 285: the coach skeleton's shoulders on the shoulder top, the neck above them (an arc).
  const i285 = await page(`${H} const t=document.getElementById('coach-skeleton-toggle'); t.checked=true; t.dispatchEvent(new Event('change')); await sleep(800);
    const s=window.__yoga2CoachSkeleton?.(); t.checked=false; t.dispatchEvent(new Event('change'));
    // neck: how far point 33 is from the line through the shoulders, on the head's side (a side bend tilts that
    // line, so the high shoulder may be above the neck base; it is still an arc).
    const P=s&&s.points, side=(p)=>{const [a,b]=[P[11],P[12]], dx=b[0]-a[0], dy=b[1]-a[1], n=Math.hypot(dx,dy)||1; return ((p[0]-a[0])*dy-(p[1]-a[1])*dx)/n;};
    return s&&{l:P[11][1]-s.arms.left[1],r:P[12][1]-s.arms.right[1],neck:Math.sign(side(P[0]))*side(P[33])};`);
  check('issue 285: coach skeleton shoulders above the arm joints, neck above the shoulders', i285 && i285.l > .03 && i285.r > .03 && i285.neck > .02, i285);
  // Issue 1498, 受力點和肌肉 (coach/body/marks.js): in the lesson her feet carry her weight and it is drawn; the switch takes it away and brings it back.
  const marks = await page(`${H} const t=document.getElementById('body-marks-toggle'), sum=()=>Object.values(window.__yoga2BodyMarks?.()?.loads||{}).reduce((a,b)=>a+b,0);
    await until(()=>sum()>80,8000); const on=sum(); t.checked=false; t.dispatchEvent(new Event('change')); await until(()=>sum()===0,4000); const off=sum(); t.checked=true; t.dispatchEvent(new Event('change')); await until(()=>sum()>80,8000); return {on,off,again:sum()};`);
  check('issue 1498: load points and working muscles are drawn on her in the lesson, and the menu\'s switch hides them', marks && marks.on > 80 && marks.off === 0 && marks.again > 80, marks);
  // Issue 1871: 「現在用力」 names the person's own side: she faces them, so a muscle drawn on her left is their right.
  const i1871 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), {effortText} = await import(new URL('./coach/body/effort.js' + v.search, v).href);
    const r={muscles:[{joint:'左髖',muscle:'臀中肌',percent:50,level:'重'}]}; return [effortText(r,{mirrored:true}),effortText(r)];`);
  check('issue 1871: 現在用力 is said on the person\'s own side in a mirrored lesson', /右髖/.test(i1871[0]) && /左髖/.test(i1871[1]), i1871);
  // Issue 1906: 戰士一式 changes sides through her feet together, 嬰兒式 has the knees apart, and the mat lies across for a wide stand.
  // The whole lesson is looked at (36 s): when she changes is the lesson's own business.
  const i1906 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), {coachMotionAt, matAcross} = await import(new URL('./coach/lesson/course.js' + v.search, v).href);
    let last = null, least = 9; for (let t = 0; t < 36; t += 1/30) { const l = coachMotionAt('y1-warrior-1', t).lunge; if (last && last.front !== l.front) least = Math.min(least, Math.max(last.stride, l.stride)); last = l; }
    return {change: least, knees: coachMotionAt('y1-child', 30).floor.knees, across: matAcross('y1-warrior-2'), along: matAcross('reach')};`);
  check('issue 1906: a lunge changes sides with her feet together, 嬰兒式 has the knees apart, a wide stand has the mat across', i1906 && i1906.change < .1 && i1906.knees > 10 && i1906.across === true && i1906.along === false, i1906);
  // Issue 219: the 聲音 button is the person's: off, remembered, back on.
  // Issue 219 / #1712: the 聲音 button is the person's: off, remembered, back on. Its aria-pressed has one writer
  // (flow/default-media.js): pressed is 「on」 (the wish, and sound not refused); off is never pressed. Each step waits
  // for the button to settle, not a fixed 300 ms (the last writer used to win, so a fixed wait read either).
  const i219b = await page(`${H} const b=document.getElementById('sound-toggle'); const st=()=>({pressed:b.getAttribute('aria-pressed'),look:b.dataset.look,text:b.textContent.trim(),kept:localStorage.getItem('yoga2.sound.wish.v1')});
    const settled=s=>s.pressed===String(s.look==='on');
    const before=st(); b.click(); await until(()=>{const s=st();return s.text==='聲音：關'&&settled(s);},3000); const off=st();
    b.click(); await until(()=>{const s=st();return s.text==='聲音：開'&&settled(s);},3000); return {before,off,on:st()};`);
  const i219ok = (s) => s.pressed === String(s.look === 'on');
  check('issue 219: 聲音 button turns sound off (remembered) and back on; pressed follows its one look (#1712)', i219b.before.text === '聲音：開' && i219b.off.text === '聲音：關' && i219b.off.look === 'off' && i219b.off.pressed === 'false' && i219b.off.kept === 'off' && i219b.on.text === '聲音：開' && i219b.on.look !== 'off' && i219ok(i219b.before) && i219ok(i219b.on), i219b);
  // Issue 241 (in the hall): the wheel / pinch zooms the coach view, a double tap puts it back.
  const box = await page(`const r=document.querySelector('#viewport canvas').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};`);
  // Closer than her whole body is allowed, to twice as close (the person, 2026-12-14: 「都可以再zoom in 一點，之前是怕圖不漂亮」;
  // it was not allowed at all, issue 341, while the model's details looked ugly up close).
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x, y: box.y, deltaX: 0, deltaY: -300 });
  const closer = await page(`await new Promise(r=>setTimeout(r,300)); return window.__yoga2Gestures?.();`);
  // 2026-12-19 「統一成一套規則」: no nearer than her face as from 1.2 m with the town's lens, as everywhere (the hall's 12° lens: about a quarter of its own distance).
  check('zooming in comes closer than her whole body, no nearer than the one rule allows', closer < 1 && closer >= .2, { closer });
  // Read while she is zoomed in: since zooming in is allowed, a wheel out after it comes back to exactly 1, which
  // is what this used to measure (it zoomed out because zooming in did nothing then).
  const zoomed = closer;
  const heldBy = await page(`return window.__yoga2Framing?.()?.personZoom;`);
  // The two taps are sent together, not one round trip at a time: a busy page made them more than 300 ms apart.
  await Promise.all([0, 1].flatMap(() => [send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] }), send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })]));
  const reset = await page(`await new Promise(r=>setTimeout(r,300)); return window.__yoga2Gestures?.();`);
  // The framing takes the zoom on its next frame: with the camera on (2026-12-20) a frame took longer than the 300 ms above.
  const backTo = await page(`for(let i=0;i<50&&window.__yoga2Framing?.()?.personZoom!==1;i++)await new Promise(r=>setTimeout(r,100)); return window.__yoga2Framing?.()?.personZoom;`);
  // What the fingers did, from the run log (the stress run, 2026-12-15: one double tap in eleven was not seen as one).
  const touches = reset === 1 ? null : await page(`return (JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>e.type==='touch').slice(-4).map(e=>[e.phase,e.code]);`);
  check('issue 241: zoom the coach in the hall, double tap puts it back', zoomed != null && zoomed !== 1 && reset === 1, { zoomed, reset, ...(touches ? { touches } : {}) });
  check('issue 305: in the hall the person zoom is added to auto-framing (recorded); double tap sets it back to 1', heldBy != null && heldBy !== 1 && backTo === 1, { personZoom: heldBy, afterDoubleTap: backTo });
  // Issues 250 / 251: 回報問題's notice shows under the pressed button (here with the report service unreachable, so nothing is posted).
  const i250 = await page(`${H} const real=window.fetch; window.fetch=(u,o)=>/report-url|trycloudflare|\\/report/.test(String(u))?Promise.reject(new TypeError('offline (test)')):real(u,o);
    try{ const b=document.getElementById('report-problem'), note=document.getElementById('report-note');
      note.value=''; b.click(); await sleep(300); const asked=/一行說明/.test(document.getElementById('report-status').textContent), required=note.required&&note.getAttribute('aria-invalid')==='true'&&/還沒送出/.test(document.getElementById('report-status').textContent)&&shown('.report-notice');
      note.value='full test 回報（不會送出）'; b.click(); const n=document.querySelector('.report-notice'); await until(()=>n.classList.contains('in-place')&&/沒有開|失敗|不能/.test(document.getElementById('report-status').textContent),20000);
      return {asked,required,inPlace:n.classList.contains('in-place'),afterButton:n.previousElementSibling===b,shown:shown('.report-notice'),status:document.getElementById('report-status').textContent.slice(0,40)}; }
    finally{ window.fetch=real; document.getElementById('report-dismiss')?.click(); }`);
  check('issue 297: 回報問題 asks for a one-line description first', i250.asked, i250);
  check('issue 348: without the line nothing is sent; the box is marked and the reminder stays in view', i250.required, i250);
  check('issue 250: 回報問題 says what happened right under the button', i250.inPlace && i250.afterButton && i250.shown, i250);
  // The stand-in host has a name the app takes (only the two tunnels' names, issue 2080), its first part a letter longer than DNS allows, so that it is
  // nobody's: the page keeps the address, and what it asks later, without the stand-in, goes nowhere.
  const STAND_IN = `https://${'t'.repeat(64)}.trycloudflare.com`;
  // Issue 297 (second ask): 回報問題 sends one picture of the screen at the press, drawn without the
  // camera image (the camera is on here, a fake device), and no camera.png. The server is stubbed.
  const i297 = await page(`${H} const real=window.fetch; let body=null;
    window.fetch=async(u,o)=>{u=String(u); if(/report-url/.test(u))return new Response(JSON.stringify({content:btoa(JSON.stringify({url:'${STAND_IN}'}))}));
      if(u.startsWith('${STAND_IN}/api/status'))return new Response(JSON.stringify({ready:true})); // the host is asked first whether it answers (v0.18.100, two addresses)
      if(u.startsWith('${STAND_IN}/'))return (body=new Uint8Array(await o.body.arrayBuffer()), new Response(JSON.stringify({url:'https://github.com/WangChengYeh/Yoga2/issues/1'})));
      return real(u,o);};
    try{ const cameraOn=Boolean(document.getElementById('camera-video')?.srcObject); document.getElementById('report-note').value='full test 297';
      document.getElementById('report-problem').click(); await until(()=>body||/回報成功|尚未完成/.test(document.getElementById('report-status').textContent),30000);
      let bin=''; for(const b of body||[])bin+=String.fromCharCode(b); return {cameraOn,zip:btoa(bin),status:document.getElementById('report-status').textContent.slice(0,30)}; }
    finally{ window.fetch=real; document.getElementById('report-dismiss')?.click(); }`);
  {
    const zip = Buffer.from(i297.zip || '', 'base64'), at = zip.indexOf(Buffer.from('scene.png')), png = at < 0 ? null : zip.subarray(zip.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]), at), zip.indexOf(Buffer.from('IEND'), at) + 8);
    if (png) await writeFile(join(out, 'issue-297-report-scene.png'), png);
    check('issue 297: 回報問題 sends the screen picture without the camera (scene.png, no camera.png)', i297.cameraOn && Boolean(png?.length) && !zip.includes(Buffer.from('camera.png')), { cameraOn: i297.cameraOn, scene: png?.length || 0, camera: zip.includes(Buffer.from('camera.png')), status: i297.status });
  }
  // Issue 297 (third ask): the line can be said: 「回報問題」, then the next sentence.
  const i297v = await page(`${H} const $=id=>document.getElementById(id), real=window.fetch; let note=null;
    window.fetch=async(u,o)=>{u=String(u); if(/report-url/.test(u))return new Response(JSON.stringify({content:btoa(JSON.stringify({url:'${STAND_IN}'}))}));
      if(u.startsWith('${STAND_IN}/api/status'))return new Response(JSON.stringify({ready:true})); // the host is asked first whether it answers (v0.18.100, two addresses)
      if(u.startsWith('${STAND_IN}/'))return (note=decodeURIComponent(o.headers['X-Report-Note']||''), new Response(JSON.stringify({url:'https://github.com/WangChengYeh/Yoga2/issues/1'})));
      return real(u,o);};
    try{ const say=async t=>{$('voice-reply').textContent='';$('voice-input').value=t;$('voice-form').requestSubmit();await until(()=>$('voice-reply').textContent,8000);return $('voice-reply').textContent;};
      const asked=await say('回報問題'); const back=await say('教練不見了'); if(note!==null)return {asked,back,note:'sent before 「對」'}; const done=await say('對'); await until(()=>note!==null,30000);
      return {asked:asked.slice(0,30),done:done.slice(0,30),note}; }
    finally{ window.fetch=real; $('report-dismiss')?.click(); }`);
  check('issue 297: 回報問題 by voice asks what happened and sends the next sentence as the line', /發生什麼事/.test(i297v.asked) && i297v.note === '教練不見了', i297v);

  // 2. Out of the hall: she comes out of its door onto the map.
  const out1 = await page(`${H} document.getElementById('play-mode').click(); await until(()=>document.documentElement.dataset.playMode==='on',8000); await sleep(1500);
    return {play:document.documentElement.dataset.playMode,top:top(),bar:bar(),me:me(),phase:L.state.phase};`);
  const hs = spots.get(hall.id);
  check('離開瑜伽館: on the map', out1.play === 'on' && out1.phase === 'map');
  check('離開瑜伽館: she stands at the 瑜伽館 door', Math.hypot(out1.me.x - doorFront(hs).x, out1.me.z - doorFront(hs).z) < 1.5, out1.me);
  check('map: top button 進入瑜伽館, no course bar', out1.top === '進入瑜伽館' && !out1.bar, out1);
  await shot('map');
  // Issue 241: after she walks off, the person's drag turns the camera around her.
  // Wait until she has stopped and the street shot has settled: the camera follows her while she walks.
  await page(`${H} await T.call('walk',{direction:'right',distance_cm:400}); await sleep(1000); await until(()=>!T.state.doing&&!T.state.busy,20000);
    // The camera stands still over her: by looking, not by a time (1.5 s was too short on a busy Mac: it was still 1.4 m behind her).
    await until(()=>{ const v=T.cameraView().target, m=me(); return Math.hypot(v[0]-m.x,v[2]-m.z)<.05; },30000); await sleep(500);`);
  const touch = (type, x, y) => send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const before = await page(`${H} const v=T.cameraView(); return {target:v.target,distance:+T.state.cameraDistance.toFixed(2)};`);
  await touch('touchStart', 200, 600); for (let k = 1; k <= 6; k++) await touch('touchMove', 200 + k * 12, 600 + k * 3); await touch('touchEnd');
  const i241 = await page(`${H} await sleep(1500); const v=T.cameraView(); return {me:me(),target:v.target,shot:T.state.shot,distance:+T.state.cameraDistance.toFixed(2),camera:T.state.camera,adjust:T.state.adjust,set:(window.__yoga2PlayTimeline?.()||[]).filter(e=>/camera/.test(e.event)).slice(-4).map(e=>[e.event,e.adjust?.turnDeg,e.horizontalDeg,e.shot])};`);
  check('issue 241: a drag after she walks pivots the camera on her', Math.hypot(i241.target[0] - i241.me.x, i241.target[2] - i241.me.z) < .3, i241);
  check('issue 305: after the drag the program keeps the camera where the person put it (same pivot and distance), their adjustment recorded', i241.shot === 'street' && i241.adjust && Math.hypot(i241.target[0] - before.target[0], i241.target[2] - before.target[2]) < .05 && Math.abs(i241.distance - before.distance) < .05, { before, after: i241 });
  check('issue 305: the camera is recorded as her horizontal angle, height angle and distance', Number.isFinite(i241.camera?.horizontalDeg) && Number.isFinite(i241.camera?.heightDeg) && i241.camera?.distance > 0, i241.camera);
  await shot('issue-241-drag');
  // 2026-12-13 (the person on 夜市格鬥: 「聲音都已經開啟，表演就直接有聲音」): after the person's taps (above)
  // the sound runs on Web Audio, so a show's music needs no tap and no 開啟聲音 button.
  const soundCtx = await page(`return window.__yoga2SoundContext?.();`);
  check('show sound: after a tap the music runs on Web Audio (no 開啟聲音 needed)', soundCtx === 'running', soundCtx);
  // Issue 336: typing in a text box must not zoom the iPhone page: 16px boxes (Safari zooms only for smaller). #1598: the reader may zoom.
  const i336 = await page(`return {meta:document.querySelector('meta[name=viewport]').content,sizes:['report-note','voice-input'].map(id=>{const e=document.getElementById(id);return e?parseFloat(getComputedStyle(e).fontSize):null;})};`);
  check('issue 336: text boxes are 16px or more, so typing does not zoom the page; the reader can zoom (#1598)', !/maximum-scale|user-scalable=no/.test(i336.meta) && i336.sizes.every(n => n == null || n >= 16), i336);
  // Issue 337: with no tap since the page loaded a show waits for 點一下開始表演 (its sound would be lost);
  // after a tap (this page has had them) it starts at once.
  const i337 = await page(`${H} return {noTap:L.showNeedsTap({audio:true,tapped:false,context:'none'}),tapped:L.showNeedsTap({audio:true,tapped:true,context:'none'}),waiting:L.showWaitsForTap};`);
  // Issue 337 (「放完音樂為什麼要關閉？下次進來又要再點」): stopped by the phone, the music starts again by itself when something is
  // to be played (each show's sound probe below), and not before (issues 783, 784: it took the sound from her voice).
  const i337b = await page(`await window.__yoga2SoundPause?.(); await new Promise(r=>setTimeout(r,1500)); return window.__yoga2SoundContext?.();`);
  check('issues 783/784: with nothing to play, a paused sound is left alone', i337b === 'suspended', i337b);
  check('issue 337: a show waits for the first tap only when there has been none', i337.noTap === true && i337.tapped === false && i337.waiting === false, i337);
  // Issue 343: while the … menu is open the lesson pauses and the 3D takes no touch; closing resumes it.
  const i343 = await page(`${H} const m=document.getElementById('practice-settings'); document.getElementById('play').click(); await sleep(800);
    const before=document.getElementById('play-label')?.textContent; m.open=true; await sleep(400); const open=document.getElementById('play-label')?.textContent;
    m.open=false; await sleep(400); const closed=document.getElementById('play-label')?.textContent; document.getElementById('play').click(); await sleep(300);
    return {before,open,closed};`);
  check('issue 343: opening the … menu pauses the lesson, closing it resumes', i343.before === '暫停課程' && i343.open !== '暫停課程' && i343.closed === '暫停課程', i343);
  // Issue 578, one answer to 「does the lesson go on」 (tests/lesson-after-pause.test.js has every way): 「暫停」 asked for in the menu
  // stays when it is closed; 「繼續」 on the bar, pressed with the menu open, goes on and stays on (a press, then its click).
  const i578m = await page(`${H} const m=document.getElementById('practice-settings'), go=document.getElementById('stage-play'), on=()=>window.__yoga2CourseActions().at(-1)?.playing;
    const press=()=>{ go.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); return sleep(120).then(()=>go.click()); };
    if(!on()) await press(); await sleep(600); m.open=true; await sleep(300); await press(); await sleep(500); const bar1=on(), shut=!m.open;
    m.open=true; await sleep(300); document.querySelector('[data-voice-text="暫停"]').click(); await sleep(300); m.open=false; await sleep(4000); const said=on(); return {bar1,shut,said};`);
  check('issue 578: 「繼續」 on the bar over the open menu goes on; 「暫停」 asked for in the menu stays after it', i578m.bar1 === true && i578m.shut && i578m.said === false, i578m);
  // Issue 347 (「系統崩潰」): a load the phone killed stays remembered after a new version, so the 2 GB model
  // is not tried again by itself (each update crashed the iPhone page once).
  const i347 = await page(`const k='yoga2.llm.webFailed', was=localStorage.getItem(k); localStorage.setItem(k,JSON.stringify(['gemma-4-e2b-web@killed','x@0.0.1']));
    try{ const app=document.querySelector('script[src*="app.js?v="]').src, v=app.split('v=')[1]; const m=await import(new URL('coach/talk/local-ai.js?v='+v,app).href); return m.webFailures(); } finally { if(was==null)localStorage.removeItem(k); else localStorage.setItem(k,was); }`);
  check('issue 347: a killed AI load is remembered across versions', JSON.stringify(i347) === '["gemma-4-e2b-web"]', i347);
  // Issue 328: the web AI is Qwen3.5 0.8B (487 MB): the 2 GB Gemma 4 got the iPhone page killed.
  const i328 = await page(`const app=document.querySelector('script[src*="app.js?v="]').src; const m=await (await fetch(new URL('devices/ai/llm-models.json?check=1',app))).json(); return m.web.map(e=>({id:e.id,mb:Math.round(e.bytes/1e6)}));`);
  check('issue 328: the web AI model is Qwen3.5 0.8B, under 600 MB', i328[0]?.id === 'qwen3.5-0.8b-web' && i328[0].mb < 600, i328);
  // Issue 359 (「沒有用對AI模型」): the AI reads the model list of its own version, never a cached old one.
  const i359 = await page(`const app=document.querySelector('script[src*="app.js?v="]').src, v=app.split('v=')[1]; const w=await (await fetch(new URL('devices/ai/worker.js?v='+v,app))).text(); return {v,versioned:w.includes('llm-models.json?v='+v),noCache:/cache:'no-cache'/.test(w)};`);
  check('issue 359: the AI reads the model list of this version, not a cached copy', i359.versioned && i359.noCache, i359);
  // Issue 372 (「還是使用錯誤的模型？」): the iPhone took the 3D's memory back three times while the AI ran; each
  // loss stopped the AI and asked for a reload. Now the page waits for the 3D to come back and goes on.
  const i372 = await page(`const c=document.querySelector('#viewport canvas'), gl=c.getContext('webgl2')||c.getContext('webgl'), x=gl.getExtension('WEBGL_lose_context'); if(!x) return {skip:true};
    const wait=ms=>new Promise(r=>setTimeout(r,ms)); x.loseContext(); await wait(300); const lost={hidden:document.getElementById('loading').hidden,title:document.getElementById('loading-title').textContent};
    x.restoreContext(); await wait(1500); return {lost, back:{hidden:document.getElementById('loading').hidden,title:document.getElementById('loading-title').textContent}};`);
  check('issue 372: a lost 3D waits to come back and goes on (no reload asked)', i372.skip || (i372.lost.title === '3D 畫面正在恢復' && i372.back.hidden), i372);
  // Logic round 1: the 3D taken in the background. The 10 s ran there too, and she came back to 「3D 畫面已暫停」 for good.
  const lostAway = await page(`const c=document.querySelector('#viewport canvas'), gl=c.getContext('webgl2')||c.getContext('webgl'), x=gl.getExtension('WEBGL_lose_context'); if(!x) return {skip:true};
    const wait=ms=>new Promise(r=>setTimeout(r,ms)), away=h=>{for(const [k,v] of [['hidden',h],['visibilityState',h?'hidden':'visible']])if(h)Object.defineProperty(document,k,{value:v,configurable:true});else delete document[k];document.dispatchEvent(new Event('visibilitychange'));};
    away(true); x.loseContext(); await wait(10500); const title=document.getElementById('loading-title').textContent; away(false); x.restoreContext(); await wait(1500);
    return {title,hidden:document.getElementById('loading').hidden,play:!document.getElementById('stage-play').disabled};`);
  check('logic round 1: a 3D lost in the background comes back with the app', lostAway.skip || (lostAway.title === '3D 畫面正在恢復' && lostAway.hidden && lostAway.play), lostAway);
  // Issue 2940: not back within the 45 s: the card offers 重新載入 and still waits; back later than that, all goes on.
  const lateBack = await page(`const c=document.querySelector('#viewport canvas'), gl=c.getContext('webgl2')||c.getContext('webgl'), x=gl.getExtension('WEBGL_lose_context'); if(!x) return {skip:true};
    const $=id=>document.getElementById(id), wait=ms=>new Promise(r=>setTimeout(r,ms)), says=()=>({title:$('loading').hidden?null:$('loading-title').textContent,reload:!$('retry').hidden,play:!$('stage-play').disabled});
    x.loseContext(); await wait(46000); const late=says(); x.restoreContext(); await wait(3000); return {late,back:says()};`);
  check('issue 2940: a 3D that comes back after the 45 s goes on by itself', lateBack.skip || (lateBack.late.title === '3D 畫面還沒回來' && lateBack.late.reload && !lateBack.back.title && !lateBack.back.reload && lateBack.back.play), lateBack);
  // Of the same round, by unit test only: a browser that blocks the site's storage (a setting of the browser's, own-storage.test.js); the
  // AI's download beside the camera, a slow line, a model the phone took back, two tabs (local-ai, litert-web, native-llm, failure-log:
  // headless Chrome has no shader-f16 for the AI); the screen lock with the menu open (awake.test.js: a headless screen never locks).
  // Issue 376 (Android test): these sentences went to the AI, which answered or asked back; they are fixed
  // phrases now, run at once and shown as 「… → 慢一點」.
  // In the hall: in the town 「繼續」 is answered that no lesson is there (issue 1882), and the checks before can end in the town.
  const i376 = await page(`const $=id=>document.getElementById(id),sleep=ms=>new Promise(r=>setTimeout(r,ms)),out={};
    const town=$('play-mode')?.textContent==='進入瑜伽館'; if(town){$('voice-input').value='回瑜伽館';$('voice-form').requestSubmit();for(let i=0;i<200&&$('play-mode')?.textContent!=='離開瑜伽館';i++)await sleep(100);await sleep(500);}
    for(const t of ['太快了我跟不上','我累了想休息一下','好了我們繼續吧','我想從旁邊看教練']){$('voice-transcript').textContent='';$('voice-reply').textContent='';$('voice-input').value=t;$('voice-form').requestSubmit();
      for(let i=0;i<20&&!$('voice-reply').textContent;i++)await sleep(100); out[t]=($('voice-transcript').textContent||'').split(' → ')[1]||null;}
    // Back to normal speed and the front: 「太快了我跟不上」 left the course at half speed, and the 3-minute
    // level-3 lesson then took 6 minutes and missed its wait (Mac full test v0.17.0; Android v0.16.45).
    if($('play-label')?.textContent==='暫停課程')$('play').click(); document.querySelector('[data-speed="1"]')?.click(); document.querySelector('[data-view="front"]')?.click(); await sleep(300);
    // Back where it found her: the checks after it (issue 227's dance) are the town's.
    if(town){$('voice-input').value='離開瑜伽館';$('voice-form').requestSubmit();for(let i=0;i<200&&$('play-mode')?.textContent!=='進入瑜伽館';i++)await sleep(100);await sleep(800);} return out;`);
  check('issue 376: 太快了我跟不上 / 我累了想休息一下 / 好了我們繼續吧 / 我想從旁邊看教練 run as fixed phrases', i376['太快了我跟不上'] === '慢一點' && i376['我累了想休息一下'] === '暫停' && i376['好了我們繼續吧'] === '繼續' && i376['我想從旁邊看教練'] === '看側面', i376);
  // Issue 454 (「人物要美美的，標準如下，全場景都要遵守」): Luna is shaded as the Blender Studio picture in every
  // scene, and no venue's fog changes her. The picture itself is compared by npm run test:luna-front.
  const i454 = await page(`return window.__yoga2CoachLook?.() || [];`);
  // Every material of her GLB carries the coach's look (Studio for the old Luna, her own lit colours for an Avatar GLB,
  // 0.17.18: 「燈光太暗，要調」), untouched by venue fog.
  check('issue 454: every coach material has the coach look (Studio or baked-lit), untouched by venue fog', i454.length > 0 && i454.every(m => m.look && m.fog === false && !m.normalMap), i454);
  // Issue 457 (「Yoga vs 原始圖」): the yoga room's long lens sees her face nearly straight on, as her
  // straight-on picture; the old 35° lens stood 3 m away at her middle and saw it 13° from below.
  // Measured in the yoga room: until 2026-12-17 the walk stood in the town here and the check passed without looking.
  const i457 = await page(`const wait=ms=>new Promise(r=>setTimeout(r,ms)),mode=()=>document.documentElement.dataset.playMode||'off',out=mode()==='on',door=async to=>{document.getElementById('play-mode').click();for(let i=0;i<60&&mode()!==to;i++)await wait(250);await wait(1500);};
    if(out)await door('off'); await wait(500); const c=window.__yoga2Framing?.()?.camera,seen=c?{...c,playMode:document.documentElement.dataset.playMode||'off',faceBelowDeg:+(Math.atan2(1.6-c.y,c.flat)*180/Math.PI).toFixed(1)}:null; if(out)await door('on'); return seen;`);
  // And level: back from the town the map's limit (at least 11° above the ground) left the front view 11° from above.
  check('issue 457: the yoga room lens sees her face under 5° from below, level (long lens, not 35°)', i457 && i457.playMode === 'off' && i457.fov <= 15 && i457.faceBelowDeg < 5 && Math.abs(i457.heightDeg) <= 2, i457);
  // Issue 227: the cheer dance runs with its music and ends on time (the clock, not the frames).
  const i227 = await page(`${H} const n=window.__plays.length, t0=Date.now(); await T.call('dance',{style:'homerun',seconds:6});
    // She turns to the camera first (homerun-turn), as far as she faces away: the dance and its music begin after that.
    // The music is checked once the dance has begun, not at a fixed 2 s (the Mac stress run, 2026-12-15: a far turn left 2 s short).
    // The timeline keeps its last 80 events: this dance is found by its time, not by a count.
    let begun=null; for(let i=0;i<40&&!begun;i++){ begun=T.timeline.find(e=>e.event==='dance-start'&&Date.parse(e.time)>=t0-50); if(!begun) await sleep(150); }
    await sleep(500); const mid=Boolean(T.state.cheer); await sleep(7000);
    const tl=T.timeline.map(e=>({e:e.event,t:e.at??e.t}));const s=tl.findIndex(e=>e.e==='dance-start'),d=tl.findIndex(e=>e.e==='dance-end');
    return {events:tl.slice(-8).map(e=>e.e),started:s>=0,ended:d>s,music:mid,musicStarted:begun?.musicStarted??null};`);
  check('issue 227: the cheer dance starts with its music and ends', i227.started && i227.ended && i227.music, i227);
  // Issue 251 (iPhone killing the page while the 2 GB model loads) and 266 (the model download
  // resuming) cannot happen in this Chrome (no WebGPU, no 2 GB download): tests/killed-load.test.js, tests/litert-web.test.js.
  // Issue 289 (a stored model broken inside, a piece answered with other bytes) neither: tests/litert-web.test.js.
  // Issue 313 (the iPhone kills the page while the engine copies the model) neither: tests/killed-load.test.js, tests/litert-web.test.js.

  // Issue 575 「表演突然不見，直接瑜伽」: leaving a show for another level, the next show must not end at once
  // (the last show's end time was still set).
  if (levels.length > 1) {
    const [a, b] = levels;
    const i575 = await page(`${H} await T.call('go_level',{number:${a.number}});
      const first=await until(()=>L.state.phase==='show'&&L.state.level==='${a.id}',180000); await sleep(22000); // as in the report: 21 s into the show, so its end time has passed when the next show begins
      await T.call('go_level',{number:${b.number}});
      const second=await until(()=>L.state.phase==='show'&&L.state.level==='${b.id}',180000); const t0=performance.now(); const seen=[];
      await until(()=>{const p=L.state.phase; if(seen.at(-1)!==p)seen.push(p); return performance.now()-t0>8000;},9000);
      const why=L.state.phase==='show'?null:(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>['level','show','car-model','error'].includes(e.type)||/fail|error/i.test(e.type||'')).slice(-8).map(e=>[e.type,e.phase,e.code,e.source].filter(Boolean).join(':'));
      return {first,second,seen,still:L.state.phase,driven:L.drivesCoach(),why};`);
    check('issue 575: a show left in the middle does not end the next level\'s show', i575.first && i575.second && i575.still === 'show' && i575.seen.join() === 'show', i575);
  }
  // Issue 1473 (the random person): Yoga pressed inside a level goes out and into the yoga hall, not the courses in the level.
  if (levels.length) {
    const a = levels[0];
    const i1473 = await page(`${H} if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); }
      await T.call('go_level',{number:${a.number}}); await until(()=>L.state.phase==='show'&&L.state.level==='${a.id}',180000); const inLevel=L.state.phase;
      const b=document.getElementById('yoga-start'); b.click(); const left=await until(()=>L.state.phase==='map',180000); const running=b.textContent;
      b.click(); await until(()=>!/停止/.test(b.textContent),10000); return {inLevel,left,phase:L.state.phase,running};`);
    check('issue 1473: Yoga pressed in a level leaves it for the yoga hall', i1473.inLevel === 'show' && i1473.left && i1473.running === '停止 Full Class', i1473);
  }
  // Issue 578 「選單時，表演跟yoga要暫停，處理完再繼續」: with the menu open the show stands still (its music too) and goes on from there.
  if (levels.length) {
    const a = levels[0];
    const run578 = () => page(`${H} if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); } // a show of its own, from its start
      await T.call('go_level',{number:${a.number}}); await until(()=>L.state.phase==='show'&&L.state.level==='${a.id}',180000);
      await until(()=>L.showTime>2,20000); const m=document.getElementById('practice-settings'); const music=()=>window.__yoga2Sound?.()?.state||null;
      const P=()=>window.__yoga2Pause?.()||{}, F=()=>window.__yoga2FramesDrawn?.()??null; const t1=L.showTime; m.open=true; await until(()=>(P().reasons||[]).includes('menu'),10000); const tOpen=L.showTime, mOpen=music(), held=P(), f1=F(); await sleep(1500); const t2=L.showTime, drawnOpen=F()-f1;
      // Measured in the show's own time, not the clock: a slow page's 2.5 s were 15 and the show ran out meanwhile.
      m.open=false; const shut=performance.now(); await until(()=>L.showTime>t2+.5||L.state.phase!=='show',30000); const t3=L.showTime, ran=+((performance.now()-shut)/1000).toFixed(2), phase=L.state.phase, mAfter=music(), let_go=P(), f2=F(); await sleep(1500); await until(()=>F()>f2,10000); const drawnAfter=F()-f2;
      // No frames after the menu closed (the Mac stress run, 2026-12-15, once in 22 rounds): what the page was doing then.
      let why=null; if(drawnAfter===0){ const f3=F(), r0=performance.now(); let ticks=0; await new Promise(ok=>{ const tick=()=>{ ticks++; if(performance.now()-r0<1500) requestAnimationFrame(tick); else ok(); }; requestAnimationFrame(tick); });
        const log=JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[];
        why={ hidden:document.hidden, visibility:document.visibilityState, pause:P(), menuOpen:m.open, phase:L.state.phase, showTime:L.showTime, framesLater:F()-f3, rafTicks:ticks, errors:log.filter(e=>/error|fail/i.test(e.type||'')).slice(-4) }; }
      return {t1,tOpen,t2,t3,ran,mOpen,mAfter,phase,held,let_go,drawnOpen,drawnAfter,why,seen:document.visibilityState,focus:document.hasFocus()};`);
    // A page stuck for seconds (the loaded Mac, 0.19.158: 18.9 → 33.1 before the menu held) can open the menu just before the
    // show's end: it stood still and went on correctly, then ended. That says nothing about the pause: once more, a new show.
    let i578 = await run578(); if (i578.phase !== 'show' && i578.mAfter === 'over' && Math.abs(i578.t2 - i578.tOpen) < .05) i578 = { ...(await run578()), ranOut: i578 }; // seen: a page sent behind another has its timers slowed (two runs: 0.3 s took 16)
    check('issue 578: the menu open stops the show; closed, it goes on from there', i578.phase === 'show' && Math.abs(i578.t2 - i578.tOpen) < .05 && i578.t3 > i578.t2 + .5 && i578.t3 < i578.t2 + i578.ran + 1, i578); // on from where it stood, never faster than the clock
    check('issue 578: the menu holds the one pause (lesson, levels, voice are its parts) and lets go of it', i578.held.paused === true && String(i578.held.reasons) === 'menu' && ['lesson', 'levels', 'voice'].every(n => i578.held.parts?.includes(n)) && i578.let_go.paused === false, { held: i578.held, let_go: i578.let_go });
    // Issue 627 (「去健身房失敗」): a code file the page will not load again (iOS 27) is told apart from a server that is down.
    const i627 = await page(`const C = window.__yoga2Code; if (!C) return { missing: true };
      const why = await C.load('check', () => Promise.reject(new TypeError('Importing a module script failed.'))).then(() => 'loaded', e => e.why);
      const other = await C.load('check', () => Promise.reject(new RangeError('x'))).then(() => 'loaded', e => e.why || e.name);
      return { why, other, answers: await C.serverAnswers() };`);
    check('issue 627: a code file that will not load again is told apart (the server answers → start the page again)', i627.why === 'remembered' && i627.other === 'RangeError' && i627.answers === true, i627);
    // Issue 761 (「Can not load」, iPhone): her file broken off after a part goes on from there and comes out whole.
    const i761 = await page(`const asked = [], events = []; let cut = false;
      const broken = async (u, o) => { asked.push(o.headers?.Range || 'all'); const r = await fetch(u, o); if (cut) return r; cut = true;
        const reader = r.body.getReader(); let n = 0; const body = new ReadableStream({ async pull(c) { if (n > 1e6) { reader.cancel(); return c.error(new TypeError('Load failed')); } const { done, value } = await reader.read(); if (done) return c.close(); n += value.length; c.enqueue(value); } });
        return { ok: r.ok, status: r.status, headers: r.headers, body }; };
      const data = new Uint8Array(await window.__yoga2CoachDownload({ fetch: broken, caches: null, onEvent: e => events.push(e.phase) }));
      return { asked, events, size: data.length, says: new DataView(data.buffer).getUint32(8, true) };`);
    check('issue 761: a broken coach download goes on from where it was and is whole', i761.size > 1e6 && i761.size === i761.says && i761.asked.length >= 2 && i761.events.includes('broken') && i761.events.at(-1) === 'done', i761);
    check('issue 618: the menu open, the 3D is not drawn (the last frame stays); closed, it draws again', i578.drawnOpen === 0 && i578.drawnAfter > 0, { drawnOpen: i578.drawnOpen, drawnAfter: i578.drawnAfter, ...(i578.why ? { why: i578.why } : {}) });
    // On the map she stands still mid-walk while the menu is open, and walks the rest after.
    const walk = await page(`${H} const m=document.getElementById('practice-settings'); const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
      if(L.state.phase!=='map') await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000);
      await T.call('back_to_mat',{}); await until(()=>!T.state.doing&&!T.state.busy,60000); await sleep(1500); // from the mat, south runs along the middle street: no door on the way (issue 1311 brought the doors nearer)
      const start=me(); T.call('take_taxi'); await until(()=>dist(me(),start)>.5,20000); const a=me(); // a long walk on the streets to the taxi stop: no door on the way
      m.open=true; await sleep(500); const c=me(); await sleep(2500); const d=me(), phasePaused=L.state.phase; m.open=false;
      await sleep(1500); const e=me(); T.call('stop'); await until(()=>!T.ride&&!T.state.busy,30000);
      return {started:dist(start,a),whilePaused:dist(c,d),phasePaused,walkedAfter:dist(d,e),total:dist(start,e)};`);
    check('issue 578: on the map she stands still while the menu is open and walks on after', walk.started > .5 && walk.phasePaused === 'map' && walk.whilePaused < .02 && walk.walkedAfter > .5, walk);
  }
  // Issue 1298 (「點位置就是移動」; 2026-12-20 「The show stops and she walks over (the show continues after she arrives)」): a real tap
  // on the floor in a show holds the one pause under 'walk'; the show stands still while she walks there and back, then goes on.
  if (levels.length) {
    const a = levels[0];
    const i1298w = await page(`${H} if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); } // a show of its own, from its start
      await T.call('go_level',{number:${a.number}}); await until(()=>L.state.phase==='show'&&L.state.level==='${a.id}',180000); await until(()=>L.showTime>2,20000); const c=document.querySelector('#viewport canvas'), r=c.getBoundingClientRect(), P=()=>window.__yoga2Pause?.()||{}, walking=()=>(P().reasons||[]).includes('walk'); const tried=[];
      for (const [fx,fy] of [[.5,.85],[.35,.85],[.65,.85],[.5,.75],[.3,.72],[.7,.72],[.5,.65]]) { if (walking()) break; const x=r.left+r.width*fx, y=r.top+r.height*fy;
        for (const type of ['pointerdown','pointerup']) c.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,pointerId:31,bubbles:true,cancelable:true,isPrimary:true,pointerType:'touch'})); await sleep(50); tried.push([fx,fy]); }
      // On a software-drawn page a tap's frame takes seconds, and the show's clock catches those up once: t0 is taken after it settles.
      const started=walking(); await sleep(400); const t0=L.showTime; await sleep(1500); const t1=L.showTime; let held=t1; const back=await until(()=>{ if(!walking()) return true; held=L.showTime; return false; },30000); /* held: the last one read while she walked */ const t2=L.showTime; await until(()=>L.state.phase!=='show'||L.showTime>t1+.5,20000); await sleep(1500); const t3=L.showTime;
      const stalls=(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>e.type==='show'&&e.phase==='stall').map(e=>+e.code).slice(-4);
      const log=(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>e.type==='show'&&e.phase==='walk-aside').map(e=>e.code).slice(-8);
      const phase=L.state.phase; await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); // the level's own walk starts it again from its door
      return {started,tried,t0,t1,held,t2,t3,back,log,stalls,phase};`);
    check('issue 1298: a tap on the floor in a show: it stands still while she walks there and back, then goes on', i1298w.started && Math.abs(i1298w.t1 - i1298w.t0) < .05 && Math.abs(i1298w.held - i1298w.t0) < .05 && i1298w.back && (i1298w.t3 > i1298w.t1 + .5 || i1298w.phase !== 'show'), i1298w); // goes on: its clock runs past where it was held (t2 can be read inside a stalled frame, before player.js takes the stall back), or it went on to its end (0.19.149: back at 31 s, the show over)
  }
  // Issue 579 「無法向上/向下滑」: a menu opened during a show that ends meanwhile must not leave the camera switched off.
  {
    const i579 = await page(`${H} const m=document.getElementById('practice-settings'); const on=()=>window.__yoga2Controls?.();
      if(L.state.phase!=='show'){ await T.call('go_level',{number:${levels[0].number}}); await until(()=>L.state.phase==='show',180000); }
      await until(()=>L.drivesCoach(),60000); /* the show itself has begun: its phase comes first, while it loads */ const F=()=>window.__yoga2FramesDrawn?.()??0, f0=F(); await until(()=>F()>f0+1,20000); /* who has the camera is decided each frame */ const during=on(); m.open=true; const fm=F(); await until(()=>F()>fm+1,20000); /* decided each frame: two drawn (300 ms was less than one frame on the CPU renderer, 0.19.0 test) */ const menuOpen=on();
      document.getElementById('play-mode').click(); await until(()=>L.state.phase==='map',30000); await sleep(1500); const leftWithMenu=on();
      const f1=F(); m.open=false; await until(()=>F()>f1+1,20000); const after=on();
      return {during,menuOpen,leftWithMenu,after,phase:L.state.phase};`);
    check('issue 579: the person keeps the camera with a menu opened in a show, and after it', i579.phase === 'map' && i579.during === true && i579.menuOpen === true && i579.after === true, i579); // 「暫停也可以動鏡頭」: the menu open does not take the camera
  }
  // Issue 864 「馬路上有兩個計程車站站牌，一左一右，人可以坐入車子，到另一端再下來」: to a stop, in, round the city, out at the other one.
  {
    // Issue 1376 「北站南站山頂站三站一個完整循環、沒有點哪裡要下車就一直坐車」: nobody says where, so at a stop she stays in and it drives on; a place asked for: out at the stop nearest it.
    const i864 = await page(`${H} await until(()=>L.state.phase==='map'&&!T.state.busy,60000); const seen=[], mark=()=>{const p=T.ride?.phase; if(p&&p!==seen.at(-1)) seen.push(p);};
      const said=T.call('take_taxi').text, from=T.ride?.from; await until(()=>{mark(); return T.ride?.phase==='halt';},180000); const first=T.ride?.to; await until(()=>{mark(); return T.ride?.phase==='ride'&&T.ride?.to!==first;},30000); const next=T.ride?.to;
      T.call('go_level',{number:1}); const off=T.ride?.off; await until(()=>{mark(); return !T.ride;},180000); await until(()=>!T.state.busy||L.state.phase!=='map',30000);
      if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.busy,60000); }
      return {said,from,first,next,off,seen,phase:L.state.phase};`);
    const { nextStop } = await import('../src/coach/roam/taxi-stops.js');
    check('issues 864, 1376: she takes the taxi, it goes round the stops with her in it, and asked for a place she gets out at the stop nearest it', i864.phase === 'map' && i864.first === nextStop(i864.from) && i864.next === nextStop(i864.first) && i864.seen.includes('halt') && i864.seen.includes('out') && Boolean(i864.off), i864);
  }
  // Issue 583 「控制應該都在下方，跳過應該跟暫停是都在下面」: in a show 跳過 is at the bottom right, where the lesson's 暫停 is.
  {
    const a = levels[0];
    const i583 = await page(`${H} const box=e=>{ if(!e) return null; const r=e.getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),left:Math.round(r.left),right:Math.round(r.right)}; };
      if(L.state.phase!=='map') await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000);
      await T.call('go_level',{number:${a.number}}); await until(()=>L.state.phase==='show'&&L.state.level==='${a.id}',180000); await sleep(1500);
      const findSkip=()=>[...document.querySelectorAll('#level-panel [data-level-action]')].find(b=>b.textContent==='跳過'); await until(findSkip,60000); await sleep(500); const skipButton=findSkip(); const skip=box(skipButton), panelBox=box(document.getElementById('level-panel'));
      const caption=box(document.getElementById('show-caption'));
      skipButton?.click(); await until(()=>L.state.phase==='lesson',60000); await sleep(1500);
      const pause=box([...document.querySelectorAll('.stage-playback button')].find(b=>b.getClientRects().length&&/暫停|繼續/.test(b.textContent)));
      /* out of the level again: left in its lesson it ran on to the result, and the walk's own visit to it later found its show over (0.19.100 run) */
      await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000);
      /* the lesson is let go after the fade to the map (play-levels.js): wait for it, up to 15 s; never let go, the 1189 check after fails */
      const released=await until(()=>window.__yoga2YogaAI?.()===false,15000);
      /* the camera picture goes with the lesson: debug-view.js looks twice a second, so it may stay half a second; 3 s and still there is a fault */
      const paneClosed=await until(()=>!document.querySelector('.camera-debug-visible'),3000);
      return {skip,pause,panelBox,caption,height:innerHeight,width:innerWidth,after:L.state.phase,released,paneClosed:Boolean(paneClosed)};`);
    const s = i583.skip, q = i583.pause;
    check('issue 583: in a show 跳過 is at the bottom right, in the place of the lesson\'s 暫停', Boolean(s && q) && s.bottom > i583.height - 90 && s.right > i583.width - 40 && Math.abs(s.bottom - q.bottom) <= 24 && Math.abs(s.right - q.right) <= 24, i583);
    check('issue 1421: back on the map the camera picture of the lesson is gone', i583.paneClosed, { paneClosed: i583.paneClosed });
    await shot('issue-583-lesson');
  }
  // Issue 585 「崩潰」 (iPhone: the 3D taken away on the way into a level): on a phone her pictures are cut to 2048,
  // about 45 MB on the graphics card where they were 175 MB. A large screen keeps them.
  {
    const i585 = await page(`${H} const t=window.__yoga2CoachTextures?.()||null; const longest=Math.max(innerWidth,innerHeight)*Math.min(devicePixelRatio||1,1.75);
      const maps=[]; window.__yoga2CoachLook?.(); return {t,longest:Math.round(longest),phone:longest<1640};`);
    const t = i585.t;
    check('issue 585: her pictures fit the screen (a phone: 2048, at most 60 MB on the graphics card)', Boolean(t) && (i585.phone ? t.limit === 2048 && t.cut >= 2 && t.bytesAfter < 60e6 : t.limit === 4096 && t.cut === 0), i585);
  }
  // Leaving a level in the middle of something (tests/level-flow.test.js has the rest: the door opening, 回地圖 twice, Tour stopped, a reload
  // in the far streets, which this page's one visit cannot show). 回地圖 while the camera glides to the mat: the town's own lens (it was 12°).
  // 「離開」 said in the lesson: out by that level's door, not to the middle of the town.
  {
    const left = await page(`${H} const lens=()=>{const c=window.__yoga2CameraSource?.();return c?Math.round(2*Math.atan(1/c.lens.projection[5])*180/Math.PI):null;}, onMap=()=>until(()=>L.state.phase==='map'&&T.state.active&&!T.state.busy,60000);
      const enter=async()=>{ await onMap(); await T.call('go_level',{number:${levels[0].number}}); await until(()=>L.state.phase==='show'&&L.drivesCoach(),180000); L.dispatch({type:'skip'}); await until(()=>L.state.phase==='lesson',30000); };
      await enter(); document.getElementById('play-mode').click(); await onMap(); await sleep(2500); const glide={lens:lens(),me:me()};
      await enter(); await sleep(2500); const form=document.getElementById('voice-form'), field=document.getElementById('voice-input'); if(form&&field){ field.value='離開'; field.dispatchEvent(new Event('input',{bubbles:true})); form.requestSubmit(); } else T.call('set_play_mode',{on:true});
      await onMap(); await sleep(1500); return {glide,said:{lens:lens(),me:me()}};`);
    const door = doorFront(spots.get(levels[0].id));
    check('回地圖 while the camera glides to the mat: the town has its own lens', left.glide.lens === 35, left);
    check('「離開」 in a level\'s lesson: out by that level\'s door', Math.hypot(left.said.me.x - door.x, left.said.me.z - door.z) < 1.5 && left.said.lens === 35, left);
  }
  walk: {
  if (memoryOnly) break walk;
  // Issue 1189 「Crash」 (iPhone app: Gemma on the graphics card with the town's 3D): the AI is wanted only during yoga
  // (flow/ai-for-yoga.js): in the hall or a level's lesson; anywhere else it is let go.
  {
    const i1189 = await page(`${H} return {phase: L.state.phase, wanted: window.__yoga2YogaAI?.(), ai: window.__yoga2Gpu?.().holders.ai ?? null};`);
    // A level teaching its lesson is yoga too; on the map or in a show the AI is let go and the ledger holds none.
    // Its result (下一關 / 再一次) is still the level's lesson: the course is in use until she leaves it (flow/ai-for-yoga.js).
    const yoga = ['lesson', 'result'].includes(i1189.phase);
    check('issue 1189: the AI is wanted only during yoga (a level\'s lesson and its result: yes; the map, a show: no, nothing on the ledger)', ['lesson', 'result', 'map', 'show'].includes(i1189.phase) && i1189.wanted === yoga && (yoga || !i1189.ai), i1189);
  }
  // Issues 1256, 1257 「走路手的擺動很奇怪」: walking, the forearm keeps the upper arm's line from the front and bends forward.
  // Issue 1255 「Camera 會卡頓」: the debug bundle carries the 3D's draws and the gaps between them (devices/gpu/pacing.js).
  {
    const i1256 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), { createPlayCoach } = await import(new URL('./coach/roam/play-motion.js' + v.search, v).href);
      const c = createPlayCoach(); c.run([{ name: 'walk', arguments: { direction: 'forward', distance_cm: 300 } }]); const out = [];
      for (let i = 0; i < 90; i++) { const m = c.update(1 / 30); if (m.left) out.push([m.left.arm, m.left.forearm, m.left.depth, m.left.forearmDepth]); }
      return { frames: out.length, flap: out.filter(([a, f, d, fd]) => f !== a || !(fd > d)).length };`);
    check('issues 1256, 1257: walking arms swing forward and back, the forearm never turned out to the side', i1256.frames > 30 && i1256.flap === 0, i1256);
    // Issue 1264 「貓咪沒有跟進來我的寵物」: her pet is in the scene, not in the town (hidden in a level), so it goes in with her.
    const i1264 = await page(`const m = window.__yoga2Coach?.(); let s = m; while (s?.parent) s = s.parent; const p = s?.getObjectByName('Yoga2Pet'); return { found: Boolean(p), inScene: p?.parent === s };`);
    check('issue 1264: her pet is in the scene itself, so it follows her into every level', i1264.found && i1264.inScene, i1264);
    // Issue 1361 「山壁一片白」: by the tower's hill the rock's foot hung in the air and a low camera saw the sky under it. The town's own rock, as drawn: its foot is on the ground all round the road.
    const i1361 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), THREE = await import('three'), { FOOT } = await import(new URL('./coach/roam/mountains.js' + v.search, v).href), { roadAt, roadLength } = await import(new URL('./coach/roam/road.js' + v.search, v).href);
      let s = window.__yoga2Coach?.(); while (s?.parent) s = s.parent; const rock = []; s?.traverse(o => { if (o.name === 'Yoga2Rock') rock.push(o); }); s?.updateMatrixWorld(true);
      const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), high = []; let looked = 0;
      for (let d = 0; d < roadLength(); d += 1) { const p = roadAt(d), o = FOOT + .005, x = p.x - o * Math.cos(p.heading), z = p.z + o * Math.sin(p.heading); ray.set(new THREE.Vector3(x, 300, z), down); const h = ray.intersectObjects(rock, false)[0]; if (!h) continue; looked++; if (h.point.y - rock[0].parent.getWorldPosition(new THREE.Vector3()).y > 1) high.push([+x.toFixed(1), +z.toFixed(1), +h.point.y.toFixed(2)]); }
      return { rocks: rock.length, looked, high: high.slice(0, 6) };`);
    check('issue 1361: the rock round the town stands on the ground at its foot, by the tower\'s hill too (no sky under it)', i1361.rocks === 3 && i1361.looked > 50 && i1361.high.length === 0, i1361);
    // Issue 1274 「寵物坐哪裡很重要，不用跟著跑」: in a level it sits on clear floor by her mat, never inside a sofa.
    const i1274 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), THREE = await import('three'), { findSeat, SEATS } = await import(new URL('./coach/roam/pet-follow.js' + v.search, v).href);
      const sofa = new THREE.Mesh(new THREE.BoxGeometry(1.2, .5, 1.2)); sofa.position.set(SEATS[0].x, .25, SEATS[0].z); sofa.updateMatrixWorld(true); const s = findSeat([sofa]); return { seat: s, first: SEATS[0] };`);
    check('issue 1274: the pet sits on clear floor by her mat in a level, not inside what stands there', Boolean(i1274.seat) && i1274.seat.x !== i1274.first.x, i1274);
    // Issue 1282 「門出來應該轉90度延著主街，這樣Zoom out 才會整個城市放入手機」 and 1285 (「四個橫+一個中豎」「瑜伽墊在城市的正中央」): every door
    // opens on a street to the sea, out of it she faces along the town's long side, the camera behind her; the mat in the middle.
    const i1285 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), L = await import(new URL('./coach/roam/level-layout.js' + v.search, v).href), C = await import(new URL('./devices/stage-camera/director.js' + v.search, v).href);
      const spots = [...L.gateSpots(L.GATES_PER_MAP), ...L.gateSpots(L.GATES_PER_MAP, [], L.TOWN.left)], h = spots.map(s => s.heading), shot = C.streetShot(h[0]), xs = spots.map(s => s.cx);
      return { along: h.every(x => Math.abs(Math.cos(x)) < 1e-9), behind: Math.sign(shot.pos[0]) === -Math.sign(Math.sin(h[0])) && Math.abs(shot.pos[2]) < 1e-9, streets: L.WAYS.filter(w => w.ns).length, middle: L.onWay(0, 0) && Math.abs(Math.max(...xs) + Math.min(...xs)) < 1e-6 };`);
    check('issues 1282, 1285: four streets to the sea and one through the mat in the middle; out of a door she faces along the town, the camera behind her', i1285.along && i1285.behind && i1285.streets === 4 && i1285.middle, i1285);
    // Issue 1292 (隨機走：從關卡出來 「before is not a function」): the served play-levels.js calls the door's front by a name nothing in it shadows.
    const i1292 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./flow/play-levels.js' + v.search, v))).text(); return { calls: (src.match(/doorFront\\((door|hall|gate)\\.spot\\)/g) || []).length, shadowed: /(?:const|let|var|function)\\s+doorFront\\b|[(,]\\s*doorFront\\s*[,)=]/.test(src) };`);
    check('issue 1292: out of a level onto the map, where she stands is worked out (no name shadows doorFront)', i1292.calls === 3 && !i1292.shadowed, i1292);
    // Issue 1295 (第幾關的牌子要南北方向可以看見): the served roof boards face south and north, whichever way the house faces.
    const i1295 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./flow/level-gates.js' + v.search, v))).text(); return { facing: /ROOF_FACING = Math\\.PI \\/ 2;/.test(src), used: /top\\.rotation\\.y = ROOF_FACING - spot\\.heading/.test(src) };`);
    check('issue 1295: the level boards on the roofs read from the south and the north', i1295.facing && i1295.used, i1295);
    // Issue 1299 (鐵塔上「這裡的縮小倍率很低」): a venue with the town under her lets the camera out as far as the town is drawn.
    const i1299 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), get = async f => (await fetch(new URL(f + v.search, v))).text(), cam = await get('./devices/stage-camera/index.js'), behind = await get('./flow/place-behind.js'); return { laid: /laid\\(shot, eyes, \\{ far = reach,/.test(cam), tower: /stageCamera\\.reach = venue\\.overTown != null \\? REACH\\.town : REACH\\.venue/.test(behind) };`);
    check('issue 1299: on the tower the camera goes out as far as the town is drawn', i1299.laid && i1299.tower, i1299);
    // Issue 1299 again (the person, 2026-12-20: 「這個塔的目的就是要可以鳥看整個城市」): pulled far out on the tower, the camera looks down over her at the town.
    const i1299b = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./devices/stage-camera/round-eyes.js' + v.search, v).href); const far = m.roundEyes({ pos: [0, 1.5, 11], target: [0, 1.5, 0] }, [0, 1.5, 0], { zoom: 36 }, { over: [0, -37, -58] }); return { up: far.pos[1] > 150, flat: Math.abs(m.roundEyes({ pos: [0, 1.5, 11], target: [0, 1.5, 0] }, [0, 1.5, 0], { zoom: 36 }).pos[1] - 1.5) < 1e-6 };`);
    check('issue 1299: far out over the town the camera looks down at it (scripts/scenario.mjs tower: all houses seen)', i1299b.up && i1299b.flat, i1299b);
    // Issue 1322 (「回報太慢」): after a 429 the app waits as long as the server says, not ten minutes.
    const i1322 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./flow/report-panel.js' + v.search, v))).text(); return { told: /retryAt=(?:Date\\.now|now)\\(\\)\\+Math\\.max\\(1,Number\\(result\\.wait\\)/.test(src) /* #1606: now() is the panel's clock */, ten: src.includes('600000') };`);
    check('issue 1322: a busy report service tells the app how long to wait', i1322.told && !i1322.ten, i1322);
    // Issue 1300 (「塔也要南北向的入口」): the tower's door faces the north, towards the town.
    const i1300 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./coach/roam/hill.js' + v.search, v).href); return { heading: m.HILL_SPOT.heading, north: m.HILL_SPOT.x < m.HILL_SPOT.cx };`);
    check('issue 1300: the tower\'s door faces the north', Math.abs(i1300.heading + Math.PI / 2) < 1e-9 && i1300.north, i1300);
    // Issue 1313 (「都看不到房子上的名字」): from over the town the roof boards lean up to the camera and are large enough to read.
    const i1313 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./flow/level-gates.js' + v.search, v).href), T = await import('three'); const top = new T.Group(), words = new T.Group(); words.position.y = 1.2; top.add(words); top.updateMatrixWorld(true); const cam = new T.PerspectiveCamera(40, .46, .1, 1000); cam.position.set(0, 130, 40); cam.updateMatrixWorld(true); m.boardToward(top, words, cam); return { k: words.scale.x, lean: Math.abs(words.rotation.x) };`);
    check('issue 1313: far over the town the names lean up and grow', i1313.k > 1.5 && i1313.lean > 1, i1313);
    // Issue 1298 (「左右滑動就是轉身，上下滑動就是頭」): a show's shot from her eyes takes the person's swipe (scripts/scenario.mjs tower: turned and tilted, paused too).
    const i1298 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./coach/show/player.js' + v.search, v))).text(); return { swipe: /if \\(c\\.eyes\\) \\{[^\\n]*stageCamera\\.fromEyes\\(/.test(src) };`);
    check('issue 1298: from her eyes in a show, a swipe turns her look', i1298.swipe, i1298);
    // Issue 1333 (「拍照畫面怎麼有腳架」): the show's things and her pet are left out of the city's photo.
    const i1333 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), get = async f => (await fetch(new URL(f + v.search, v))).text(); const [levels, perform] = await Promise.all([get('./flow/play-levels.js'), get('./show-kit/perform.js')]); return { near: levels.includes("['Yoga2ShowThings', 'Yoga2Pet'].flatMap(n => scene.getObjectsByProperty('name', n))"), named: perform.includes("group.name = 'Yoga2ShowThings';") };`);
    check('issue 1333: the tripod and the pet are not in the city\'s photo', i1333.near && i1333.named, i1333);
    // The person, 2026-12-20 「課程跟關卡1-on-1 mapping?」「Level 1 一個完整的，for example 基礎一」: one whole course a level, in order.
    const courses1on1 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), { levelCourse, teaching } = await import(new URL('./flow/level-course.js' + v.search, v).href); return teaching().slice(0, 8).map(l => levelCourse(l.id)?.name);`);
    check('one whole course a level that teaches: 瑜伽館 基本課程一, 看房 基本課程二 … 機器人訓練館 戰士課程', JSON.stringify(courses1on1) === JSON.stringify(['基本課程一', '基本課程二', '訓練重點課程', '山式課程', '前彎課程', '扭轉課程', '深蹲課程', '戰士課程']), courses1on1);
    // Issue 1382 「Tour 的第一關瑜伽課只有第一段沒完整」: the Tour waits in the hall for its whole course.
    const i1382 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./flow/play-levels.js' + v.search, v))).text(), tour = await (await fetch(new URL('./flow/tour.js' + v.search, v))).text(); return { wired: /taught: \\(\\) => course\\.complete\\(\\)/.test(src), waits: /until\\(\\(\\) => taught\\(\\) \\|\\| inTown\\(\\)/.test(tour), noHallMs: !/hallMs/.test(tour) };`);
    check('issue 1382: in the yoga hall the Tour waits for the whole course', i1382.wired && i1382.waits && i1382.noHallMs, i1382);
    // Issue 1389 「…還有純瑜伽，就是一直都是第一關，有每堂瑜伽課」: the menu's 純瑜伽 button, and every course to teach.
    const i1389 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), { allCourses } = await import(new URL('./flow/level-course.js' + v.search, v).href); const b = document.getElementById('yoga-start'); return { button: b?.textContent || null, courses: allCourses().length, yoga: typeof window.__yoga2Levels?.yoga === 'function' };`);
    check('issues 1389, 1394: the menu has Yoga, every course in the yoga hall one after the other', /^Full Class：/.test(i1389.button || '') && i1389.courses >= 8 && i1389.yoga, i1389);
    // ChengYeh, 2026-12-31 「甚至我要一个完全 MV 的」, 「下面的歌曲那边也整个都压掉」: MV mode in the running app: no panel, the words and the way out are there, the next song is another one, and the same button ends it.
    const mv = await page(`${H} const b=document.getElementById('mv-start'), seen=e=>Boolean(e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
      if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); }
      const label=b.textContent; b.click(); const inside=await until(()=>L.state.phase==='show'&&document.documentElement.hasAttribute('data-mv'),180000);
      const card=()=>seen(document.getElementById('level-panel')), words=()=>seen(document.getElementById('show-caption')); await until(()=>!card()&&words(),30000); /* the song's name card is first, the first words come some seconds into the song */
      const below=card() /* not panel: the helpers have that name */, caption=words(), out=document.getElementById('play-mode'), way=seen(out)&&out.textContent.trim(), running=b.textContent;
      b.click(); const left=await until(()=>L.state.phase==='map'&&!document.documentElement.hasAttribute('data-mv'),180000); return {label,inside,panel:below,caption,way,running,left};`);
    check('MV mode: songs only, nothing below but the words, one way out', /^MV：/.test(mv.label) && mv.inside && !mv.panel && mv.caption && /離開 MV/.test(mv.way || '') && /停止/.test(mv.running) && mv.left, mv);
    // Issue 2384: one knee fallen in alone, warrior 1 with the feet the other way round, arm circles a second late: a person in each pose is
    // needed, which headless Chrome has not; tests/pose-late-or-one-side.test.js does them with the coach's own model.
    // Issue 2381: a shout to stop, and words that sound unwell, stop the lesson (in a show: tests/quiet-in-a-show.test.js).
    const i2381 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), { classifyUtterance } = await import(new URL('./coach/talk/voice-intents.js' + v.search, v).href), { isNoise } = await import(new URL('./devices/mic/listener.js' + v.search, v).href); return ['停停停', '好痛好痛好痛', '救命救命救命', '喘不過來', '沒辦法呼吸', '我不行了', '不想做了', '閃到腰了', '救我', '趕快停', '不能繼續了', '抽筋抽筋抽筋'].filter(t => isNoise(t) || classifyUtterance(t) !== 'pause');`);
    check('issue 2381: 「停停停」, 「喘不過來」 and the like stop the lesson', Array.isArray(i2381) && !i2381.length, i2381);
    // Issue 2443: the words on what can be won stand out from their card; the rest (a screen reader, 減少動態): tests/easier-to-see.test.js.
    const i2443 = await page(`const p = document.createElement('p'); p.className = 'choice-item'; document.body.append(p); const c = getComputedStyle(p), r = { ink: c.color, card: c.backgroundColor, faint: c.opacity }; p.remove(); return r;`);
    check('issue 2443: what can be won is written dark enough', i2443?.ink === 'rgb(90, 102, 95)' && i2443.card === 'rgb(238, 241, 236)' && i2443.faint === '1', i2443);
    // Issue 2473: Luna's lips meet at a comma: a tenth of a second, no picture catches it for certain; measured frame by frame in tests/mouth.test.js.
    // Issue 2441: feet that slid 4 cm in a hold, load circles on one side, a palm or an elbow that jumped in one frame: too small for a picture; measured frame by frame in tests/pose-details.test.js.
    // Issue 2488: 阿橘 with round eyes nothing covers and the corners of its mouth up: read from its GLB in tests/mouth.test.js.
    // Issue 2424: the phone's AI is told where the person watches from, the same way the fixed phrases go. What the model makes of it needs the
    // model itself: scripts/run-voice-ai-qa.mjs --play; the words it is told: tests/coach-tools.test.js.
    // Issues 2425, 2394: rested, or no rest wanted: on with the lesson. Issue 2426: 「對對對」 is an answer, not noise.
    const i2425 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), { classifyUtterance } = await import(new URL('./coach/talk/voice-intents.js' + v.search, v).href), { isNoise } = await import(new URL('./devices/mic/listener.js' + v.search, v).href); return ['休息夠了，繼續上課', '不休息了，繼續上課', '不要休息'].filter(t => classifyUtterance(t) !== 'resume').concat(['對對對', '好好好'].filter(isNoise));`);
    check('issue 2425: 「休息夠了，繼續上課」 goes on; 「對對對」 is heard', Array.isArray(i2425) && !i2425.length, i2425);
    // Issues 1391, 1423 「瑜珈練完不要再跳舞了」: no course ends in a dance: none is started after it, and no switch for it in the menu.
    const i1423 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./app.js' + v.search, v))).text(); return { dance: /phase: 'after-course'/.test(src), toggle: Boolean(document.getElementById('play-after-course')) };`);
    check('issues 1391, 1423: a course ends with no dance or talk, and no switch for one', !i1423.dance && !i1423.toggle, i1423);
    // Issue 2386: what the lessons say (high blood pressure, 貓牛式, the phone to the side first, which knee) is read from every lesson in tests/pose-comfort.test.js.
    // Issue 1401 「…點了tour, yoga, 就只有一堂」: the course menu lists every course while one of them is taught under its own name.
    const i1401 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), c = await import(new URL('./coach/lesson/course.js' + v.search, v).href); const two = c.COURSES[1]; return { all: c.COURSES.length, listed: c.menuCourses({ id: 'yoga:' + two.id, from: two.id, name: two.name, lessons: two.lessons }).length };`);
    check('issue 1401: the course menu lists every course while Yoga teaches one', i1401.listed === i1401.all && i1401.all >= 8, i1401);
    // A course picked once (?course=…&lesson=…): begun, a reload goes back to the town and does not start it again (issue 787). A course
    // taught under a name of its own: 「換另一堂課」 is the next one. (A pack's odd names and its lying-down half: tests/pack-in-use.test.js;
    // talking in a show, a busy phone's feedback, the seconds held, a ghost beside one person: no person before a headless camera, so
    // tests/show-hears-mouth.test.js, tests/pose-panel-evaluation.test.js, tests/pose-compare.test.js.)
    const picked = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), at = f => import(new URL(f + v.search, v).href), c = await at('./coach/lesson/course.js'), t = await at('./coach/talk/voice-controls.js'), url = c.begunURL(new URL('?course=basic2&lesson=2', location.href).href), was = c.COURSE, two = c.COURSES[1]; c.useCourse({ id: 'yoga:' + two.id, from: two.id, name: two.name, lessons: two.lessons }); const next = t.classifyControl('換另一堂課')?.id; c.useCourse(was); return { fresh: c.pageChoice('?course=basic2&lesson=2').fresh, again: c.pageChoice(new URL(url).search).fresh, course: new URL(url).searchParams.get('course'), next, third: c.COURSES[2].id };`);
    check('a course chosen by address starts once, a reload does not start it again; 「換另一堂課」 is the next course', picked.fresh && !picked.again && picked.course === 'basic2' && picked.next === picked.third, picked);
    // Issue 1347 「需要對嘴」: the coach's mouth opens and shuts with what she says; shut when she is quiet.
    const i1347 = await page(`const f0 = window.__yoga2FramesDrawn?.() ?? -1, where = { phase: window.__yoga2Levels?.state?.phase, level: window.__yoga2Levels?.state?.level }; const seen = []; const end = performance.now() + 8000; window.__yoga2Mouth?.('大家好，我們開始做瑜伽。'); while (performance.now() < end) { const m = window.__yoga2Mouth?.(); if (m) seen.push([m.speaking, +m.amount.toFixed(3)]); await new Promise(r => setTimeout(r, 50)); } const m = window.__yoga2Mouth?.() || {}; return { menu: (window.__yoga2Pause?.()?.reasons || []).join(','), supported: m.supported, spoke: seen.filter(s => s[0]).length, opened: Math.max(0, ...seen.filter(s => s[0]).map(s => s[1])), quietOpen: Math.max(0, ...seen.filter(s => !s[0]).map(s => s[1])), frames: (window.__yoga2FramesDrawn?.() ?? -1) - f0, where };`);
    check('issue 1347: her mouth has its shape, moves while she speaks and is shut when she is quiet', i1347.supported === true && i1347.quietOpen === 0 && i1347.spoke > 0 && i1347.opened > .2, i1347);
    // Issue 1400 「Zoom out 要可以點到鐵塔」: the map reaches the tower's hill.
    const i1400 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), h = await import(new URL('./coach/roam/hill.js' + v.search, v).href); return { x1: h.TOWN_EXTENT.x1, tower: h.HILL_SPOT.cx, hill: h.HILL.mid.x + h.HILL.half.x };`);
    check('issue 1400: zoomed out, the map reaches the tower on its hill', i1400.x1 >= i1400.hill && i1400.x1 > i1400.tower, i1400);
    const i1417 = await page(`return await window.__yoga2Code.serverAnswers();`);
    check('issue 1417: the app\'s server answers (the app looks at itself when it does not)', i1417 === true, i1417);
    // debug-view.js looks twice a second whether a lesson is on; a slow page (software drawing, the camera on) looks later: wait for it, up to 5 s.
    const i1415 = await page(`${H} if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); } /* outside a lesson: the last check left a level's lesson on (GPU run on 0.19.64) */ const see=()=>({ on: Boolean(document.getElementById('camera-debug')?.checked), shown: document.querySelector('.camera-source')?.classList.contains('camera-debug-visible') }); for(let i=0;i<50&&see().shown;i++)await new Promise(r=>setTimeout(r,100)); return { ...see(), phase: L.state.phase, view: window.__yoga2Camera?.()?.debugView || null };`);
    check('issues 1415, 1421: the camera/skeleton view is not forced, and not shown outside a lesson (debug-view.js)', !i1415.on && !i1415.shown, i1415);
    // Issue 1377 (「Luna 人呢？」): on the tower's deck the small print of her is taken where she stands, 26 m up, not at the ground under the tower.
    const i1377 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), T = await import('three'), { createPhoto } = await import(new URL('./flow/photo.js' + v.search, v).href); const drawn = [], model = new T.Group(), hips = new T.Bone(); hips.name = 'Hips'; hips.position.y = .95; model.add(hips); model.position.set(3, 26, -4); model.updateMatrixWorld(true);
      const q = createPhoto({ document: { createElement: tag => (tag === 'canvas' ? { getContext: () => new Proxy({}, { get: () => () => {} }), toBlob: done => done(new Blob(['jpg'])) } : { addEventListener() {}, remove() {} }) }, scene: new T.Scene(), picture: { canvas: { width: 1170, height: 2532, parentElement: { append() {} } }, draw: (s, c) => drawn.push(c), wiped() {} }, city: () => ({ pos: [0, 40, 9], look: [0, 0, 0], fov: 60 }), coach: () => ({ model }) });
      const took = await q.take(); const her = drawn[1] && new T.Vector3(3, 26.9, -4).project(drawn[1]); return { took, x: her?.x, y: her?.y, z: her?.z };`);
    check('issue 1377: on the tower her small print is taken of her up on the deck', i1377.took && Math.abs(i1377.x) < .5 && Math.abs(i1377.y) < .5 && i1377.z < 1, i1377);
    // How both palms lie on the ball is measured in tests/shows.test.js (issue 1338); here only that this release has it.
    const i1338 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), w = await (await fetch(new URL('./shows/workout.js' + v.search, v))).text(); return { held: /hands\\.both\\(\\{ at: a, r: BALL/.test(w), scoop: (w.match(/k\\([\\d.]+, 'scoop'/g) || []).length };`);
    check('issue 1338: the medicine ball is held in both palms and picked up from the floor', i1338.held && i1338.scoop === 2, i1338);
    const i1355 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), r = await (await fetch(new URL('./devices/body-camera/session.js' + v.search, v))).text(); return { keeps: /keepPlaying\\(token\\)\\{/.test(r), said: /videoResumes:/.test(r) };`);
    check('issue 1355: the camera picture paused by the system plays again while the camera is on', i1355.keeps && i1355.said, i1355);
    const i1331 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), r = await (await fetch(new URL('./devices/stage-camera/round-eyes.js' + v.search, v))).text(); return { along: /const n = Math\\.max\\(16, Math\\.ceil\\(r \\/ STEP\\)\\)/.test(r) /* the whole line: 16 looks at least, one every STEP m (issue 1400) */, everyShot: /clamp\\(wanted, low,/.test(r) };`);
    check('issue 1331: on the hill the camera never has the slope between it and her (the whole line, every shot)', i1331.along && i1331.everyShot, i1331);
    const i1339 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), d = await (await fetch(new URL('./devices/gpu/drawn.js' + v.search, v))).text(); return { files: /const isFile = /.test(d), copied: /if \\(!isFile\\(image\\)\\) return image\\.getContext\\('2d'\\)\\?\\.getImageData/.test(d) && /drawImage\\(image, 0, row, width, rows, 0, 0, width, rows\\)/.test(d) /* a file's strip is copied through a canvas (issue 1868) */ };`);
    check('issue 1339: pictures from models\' files (the taxis) come back after the phone gives the 3D back', i1339.files && i1339.copied, i1339);
    // Issue 1302 (「離開這個building 的時候，要zoom out到可以點其它building」): out of a level, the map's shot is the whole town.
    const i1302 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), get = async f => (await fetch(new URL(f + v.search, v))).text(), levels = await get('./flow/play-levels.js'), play = await get('./coach/roam/play-mode.js'); return { exit: /mapView\\(facing, \\{ wide: true \\}\\)/.test(levels), town: /kind === 'town' \\? townShot\\(\\)/.test(play) };`);
    check('issue 1302: out of a building the camera shows the whole town, every house in reach', i1302.exit && i1302.town, i1302);
    // Issue 1306 (「離開building的時候，會算出角度，讓鏡頭朝北，算出zoom out，看到整個城市」): the way out looks north, as far as the whole town takes.
    const i1306 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), m = await import(new URL('./devices/stage-camera/map-view.js' + v.search, v).href), play = await (await fetch(new URL('./coach/roam/play-mode.js' + v.search, v))).text(); const r = m.townView([[-43, 0, -20], [43, 0, 25]], { fov: 35, aspect: .46 }, [0, 1.5, 0], { el: 1.27 }); return { north: m.EXIT.az === Math.PI / 2, r, used: /townView\\(SEEN, camera, MIDDLE, \\{ az, el \\}\\)/.test(play) };`);
    check('issues 1306, 1311: out of a building the camera looks north at the 32 houses, as near as shows them all', i1306.north && i1306.used && i1306.r > 50 && i1306.r < 400, i1306);
    // Issue 1301 (「一台計程車太少，改成有三台」): three taxis on the town's road, apart.
    const i1301 = await page(`let s = window.__yoga2Coach?.(); while (s?.parent) s = s.parent; const at = []; s?.traverse(o => { if (o.name === 'Yoga2Car') at.push([o.position.x, o.position.z]); }); const apart = at.every((a, i) => at.every((b, k) => k === i || Math.hypot(a[0] - b[0], a[1] - b[1]) > 2.6)); return { taxis: at.length, apart };`);
    check('issue 1301: three taxis drive round the town, apart', i1301.taxis === 3 && i1301.apart, i1301);
    // Issue 1309 (「任何紅磚道都可以點，就是走過去停在那」): a tap on the paving, not on a house, sends her there.
    const i1309 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), get = async f => (await fetch(new URL(f + v.search, v))).text(), levels = await get('./flow/play-levels.js'), play = await get('./coach/roam/play-mode.js'); return { tap: /if \\(!hit\\) return playMode\\.tapStreet\\?\\.\\(x, y\\)/.test(levels), street: /function tapStreet\\(x, y\\)[\\s\\S]{0,400}onWay\\(at\\.x, at\\.z\\)/.test(play) };`);
    check('issue 1309: a tap on any street walks her there', i1309.tap && i1309.street, i1309);
    // Issue 1362 (「不能再進去鐵塔」): out of a building she stands at its door; asked for the same building again, she goes in.
    if (levels.length) { const a = levels[0];
      const i1362 = await page(`${H} if(!(L.state.phase==='show'&&L.state.level==='${a.id}')){ await T.call('go_level',{number:${a.number}}); await until(()=>L.state.phase==='show'&&L.state.level==='${a.id}',180000); }
        await T.call('back_to_map',{}); const out=await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); await sleep(1500);
        await T.call('go_level',{number:${a.number}}); const again=await until(()=>L.state.phase!=='map'&&L.state.level==='${a.id}',90000);
        return {out,again,phase:L.state.phase,level:L.state.level};`);
      check('issue 1362: out of a building, asked for it again, she goes back in', i1362.out && i1362.again, i1362); }
    // Issue 1366 (「要可以走路上山」): sent to the tower on the hill she walks up the road, no taxi, and goes in.
    { const tower = order.find(l => spots.get(l.id)?.hill);
      if (tower) { const i1366 = await page(`${H} if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); }
        const log=()=>(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]), s0=performance.now(), since=Date.now(), taxis=()=>log().filter(e=>e.type==='taxi'&&Date.parse(e.at)>=since).length, t0=0; // counted by time: the log keeps only its newest events
        await T.call('go_level',{number:${tower.number}}); const inside=await until(()=>L.state.phase!=='map'&&L.state.level==='${tower.id}',240000);
        return {inside,taxi:taxis()-t0,seconds:Math.round((performance.now()-s0)/1000),phase:L.state.phase};`);
        check('issue 1366: to the tower she walks up the hill, no taxi, and goes in', i1366.inside && i1366.taxi === 0, i1366); } }
    // Issue 1317 (「為什麼從瑜伽館出來就沒有整個鳥瞰城市」): out of the yoga hall as out of a level, the whole town.
    const i1317 = await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), src = await (await fetch(new URL('./flow/play-levels.js' + v.search, v))).text(); return { wide: (src.match(/mapView\\(facing, \\{ wide: true \\}\\)/g) || []).length };`);
    check('issue 1317: out of the yoga hall the camera shows the whole town too', i1317.wide === 2, i1317);
    const i1255 = await page(`return window.__yoga2Frames?.() || null;`);
    check('issue 1255: the 3D\'s draws and the gaps between them are recorded for the debug bundle', Boolean(i1255) && i1255.drawn > 30 && Number.isFinite(i1255.worstGapMs) && Array.isArray(i1255.long), i1255 && { drawn: i1255.drawn, worst: i1255.worstGapMs, gaps: i1255.gapsMs });
    // 「換教練」 (issue 1107: the page stays): a GLB from the device, then 還原 Luna: the button and the name are what is so now.
    // Not here, they need our host or a full device: a building kept while the host has no record of it, a lost answer (409), a
    // refused 重做, a slow upload, 我的造型 that cannot be kept, a pet waiting when the host starts again (tests/host-custom-flows.test.js, report-server/test_server.py).
    // First out of the tower she was sent to (1366): while a show plays, a new coach waits for its end (coach-glb.js AFTER_SHOW), longer than this looks on a busy Mac.
    const card = await page(`${H} if(L.state.phase!=='map'){ await T.call('back_to_map',{}); await until(()=>L.state.phase==='map'&&!T.state.doing&&!T.state.busy,60000); } const $=id=>document.getElementById(id), now=()=>({reset:!$('coach-reset').hidden,says:$('coach-glb-status').textContent}); const before=now();
      const V=new URL(document.querySelector('script[src*="app.js?v="]').src).search /* of this release, as every file the site asks for */, glb=await (await fetch(new URL((/\\/src\\//.test(document.querySelector('script[src*="app.js?v="]').src)?'./public/coaches/':'./coaches/')+'orange.glb'+V, document.baseURI))).blob() /* the repo's page: public/; a built one (an app): beside it. One right request, no 404 of the test's own */, files=new DataTransfer(); files.items.add(new File([glb],'mine.glb'));
      $('coach-glb').files=files.files; $('coach-glb').dispatchEvent(new Event('change',{bubbles:true})); await until(()=>/目前教練：mine|不能用/.test($('coach-glb-status').textContent),120000); const own=now();
      $('coach-reset').click(); await until(()=>/Luna（預設）|還原失敗/.test($('coach-glb-status').textContent),120000); return {before,own,back:now()};`);
    check('換教練: after a GLB from the device 還原 Luna can be pressed, and after it Luna is named', card.own.reset && /mine\.glb（你的 GLB）/.test(card.own.says) && !card.back.reset && /Luna（預設）/.test(card.back.says), card);
  }
  if (issuesOnly) break walk;
  // 3. Every level: walk there, the whole show, the yoga after it, out.
  for (const [i, level] of levels.entries()) {
    const tag = `第 ${level.number} 關 ${level.name}`, byNext = i > 0 && i % 2 === 0; // every other one by 下一關 from the last result
    const go = await page(`${H} const seen=[]; const t0=performance.now();
      const r = ${byNext} ? (document.querySelector('#level-panel [data-level-action="next"]')?.click(), {text:'下一關'}) : await T.call('go_level',{number:${level.number}});
      const ok=await until(()=>{const p=L.state.phase+':'+(L.state.level||''); if(seen.at(-1)!==p)seen.push(p); return L.state.phase==='show'&&L.state.level==='${level.id}';},180000);
      await sleep(4000);
      // By the show's name, not the address: from a place's pack the address is a blob (2026-12-17: every level failed here while its music played).
      const w0=performance.now(); await until(()=>{const s=window.__yoga2Sound?.(); return s?.name==='${level.show}'&&s.state!=='over'; /* not the one a check before this played (--level=) */},${music.has(level.show) ? 15000 : 1000}); const waited=Math.round(performance.now()-w0), wa=window.__yoga2Sound?.(), FD=()=>window.__yoga2FramesDrawn?.()??0; /* a stalled page (run 3: 2 frames in 4.7 s while her twin was built) is not a stuck sound, and waiting for frames let the show end (run 4): 400 ms at a time, up to 10 tries, until it moves */ let t1=wa?.time, t2=t1, s1=L.showTime, f1=FD(), tries=0; for(;tries<10;tries++){ t1=wa?.time; await sleep(400); t2=wa?.time; if(t2>t1) break; } const plays=wa?{name:wa.name,via:wa.via,state:wa.state,moves:t2>t1,t1:+(t1??-1).toFixed(2),t2:+(t2??-1).toFixed(2),waited,tries,show:[s1,L.showTime],frames:FD()-f1,waitsTap:L.showWaitsForTap??null}:null; /* numbers to tell a stuck clock from a slow page (0.19.0 test) */
      /* why a show ended early (12-22: 夜市格鬥 over at 16 of its 30 s on a loaded Mac): its runtime events, walks aside, the pause */ const diag={phase:L.state.phase,showTime:L.showTime??null,paused:L.paused??null,events:(JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]).filter(e=>e.type==='show').slice(-12).map(e=>[e.phase,e.code,String(e.at||e.t||'').slice(11,19)].filter(Boolean).join(':'))}; return {ok,said:r.text,seen,secs:Math.round((performance.now()-t0)/100)/10,top:top(),bar:bar(),panel:panel(),driven:L.drivesCoach(),plays,diag};`);
    check(`${tag}: walk in, the show starts (${byNext ? '下一關 from the last level' : 'from the map'})`, go.ok, `${go.secs} s, ${go.seen.join(' > ')}`);
    if (!go.ok) { await shot(`${level.id}-stuck`); break; }
    if (i > 0) check(`${tag}: came through the map`, go.seen.some(p => p.startsWith('map')), go.seen);
    check(`${tag}: top 回地圖, no course bar, 跳過 in the panel`, go.top === '回地圖' && !go.bar && (go.panel.includes('跳過') || (asks.has(level.show) && go.panel.includes('快一點'))) /* while she acts a choice it is 快一點 */, { top: go.top, bar: go.bar, panel: go.panel, ...(go.bar || !go.driven ? { diag: go.diag } : {}) });
    check(`${tag}: the show drives the coach`, go.driven);
    // A show may have no music (破屋翻修, its author's choice: the story is told and spoken): then no other show's goes on.
    if (level.show && music.has(level.show)) check(`${tag}: its sound plays`, go.plays?.name === level.show && go.plays.state === 'playing' && go.plays.moves, go.plays);
    else if (level.mv) check(`${tag}: one of its own songs plays`, go.plays?.name?.startsWith(`${level.show}:`) && go.plays.state === 'playing' && go.plays.moves, go.plays); // the party's songs are its game's, not the show's one file (issue 2998)
    else if (level.show) check(`${tag}: no music of its own, and none left from the level before`, !go.plays?.moves, go.plays);
    await shot(`${level.id}-show`);
    // The whole show, then her yoga lesson to its end.
    // The show's end is its own step, so the event chart times the show alone (issue 376: the lesson after
    // it was counted in, 2–8 times the show's length).
    // A show that asks (破屋翻修) waits for the person: choose, one answer after another, to an ending, then on to the lesson.
    if (asks.has(level.show)) {
      const played = await page(`${H} const t0=performance.now(), asked=[], act=n=>document.querySelector('#level-panel [data-level-action="'+n+'"]');
        const ok=await until(()=>{ if(act('replay')) return true; const open=[...document.querySelectorAll('#show-choices:not([hidden]) .choice:not(:disabled):not([data-lesson])')];
          if(open.length){ const ask=document.querySelector('.choice-ask')?.firstChild?.textContent; if(asked.at(-1)!==ask){ asked.push(ask); open[asked.length%open.length].click(); } } else if(asked.length>1) act('hurry')?.click(); return false; },300000);
        const ending=document.querySelector('.choice-ask')?.textContent; await sleep(500); return {ok,asked:asked.length,ending,secs:Math.round((performance.now()-t0)/1000)};`, 320000);
      check(`${tag}: its questions are answered one after another, to an ending`, played.ok && played.asked >= (level.mv ? 2 : 3) /* the party can be ended at its second question */ && !/undefined|NaN/.test(played.ending || 'undefined'), played); await shot(`${level.id}-ending`);
      await page(`document.querySelector('#level-panel [data-level-action="show-done"]')?.click(); return 1;`);
    }
    // Who ended it (play-levels.js writes end-<type>:<show s>s:<by>): its clock or its own game, never a skip nobody asked for.
    const showEnd = await page(`${H} const t0=performance.now(); const showOk=await until(()=>L.state.phase!=='show',240000); /* a 30 s show takes up to 163 s where Chrome draws in software */
      // This show's own end: logged after its level's last 'show' step, so the level before is never read for it.
      const ended=()=>{const log=JSON.parse(localStorage.getItem('yoga2.runtime.v1')||'{}').events||[]; return log.slice(log.findLastIndex(e=>e.type==='level'&&e.phase==='show'&&e.code==='${level.id}')+1).findLast(e=>e.type==='show'&&/^end-/.test(e.phase||''));};
      if(showOk) await until(ended,3000); const end=ended();
      return {showOk,end:end?[end.phase,end.code].join(':'):null,showSecs:Math.round((performance.now()-t0)/1000)};`, 250000);
    check(`${tag}: the show plays to its end (by its clock or its game)`, showEnd.showOk && (asks.has(level.show) /* its ending was pressed above */ || /:(clock|game|live)$/.test(showEnd.end || '')), showEnd);
    const yoga = await page(`${H}
      const inLesson=await until(()=>L.state.phase==='lesson',30000); await sleep(3000);
      return {inLesson,lesson:{top:top(),panel:panel(),barShown:shown('.stage-playback'),fullscreen:document.body.classList.contains('practice-fullscreen'),name:document.getElementById('stage-lesson')?.textContent}};`);
    await shot(`${level.id}-yoga`); // now, in the lesson: at its end the picture is the result's
    Object.assign(yoga, await page(`${H} const lesson=${JSON.stringify(yoga.lesson)};
      // As long as the lesson says it is (「站姿前彎 · 03:03」) and 90 s more (issue 388: 240 s cut a 3-minute lesson off).
      const mmss=/(\\d+):(\\d\\d)/.exec(lesson.name||''), lessonS=mmss?(+mmss[1]*60+ +mmss[2]):150;
      const done=await until(()=>L.state.phase==='result',(lessonS+90)*1000); await sleep(1500);
      const cam=window.__yoga2CameraSource?.(); return {done,result:{lens:cam?Math.round(2*Math.atan(1/cam.lens.projection[5])*180/Math.PI):null,top:top(),panel:panel(),bar:bar(),status:document.getElementById('level-status')?.textContent,...(done?{}:{who:(window.__yoga2CourseActions?.()||[]).slice(-10),voice:document.getElementById('voice-status')?.textContent?.slice(0,60),events:((await window.__yoga2Capture?.({images:false}))?.diagnostics?.runtime?.current?.events||[]).filter(e=>/voice|microphone|speech|course|sound/.test(e.type)).slice(-30),probe:(window.__probe||[]).slice(-120)})}};`, 720000));
    check(`${tag}: then her yoga lesson, with the course bar`, yoga.inLesson && yoga.lesson.top === '回地圖' && yoga.lesson.panel.length === 0 && yoga.lesson.barShown === yoga.lesson.fullscreen, yoga.lesson);
    check(`${tag}: the result has the town's lens, not the lesson's long one (her head is in the picture)`, yoga.result.lens === null || yoga.result.lens > 25, { lens: yoga.result.lens });
    check(`${tag}: the lesson ends in the result (下一關 / 再一次, no course bar)`, yoga.done && yoga.result.panel.includes('再一次') && (levels[i + 1] ? yoga.result.panel.includes('下一關') : true) && !yoga.result.bar, yoga.result);
    await shot(`${level.id}-result`);
    const next = levels[i + 1];
    if (!next || !(i % 2 === 1)) {
      // Out by the top button: she comes out of this level's door onto the map.
      const back = await page(`${H} document.getElementById('play-mode').click(); const ok=await until(()=>L.state.phase==='map'&&!document.getElementById('level-fade')?.classList.contains('dark'),20000); await sleep(1200);
        return {ok,me:me(),top:top(),bar:bar()};`);
      const s = spots.get(level.id);
      check(`${tag}: 回地圖 → out of its door`, back.ok && Math.hypot(back.me.x - doorFront(s).x, back.me.z - doorFront(s).z) < 1.5 && back.top === '進入瑜伽館' && !back.bar, back);
    }
  }

  // 4. Back into the hall: out of the level, across the map, in at the 瑜伽館 door.
  const home = await page(`${H} const seen=[]; const r=await T.call('back_to_practice',{});
    // Her walk goes by drawn frames (about 1000 from the farthest door): 3000 of them, however slowly a busy Mac draws.
    const F=()=>window.__yoga2FramesDrawn?.()??0, f0=F(), t0=performance.now(), off=()=>document.documentElement.dataset.playMode==='off';
    await until(()=>{const p=L.state.phase+'/'+(document.documentElement.dataset.playMode||'off'); if(seen.at(-1)!==p)seen.push(p); return off()||F()-f0>3000;},300000); const ok=off(), frames=F()-f0, secs=Math.round((performance.now()-t0)/1000); await sleep(1500);
    return {ok,said:r.text,seen,top:top(),frames,secs};`, 320000);
  check('回瑜伽館: walks back into the hall', home.ok && home.top === '離開瑜伽館', home);
  await shot('hall-again');

  // 5. The levels' own self-test (the apps run the same one).
  const self = await page(`return await window.__yoga2Levels.selfTest(${attach ? '' : '{showMs:180000}'});`, 300000);
  check('the levels self-test', self?.ok, self?.steps?.map(s => `${s.ok ? '✓' : '✗'} ${s.name}${s.ok ? '' : ` (${(typeof s.detail === 'object' ? JSON.stringify(s.detail) : String(s.detail ?? '')).slice(0, 240)})`}`).join(', '));

  }
  // Whether the graphics memory comes back: the hall and the town first, then every level, in and out twice (src/flow/memory-check.js).
  if (!issuesOnly) { const memory = await page(`return await window.__yoga2Memory.check();`, 1500000); check('the graphics memory comes back: hall, town, every level twice', memory?.ok, { failed: memory?.steps?.filter(s => !s.ok), table: memory?.table }); }
  // 6. Files: nothing failed, each place came in one pack, no loose pool files.
  const packs = requests.filter(p => p.startsWith('packs/')), pool = requests.filter(p => p.includes('/pool/'));
  check('no failed request', badResponses.length === 0, badResponses.slice(0, 8));
  const wantSuffix = desktop ? /\.bin$/ : /\.s\.bin$/;
  // The apps have their files on the phone and read them one by one (level-prefetch.js): packs are the website's.
  if (!attach) {
    check(`places come in packs (${desktop ? '.bin' : '.s.bin'})`, packs.length > 0 && packs.every(p => wantSuffix.test(p) && (desktop ? !/\.s\.bin$/.test(p) : true)), [...new Set(packs)]);
    // The person, 2026-12-14: after 點版號更新 some files were new and some old. Every file the page fetches from its
    // own site carries the release version (?v=), so the browser cannot mix an old one in (src/versioned.js).
    // The same check runs by itself before every release (scripts/check-file-versions.mjs).
    { const loose = looseFiles(fullRequests, new URL(await page(`return location.href`)).origin, version);
      check('every file from the site carries the release version (no old file mixed in after an update)', loose.length === 0, loose.slice(0, 12)); }
    check('each pack downloaded once', packs.length === new Set(packs).size, packs.length - new Set(packs).size ? packs : undefined);
    check('no loose pool files', pool.length === 0, pool.slice(0, 5));
  }
  check('no exception on the page', exceptions.length === 0, exceptions.slice(0, 5));
  ws.close();
} catch (error) {
  check('the test ran to the end', false, String(error?.message || error).slice(0, 300));
} finally {
  browser?.kill(); server?.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
}
// 7. 「基本檢查」 (docs/RULES.md), after the page's own browser is closed: each opens its own.
if (!attach && !desktop && !issuesOnly && !memoryOnly && !only && !process.argv.includes('--no-basic')) for await (const r of basicChecks()) check(r.name, r.ok, r.detail);
const result = { device, version, startedAt, endedAt: new Date().toISOString(), ok: fail.length === 0, failed: fail, checks, aways, standInMedia: standIn };
await mkdir(out, { recursive: true }); await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 2) + '\n');
console.log(`\nrelease test (${device}, v${version}): ${result.ok ? 'passed' : `FAILED ${fail.length}`} — ${checks.length} checks; pictures in ${out}`);
process.exit(result.ok ? 0 : 1);
