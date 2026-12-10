// Voice AI control, end to end: the real app (?voice=ai) with the real local AI
// in headless Chrome (WebGPU). Each sentence is typed into the voice box like a
// recognised sentence; the test reads what the AI ran and what the app shows.
//   npm run build
//   node scripts/run-voice-ai-qa.mjs [--models web] [--only 3] [--out test-results/voice-ai]
//        [--model-file path/to/gemma-4-E2B-it-web.litertlm | --download]
// --models system: the Mac's own AI (Apple Intelligence, mac/Yoga2/SystemLLM.swift, the code the
// Mac and iPhone apps run) behind the apps' bridge (window.__yoga2NativeLLM), instead of the web file.
// --models web,system runs both.
// The model comes from a local file, as an app's hand-placed model does (window.__yoga2LocalModels):
// --model-file, or .cache/models/<web file> when it is there. No network for the model then.
// --download tests the real download instead (into .cache/voice-ai-chrome, reused later).
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { basename, extname, join, resolve } from 'node:path';
const argv = process.argv.slice(2), arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.json': 'application/json', '.css': 'text/css', '.task': 'application/octet-stream' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const models = arg('--models', 'web').split(','), root = arg('--out', 'test-results/voice-ai');
// --play: the 娛樂模式 sentences (tests/voice-ai/play-cases.json): the AI turns them into the coach's tools.
const casesFile = process.argv.includes('--play') ? 'tests/voice-ai/play-cases.json' : 'tests/voice-ai/cases.json';
const { cases: all } = JSON.parse(await readFile(casesFile, 'utf8'));
const only = arg('--only') ? Number(arg('--only')) : null, cases = only ? all.slice(0, only) : all;

const webFile = JSON.parse(await readFile('src/llm-models.json', 'utf8')).web[0].file;
const modelFile = !models.includes('web') || argv.includes('--download') ? null : resolve(arg('--model-file', join('.cache/models', webFile)));
if (modelFile && !existsSync(modelFile)) { console.error(`No model file ${modelFile}: put it there, pass --model-file, or --download.`); process.exit(2); }
const localModels = modelFile ? [{ file: basename(modelFile), url: `./local-models/${encodeURIComponent(basename(modelFile))}` }] : [];
if (models.includes('web')) console.log(modelFile ? `Model from the local file ${modelFile}` : 'Model downloaded (--download)');

