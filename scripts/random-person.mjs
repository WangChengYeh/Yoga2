// The random person (the person, 2026-12-17: 「模擬人的使用測試，下一步是隨機的，要去哪裡就看有什麼選項，看到貓咪也許就點他，
// 畫面隨機抽樣，Claude 檢查是否有問題，是否需要送issue」). A phone-sized Chrome used by someone who looks at what can be tapped
// now, picks one by chance, waits a while, and goes on. Photos are taken by chance. The program notes what it can notice
// itself; whether something looks wrong is for Claude, who reads the sheets (docs/BUILD-TEST.md 「隨機的人」).
//
//   node scripts/random-person.mjs [--steps 40] [--seed N] [--coach luna|orange|man] [--size 880x412] [--url https://…]     a walk
//   node scripts/random-person.mjs --again test-results/random/<seed>            the same walk again (what is not there is left out)
//   node scripts/random-person.mjs --issue test-results/random/<seed> --step N --title 「…」 --say 「…」   Claude has judged: an issue
// Writes test-results/random/<seed>/: walk.json (every step), photos, sheet-N.jpg (twelve photos each, with their steps).
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { findChrome, freePort } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { choose, dice } from './random-person/choose.mjs';
import { COACHES } from '../src/coach/model/coaches.js';

