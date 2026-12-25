// The four apps against the one bridge the page talks through (llm-shim.js), and against each other: a command the page can
// send that an app ignores, or a guard one app has and another lacks, fails here. Kotlin, Swift and C# are not run by the unit
// tests: what the apps do is read in their code; what the page sends is run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ANDROID = 'android/app/src/main/java/io/github/wangchengyeh/yoga2/';
const main = read(`${ANDROID}MainActivity.java`), kt = read(`${ANDROID}NativeLLM.kt`), swift = read('mac/Yoga2/NativeLLM.swift'), cs = read('windows/Yoga2/NativeLLM.cs');
// Each app's own flags line, as it runs before the shim, and how its code takes a command.
const flags = text => text.match(/flags = "(window\.__yoga2AIControl[^"]*)"/)[1];
const APPS = {
  android: { flags: flags(main), takes: cmd => new RegExp(`^ *"${cmd}" ->`, 'm').test(kt) },
  ios: { flags: flags(read('ios/Yoga2/PracticeView.swift')), takes: cmd => new RegExp(`^ *case "${cmd}":`, 'm').test(swift) },
  mac: { flags: flags(read('mac/Yoga2/main.swift')), takes: cmd => new RegExp(`^ *case "${cmd}":`, 'm').test(swift) },
  windows: { flags: flags(read('windows/Yoga2/MainForm.cs')), takes: cmd => new RegExp(`^ *case "${cmd}":`, 'm').test(cs) },
};
const bridge = app => {
  const sent = [], window = { Yoga2LLMNative: { post: s => sent.push(JSON.parse(s)) } }; window.window = window;
  vm.runInNewContext(APPS[app].flags + read('android/app/src/main/assets/llm-shim.js'), window);
  return { ai: window.__yoga2NativeLLM, sent };
};

test('issue 1862: whatever the page can ask of an app\'s AI, that app\'s code takes; a model file is picked only where the app has a picker', () => {
  for (const app of Object.keys(APPS)) {
    const { ai, sent } = bridge(app);
    for (const [name, fn] of Object.entries(ai)) if (name !== 'cancel') void fn({ id: 5, contextWindow: 1024, candidates: [], messages: [] });
    ai.cancel(5);
    assert.ok(sent.length >= 6, `${app}: the bridge was used`);
    for (const { cmd } of sent) assert.ok(APPS[app].takes(cmd), `${app} ignores 「${cmd}」: the page would wait for an answer that never comes`);
    assert.equal(typeof ai.pickFile, app === 'android' ? 'function' : 'undefined', `${app}: 「從本機檔案載入模型」`);
  }
});

