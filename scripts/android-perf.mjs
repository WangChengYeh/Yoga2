// Measures what the phone can do, through the WebView inspector of the running app (adb forward first):
// 3D frames per second at each "3D FPS 上限", and how long the AI takes to answer a voice command.
//   node scripts/android-perf.mjs <devtools port> <report.json>
import { writeFileSync } from 'node:fs';
const [port, output] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url.includes('appassets'));
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const waiting = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const js = async body => (await new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true } })); })).result?.result?.value;
const set = (sel, v) => js(`const e=document.getElementById(${JSON.stringify(sel)});e.value=${JSON.stringify(String(v))};e.dispatchEvent(new Event('change',{bubbles:true}));return e.value`);
// Frames the page actually draws: count canvas redraws through requestAnimationFrame for 6 s.
// The 3D frames actually drawn: screen refreshes (requestAnimationFrame) in which WebGL drew something.
const frames = () => js(`const P=WebGL2RenderingContext.prototype;if(!window.__drawHook){window.__drawHook={drew:false};for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){window.__drawHook.drew=true;return o.apply(this,a);};}}
 let screen=0,drawn=0,go=true,t0=performance.now();const f=()=>{screen++;if(window.__drawHook.drew)drawn++;window.__drawHook.drew=false;if(go)requestAnimationFrame(f)};requestAnimationFrame(f);
 await new Promise(r=>setTimeout(r,6000));go=false;const s=(performance.now()-t0)/1000;return {screen:Math.round(screen/s),drawn:Math.round(drawn/s)}`);
const report = { app: await js(`return window.__yoga2App || null`), aiStatus: null, render: [], ai: [] };
const status = () => js(`return document.getElementById('local-ai-status').textContent.split('\\n')[0]`);
const workload = () => js(`return document.getElementById('workload-status').textContent`);
const setAuto = on => js(`const e=document.getElementById('auto-workload');if(e.checked!==${on}){e.checked=${on};e.dispatchEvent(new Event('change',{bubbles:true}));}return e.checked`);
// With the automatic load control on (what people get), then off (what the phone can draw).
for (const auto of [true, false]) {
  await setAuto(auto);
  for (const fps of [15, 30, 60]) { await set('render-fps', fps); await sleep(1500); const r = await frames(); const w = await workload(); report.render.push({ auto, cap: fps, ...r, workload: w }); console.log(`自動${auto ? '開' : '關'}・3D 上限 ${fps}: 實際畫 ${r.drawn} 張／秒（${w}）`); }
}
await setAuto(true); await set('render-fps', 30);
report.aiStatus = await status(); console.log('AI:', report.aiStatus);
for (const fps of [30, 10]) {
  await set('render-fps', fps);
  for (const text of ['太快了我跟不上', '速度恢復正常']) {
    await js(`document.getElementById('voice-reply').textContent='';document.getElementById('voice-input').value=${JSON.stringify(text)};document.getElementById('voice-form').requestSubmit();return 1`);
    const t0 = Date.now(); let reply = null;
    while (Date.now() - t0 < 90000 && !(reply = await js(`return document.getElementById('voice-reply').textContent||null`))) await sleep(250);
    await sleep(800);
    const row = { renderCap: fps, text, seconds: (Date.now() - t0) / 1000, reply, speed: await js(`return Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed)`), ai: await status() };
    report.ai.push(row); console.log(JSON.stringify(row));
  }
}
writeFileSync(output, JSON.stringify(report, null, 2)); ws.close();