const arg = (name, or = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const sleep = ms => new Promise(r => setTimeout(r, ms)), REPO = 'WangChengYeh/Yoga2';
if (arg('issue')) { await issue(resolve(arg('issue')), Number(arg('step')), arg('title'), arg('say')); process.exit(0); }

const again = arg('again') ? JSON.parse(await readFile(join(arg('again'), 'walk.json'), 'utf8')) : null;
const [W, H] = (again?.size || arg('size', '412x880')).split('x').map(Number); // another screen: --size 880x412 (on its side), 820x1180 (a tablet)
const seed = again?.seed ?? Number(arg('seed', Math.floor(Math.random() * 1e6))), steps = again?.steps.length ?? Number(arg('steps', 40)), roll = dice(seed);
const out = resolve('test-results/random', String(seed) + (again ? '-again' : '')); await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const server = arg('url') ? null : createServer(async (q, r) => { let path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html'; if (path.includes('..')) { r.writeHead(400); return r.end(); } try { const d = await readFile(join(process.cwd(), path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
if (server) await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = arg('url') || `http://127.0.0.1:${server.address().port}/`, chrome = findChrome(); if (!chrome) { console.error('Set CHROMIUM_BIN to an installed Chrome/Chromium.'); process.exit(2); }
const profile = await mkdtemp(join(tmpdir(), 'yoga2-random-')), debug = await freePort();
const browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, '--no-first-run', '--mute-audio', '--js-flags=--stack-size=500', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
// Who the coach is: another one at each walk, by a dice of its own (issue 914: every check had only Luna).
const coach = COACHES.find(c => c.id === (again ? again.coach || 'luna' : arg('coach', COACHES[Math.floor(dice(seed + 914)() * COACHES.length)].id))); if (!coach) { console.error('--coach: ' + COACHES.map(c => c.id).join(', ')); process.exit(2); }
const walk = { seed, coach: coach.id, size: `${W}x${H}`, url: arg('url') || 'local', version: JSON.parse(await readFile('version.json', 'utf8')).version, startedAt: new Date().toISOString(), steps: [], found: [] };
let step = 0; const found = (what, sure = true) => { const at = { step, what, sure }; if (!walk.found.some(f => f.what === what)) { walk.found.push(at); console.log(`${sure ? '!!' : '??'} ${step} ${what}`); return true; } return false; };
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiting = new Map(), blocked = new Set();
  ws.onmessage = e => { const m = JSON.parse(e.data), p = m.params; if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') found(`程式錯誤：${(p.exceptionDetails.exception?.description || p.exceptionDetails.text).split('\n').slice(0, 2).join(' ').slice(0, 200)}`);
    else if (m.method === 'Network.responseReceived' && p.response.status >= 400) found(`讀不到檔案：${p.response.status} ${p.response.url.slice(0, 140)}`);
    else if (m.method === 'Network.loadingFailed' && p.blockedReason) blocked.add(p.requestId); };
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const page = async body => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
  const touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await sleep(70); await touch('touchEnd', []); };
  for (const d of ['Page', 'Runtime', 'Network']) await send(`${d}.enable`);
  // No report is sent and no AI model is downloaded.
  await send('Network.setBlockedURLs', { urls: ['*api.github.com*', '*report-url*', '*trycloudflare*', '*ngrok*', '*huggingface*', '*.litertlm*'] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE }); await send('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(new URL('./random-person/in-page.js', import.meta.url), 'utf8') });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1.5, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const ready = async (ms, why) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await page(`return Boolean(window.__yoga2Levels && document.getElementById('loading')?.hidden)`)) return true; } catch { /* between two pages */ } await sleep(300); } found(`${why}：載入超過 ${ms / 1000} 秒`); return false; };
  await send('Page.navigate', { url }); await ready(90000, '打開網頁');
  // The change itself is the app's own (coach-glb.js), as the Cosplay 館 calls it.
  if (coach.file) { await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), from = p => new URL(p + v.search, v).href, { coachFile } = await import(from('./coach/model/coaches.js')), { createCoachSwitch } = await import(from('./coach/model/coach-glb.js')); const glb = await (await fetch(coachFile(${JSON.stringify(coach.file)}, ${JSON.stringify(coach.sha)}))).blob(); await createCoachSwitch({ reload() {} }).use(glb, ${JSON.stringify(coach.name)}, { checked: true });`); await send('Page.reload'); await sleep(800); await ready(90000, `換成${coach.name}`); }
  console.log(`教練：${coach.name}`); await tap(200, 300); await sleep(1200);

  const photo = async note => { const data = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 78 })).result?.data; if (!data) return null; const name = `${String(step).padStart(3, '0')}.jpg`; await writeFile(join(out, name), Buffer.from(data, 'base64')); const look = await page(`return window.__person.judge('${data}')`); if (look.spread < 7) found(`畫面幾乎是單一顏色（第 ${step} 步）`, false); else if (look.black > .4) found(`畫面很黑 ${Math.round(look.black * 100)}%（第 ${step} 步，${note}）`, false); return { name, ...look }; };
  const picked = new Map(); let heardAt = 0, slowUntil = 0;
  for (step = 1; step <= steps; step++) {
    let before, seen; try { before = await page('return window.__person.state()'); seen = await page('return window.__person.look()'); } catch (error) { found(`看不到畫面上的選項：${error.message.slice(0, 120)}`); await ready(30000, '等畫面'); continue; }
    const old = again?.steps[step - 1], does = old ? (['kitten', 'car', 'level', 'chapter', 'button', 'select'].includes(old.kind) ? seen.find(s => s.kind === old.kind && s.name === old.name) && { ...seen.find(s => s.kind === old.kind && s.name === old.name), value: old.value } : old) : choose(seen, roll, picked);
    if (!does) { console.log(`   ${step} （不在畫面上）${old.kind} ${old.name}`); continue; }
    const did = { step, kind: does.kind, name: does.name, at: new Date().toISOString(), in: [before.level || (before.town ? '小鎮' : '瑜伽館'), before.phase].filter(Boolean).join('／'), options: seen.map(s => `${s.kind}:${s.name}`) };
    if (slowUntil && step >= slowUntil) { slowUntil = 0; await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); }
    const x = W * (.15 + roll() * .7), y = H * (.18 + roll() * .48);
    if (does.points) { const [px, py] = does.points[Math.floor(roll() * does.points.length)]; await tap(px, py); }
    else if (does.kind === 'button') await tap(does.x, does.y);
    else if (does.kind === 'select') { did.value = does.value ?? does.options[Math.floor(roll() * does.options.length)]; await page(`const e=document.getElementById(${JSON.stringify(does.id)});if(e){e.value=${JSON.stringify(did.value)};e.dispatchEvent(new Event('change',{bubbles:true}));}`); }
    else if (does.kind === 'turn') { const dx = (roll() - .5) * 300, dy = (roll() - .5) * 260; await touch('touchStart', [[x, y]]); for (let k = 1; k <= 10; k++) { await touch('touchMove', [[x + dx * k / 10, y + dy * k / 10]]); await sleep(25); } await touch('touchEnd', []); }
    else if (does.kind === 'zoom') { const from = 40 + roll() * 60, to = 30 + roll() * 110; for (let k = 0; k <= 10; k++) { const d = from + (to - from) * k / 10; await touch(k ? 'touchMove' : 'touchStart', [[W / 2 - d, H * .48], [W / 2 + d, H * .48]]); await sleep(25); } await touch('touchEnd', []); }
    else if (does.kind === 'say') await page(`const i=document.getElementById('voice-input');i.value=${JSON.stringify(does.name)};document.getElementById('voice-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));`);
    else if (does.kind === 'memory') await page('return window.__person.memory()');
    else if (does.kind === 'slow') { slowUntil = step + 4; await send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 60e3, uploadThroughput: 30e3 }); }
    else if (does.kind === 'reload') { heardAt = 0; await send('Page.reload'); await sleep(800); await ready(90000, '重新整理'); }
    did.wait = does.kind === 'watch' ? 6 + roll() * 8 : .4 + roll() * 3.2; await sleep(did.wait * 1000);
    // What the program can notice itself.
    try {
      const after = await page('return window.__person.state()'); did.after = [after.level || (after.town ? '小鎮' : '瑜伽館'), after.phase, after.menu ? '選單開著' : '', ...after.paused].filter(Boolean).join('／');
      if (after.loading) { const t = Date.now(); if (await ready(60000, `第 ${step} 步後的載入畫面（${does.kind} ${does.name}）`)) did.loadedAfter = (Date.now() - t) / 1000; }
      else if (!after.menu && !after.paused.length) { const f = after.frames; await sleep(1500); const then = await page('return window.__person.state()'); if (then.frames === f && !then.menu && !then.paused.length) found(`畫面停住不動（第 ${step} 步，${does.kind} ${does.name}）`); }
      if (coach.file) { const names = JSON.stringify(COACHES.map(c => c.name)); // a button that is a coach's name is a choice of coach (Cosplay 館), not what the show says
        const words = await page(`const coach=new Set(${names}),cap=document.getElementById('show-caption'),ch=document.getElementById('show-choices'); return [cap&&!cap.hidden?cap.innerText:'', ...(ch&&!ch.hidden?[...ch.querySelectorAll('button')].map(b=>b.innerText).filter(t=>!coach.has(t.split('\\n')[0].trim())):[])].join(' ')`); if (/luna/i.test(words) && after.phase !== 'choose') { if (found(`教練是${coach.name}，表演卻寫 Luna：${words.slice(0, 60)}（${did.after}）`)) did.photo = true; } }
      for (const w of await page('return window.__person.layout()')) if (found(`${w}（${did.after}）`, false)) did.photo = true;
      const heard = await page('return window.__person.heard'); for (const h of heard.slice(heardAt)) { if (h.said) (did.said ||= []).push(h.said); if (h.problem) found(h.problem); } heardAt = heard.length;
      if (did.photo || does.kind === 'memory' || does.kind === 'kitten' || does.kind === 'car' || roll() < .4) did.photo = await photo(did.after);
    } catch (error) { found(`第 ${step} 步後頁面沒有回應：${error.message.slice(0, 120)}`); await ready(30000, '等畫面'); }
    walk.steps.push(did); console.log(`   ${step} ${did.in} → ${did.kind} ${did.name}${did.value ? `=${did.value}` : ''} → ${did.after || ''}${did.photo?.name ? `  [${did.photo.name}]` : ''}`);
  }
  // What the app itself wrote down as failures during this walk (the AI is not loaded here, so its own are left out).
  step = steps; try { const log = await page(`return (await window.__yoga2Capture?.())?.diagnostics?.failures?.failures?.map(f=>[f.module,f.code,f.stage||''].join(' '))||[]`); walk.appFailures = log; for (const f of new Set(log)) if (!/^(ai|local-ai) |CONTEXT_LOST/.test(f)) found(`App 自己記下的失敗：${f}`, false); } catch { /* the page is gone: noted above */ }
  await writeFile(join(out, 'walk.json'), JSON.stringify(walk, null, 1));
  // Twelve photos to a sheet, each with what was done before it, for Claude to look at.
  const shown = walk.steps.filter(s => s.photo?.name); await send('Network.setBlockedURLs', { urls: [] }); await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  for (let n = 0; n * 12 < shown.length; n++) {
    const cells = await Promise.all(shown.slice(n * 12, n * 12 + 12).map(async s => `<figure><figcaption><b>${s.step}</b> ${s.kind} ${s.name}${s.value ? `=${s.value}` : ''}<br>${s.after || ''}</figcaption><img src="data:image/jpeg;base64,${(await readFile(join(out, s.photo.name))).toString('base64')}"></figure>`)), across = W > H ? 2 : 4, tall = Math.round((1240 - 6 * (across - 1)) / across * H / W), rows = Math.ceil(cells.length / across);
    await send('Emulation.setDeviceMetricsOverride', { width: 1240, height: rows * (tall + 46), deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'about:blank' }); await sleep(300); const tree = await send('Page.getFrameTree');
    await send('Page.setDocumentContent', { frameId: tree.result.frameTree.frame.id, html: `<style>body{margin:0;display:grid;grid-template-columns:repeat(${across},1fr);gap:6px;font:15px sans-serif}figure{margin:0}figcaption{height:40px;overflow:hidden}img{width:100%;height:${tall}px;object-fit:contain}</style>${cells.join('')}` }); await sleep(700);
    await writeFile(join(out, `sheet-${n + 1}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result.data, 'base64'));
  }
  ws.close(); console.log(`\nseed ${seed}：${walk.steps.length} 步，照片 ${shown.length} 張，程式注意到 ${walk.found.length} 件\n${out}`);
} finally { browser.kill(); server?.close(); await sleep(400); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
process.exit(walk.found.some(f => f.sure) ? 1 : 0);

// Claude looked and it is a fault: the photo goes to the branch test-reports and the issue says how to walk there again.
async function issue(dir, at, title, say) {
  if (!title || !say) throw new Error('--title and --say');
  const run = JSON.parse(await readFile(join(dir, 'walk.json'), 'utf8')), n = run.steps.findIndex(s => s.step === at), s = run.steps[n]; if (!s) throw new Error(`no step ${at}`);
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64e6 }).trim(); let picture = '';
  if (s.photo?.name) { const path = `random/${run.seed}/${s.photo.name}`, tmp = join(tmpdir(), `yoga2-random-${run.seed}.json`); await writeFile(tmp, JSON.stringify({ message: `Random person ${path}`, content: (await readFile(join(dir, s.photo.name))).toString('base64'), branch: 'test-reports' })); gh('api', '-X', 'PUT', `repos/${REPO}/contents/${path}`, '--input', tmp); await rm(tmp, { force: true }); picture = `<img src="https://raw.githubusercontent.com/${REPO}/test-reports/${path}" width="320">\n\n`; }
  const body = `（Claude 的隨機使用測試）\n\n${say}\n\n${picture}**怎麼走到這裡**（v${run.version}，seed ${run.seed}，教練 ${run.coach}）\n${run.steps.slice(Math.max(0, n - 7), n + 1).map(x => `${x.step}. ${x.in}：${x.kind} ${x.name}${x.value ? ` = ${x.value}` : ''} → ${x.after || ''}`).join('\n')}\n\n重走一次：\`node scripts/random-person.mjs --seed ${run.seed} --steps ${run.steps.at(-1).step}\`\n\n程式自己注意到的：${run.found.map(f => f.what).join('；') || '沒有'}`;
  console.log(gh('issue', 'create', '-R', REPO, '--title', `[隨機測試] ${title} · v${run.version}`, '--body', body));
}
