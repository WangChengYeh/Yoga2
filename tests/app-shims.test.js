// Issue 658: the page side of the apps' speech (speech-shim.js, used by all four apps) and voice (tts-shim.js)
// against the contract the apps keep: commands out as the app expects them, the app's events back as the web's
// SpeechRecognition / speechSynthesis give them. The Mac and iPhone apps load the same speech-shim.js file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const asset = name => readFileSync(new URL(`../android/app/src/main/assets/${name}`, import.meta.url), 'utf8');
const page = extra => { const window = { setTimeout, DOMException: class extends Error {}, ...extra }; window.window = window; vm.runInNewContext(asset.current, window); return window; };

test('speech shim: start / stop / abort go to the app as JSON; its events come back as SpeechRecognition events', () => {
  const sent = []; asset.current = asset('speech-shim.js');
  const w = page({ Yoga2SpeechNative: { post: s => sent.push(JSON.parse(s)) } });
  assert.equal(w.webkitSpeechRecognition, w.SpeechRecognition);
  const r = new w.SpeechRecognition(); r.lang = 'zh-TW'; r.interimResults = true;
  const got = []; for (const e of ['start', 'end', 'error', 'result', 'speechstart']) r['on' + e] = ev => got.push([e, ev.error || ev.results?.[ev.resultIndex]?.[0]?.transcript || '']);
  r.start(); const id = sent[0].id; assert.deepEqual(sent[0], { cmd: 'start', id, lang: 'zh-TW' });
  assert.throws(() => r.start(), /already started/);
  w.__yoga2Speech.receive({ id, type: 'start' });
  w.__yoga2Speech.receive({ id, type: 'result', transcript: '站', isFinal: false, confidence: 0.9 });
  w.__yoga2Speech.receive({ id, type: 'result', transcript: '站直', isFinal: true, confidence: 0.9 });
  w.__yoga2Speech.receive({ id: 99, type: 'result', transcript: '別人的', isFinal: true });
  r.stop(); assert.deepEqual(sent[1], { cmd: 'stop', id });
  w.__yoga2Speech.receive({ id, type: 'end' });
  assert.deepEqual(got, [['start', ''], ['result', '站'], ['result', '站直'], ['end', '']]);
  r.start(); assert.equal(sent[2].id, id + 1, 'a recogniser can start again after its end');
  r.abort(); assert.deepEqual(sent[3], { cmd: 'abort', id: id + 1 });
  w.__yoga2Speech.receive({ id: id + 1, type: 'error', error: 'aborted' }); w.__yoga2Speech.receive({ id: id + 1, type: 'end' });
  assert.deepEqual(got.slice(-2), [['error', 'aborted'], ['end', '']]);
});

test('speech shim: without the app nothing is replaced', () => {
  asset.current = asset('speech-shim.js'); const w = page({});
  assert.equal(w.SpeechRecognition, undefined); assert.equal(w.__yoga2Speech, undefined);
});

test('speech shim: the Mac and iPhone apps load this one file behind their WebKit handler', () => {
  for (const f of ['mac/Yoga2/SpeechBridge.swift', 'ios/Yoga2/SpeechBridge.swift']) {
    const swift = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.match(swift, /forResource: "speech-shim", withExtension: "js"/, f);
    assert.doesNotMatch(swift, /class AppSpeechRecognition/, `${f} keeps no copy of the shim`);
  }
  assert.match(readFileSync(new URL('../mac/build.sh', import.meta.url), 'utf8'), /speech-shim\.js/);
  assert.match(readFileSync(new URL('../ios/Yoga2.xcodeproj/project.pbxproj', import.meta.url), 'utf8'), /speech-shim\.js in Resources/);
  assert.match(readFileSync(new URL('../windows/Yoga2/Yoga2.csproj', import.meta.url), 'utf8'), /speech-shim\.js/);
  // The WebKit adapter: the shim's JSON string becomes the dictionary the Swift side reads.
  const posted = []; asset.current = `(() => { const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.yoga2Speech;
    if (h && !window.Yoga2SpeechNative) window.Yoga2SpeechNative = { post: s => h.postMessage(JSON.parse(s)) }; })();` + asset('speech-shim.js');
  const w = page({ webkit: { messageHandlers: { yoga2Speech: { postMessage: m => posted.push(m) } } } });
  new w.SpeechRecognition().start(); assert.deepEqual(JSON.parse(JSON.stringify(posted)), [{ cmd: 'start', id: posted[0].id, lang: 'zh-TW' }]);
});