test('issue 1865: a load the page left ends at its next step in all apps, before a model is loaded; the download goes on', () => {
  // Leaving is counted when the message comes, not in the one-at-a-time queue the load itself is holding.
  assert.match(kt, /"unload" -> \{ loads\.incrementAndGet\(\); worker\.execute \{ closeEngine\(\) \} \}/);
  assert.match(swift, /case "unload": _ = nextLoad\(\); ModelDownload\.shared\.leave\(\); enqueue/);
  assert.match(cs, /case "unload": \+\+loads; _ = Run\(\(\) => \{ CloseEngine\(\)/);
  const before = (text, guard, engine) => { const at = text.indexOf(engine); assert.ok(at > 0, engine); const g = text.lastIndexOf(guard, at); assert.ok(g > 0 && at - g < 1500, `${guard} just before ${engine}`); };
  before(kt, 'if (loads.get() != mine) return fail(', 'val e = Engine(');
  before(swift, 'if left(mine) { return fail(', 'let e = Engine(');
  before(cs, 'if (loads != mine) { Fail(', 'Lrt.litert_lm_engine_create(');
  assert.match(kt, /while \(job >= 0\) \{[\s\S]{0,500}if \(loads\.get\(\) != mine\) return Download\.CANCELLED/, 'Android stops waiting, not the phone\'s download');
  assert.match(swift, /func leave\(\) \{[^}]*waiters = \[:\][\s\S]{0,140}resume\(returning: CancellationError\(\)\)/, 'whoever waits is let go');
  assert.doesNotMatch(swift.slice(swift.indexOf('func leave()'), swift.indexOf('didWriteData')), /\.cancel\(/, 'the download is not cancelled');
  assert.match(cs, /while \(!downloading\.IsCompleted && loads == mine\)/);
});

test('issue 1865: an app closed or left while a model loads does not hold that against the model; 「重試 AI 教練」 clears what failed', () => {
  assert.match(kt, /fun leaving\(\) \{ away = true; prefs\.edit\(\)\.remove\("trying"\)\.commit\(\) \}/); assert.match(main, /void onStop\(\) \{ super\.onStop\(\); llm\.leaving\(\);/); assert.match(main, /void onStart\(\) \{ super\.onStart\(\); llm\.back\(\);/);
  assert.match(kt, /if \(!away\) prefs\.edit\(\)\.putString\("trying", key\)/);
  assert.match(swift, /UIApplication\.didEnterBackgroundNotification, UIApplication\.willTerminateNotification/); assert.match(swift, /\[NSApplication\.willTerminateNotification\]/);
  assert.match(swift, /leavings \+= 1 \}\s*self\.defaults\.removeObject\(forKey: "llm\.trying"\)/);
  assert.match(swift, /leavings != leftBefore \}\) \{ interrupted = true \} else \{ markFailed\(key\) \}/, 'iOS refuses the GPU to an app in the background: no fault of the model');
  assert.match(read('windows/Yoga2/MainForm.cs'), /WindowState != FormWindowState\.Minimized;[^\n]*web\.Visible = seen/, 'issue 2150: minimised is the background: the lesson waits, the camera closes');
  assert.match(read('windows/Yoga2/MainForm.cs'), /FormClosing \+= \(_, _\) => llm\.Leaving\(\)/); assert.match(cs, /public void Leaving\(\)[^\n]*Remove\("trying"\)/);
  // A real kill still counts: the marker is read at the start (Android asks first how the app ended, issue 1986: native-llm-memory.test.js).
  assert.match(kt, /prefs\.getString\("trying", null\)\?\.let \{[\s\S]{0,400}?if \(counts\) markFailed\(it\)/); assert.match(swift, /if let key = defaults\.string\(forKey: "llm\.trying"\) \{ markFailed\(key\)/); assert.match(cs, /state\["trying"\] is JsonValue trying\) \{ Failed\(state\)\.Add/);
  const { ai, sent } = bridge('ios'); ai.forget(); assert.equal(sent.at(-1).cmd, 'forget');
  assert.match(read('src/coach/talk/voice-panel.js'), /clearWebFailures\(\);ai\.native\?\.forget\?\.\(\);\};[\s\S]*tryAgain\(\);startAI\(\);/);
});

test('issue 1911: 「重試 AI 教練」 on Android forgets the backend that worked last as well, so a GPU that failed once is tried again', () => {
  assert.match(kt, /"forget" -> prefs\.edit\(\)\.remove\("failed"\)\.remove\(REMEMBERED\)\.apply\(\)/);
});
test('issue 1911: 「重試 AI 教練」 on the iPhone, the Mac and Windows forgets the backend that worked last as well', () => {
  assert.match(swift, /case "forget": for key in \["llm\.failed", "llm\.remembered"\] \{ defaults\.removeObject\(forKey: key\) \}/);
  assert.match(cs, /case "forget": Change\(state => \{ state\.Remove\("failed"\); state\.Remove\("remembered"\); \}\)/);
});

test('issue 1854: a slow model download is told about every second, not every 20 MB (at 100 KB/s that was past the page\'s 3 minutes)', () => {
  assert.doesNotMatch(kt + swift + cs, /20_000_000/);
  assert.match(kt, /if \(done != last\) \{ last = done;/); assert.match(swift, /timeIntervalSince\(told\) >= 1/); assert.match(cs, /TickCount64 - told >= 1000/);
});

test('issue 1863: the Mac app opens the file panel for the page\'s file inputs, and the sandbox lets it read what was picked', () => {
  assert.match(read('mac/Yoga2/main.swift'), /runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo,\s*completionHandler: @escaping \(\[URL\]\?\) -> Void\) \{[\s\S]{0,400}answer == \.OK \? panel\.urls : nil/);
  assert.match(read('mac/Yoga2.entitlements'), /com\.apple\.security\.files\.user-selected\.read-only<\/key><true\/>/);
});

test('issue 1865: the page\'s process ended: every app shows the page again', () => {
  assert.match(main, /boolean onRenderProcessGone\(WebView view, RenderProcessGoneDetail detail\) \{[\s\S]{0,400}recreate\(\);\s*return true;/);
  assert.match(main, /now - last < 10_000\) return false;/, 'a page that ends at once is not opened round and round');
  assert.match(read('windows/Yoga2/MainForm.cs'), /ProcessFailedKind == CoreWebView2ProcessFailedKind\.RenderProcessExited\) core\.Reload\(\)/);
  assert.match(read('ios/Yoga2/PracticeView.swift'), /webViewWebContentProcessDidTerminate[^\n]*webView\.reload\(\)/);
});

test('issue 1865: a keyboard connected or a foldable opened does not make Android\'s screen anew in the middle of a lesson', () => {
  const kept = read('android/app/src/main/AndroidManifest.xml').match(/android:configChanges="([^"]*)"/)[1].split('|');
  for (const change of ['orientation', 'screenSize', 'keyboard', 'keyboardHidden', 'navigation', 'density', 'locale', 'layoutDirection', 'uiMode']) assert.ok(kept.includes(change), change);
});

test('issue 1865: a page that comes after one whose process ended takes no answer meant for that one (AI and listening)', async () => {
  const page = file => { const sent = [], window = { Yoga2LLMNative: { post: s => sent.push(JSON.parse(s)) }, Yoga2SpeechNative: { post: s => sent.push(JSON.parse(s)) } }; window.window = window; vm.runInNewContext(read(`android/app/src/main/assets/${file}`), window); return { window, sent }; };
  const one = page('llm-shim.js'), two = page('llm-shim.js'); void one.window.__yoga2NativeLLM.load({}); let said = null;
  const load = two.window.__yoga2NativeLLM.load({}).then(d => { said = d; }, e => { said = e.code; });
  two.window.__yoga2LLM.receive({ id: one.sent[0].id, type: 'error', code: 'LEFT' }); await new Promise(r => setImmediate(r));
  assert.equal(said, null, 'the old page\'s load ended; the new one\'s still runs');
  two.window.__yoga2LLM.receive({ id: two.sent[0].id, type: 'result', data: 'ready' }); await load; assert.equal(said, 'ready');
  const ids = [page('speech-shim.js'), page('speech-shim.js')].map(p => { new p.window.SpeechRecognition().start(); return p.sent[0].id; });
  assert.notEqual(ids[0], ids[1]); for (const id of ids) assert.ok(id > 0 && id < 2 ** 31, 'an Int in every app');
  assert.match(swift, /case "load": let mine = nextLoad\(\); ModelDownload\.shared\.leave\(\); enqueue/, 'a load after a page that went does not wait for that one\'s whole download');
  // Android: the page's own mark on its address (a course has begun) forgets no permission question that is on the screen.
  assert.doesNotMatch(main, /void doUpdateVisitedHistory[^\n]*permissions/); assert.match(main, /if \(request\.isForMainFrame\(\)\) runOnUiThread\(permissions::clear\);/);
});

test('issue 1862: Android: a wait for the phone\'s own AI to come down ends when its page has left, so that the next load is not behind it', () => {
  const nano = kt.slice(kt.indexOf('private fun loadNano('), kt.indexOf('model.warmup()'));
  assert.match(kt, /loadNano\(id, allowDownload, mine\)/); assert.match(nano, /while \(coming\.isActive && loads\.get\(\) == mine\)/); assert.match(nano, /if \(left\) return Download\.CANCELLED/);
});

test('issue BACKN: on Android 16 and later too, back goes to the page before, and leaves the app when there is none', () => {
  const main = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java', import.meta.url), 'utf8');
  assert.match(main, /doUpdateVisitedHistory\(WebView view, String url, boolean reload\) \{ followBack\(\); \}/, 'asked at every page');
  assert.match(main, /webView\.canGoBack\(\) == \(backToPage != null\)\) return;/, 'registered only while there is a page before'); assert.match(main, /unregisterOnBackInvokedCallback/); assert.match(main, /void onBackPressed\(\) \{ if \(webView\.canGoBack\(\)\) webView\.goBack\(\)/, 'Android 12 to 15');
});
