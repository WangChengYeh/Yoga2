// Checks the installed Android app through the WebView inspector (adb forward).
//   node scripts/android-self-test.mjs <devtools port> <report.json>
// Same checks as the Mac and Windows self-tests; on a device whose GPU cannot run
// the AI it checks the clear message and that the fixed voice phrases still work.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { aiLoaded, keepGuard, setVolumeCommand } from './android-phone-parts.mjs';
import { NIGHT, SILENT_PAGE, STOP_PAGE, endAtNight, maySound } from './silent-page.mjs';
const [port, output] = process.argv.slice(2);
const started = Date.now(); const checks = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const record = (name, ok, detail) => { checks.push({ name, status: ok == null ? 'skipped' : ok ? 'pass' : 'fail', detail: String(detail ?? ''), seconds: Math.round((Date.now() - started) / 1000) }); console.log(`${ok == null ? 'SKIP' : ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); };
const report = (ai, more = {}) => { const failed = checks.filter(c => c.status === 'fail').length; writeFileSync(output, JSON.stringify({ app: 'android', ai, failed, seconds: Math.round((Date.now() - started) / 1000), ...more, checks }, null, 2)); return failed; };
let target;
for (let i = 0; i < 60 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url.includes('appassets')); } catch {} if (!target) await sleep(1000); }
if (!target) { record('inspector reachable', false, 'no page'); writeFileSync(output, JSON.stringify({ failed: 1, checks }, null, 2)); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const waiting = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async body => { const m = await send('Runtime.evaluate', { expression: `(async()=>{${body}})()`, awaitPromise: true, returnByValue: true }); return m.result?.result?.value ?? null; };
const wait = async (body, seconds, progress) => { for (let s = 0; s < seconds; s++) { const v = await js(body).catch(() => null); if (v != null) return v; if (progress && s % 15 === 0) console.log(`  … ${s} s: ${await js(progress).catch(() => '')}`); await sleep(1000); } return null; };
const speed = () => js(`return Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed)`);
const say = text => js(`document.getElementById('voice-reply').textContent='';document.getElementById('voice-input').value=${JSON.stringify(text)};document.getElementById('voice-form').requestSubmit();return true`);

// #1628: listen once with the app's own recognizer (the shim) while play() makes a sound; heard: 「慢」 in what it heard.
async function listenWhile(play, seconds = 8) {
  await js(`const r=new webkitSpeechRecognition();r.lang='zh-TW';r.interimResults=true;const o={text:'',started:false,ended:false,error:null,stop:()=>{try{r.abort()}catch{}}};
    r.onstart=()=>{o.started=true};r.onresult=e=>{o.text=Array.from(e.results).map(x=>x[0].transcript).join('')};r.onerror=e=>{o.error=e.error};r.onend=()=>{o.ended=true};
    window.__yoga2Hear?.stop();window.__yoga2Hear=o;r.start();return true`);
  await wait(`const h=window.__yoga2Hear;return h.started||h.ended?true:null`, 6);
  await sleep(300); await play();
  await wait(`const h=window.__yoga2Hear;return /慢/.test(h.text)||h.ended?true:null`, seconds);
  const h = await js(`const h=window.__yoga2Hear;h.stop();return {text:h.text,error:h.error}`) ?? { text: '', error: 'no answer' };
  await sleep(800);
  return { heard: /慢/.test(h.text), text: h.text, error: h.error };
}
// #1628: a person's voice from this computer: a recording (YOGA2_VOICE_FILE, played with ffplay) or the computer's own speech.
function hostVoice() {
  const file = process.env.YOGA2_VOICE_FILE;
  const runs = (cmd, args) => { try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 15000 }); return true; } catch { return false; } };
  const has = cmd => { try { execFileSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { stdio: 'ignore' }); return true; } catch { return false; } };
  if (file && has('ffplay')) return { name: `the computer plays ${file}`, say: () => runs('ffplay', ['-nodisp', '-autoexit', '-loglevel', 'quiet', file]) };
  if (process.platform === 'darwin') return { name: 'the Mac says 「慢一點」', say: () => runs('say', ['-v', 'Meijia', '慢一點']) };
  if (process.platform === 'win32') return { name: 'Windows says 「慢一點」', say: () => runs('powershell', ['-NoProfile', '-c', "Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$v=$s.GetInstalledVoices()|?{$_.VoiceInfo.Culture.Name -like 'zh*'}|select -First 1;if(!$v){exit 1};$s.SelectVoice($v.VoiceInfo.Name);$s.Speak('慢一點')"]) };
  if (has('espeak-ng')) return { name: 'espeak-ng says 「慢一點」', say: () => runs('espeak-ng', ['-v', 'cmn', '慢一點']) };
  return null;
}
// #1636: did a sentence really come out of the speaker? The phone's raw microphone (no echo cancel, no gain) measures the
// loudest 100 ms before it and while it is said; it must end, and be clearly (10 dB) above the room.
// Loud only while measuring (android/test.sh sets YOGA2_ADB and the two volumes); quiet again right after.
function mediaVolume(level) {
  if (!process.env.YOGA2_ADB || level == null || level === '') return;
  try { execFileSync(process.env.YOGA2_ADB, ['shell', setVolumeCommand(Number(level))], { stdio: 'ignore', timeout: 10000 }); } catch {}   // #1781: both ways (ColorOS)
}
const HEARD = maySound();
if (!HEARD) { mediaVolume(0); await keepGuard(send, SILENT_PAGE) || (record('the page is silent', false, 'it would play at night: stopped'), report(null), process.exit(1)); }   // before the page is ready: she greets as soon as it is
// Begun by day and the night comes: the page, her voice and the volume stop at once, what was checked is written down, and it ends with 3.
else endAtNight(() => {
  js(`${STOP_PAGE} return true`); mediaVolume(0); process.env.YOGA2_QUIET_VOLUME = process.env.YOGA2_MEASURE_VOLUME = '0';
  record('stopped: the night came', null, NIGHT); report(null, { stopped: 'night' }); setTimeout(() => process.exit(3), 500);
});
async function speakerLoudness(text) {
  if (!HEARD) return { ok: null, detail: NIGHT };
  mediaVolume(process.env.YOGA2_MEASURE_VOLUME);
  try { return await measureSpeaker(text); } finally { mediaVolume(process.env.YOGA2_QUIET_VOLUME); }
}
async function measureSpeaker(text) {
  const r = await js(`const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    const c=new AudioContext();await c.resume();const a=c.createAnalyser();a.fftSize=2048;c.createMediaStreamSource(s).connect(a);const b=new Float32Array(a.fftSize);
    const loudest=async(until)=>{let top=-120;while(!until()){a.getFloatTimeDomainData(b);let e=0;for(const v of b)e+=v*v;top=Math.max(top,10*Math.log10(e/b.length+1e-12));await new Promise(r=>setTimeout(r,50));}return Math.round(top);};
    const t0=performance.now();const room=await loudest(()=>performance.now()-t0>800);
    let end=null;const u=new SpeechSynthesisUtterance(${JSON.stringify(text)});u.lang='zh-TW';u.volume=1;const t1=performance.now();
    u.onend=()=>{end='ended'};u.onerror=e=>{end='error '+e.error};speechSynthesis.cancel();speechSynthesis.speak(u);
    const said=await loudest(()=>end||performance.now()-t1>10000);s.getTracks().forEach(t=>t.stop());c.close();
    return {room,said,end:end||'timeout'}`).catch(e => ({ error: String(e) }));
  if (!r || r.error) return { ok: false, detail: `no measure: ${r?.error ?? 'no answer'}` };
  return { ok: r.end === 'ended' && r.said - r.room >= 10, detail: `${r.end}; room ${r.room} dB, sentence ${r.said} dB` };
}

const page = await wait(`return document.readyState==='complete'&&document.getElementById('play')?location.href:null`, 60);
record('page loads from the app (offline)', page?.startsWith('https://appassets.androidplatform.net/'), page);
const flags = await js(`return {control:window.__yoga2AIControl===true,app:window.__yoga2App,native:typeof window.__yoga2NativeLLM?.generate==='function'}`);
record('AI control flags, native AI bridge', flags?.control && flags?.app === 'android' && flags?.native, JSON.stringify(flags));
const shim = await js(`return window.webkitSpeechRecognition&&window.webkitSpeechRecognition.name`);
record('speech recognition comes from Android', shim === 'AppSpeechRecognition', shim);
const voice = await wait(`const v=window.speechSynthesis?.getVoices?.()||[];const zh=v.filter(x=>/^(zh|cmn|yue)/i.test(x.lang));return zh.length?zh.slice(0,3).map(x=>x.lang+' '+x.name).join(', '):null`, 20);
record('speech output (Chinese voice, Android TextToSpeech)', voice != null, voice || 'none');
const spoke = await speakerLoudness('你好');
record('speech output plays a sentence, heard from the speaker (phone microphone)', spoke.ok, spoke.detail);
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
const ready = await wait(`const t=document.getElementById('local-ai-status').textContent;return t.startsWith('AI 對話已開啟')?t:(/失敗|無法|錯誤|沒有下載|需要先下載|空間不夠/.test(t)?t:null)`, 1500, `return document.getElementById('local-ai-status').textContent`);
const loaded = aiLoaded(ready); record('local AI loads (native)', loaded, ready ?? 'nothing said in 25 minutes');
// The coach's AI-made welcome first: a sentence typed while the AI still writes it is held
// (「還在想上一句」), and the test then read the welcome as its answer.
if (loaded) { await wait(`const t=document.getElementById('voice-reply').textContent;return t&&!/思考|準備/.test(t)?t:null`, 60); await sleep(1500); }
if (loaded) for (const [text, want] of [['太快了我跟不上', .5], ['速度恢復正常', 1]]) {
  // Clear the last reply (the welcome) first, so the answer read is the one to this sentence.
  await js(`document.getElementById('voice-reply').textContent='';return true`);
  await say(text); const started = Date.now(); const reply = await wait(`const t=document.getElementById('voice-reply').textContent;return t&&!/思考|準備/.test(t)?t:null`, 90); await sleep(1500);
  const got = await speed(); record(`the fixed rules run 「${text}」 with the AI on`, got === want, `speed ${got}; reply ${reply}; ${((Date.now() - started) / 1000).toFixed(1)} s`);
} else {
  await say('慢一點'); await sleep(1500); const got = await speed();
  record('fixed voice phrase still works (慢一點)', got === .5, got);
}
// #2433: the two above never reach the AI (the rules take them). These do, and the answer must be the AI's own: its words, not the app's.
if (loaded) { const said = await js('return window.__yoga2AiCheck()');
  if (!said?.length) record('the AI answers', false, 'the page has no check of its AI');
  for (const a of said ?? []) record(`the AI answers 「${a.question}」`, a.ok, `${a.seconds} s; reply ${a.reply || 'none'}; asked ${JSON.stringify(a.asked).slice(0, 400)}`); await sleep(1500); }
// The microphone end to end (#1628), below the page's own rule 2 (src/devices/mic/rules.js: what is heard counts only while
// the camera sees a mouth move; on a test bench nobody is in front of it, so the page drops everything and a check through
// the page could never fail, nor pass). The page's listening is turned off and the test listens with its own
// webkitSpeechRecognition (the app's speech shim → SpeechBridge), the same microphone, echo canceller and recognizer.
if (!HEARD) { record('the microphone hears a person', null, NIGHT); record('echo cancel: the phone does not hear its own speaker', null, NIGHT); record('speech output is heard from the speaker while listening (phone microphone)', null, NIGHT); }
else {
  await js(`document.querySelector('[data-speed="1"]')?.click();const b=document.getElementById('voice-toggle');if(b.getAttribute('aria-pressed')==='true')b.click();return true`);
  await sleep(1500);
  // The phone's own speaker: with echo cancel it must not be heard; without it (an older phone) it must be.
  let own = null;
  for (let i = 0; i < 3 && !own?.heard; i++) own = await listenWhile(() => js(`speechSynthesis.cancel();const u=new SpeechSynthesisUtterance('慢一點');u.lang='zh-TW';u.volume=1;speechSynthesis.speak(u);return true`));
  const after = await js(`return window.Yoga2SpeechNative?.microphone?.() ?? 'unknown'`);
  if (after === 'echo-cancel') record('echo cancel: the phone does not hear its own speaker (「慢一點」 said 3 times)', !own.heard, own.heard ? `heard ${own.text}` : `not heard; microphone ${after}${own.error ? '; ' + own.error : ''}`);
  else record('microphone hears 「慢一點」 (phone speaker → its own microphone)', own.heard, own.heard ? `${own.text}; microphone ${after}` : `not heard; microphone ${after}${own.error ? '; ' + own.error : ''}`);
  // #1628: 「not heard」 above is also what a dead microphone or recognizer gives. A person's voice from the computer, which
  // no echo canceller removes, must be heard: not heard after two tries fails (sound with no words included: a broken
  // recognizer; or the phone is too far from the computer, which must be fixed before the run counts).
  if (after === 'echo-cancel') {
    const host = hostVoice();
    let other = null;
    if (host) for (let i = 0; i < 2 && !other?.heard; i++) other = await listenWhile(async () => { host.say(); return true; });
    const peak = await js(`return window.Yoga2SpeechNative?.microphonePeak?.() ?? -1`);
    record(`the microphone hears a person (${host ? host.name : 'no voice on this computer'})`, host ? other.heard : null,
      !host ? 'set YOGA2_VOICE_FILE to a recording of 「慢一點」 (or install espeak-ng / a Chinese SAPI voice)'
        : other.heard ? `heard ${other.text}` : `not heard${other.text ? ` (heard 「${other.text}」)` : ''}; loudest sample so far ${peak}${other.error ? '; ' + other.error : ''}: microphone or recognizer broken, or the phone too far from the computer`);
  }
  // #1636: the coach's voice comes out of the speaker while the app listens (call mode, the coach as call audio), as the
  // app is nearly always used: the phone's raw microphone records it.
  await js(`const b=document.getElementById('voice-toggle');if(b.getAttribute('aria-pressed')!=='true')b.click();return true`);
  await sleep(2500);
  const loud = await speakerLoudness('教練說話的時候，麥克風也開著');
  const mode = await js(`return window.Yoga2SpeechNative?.audioMode?.() ?? 'unknown'`);
  record('speech output is heard from the speaker while listening (phone microphone)', loud.ok, `${loud.detail}; audio mode ${mode}`);
}
// 娛樂模式的關卡: level 1 from the map to its lesson and back (the page's own check, the same on every app).
{ const r = await js(`return window.__yoga2Levels ? await window.__yoga2Levels.selfTest() : null`);
  record('level 1: show, lesson, back to the map', r ? r.ok : false, r ? `${r.steps.map(s => `${s.name} ${s.ok ? 'ok' : 'NO'}`).join('; ')}; ${r.ms} ms` : 'no levels'); }
// Whether the graphics memory comes back: the hall and the town first, then every level twice (docs/BUILD-TEST.md 「記憶體有沒有放掉」).
{ const r = await js(`return window.__yoga2Memory ? await window.__yoga2Memory.check() : null`);
  record('the graphics memory comes back: hall, town, every level twice', r ? r.ok : false, r ? JSON.stringify({ failed: r.steps.filter(s => !s.ok), table: r.table }) : 'no check'); }
{ const r = await js(`return window.__yoga2LookEditor ? await window.__yoga2LookEditor() : null`);
  record('the look editor opens in this app, its coach comes out as a GLB, and it shuts (#3124)', r ? r.ok : false, r ? JSON.stringify(r) : 'no editor'); }
// The stores' rule (#1650, flow/custom.js): nothing made for one player here, and the host never asked for it.
{ const c = await js(`return window.__yoga2Custom ? window.__yoga2Custom() : null`);
  record('no player-made outfits, pets or buildings in the app (#1650)', c ? c.ok && c.app === 'android' : false, c ? JSON.stringify(c) : 'no report'); }
const failed = report(ready);
ws.close(); process.exit(failed ? 1 : 0);