// The system AI: a helper process that answers one JSON line at a time (scripts/system-llm-tool.swift).
async function systemTool() {
  const exe = resolve('.cache/system-llm-tool');
  await mkdir('.cache', { recursive: true });
  await new Promise((done, fail) => spawn('swiftc', ['-parse-as-library', '-o', exe, 'mac/Yoga2/SystemLLM.swift', 'scripts/system-llm-tool.swift'], { stdio: 'inherit' })
    .on('exit', code => code ? fail(new Error(`swiftc exit ${code}`)) : done()));
  const child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'] }), queue = [];
  let buffer = '';
  child.stdout.on('data', chunk => { buffer += chunk; let i; while ((i = buffer.indexOf('\n')) >= 0) { const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); queue.shift()?.(JSON.parse(line)); } });
  const ask = request => new Promise(done => { queue.push(done); child.stdin.write(JSON.stringify(request) + '\n'); });
  return { ask, stop: () => child.kill() };
}
// The apps' bridge, with generate() going to the helper through a Chrome binding.
const SYSTEM_BRIDGE = status => `(() => { const waiting = new Map(); let next = 0;
  window.__systemReply = (id, answer) => { const w = waiting.get(id); waiting.delete(id); if (!w) return; answer.error ? w.reject({ code: 'GENERATE_FAILED', message: answer.error }) : w.resolve({ text: answer.text }); };
  window.__yoga2NativeLLM = {
    probe: async () => ({ soc: '', ramMB: 16000, freeBytes: 0, present: [], failed: [], remembered: null, backends: [], system: ${JSON.stringify(status)} }),
    load: async ({ contextWindow, candidates }) => { const c = candidates.find(x => x.backend === 'system'); if (!c) throw { code: 'LOAD_FAILED', message: 'no system candidate' }; return { file: 'system', backend: 'system', contextWindow }; },
    generate: request => new Promise((resolve, reject) => { const id = ++next; waiting.set(id, { resolve, reject }); window.__systemAsk(JSON.stringify({ id, messages: request.messages, maxTokens: request.maxTokens, temperature: request.temperature })); }),
    cancel() {} }; })();`;

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (modelFile && path === `/local-models/${basename(modelFile)}`) {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': (await stat(modelFile)).size }); createReadStream(modelFile).pipe(res); return;
  }
  const file = join('dist', path.endsWith('/') ? `${path}index.html` : path);
  try { const data = await readFile(resolve(file)); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/`;

// What the app shows, read from the page itself.
const READ_STATE = `(() => { const $ = id => document.getElementById(id);
  const lesson = Number(($('lesson-count')?.textContent || '').split('/')[0]) || null;
  return { speed: Number(document.querySelector('[data-speed][aria-pressed="true"]')?.dataset.speed), playing: $('play-label')?.textContent === '暫停課程',
    view: document.querySelector('[data-view][aria-pressed="true"]')?.dataset.view || null, lesson, camera: $('camera-toggle')?.textContent === '關閉相機',
    coachSkeleton: $('coach-skeleton-toggle')?.checked, guidance: $('guidance-toggle')?.checked, fullscreen: $('fullscreen-toggle')?.getAttribute('aria-pressed') === 'true',
    transcript: $('voice-transcript')?.textContent || '', reply: $('voice-reply')?.textContent || '', ai: $('local-ai-status')?.textContent || '' }; })()`;
// The same starting point before every sentence, set through the app's own controls.
const RESET = setup => `(async () => { const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)), s = ${JSON.stringify(setup || {})};
  const check = (id, value) => { const box = $(id); if (box.checked !== value) { box.checked = value; box.dispatchEvent(new Event('change')); } };
  if ($('play-label').textContent === '暫停課程') $('play').click();
  $('restart').click(); await wait(150); if ($('play-label').textContent === '暫停課程') $('play').click();
  document.querySelector('[data-speed="' + (s.speed ?? 1) + '"]').click();
  document.querySelector('[data-view="' + (s.view ?? 'front') + '"]').click();
  check('guidance-toggle', true); check('coach-skeleton-toggle', false); check('voice-output', false);
  const cameraOn = () => $('camera-toggle').textContent === '關閉相機';
  if (Boolean(s.camera) !== cameraOn()) { $('camera-toggle').click(); for (let i = 0; i < 40 && Boolean(s.camera) !== cameraOn(); i++) await wait(250); }
  if (s.lesson === 2) { document.querySelectorAll('#lesson-list button')[1]?.click(); await wait(150); if ($('play-label').textContent === '暫停課程') $('play').click(); }
  if (s.playing) $('play').click();
  // 娛樂模式 cases start with the coach on the mat in that mode; every other case outside it.
  const tools = window.__yoga2Tools; tools?.call('set_play_mode', { on: false }); if (s.play) tools?.call('set_play_mode', { on: true });
  await wait(300); $('voice-transcript').textContent = ''; $('voice-reply').textContent = ''; return true; })()`;

async function runModel(size) {
  const tool = size === 'system' ? await systemTool() : null;
  const status = tool ? await tool.ask({ cmd: 'status' }) : null;
  if (tool && !status.available) { tool.stop(); throw new Error(`system AI not available: ${status.status} ${status.reason}`); }
  const debug = 9500 + Math.floor(Math.random() * 400), out = join(root, size);
  const chrome = spawn(chromePath, ['--headless=new', `--user-data-dir=${resolve('.cache/voice-ai-chrome')}`, '--enable-unsafe-webgpu', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required', '--window-size=1280,900', `--remote-debugging-port=${debug}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let tabs = []; for (let i = 0; i < 80 && !tabs.length; i++) { try { tabs = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).filter(t => t.type === 'page'); } catch { /* starting */ } await sleep(250); }
    const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const waiting = new Map(), errors = [];
    ws.onmessage = e => { const m = JSON.parse(e.data);
      if (m.method === 'Runtime.bindingCalled' && m.params.name === '__systemAsk') { const q = JSON.parse(m.params.payload);
        tool.ask(q).then(a => send('Runtime.evaluate', { expression: `window.__systemReply(${q.id}, ${JSON.stringify(a)})` })); } if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300) || m.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const value = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    // Fresh code every run (stale cached modules break the page); the model cache in IndexedDB stays.
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    // --download stands in for the person's click on 「允許下載 AI 模型」.
    if (tool) { await send('Runtime.addBinding', { name: '__systemAsk' }); await send('Page.addScriptToEvaluateOnNewDocument', { source: SYSTEM_BRIDGE(status) }); }
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__yoga2LocalModels=${JSON.stringify(localModels)};${modelFile ? '' : "localStorage.setItem('yoga2.llm.allowDownload','1');"}` });
    await send('Page.navigate', { url: `${base}?voice=ai&aimodel=${size}` });
    const started = Date.now(); let state;
    for (let i = 0; i < 1800; i++) { await sleep(1000); state = await value(READ_STATE); if (state?.ai.startsWith('AI 對話已開啟')) break; if (i % 30 === 0) console.log(`  ${size} loading ${Math.round((Date.now() - started) / 1000)} s: ${state?.ai}`); }
    if (!state?.ai.startsWith('AI 對話已開啟')) throw new Error(`AI not ready: ${state?.ai}`);
    const loadSeconds = Math.round((Date.now() - started) / 1000), rows = [];
    for (const c of cases) {
      await value(RESET(c.setup));
      await send('Runtime.evaluate', { expression: `document.getElementById('voice-input').value=${JSON.stringify(c.text)};document.getElementById('voice-form').requestSubmit();` });
      const t0 = Date.now(); let after;
      for (let i = 0; i < 240; i++) { await sleep(250); after = await value(READ_STATE); if (after?.reply && !after.reply.startsWith('AI 還在準備')) break; if (c.last && !after) break; }
      // Some changes take a moment (the camera starting): wait up to 5 s for the expected state.
      const matches = st => Object.entries(c.state || {}).every(([k, v]) => st?.[k] === v);
      if (!c.last) for (let i = 0; i < 20; i++) { await sleep(250); const st = await value(READ_STATE); if (st) after = st; if (matches(after)) break; }
      const ran = (after?.transcript || '').split(' → ')[1] || null;
      const navigated = c.last ? await value('location.search') : null;
      // expect may list several right answers (「轉過去背對我」: turning left or right 180).
      const expected = Array.isArray(c.expect) ? (c.expect.includes(ran) ? ran : c.expect[0]) : c.expect;
      const decided = c.last ? (navigated?.includes('course=basic2') ? expected : null) : ran;
      const stateOk = Object.entries(c.state || {}).every(([k, v]) => after?.[k] === v);
      rows.push({ text: c.text, expect: c.expect, ran: decided, ok: decided === expected && stateOk, stateOk, wrongAction: Boolean(decided && decided !== expected), reply: after?.reply?.slice(0, 80) || null, ms: Date.now() - t0,
        state: after && Object.fromEntries(Object.keys(c.state || {}).map(k => [k, after[k]])) });
      console.log(`  ${size} ${rows.at(-1).ok ? 'ok ' : 'BAD'} ${c.text} → ${decided ?? '(answer)'}${stateOk ? '' : ' state ' + JSON.stringify(rows.at(-1).state)}`);
    }
    ws.close();
    const result = { model: size, loadSeconds, cases: rows.length, right: rows.filter(r => r.ok).length, wrongActions: rows.filter(r => r.wrongAction).length,
      missed: rows.filter(r => r.expect && !r.ran).length, medianMs: rows.map(r => r.ms).sort((a, b) => a - b)[rows.length >> 1], errors, rows };
    await mkdir(out, { recursive: true }); await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 1));
    return result;
  } finally { chrome.kill(); tool?.stop(); }
}

const lines = ['# Voice AI control', '', `${cases.length} sentences, real app (?voice=ai), headless Chrome, ${new Date().toISOString().slice(0, 10)}. web: Gemma 4 E2B on WebGPU; system: the Mac's own AI (Apple Intelligence) through the apps' bridge.`, '',
  '| Model | Right | Wrong action | Missed (answered instead) | Median reply | First load |', '|---|---|---|---|---|---|'];
const details = [];
for (const size of models) {
  try {
    const r = await runModel(size);
    lines.push(`| ${size} | ${r.right}/${r.cases} | ${r.wrongActions} | ${r.missed} | ${(r.medianMs / 1000).toFixed(1)} s | ${r.loadSeconds} s |`);
    details.push('', `## ${size}`, '', '| Sentence | Expected | AI ran | OK |', '|---|---|---|---|', ...r.rows.map(x => `| ${x.text} | ${x.expect == null ? '(answer)' : [x.expect].flat().join(' / ')} | ${x.ran ?? '(answer)'} | ${x.ok ? '✓' : x.wrongAction ? '✗ wrong' : '✗'} |`));
    if (r.errors.length) details.push('', 'Page errors:', ...r.errors.map(e => `- ${e}`));
  } catch (error) { lines.push(`| ${size} | failed: ${error.message} | | | | |`); }
}
await mkdir(root, { recursive: true }); await writeFile(join(root, 'SUMMARY.md'), [...lines, ...details, ''].join('\n'));
console.log(lines.join('\n')); server.close(); process.exit(0);
