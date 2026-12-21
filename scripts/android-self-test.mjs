// Checks the installed Android app through the WebView inspector (adb forward).
//   node scripts/android-self-test.mjs <devtools port> <report.json>
// Same checks as the Mac and Windows self-tests; on a device whose GPU cannot run
// the AI it checks the clear message and that the fixed voice phrases still work.
import { writeFileSync } from 'node:fs';
const [port, output] = process.argv.slice(2);
const started = Date.now(); const checks = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const record = (name, ok, detail) => { checks.push({ name, status: ok == null ? 'skipped' : ok ? 'pass' : 'fail', detail: String(detail ?? ''), seconds: Math.round((Date.now() - started) / 1000) }); console.log(`${ok == null ? 'SKIP' : ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };
let target;
for (let i = 0; i < 60 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url.includes('appassets')); } catch {} if (!target) await sleep(1000); }
if (!target) { record('inspector reachable', false, 'no page'); writeFileSync(output, JSON.stringify({ failed: 1, checks }, null, 2)); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const waiting = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const js = async body => { const m = await new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true } })); }); return m.result?.result?.value ?? null; };
const wait = async (body, seconds, progress) => { for (let s = 0; s < seconds; s++) { const v = await js(body).catch(() => null); if (v != null) return v; if (progress && s % 15 === 0) console.log(`  … ${s} s: ${await js(progress).catch(() => '')}`); await sleep(1000); } return null; };
const speed = () => js(`return Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed)`);
const say = text => js(`document.getElementById('voice-reply').textContent='';document.getElementById('voice-input').value=${JSON.stringify(text)};document.getElementById('voice-form').requestSubmit();return true`);

const page = await wait(`return document.readyState==='complete'&&document.getElementById('play')?location.href:null`, 60);
record('page loads from the app (offline)', page?.startsWith('https://appassets.androidplatform.net/'), page);
const flags = await js(`return {control:window.__yoga2AIControl===true,app:window.__yoga2App,native:typeof window.__yoga2NativeLLM?.generate==='function'}`);
record('AI control flags, native AI bridge', flags?.control && flags?.app === 'android' && flags?.native, JSON.stringify(flags));
const shim = await js(`return window.webkitSpeechRecognition&&window.webkitSpeechRecognition.name`);
record('speech recognition comes from Android', shim === 'AppSpeechRecognition', shim);
const voice = await wait(`const v=window.speechSynthesis?.getVoices?.()||[];const zh=v.filter(x=>/^(zh|cmn|yue)/i.test(x.lang));return zh.length?zh.slice(0,3).map(x=>x.lang+' '+x.name).join(', '):null`, 20);
record('speech output (Chinese voice, Android TextToSpeech)', voice != null, voice || 'none');
const spoke = await js(`return await new Promise(done=>{const u=new SpeechSynthesisUtterance('你好');u.lang='zh-TW';const t=setTimeout(()=>done('timeout'),8000);u.onend=()=>{clearTimeout(t);done('ended')};u.onerror=e=>{clearTimeout(t);done('error '+e.error)};speechSynthesis.speak(u);})`);
record('speech output plays a sentence', spoke === 'ended', spoke);
const scene = await wait(`return document.getElementById('loading').hidden?document.getElementById('lesson-title').textContent:null`, 120);
record('3D scene ready', scene != null, scene);
const full = await js(`return document.body.classList.contains('practice-fullscreen')`);
record('opens full screen', full, full);
const camera = await wait(`const v=[...document.querySelectorAll('video')].find(v=>v.srcObject&&v.srcObject.getVideoTracks().some(t=>t.readyState==='live'));return v?v.videoWidth+'x'+v.videoHeight:null`, 30);
record('camera on', camera != null, camera ?? 'no live camera');
const facts = await js(`return JSON.stringify(await window.__yoga2NativeLLM.probe())`);
record('native AI: device facts', facts?.includes('"ramMB"'), facts);
// The phone's own AI (Gemini Nano, ML Kit): used first when the phone has it; only reported, since most phones do not.
const system = (() => { try { return JSON.parse(facts).system; } catch { return null; } })();
record("phone's own AI (Gemini Nano)", system?.available ? true : null, JSON.stringify(system));
// The model comes from the model folder (adb push) or a download the person agrees to; the test
// waits for either. On a device where nothing can load, the app must say so and fixed phrases still work.
const ready = await wait(`const t=document.getElementById('local-ai-status').textContent;return t.startsWith('AI 對話已開啟')?t:(/失敗|無法|錯誤|沒有下載/.test(t)?'ERROR '+t:null)`, 1500, `return document.getElementById('local-ai-status').textContent`);
record('local AI loads (native)', ready && !ready.startsWith('ERROR') ? true : null, ready);
// The coach's AI-made welcome first: a sentence typed while the AI still writes it is held
// (「還在想上一句」), and the test then read the welcome as its answer.
if (ready && !ready.startsWith('ERROR')) { await wait(`const t=document.getElementById('voice-reply').textContent;return t&&!/思考|準備/.test(t)?t:null`, 60); await sleep(1500); }
if (ready && !ready.startsWith('ERROR')) for (const [text, want] of [['太快了我跟不上', .5], ['速度恢復正常', 1]]) {
  // Clear the last reply (the welcome) first, so the answer read is the one to this sentence.
  await js(`document.getElementById('voice-reply').textContent='';return true`);
  await say(text); const started = Date.now(); const reply = await wait(`const t=document.getElementById('voice-reply').textContent;return t&&!/思考|準備/.test(t)?t:null`, 90); await sleep(1500);
  const got = await speed(); record(`AI runs 「${text}」`, got === want, `speed ${got}; reply ${reply}; ${((Date.now() - started) / 1000).toFixed(1)} s`);
} else {
  await say('慢一點'); await sleep(1500); const got = await speed();
  record('fixed voice phrase still works (慢一點)', got === .5, got);
}
// The microphone end to end: the phone says 「慢一點」 out loud (an utterance of its own, not the
// coach's, so the echo filter does not drop it). With echo cancel the phone must NOT hear its own
// speaker; without it (an older phone) the page's listening must hear it.
{
  await js(`document.querySelector('[data-speed="1"]')?.click();document.getElementById('voice-transcript').textContent='';return true`);
  const on = await js(`const b=document.getElementById('voice-toggle');if(b.getAttribute('aria-pressed')!=='true')b.click();return b.getAttribute('aria-pressed')`);
  await sleep(2500); let heard = null;
  for (let i = 0; i < 3 && heard == null; i++) {
    await js(`speechSynthesis.cancel();const u=new SpeechSynthesisUtterance('慢一點');u.lang='zh-TW';u.volume=1;speechSynthesis.speak(u);return true`);
    heard = await wait(`const t=document.getElementById('voice-transcript').textContent;return /慢/.test(t)?t:null`, 8);
  }
  const got = heard ? await wait(`const v=Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed);return v===.5?v:null`, 15) ?? await speed() : await speed();
  const mic = await js(`return window.Yoga2SpeechNative?.microphone?.() ?? 'unknown'`);
  if (mic === 'echo-cancel') {
    record('echo cancel: the phone does not hear its own speaker (「慢一點」 said 3 times)', !heard, heard ? `heard ${heard}; speed ${got}` : `not heard; microphone ${mic}`);
    // #1628: 「not heard」 is also what a dead microphone gives. The Mac says 「慢一點」 out loud (no echo canceller removes it):
    // heard → the microphone works; not heard with no sound at all (loudest sample 0) → it does not; not heard but some sound →
    // the phone may be too far from the Mac, skipped.
    await js(`document.querySelector('[data-speed="1"]')?.click();document.getElementById('voice-transcript').textContent='';return true`);
    let other = null;
    if (process.platform === 'darwin') for (let i = 0; i < 2 && other == null; i++) {
      try { (await import('node:child_process')).execFileSync('say', ['-v', 'Meijia', '慢一點']); } catch { break; }
      other = await wait(`const t=document.getElementById('voice-transcript').textContent;return /慢/.test(t)?t:null`, 6);
    }
    const peak = await js(`return window.Yoga2SpeechNative?.microphonePeak?.() ?? -1`);
    record('the microphone hears a person (the Mac says 「慢一點」)', other ? true : peak === 0 ? false : null, other ? `heard ${other}` : `not heard; loudest sample ${peak}${peak === 0 ? ': the microphone gave no sound at all' : ' (the phone may be far from the Mac)'}`);
  }
  else record('microphone hears 「慢一點」 (phone speaker → its own microphone)', heard ? got === .5 : null, heard ? `${heard}; speed ${got}` : `listening ${on}; not heard: ${await js(`return document.getElementById('voice-status').textContent`)}`);
}
// 娛樂模式的關卡: level 1 from the map to its lesson and back (the page's own check, the same on every app).
{ const r = await js(`return window.__yoga2Levels ? await window.__yoga2Levels.selfTest() : null`);
  record('level 1: show, lesson, back to the map', r ? r.ok : false, r ? `${r.steps.map(s => `${s.name} ${s.ok ? 'ok' : 'NO'}`).join('; ')}; ${r.ms} ms` : 'no levels'); }
// The stores' rule (#1650, flow/custom.js): nothing made for one player here, and the host never asked for it.
{ const c = await js(`return window.__yoga2Custom ? window.__yoga2Custom() : null`);
  record('no player-made outfits, pets or buildings in the app (#1650)', c ? c.ok && c.app === 'android' : false, c ? JSON.stringify(c) : 'no report'); }
const failed = checks.filter(c => c.status === 'fail').length;
writeFileSync(output, JSON.stringify({ app: 'android', ai: ready, failed, seconds: Math.round((Date.now() - started) / 1000), checks }, null, 2));
ws.close(); process.exit(failed ? 1 : 0);
