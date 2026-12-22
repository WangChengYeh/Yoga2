import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// docs/MODULES.md (issue 584): what belongs to a device is written only in that device's folder. Each move adds
// its rule here; a use anywhere else then fails this test instead of becoming the next bug.
const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map(String).filter(f => f.endsWith('.js')).map(f => f.replaceAll('\\', '/'));
const code = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(line => line.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n'); // comments may name anything
const outside = (pattern, folder) => files.filter(f => !f.startsWith(folder) && pattern.test(code(f)));

test('layers: sound leaves only through devices/sound-out (step 1)', () => {
  assert.deepEqual(outside(/\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b/, 'devices/sound-out/'), [], 'speechSynthesis');
  assert.deepEqual(outside(/\bAudioContext\b|\bwebkitAudioContext\b|\bcreateBufferSource\b|\bcreateOscillator\b/, 'devices/sound-out/'), [], 'Web Audio');
  assert.deepEqual(outside(/new Audio\(/, 'devices/sound-out/'), [], 'an <audio> player');
});

test('layers: the app hears only through devices/mic (step 2)', () => {
  assert.deepEqual(outside(/\bSpeechRecognition\b|\bwebkitSpeechRecognition\b/, 'devices/mic/'), [], 'the speech recogniser');
  // The recogniser's own events are read in one file.
  assert.deepEqual(outside(/\.onspeechstart\s*=|\.onresult\s*=/, 'devices/mic/'), [], 'recogniser events');
  // Saying a sentence (making an utterance, giving it to the voice) is the sound-out device's.
  assert.deepEqual(outside(/new this\.Utterance\(|synthesis\.speak\(/, 'devices/sound-out/'), [], 'speaking');
});

test('layers: the scene\'s camera is moved only through devices/stage-camera (step 3)', () => {
  // devices/display/scene.js makes the camera and the controls.
  const elsewhere = pattern => outside(pattern, 'devices/stage-camera/').filter(f => f !== 'devices/display/scene.js');
  assert.deepEqual(elsewhere(/\bcamera\.position\.(set|copy|lerp|lerpVectors|add|sub)\(|\bcamera\.lookAt\(/), [], 'where the camera stands');
  assert.deepEqual(elsewhere(/(?<!shadow\.)\bcamera\.(fov|near|far|aspect)\s*=(?!=)|(?<!shadow\.)\bcamera\.updateProjectionMatrix\(/), [], 'the lens (a light\'s shadow camera is not the scene\'s)');
  assert.deepEqual(elsewhere(/\bcontrols\??\.target\.(set|copy|lerp|lerpVectors|add)\(|\bcontrols\??\.update\(/), [], 'the point it looks at');
  assert.deepEqual(elsewhere(/\bcontrols\.(enabled|minDistance|maxDistance|minPolarAngle|maxPolarAngle|enableZoom|enablePan)\s*=(?!=)|Object\.assign\(controls\b/), [], 'the limits of the person\'s turning');
});

test('layers: fingers and keys come in only through devices/touch (step 4)', () => {
  assert.deepEqual(outside(/addEventListener\(\s*'(pointer\w*|touch\w*|wheel|dblclick|mouse\w*)'/, 'devices/touch/'), [], 'pointer, wheel and touch events');
  // ?. on either side counts too (issue 655: `document?.addEventListener?.(e, …)` slipped past).
  assert.deepEqual(outside(/\b(document|doc|window|win)\??\.addEventListener(?:\?\.)?\(\s*'(click|pointerdown|keydown|keyup)'/, 'devices/touch/'), [], 'clicks and keys on the whole page');
  // …and not by a name kept in a variable either (play-levels.js listened for its show's first tap that way).
  assert.deepEqual(outside(/\b(document|doc)\??\.addEventListener(?:\?\.)?\(\s*(?!'yoga2-)[a-zA-Z_$][\w$]*\s*,/, 'devices/touch/'), [], 'page-wide listeners by a variable name');
  assert.deepEqual(outside(/renderer\.domElement\.addEventListener\(\s*'(click|dblclick)'/, 'devices/touch/'), [], 'taps on the 3D picture');
});

test('layers: what the person sees goes through devices/display (step 5)', () => {
  // update.js stays on its own: it must still work when everything else fails to load (tests/update-entry.test.js).
  assert.deepEqual(outside(/\b(document|doc)\.(getElementById|querySelector|querySelectorAll)\(/, 'devices/display/').filter(f => f !== 'update.js'), [], 'finding an element on the page');
  assert.deepEqual(outside(/\brenderer\??\.(render|setRenderTarget|setSize|setPixelRatio|setViewport|setScissor|setScissorTest|domElement)\(?\b/, 'devices/display/').filter(f => f !== 'devices/gpu/memory.js' /* reads the canvas's size for the memory figures: the graphics-card group's, step 6a */), [], 'drawing a frame, its size, the canvas');
  assert.deepEqual(outside(/new THREE\.WebGLRenderer\(|new OrbitControls\(/, 'devices/display/'), [], 'making the renderer and the controls');
  assert.deepEqual(outside(/\brequestFullscreen\(|\bexitFullscreen\(|\bvisualViewport\.addEventListener\(/, 'devices/display/'), [], 'full screen and the keyboard\'s room');
});

test('layers: the person\'s camera is opened only in devices/body-camera (step 6)', () => {
  assert.deepEqual(outside(/\bgetUserMedia\b|\benumerateDevices\b|\bnavigator\??\.mediaDevices\b|\bapplyConstraints\b/, 'devices/body-camera/'), [], 'asking the browser for a camera');
});

test('layers: the graphics card\'s business is in devices/gpu (step 6a)', () => {
  assert.deepEqual(outside(/webglcontextlost|webglcontextrestored/, 'devices/gpu/'), [], 'the 3D taken away and given back');
});

test('layers: the language model is run only in devices/ai (step 6b)', () => {
  assert.deepEqual(outside(/\bnavigator\??\.gpu\b|\b__yoga2NativeLLM\b|llm-models\.json/, 'devices/ai/'), [], 'WebGPU, the apps\' AI bridge, the model list');
});

// Issue 656: hint-display.js, fullscreen.js and fullscreen-tools.js still went to the page themselves.
// The person, 2026-12-16 (issues 761, 762): one module owns every download. Outside it only:
//   update.js                    the updater works when everything else fails, so it depends on nothing
//   devices/code/index.js        asks whether the server answers (not a file); import() itself is the browser's
//   devices/ai/worker.js         wraps the worker's fetch to name a failed file in the report
//   devices/sound-out/music.js   hands the net its window's fetch
//   flow/report-panel.js         sends a report, and asks where to
// three.js's and MediaPipe's own loaders read what the net brought (blob:), or the small pictures beside it.
test('layers: files come down only through devices/net', () => {
  const may = ['update.js', 'update-entry.js', 'devices/code/index.js', 'devices/ai/worker.js', 'devices/sound-out/music.js', 'flow/report-panel.js'];
  assert.deepEqual(outside(/\bfetch\(|\bXMLHttpRequest\b|\.loadAsync\(/, 'devices/net/').filter(f => !may.includes(f) && f !== 'show-kit/scan.js'), []);
  for (const f of ['devices/net/index.js', 'devices/net/file.js', 'devices/net/store.js', 'devices/net/model-file.js']) assert.doesNotMatch(code(f).replace(/from '\.\.\/display\/front\.js[^']*'/, '') /* it imports nothing either */, /from '\.\.\//, `${f}: the net imports nothing outside itself (flow/early.js runs it first)`);
});

test('layers: elements are found only through devices/display/dom.js', () => {
  // update.js is its own script tag, before the app and outside its layers (tests/update.test.js).
  assert.deepEqual(outside(/\bdocument\.(getElementById|querySelector|querySelectorAll)\(/, 'devices/display/dom.js').filter(f => f !== 'update.js'), []);
});

// 「面板 style 使用者不能改」「要讓人覺得整體是一個遊戲」 (the person, 2026-12-16): a building has a place, a show and words; the
// panel, the captions and how they look are the app's. (Drawing on a canvas of its own, for a board or a ball, is allowed.)
test('layers: a building does not touch the page or how it looks', () => {
  for (const file of files.filter(f => /^(buildings|venues|shows|levels)\//.test(f))) {
    const text = code(file); assert.doesNotMatch(text, /\bdocument\b(?!\.createElement\('canvas'\)|\.fonts)/, `${file}: document`); assert.doesNotMatch(text, /\.(style|classList|className|innerHTML)\b|<style|\.css\b/, `${file}: the page's look`);
  }
});

test('layers: nothing imports from a layer above it', () => {
  // By folder: devices/ (1) < coach/ (2) < flow/ and logs/ (3) < app.js (4). The few files at the top (version,
  // update) belong to no layer: anyone may use them, and they use no layer.
  const layer = file => file.startsWith('devices/') ? 1 : /^(coach|shows|show-kit|courses)\//.test(file) ? 2 : /^(flow|logs|levels|venues|buildings)\//.test(file) ? 3 : file === 'app.js' ? 4 : 0;
  const up = [];
  for (const file of files) {
    const mine = layer(file), dir = file.split('/').slice(0, -1);
    for (const m of code(file).matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^'?]+\.js)/g)) {
      const parts = [...dir]; for (const p of m[1].split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); }
      const theirs = layer(parts.join('/'));
      if ((mine && theirs > mine) || (!mine && theirs && file !== 'update-entry.js')) up.push(`${file} → ${parts.join('/')}`);
    }
  }
  assert.deepEqual(up, []);
});

// After moving files between folders: every file another one names must be there. A wrong path in a worker or in
// a `new URL(…, import.meta.url)` shows only in the browser, and only when that part runs.
test('layers: every relative import, worker and fetched file in src/ exists', async () => {
  const { existsSync } = await import('node:fs');
  const { dirname, join, normalize } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('../src/', import.meta.url)), missing = [];
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8'), names = new Set();
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^'?]+)(?:\?[^']*)?'/g)) names.add(m[1]);
    for (const m of text.matchAll(/new URL\(\s*[`']((?:\.{1,2}\/)[\w./-]+\.(?:js|json|mjs))(?:\?[^`']*)?[`']\s*,\s*(?:import\.meta\.url|self\.location\.href)/g)) names.add(m[1]);
    for (const name of names) if (!existsSync(normalize(join(root, dirname(file), name)))) missing.push(`${file} → ${name}`);
  }
  assert.deepEqual(missing, []);
});

// Step 7: the levels' flow says what happens next; it does not play the show, load the venue or draw the panel itself.
test('the levels\' flow leaves the show to its player, the venue to its loader and the panel to its drawer', () => {
  const flow = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  for (const [what, pattern] of [['the show rig', /createShowRig|rig\.where|stageCamera\.laid/], ['the show\'s camera', /showDistance|person\.(value|add)/], ['building a venue', /\.build\(\{|picture\.compile/], ['the panel\'s elements', /createElement|level-title|level-buttons|show-caption/]])
    assert.doesNotMatch(flow, pattern, `play-levels.js does ${what} itself`);
  assert.ok(flow.split('\n').length < 560, 'play-levels.js grew again: a new job belongs in its own module');
});

// 上下兩列 is a device (the person, 2026-12-15): its named places are looked up only in devices/bars.
test('layers: the two bars\' named places are looked up only in devices/bars', () => {
  assert.deepEqual(outside(/['"`](show-caption|stage-course-tag|pose-digits|pose-digit-frame|pose-digit-match)['"`]/, 'devices/bars/'), []);
});

// Issue 656: one owner for the top button; no page-wide made-up events between layers; things that run on
// their own can be stopped.
test('issue 656: the top button is the levels panel\'s alone, layers talk by callbacks, timers can be stopped', async () => {
  const read = f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('coach/roam/play-mode.js'), /'play-mode'\)/, 'play-mode.js looks up the top button');
  assert.doesNotMatch(read('flow/play-levels.js'), /#play-mode/, 'play-levels.js catches the top button');
  assert.match(read('flow/level-panel.js'), /topButton\?\.addEventListener\?\.\('click'/);
  assert.deepEqual(files.filter(f => /new CustomEvent\(/.test(code(f))), [], 'a made-up DOM event');
  assert.match(read('devices/gpu/pacing.js'), /dispose\(\)\s*\{\s*clearInterval\(budgetTimer\)/);
  assert.match(read('coach/show/player.js'), /dispose\(\)\s*\{\s*stopListening\(\)/);
});

// Issue 657: the conversation holds the speaker, the listener and the echo; none is installed on it, and each
// reaches the conversation only through its ports (this.p), never another device's fields.
test('issue 657: speaker, listener and echo are parts of the conversation, not mixed into it', async () => {
  const read = f => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const session = read('coach/talk/voice-session.js'), speaker = read('devices/sound-out/speaker.js'), listener = read('devices/mic/listener.js');
  assert.doesNotMatch(session, /getOwnPropertyDescriptors\(methods\)|speakerMethods|listenerMethods|echoMethods/);
  assert.match(session, /new Speaker\(/); assert.match(session, /new Listener\(/); assert.match(session, /new Echo\(/);
  for (const name of ['recognition', 'wanted', 'inputObserved', 'echoText']) assert.doesNotMatch(speaker, new RegExp(`this\\.${name}\\b`), `speaker reads ${name}`);
  for (const name of ['utterance', 'speechKind', 'speaking', 'echoText', 'synthesis']) assert.doesNotMatch(listener, new RegExp(`this\\.${name}\\b`), `listener reads ${name}`);
  const { Speaker } = await import('../src/devices/sound-out/speaker.js'), { Listener, Echo } = await import('../src/devices/mic/index.js');
  const echo = new Echo({ timer: () => 1, cancelTimer: () => {} }); echo.remember('吸氣，手往上'); assert.equal(echo.is('吸氣手往上'), true); echo.clear(); assert.equal(echo.text, '');
  assert.equal(new Speaker({}).utterance, null); assert.equal(new Listener({}).wanted, false);
});

// Issue 675: text that may come from a course pack, a report or a person goes in as text (dom.js spans), never as markup.
test('issue 675: spans() puts names in as plain text; innerHTML is only for the task chart of numbers', async () => {
  const { spans } = await import('../src/devices/display/dom.js');
  const made = [], doc = { createElement: tag => { const e = { tag, className: '', textContent: '' }; made.push(e); return e; } };
  const button = { kids: null, replaceChildren(...k) { this.kids = k; } };
  spans(doc, button, [['lesson-item-name', '<img src=x onerror=alert(1)>'], ['lesson-number', 3]]);
  assert.equal(button.kids.length, 2); assert.equal(button.kids[0].tag, 'span'); assert.equal(button.kids[0].textContent, '<img src=x onerror=alert(1)>'); assert.equal(button.kids[1].textContent, '3');
  const { readdirSync, readFileSync, statSync } = await import('node:fs'), { join } = await import('node:path'), { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('../src/', import.meta.url)), offenders = [];
  const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js') && /\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/.test(readFileSync(p, 'utf8'))) offenders.push(p.slice(root.length).replaceAll('\\', '/')); } };
  walk(root);
  assert.deepEqual(offenders, ['logs/task-performance-panel.js'], 'only the task chart (its own numbers and labels) writes markup');
});

test('issue 907: only devices/display/front.js listens for the app going to the background and coming back', () => {
  assert.deepEqual(outside(/(?<!record\()['"`](visibilitychange|pagehide|pageshow|focus|blur)['"`]\s*,/, 'devices/display/front.js') /* a log entry named so (record('pagehide', …), issue 1433) is not a listener */.filter(f => f !== 'update.js'), []);
});

// Issue 1667: the platform is read in devices/platform only — which app, "is it an iPhone or iPad", and the apps' bridges
// for saving a file — and no device's file sits loose in src/devices/ (each is in its own folder).
test('layers: issue 1667 which device and the apps\' save bridges are read only in devices/platform', () => {
  assert.deepEqual(outside(/iPhone\|iPad|iPad\|iPhone|\bmaxTouchPoints\b|\/Android\//, 'devices/platform/'), [], 'is it an iPhone, iPad or Android');
  assert.deepEqual(outside(/\byoga2SaveFile\b|\bYoga2FileNative\b/, 'devices/platform/'), [], 'the apps\' bridges for saving a file');
  assert.deepEqual(readdirSync(new URL('../src/devices/', import.meta.url)).filter(f => f.endsWith('.js')), [], 'no loose file in src/devices/');
});

// Issue 1667: "one index.js for each device" is not true yet (docs/MODULES.md 現況): 82 imports reach into another device
// folder's inner files. The count may only go down; lower it here as they are fixed.
test('layers: issue 1667 imports of another device folder\'s inner files only go down (at most 82)', () => {
  const path = (from, to) => { const parts = from.split('/').slice(0, -1); for (const p of to.split('/')) p === '..' ? parts.pop() : p !== '.' && parts.push(p); return parts.join('/'); };
  let inner = 0;
  for (const f of files) for (const [, to] of code(f).matchAll(/from '(\.[^'?]+)/g)) {
    const t = path(f, to), folder = t.split('/').slice(0, 2).join('/');
    if (t.startsWith('devices/') && !f.startsWith(folder + '/') && !t.endsWith('/index.js')) inner++;
  }
  assert.ok(inner > 0 && inner <= 82, `${inner} imports of a device's inner files (at most 82)`);
});