test('Windows: stop gives what was heard, abort gives aborted, the recognizer is reused', () => {
  const cs = readFileSync(new URL('../windows/Yoga2/SpeechBridge.cs', import.meta.url), 'utf8');
  assert.match(cs, /cmd == "stop"[^\n]*Finish\(id, aborted: false\)/); assert.match(cs, /cmd == "abort"[^\n]*Finish\(id, aborted: true\)/);
  assert.match(cs, /\["error"\] = "aborted"/); assert.match(cs, /recognizerLang == lang\) return \(recognizer, ""\)/);
});

test('voice shim: speak goes to the app; start / end / cancel come back as utterance events', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); // the shim's error events, on a fake clock (issue 1753)
  const calls = []; asset.current = asset('tts-shim.js');
  const w = page({ Yoga2TtsNative: { voices: () => JSON.stringify([{ name: 'Mei-Jia', lang: 'zh-TW', local: true }]), speak: (...a) => calls.push(['speak', ...a]), cancel: () => calls.push(['cancel']) } });
  const synth = w.speechSynthesis; assert.equal(synth.getVoices()[0].lang, 'zh-TW'); assert.equal(synth.getVoices()[0].localService, true);
  const u = new w.SpeechSynthesisUtterance('吸氣'); u.lang = 'zh-TW'; u.rate = 0.95; const got = [];
  u.onstart = () => got.push('start'); u.onend = () => got.push('end'); u.onerror = e => got.push('error ' + e.error);
  synth.speak(u); assert.equal(calls[0][1], 'u1'); assert.equal(calls[0][2], '吸氣'); assert.equal(calls[0][3], 'zh-TW'); assert.equal(calls[0][4], 0.95);
  assert.equal(synth.speaking, true);
  w.__yoga2Tts.receive({ id: 'u1', type: 'start' }); w.__yoga2Tts.receive({ id: 'u1', type: 'end' });
  assert.deepEqual(got, ['start', 'end']); assert.equal(synth.speaking, false);
  const a = new w.SpeechSynthesisUtterance('一'), b = new w.SpeechSynthesisUtterance('二'), cut = [];
  a.onerror = e => cut.push('a ' + e.error); b.onerror = e => cut.push('b ' + e.error);
  synth.speak(a); synth.speak(b); assert.equal(synth.pending, true); synth.cancel();
  t.mock.timers.tick(0);
  assert.deepEqual(cut, ['a interrupted', 'b canceled'], 'the one being said ends interrupted, the waiting one canceled');
  assert.deepEqual(calls.at(-1), ['cancel']);
});

test('issue 679: Windows: one round at a time; a hypothesis goes only to the round listening now', () => {
  const cs = readFileSync(new URL('../windows/Yoga2/SpeechBridge.cs', import.meta.url), 'utf8');
  assert.match(cs, /int round = listeningRound;\s*if \(round == 0 \|\| round != session \|\| ended\) return;/);
  assert.match(cs, /\["isFinal"\] = false, \["confidence"\] = 0\.9 \}, round\)/, 'sent with its own round, not the newest session');
  // Second review: the waiting itself is RoundGate, tested as behaviour in windows/Tests (the Check workflow).
  assert.match(cs, /if \(!await rounds\.Free\(LetGoMs\)\) \{[^}]*Fail\("aborted", id\)[\s\S]*?await RecognizerFor\(lang\)[\s\S]*?rounds\.TryBegin\(\)[\s\S]*?active\.RecognizeAsync\(\)/, 'free first, then the language, then one step to begin');
  assert.match(cs, /finally \{ if \(listeningRound == id\) listeningRound = 0; done\.TrySetResult\(\); \}/);
});

test('issue 677, #1632: Android offline speech: each round its own flag; the next waits for the last; one kept recorder', () => {
  const java = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/LocalSpeech.java', import.meta.url), 'utf8');
  assert.doesNotMatch(java, /private volatile boolean running/, 'no flag shared by the rounds');
  assert.doesNotMatch(java, /new AudioRecord/, 'the recorder is MicKeeper\'s, kept across rounds (#1632)');
  // Waited on the new background thread, before the round reads: the round before has finished (two never hear the same sound).
  assert.match(java, /thread = new Thread\(\(\) -> \{[\s\S]*?before\.join\(LET_GO_MS\)[\s\S]*?KEEPER\.begin\(LET_GO_MS\)/);
  assert.match(java, /finally \{[\s\S]*?if \(begun\) KEEPER\.end\(at\[0\], quiet\)/, 'the next round starts after what this one read, or a little before when nothing was said');
  const keeper = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/MicKeeper.java', import.meta.url), 'utf8');
  assert.match(keeper, /MIC\.hold\(waitMs\)/); assert.match(keeper, /MediaRecorder\.AudioSource\.VOICE_COMMUNICATION/); assert.match(keeper, /AcousticEchoCanceler\.create/);
  assert.match(keeper, /main\.postDelayed\(closeLater, KEEP_MS\)/, 'let go a moment after the last round');
  assert.match(readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java', import.meta.url), 'utf8'), /void pause\(\) \{[^}]*LocalSpeech\.closeMicrophone\(\)/, 'and at once when the app leaves the front');
  assert.match(readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java', import.meta.url), 'utf8'), /a call took the phone's audio \(" \+ call\.why\(\) \+ "\)"\);\s*(?:readsOurs = false;[^\n]*\s*)?LocalSpeech\.closeMicrophone\(\)/, 'and when a call takes the audio (#1635)');
});

test('issue 680: every app opens only web addresses outside; the Mac saves under a free name', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('ios/Yoga2/PracticeView.swift'), /AppGuard\.forBrowser\(url\) \{ UIApplication\.shared\.open/);
  const mac = read('mac/Yoga2/main.swift');
  assert.match(mac, /AppGuard\.forBrowser\(url\) \{ NSWorkspace\.shared\.open/);
  assert.match(mac, /lastPathComponent/); assert.match(mac, /while FileManager\.default\.fileExists\(atPath: file\.path\)/);
  const android = read('android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java');
  assert.match(android, /scheme\.equals\("http"\) \|\| scheme\.equals\("https"\)/); assert.match(android, /ActivityNotFoundException/);
  assert.match(read('windows/Yoga2/MainForm.cs'), /url\.StartsWith\("https:\/\/"\) \|\| url\.StartsWith\("http:\/\/"\)/);
});

// Issue 684: the page cancels by its own id; the app runs the request under the shim's transport id.
test('issue 684: AI shim: cancel(page id) reaches the app as the transport id; an ended one or an old one is not sent', async () => {
  const sent = []; asset.current = asset('llm-shim.js');
  const w = page({ Yoga2LLMNative: { post: s => sent.push(JSON.parse(s)) } }), ai = w.__yoga2NativeLLM, answer = m => w.__yoga2LLM.receive(m);
  const probe = ai.probe(); answer({ id: sent[0].id, type: 'done', data: { soc: 'x' } }); await probe;
  const load = ai.load({ contextWindow: 4096, candidates: [] }); answer({ id: sent[1].id, type: 'done', data: {} }); await load;
  const first = ai.generate({ id: 1, kind: 'reply', messages: [] }), t1 = sent.at(-1).id;
  assert.notEqual(t1, 1, 'it travels under its own number');
  ai.cancel(1); assert.deepEqual(JSON.parse(JSON.stringify(sent.at(-1))), { cmd: 'cancel', target: t1 });
  answer({ id: t1, type: 'error', code: 'CANCELLED', message: 'cancelled' }); await first.catch(() => {});
  const before = sent.length; ai.cancel(1); assert.equal(sent.length, before, 'an ended generation is not cancelled again');
  const second = ai.generate({ id: 2, kind: 'reply', messages: [] }), t2 = sent.at(-1).id;
  ai.cancel(1); assert.equal(sent.length, before + 1, 'cancelling the old one leaves the new one');
  ai.cancel(99); assert.equal(sent.length, before + 1, 'an id that never ran sends nothing');
  answer({ id: t2, type: 'done', data: { text: '好' } }); assert.equal((await second).text, '好');
});

// Issue 1404 (the person's iPhone, 0.19.53: the app closed as the microphone came on): AVAudioPlayerNode.play() on an
// engine that is not running raises an Objective-C exception Swift cannot catch. Every start of a player is the one
// guarded function's.
test('issue 1404: the apps start a sound player only through the guard that checks its engine runs', () => {
  for (const f of ['ios/Yoga2/SpeechBridge.swift', 'mac/Yoga2/SpeechBridge.swift']) {
    const swift = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'); assert.doesNotMatch(swift, /\bplayer\.play\(\)/, `${f}: never bare (issue 2251)`);
    const plays = swift.match(/\bYoga2Play\(player\)/g) || []; if (!plays.length) continue;
    assert.equal(plays.length, 1, `${f}: one place starts the player`);
    assert.match(swift, /func playIfReady\(\) -> Bool \{\s*guard player\.engine != nil, engine\.isRunning else \{[^\n]*return false \}[\s\S]{0,300}?if let why = Yoga2Play\(player\) \{[^\n]*return false \}\s*return true/, `${f}: it plays only on a running engine`);
  }
});

// Issue 1417: the iPhone app looks at its own server (LocalServer.check: version.json asked over 127.0.0.1, started again on
// the same port when it does not answer) when it comes back, every minute in front, and when the page asks (yoga2Server).
test('issue 1417: the app asks its own server, every minute and when the page asks, and starts it again', () => {
  const server = readFileSync('mac/Yoga2/LocalServer.swift', 'utf8'), view = readFileSync('ios/Yoga2/PracticeView.swift', 'utf8');
  assert.match(server, /func check\(_ done: \(\(Bool\) -> Void\)\? = nil\)/);
  assert.match(server, /HEAD \/version\.json HTTP\/1\.1/, 'asked the way the page asks');
  assert.match(server, /again\("ready but not answering"\)/, 'a listener that says ready is not taken at its word');
  assert.match(view, /static let handlerName = "yoga2Server"/);
  assert.match(view, /addScriptMessageHandler\(context\.coordinator\.serverCheck, contentWorld: \.page, name: ServerBridge\.handlerName\)/);
  assert.match(view, /Timer\.scheduledTimer\(withTimeInterval: 60, repeats: true\)[^\n]*\n\s*if UIApplication\.shared\.applicationState == \.active \{ server\?\.check\(\) \}/);
});

test('issue 1661: the page asks before an AI download; the app only answers (llm-shim.js, NativeLLM.kt)', async () => {
  const sent = []; asset.current = asset('llm-shim.js');
  const w = page({ __yoga2LLMPicks: true, Yoga2LLMNative: { post: s => sent.push(JSON.parse(s)) } }), ai = w.__yoga2NativeLLM, answer = m => w.__yoga2LLM.receive(m);
  // The page's OK (「允許下載 AI 模型」, runner.js) reaches the app; without it, false.
  const first = ai.load({ contextWindow: 2048, candidates: [] });
  assert.equal(sent.at(-1).allowDownload, false);
  // A model that must be downloaded: the app ends the load with the button's code and the size the button shows.
  answer({ id: sent.at(-1).id, type: 'error', code: 'MODEL_NEEDS_OK', message: 'needs OK', bytes: 2588147712 });
  await assert.rejects(first, e => e.code === 'MODEL_NEEDS_OK' && e.bytes === 2588147712);
  void ai.load({ contextWindow: 2048, candidates: [], allowDownload: true });
  assert.equal(sent.at(-1).allowDownload, true);
  // 「從本機檔案載入」: the app's file picker for one candidate.
  const picked = ai.pickFile({ file: 'gemma.litertlm' });
  assert.deepEqual({ cmd: sent.at(-1).cmd, candidate: sent.at(-1).candidate }, { cmd: 'pick', candidate: { file: 'gemma.litertlm' } });
  answer({ id: sent.at(-1).id, type: 'result', data: { file: 'gemma.litertlm' } }); assert.equal((await picked).file, 'gemma.litertlm');
  // One question, the page's: the Android app shows no download dialog of its own, and never answers DOWNLOAD_DECLINED.
  const kt = readFileSync(new URL('../android/app/src/main/java/io/github/wangchengyeh/yoga2/NativeLLM.kt', import.meta.url), 'utf8');
  assert.doesNotMatch(kt, /AlertDialog|DOWNLOAD_DECLINED|askDownload/);
  assert.match(kt, /optBoolean\("allowDownload", false\)/); assert.match(kt, /"MODEL_NEEDS_OK"/);
});

test('issue 1663: Android keeps the screen awake only while the page holds a wake lock (wakelock-shim.js)', async () => {
  const kept = [], listeners = {}; asset.current = asset('wakelock-shim.js');
  const document = { visibilityState: 'visible', addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); }, removeEventListener() {} };
  const w = page({ Yoga2AwakeNative: { keep: on => kept.push(on) }, navigator: {}, document });
  // The page's own module, unchanged, drives it the way it drives a browser's lock.
  const { createAwake } = await import('../src/devices/display/awake.js');
  const awake = createAwake({ window: w, document });
  // Issue 1745: a new page (reloaded in a lesson) holds no lock: it says so at once, so the last page's keep-screen-on goes.
  assert.deepEqual(kept, [false], 'issue 1745: a new page lets the last page\'s keep-screen-on go');
  awake.set(true); await new Promise(r => setTimeout(r));
  assert.deepEqual(kept, [false, true], 'a lesson plays: kept awake');
  awake.set(false); await new Promise(r => setTimeout(r));
  assert.deepEqual(kept, [false, true, false], 'paused: the phone locks as usual again');
  // Hidden: let go, as a browser does; asked again when back (awake.js).
  awake.set(true); await new Promise(r => setTimeout(r));
  document.visibilityState = 'hidden'; for (const fn of listeners.visibilitychange) fn();
  assert.equal(kept.at(-1), false, 'hidden: let go');
  await assert.rejects(w.navigator.wakeLock.request('screen'), /hidden/);
  const lock = await (document.visibilityState = 'visible', w.navigator.wakeLock.request('screen'));
  let released = 0; lock.addEventListener('release', () => released++); await lock.release(); await lock.release();
  assert.equal(released, 1); assert.equal(kept.at(-1), false);
  // Without the app nothing is replaced.
  asset.current = asset('wakelock-shim.js'); const bare = page({ navigator: {} }); assert.equal(bare.navigator.wakeLock, undefined);
  // Only the page decides: Chromium's own keep-screen-on (any playing video, the camera preview too) is not followed.
  const java = name => readFileSync(new URL(`../android/app/src/main/java/io/github/wangchengyeh/yoga2/${name}.java`, import.meta.url), 'utf8');
  assert.match(java('MainActivity'), /new AppWebView\(this\)/); assert.doesNotMatch(java('MainActivity'), /new WebView\(/);
  assert.match(java('AppWebView'), /public void setKeepScreenOn\(boolean on\) \{(?![^}]*super\.setKeepScreenOn)/);
});

// The app's words for it from SpeechErrors.cs (run for real in windows/Tests), through the page's own shim and conversation.
test('issue 679: Windows without network: the round says 「network」, and the page tells the person instead of listening for ever', async () => {
  const cs = f => readFileSync(new URL(`../windows/Yoga2/${f}.cs`, import.meta.url), 'utf8'), bridge = cs('SpeechBridge');
  assert.match(bridge, /return \(null, SpeechErrors\.OfLanguage\(compiled\.Status\.ToString\(\)\)\)/); assert.match(bridge, /SpeechErrors\.OfRound\(result\.Status\.ToString\(\)\)/); assert.match(bridge, /if \(active == null\) \{ Fail\(why, id\); return; \}/);
  const error = cs('SpeechErrors').match(/"NetworkFailure" => "([\w-]+)"/)[1]; asset.current = asset('speech-shim.js'); let rounds = 0;
  const w = page({ Yoga2SpeechNative: { post: s => { const { cmd, id } = JSON.parse(s); if (cmd !== 'start') return; rounds++; setTimeout(() => { for (const e of [{ type: 'start' }, { type: 'audiostart' }, { type: 'error', error }, { type: 'audioend' }, { type: 'end' }]) w.__yoga2Speech.receive({ id, ...e }); }, 0); } } });
  const { VoiceSession } = await import('../src/coach/talk/voice-session.js'), said = [], s = new VoiceSession({ Recognition: w.webkitSpeechRecognition, onState: x => said.push([x.phase, x.message]) });
  s.enable(); await new Promise(r => setTimeout(r, 400));
  assert.equal(rounds, 1); assert.equal(s.wanted, false); assert.equal(said.at(-1)[0], 'error'); assert.match(said.at(-1)[1], /連線失敗/);
});
