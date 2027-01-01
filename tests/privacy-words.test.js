// What the app says about what leaves the device, held to what the code does (issues 2404, 2396, 2395).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createActivityLog } from '../src/logs/activity-log.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const privacy = read('privacy.html'), [zh, en] = privacy.split('<div class="en">');
const web = read('privacy-web.html'), [webZh, webEn] = web.split('<div class="en">');
const LOG = /約兩分鐘的身體關節位置/;

test('issue 2404: every place that says what a report sends names the joint positions in its log', () => {
  for (const f of ['README.md', 'docs/STORE_ANDROID.md', 'docs/STORE_IOS.md']) assert.match(read(f), LOG, f);
  for (const [a, b] of [[zh, en], [webZh, webEn]]) { assert.match(a, LOG); assert.match(b, /joint positions of about the last two minutes/); }
  const page = read('src/index.html');
  for (const [what, words] of [['report-status', /id="report-status"[^>]*>([^<]+)</], ['report-consent', /report-consent[^>]*>([^<]+)</], ['camera-privacy', /class="camera-privacy">([^<]+)</]]) assert.match(words.exec(page)[1], LOG, what);
});

test('issue 2404: the log holds two minutes of joints at one a second, no face, and only kinds the privacy page names', () => {
  let ms = 0; const log = createActivityLog({ clock: () => ms, now: () => 't' });
  const body = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 1 }));
  for (; ms < 200000; ms += 250) log.pose({ landmarks: [body], capturedAt: ms }, { code: 'a', valid: true }, { code: 'b' });
  const d = log.diagnostics;
  assert.equal(d.poses.length, 120); assert.equal(d.sampleIntervalMs, 1000);
  assert.ok(d.poses[0].joints.length && d.poses.every(p => p.joints.every(j => j.index >= 11)), 'no point of the face');
  // A new kind of data in the log goes into privacy.html (both languages) first, then here.
  assert.deepEqual(Object.keys(d).sort(), ['events', 'limits', 'note', 'poses', 'sampleIntervalMs', 'schema', 'storage']);
  assert.deepEqual(Object.keys(d.poses[0]).sort(), ['at', 'capturedAtMs', 'courseTime', 'elapsedMs', 'joints', 'lesson', 'observation', 'people', 'phase', 'playing', 'sequence', 'speed', 'stable', 'type', 'valid']);
  for (const said of [/按過的按鈕/, /上課的進度/, /錯誤紀錄/, /姿勢觀察的結果和分數/, /嘴巴動多少/, /帶練的話/]) { assert.match(zh, said); assert.match(webZh, said); }
});

test('issue 2396: every 「不經過雲端」「不上傳」「不會離開裝置」 of ours names the exception the person can turn on', () => {
  for (const f of ['README.md', 'src/index.html', 'support.html', 'privacy.html']) {
    const lines = read(f).split('\n').filter(l => /不經過雲端|不上傳、|不會上傳|不會離開裝置|never uploaded|never leave it|stays on your device \(/.test(l) && !/課程包：|GLB）|檔案不會上傳/.test(l) /* a file of the person's own: never sent */);
    assert.ok(lines.length, f);
    for (const l of lines) { assert.match(l, /讓 AI 操作|Let an AI operate the app/, `${f}: ${l.slice(0, 80)}`); }
  }
  assert.match(read('src/devices/net/host.js'), /https:\/\/raw\.githubusercontent\.com/); for (const l of [zh, en]) assert.match(l, /raw\.githubusercontent\.com/);
});

test('issue 2395: wherever a person is told how to reach the switch, 「AI 模式」 is on the way', () => {
  for (const f of ['docs/STORE_IOS.md', 'docs/REMOTE.md'])
    for (const l of read(f).split('\n')) if (/⋯/.test(l) && /語音與 AI/.test(l) && /讓 AI 操作|讓雲端的 AI 操作/.test(l)) assert.match(l, /AI 模式/, `${f}: ${l.slice(0, 80)}`);
  assert.match(read('docs/STORE_IOS.md'), /Besides Cloud AI \(below\), two things are sent to us/);
});

test('issue 2653: the camera pictures an AI can take are declared the same everywhere, and the screen says so each time', () => {
  const manifest = read('ios/Yoga2/PrivacyInfo.xcprivacy'), types = [...manifest.matchAll(/NSPrivacyCollectedDataType<\/key>\s*<string>NSPrivacyCollectedDataType(\w+)</g)].map(m => m[1]).sort();
  assert.deepEqual(types, ['DeviceID', 'Fitness', 'OtherDiagnosticData', 'OtherUserContent', 'PhotosorVideos', 'ProductInteraction']);
  const ios = read('docs/STORE_IOS.md'); assert.match(ios, /填六項/); for (const row of ['裝置 ID', '照片或影片', '其他使用者內容', '健身', '產品互動', '其他診斷資料']) assert.ok(ios.includes(`| **${row}** |`), row);
  // ChengYeh: 「在開大語言模型的時候就要說」: the question asked before either way in is opened says it too, the same dialog for both.
  const asked = read('src/index.html').match(/<dialog id="ai-consent".*?<\/dialog>/s)[0]; for (const words of ['預設關著，不會傳給外部的 AI', '你自己打開相機後，AI 才拿得到', '螢幕都會顯示「外部 AI 正在看相機」', '打開時，相機和麥克風會先關掉；之後要開，要你自己按相機或麥克風的按鈕，再按「同意」']) assert.ok(asked.includes(words), words);
  for (const f of ['remote-switch', 'cloud-switch']) assert.match(read(`src/devices/platform/${f}.js`), /askConsent/);
  const mark = '外部 AI 正在看相機'; for (const f of ['privacy.html', 'docs/STORE_IOS.md', 'docs/STORE_ANDROID.md', 'docs/REMOTE.md']) assert.ok(read(f).includes(mark), f);
  const remote = read('src/flow/remote.js'); assert.match(remote, /camera: \(\) => \{ const image = pictureOf\([^;]*; if \(image\) takes\('相機'\)/); assert.match(remote, /`外部 AI 正在看\$\{what\}`/);
});

test('issue 2774: what the first privacy check found stays put right: each thing the app does is in the policy, in both languages', () => {
  const both = (a, b) => { assert.ok(zh.includes(a), a); assert.ok(en.includes(b), b); };
  both('第一次打開 App 時就問你', 'when you first open the app'); both('展示用螢幕照', 'saves one picture of the screen'); both('只用裝置上的聲音，不用要連網的', 'the apps use only voices on your device'); assert.match(webZh, /句子會送到提供聲音的公司/); assert.match(webEn, /sent to the company that provides the voice/); both('WebView2', 'WebView2'); both('讓 Claude、ChatGPT 這類在雲端的 AI 操作 App', 'such as Claude or ChatGPT'); both('或用說的回報', 'or report by voice'); assert.match(webZh, /第一次打開網頁時，由瀏覽器問你/); both('放除錯資料的分支', 'holds its diagnostics'); both('最多一小時', 'at most an hour'); assert.ok(webZh.includes('留 24 小時後刪除') && webEn.includes('deleted after 24 hours') && webZh.includes('最多一小時') && webEn.includes('at most an hour'));
  assert.equal(JSON.parse(read('report-server/outfit-rules.json')).keepFailedHours, 24); assert.match(read('report-server/limits.py'), /now - t < 3600/); assert.match(read('report-server/server.py'), /branch = f'debug-reports\/\{report_id\}'/);
  assert.match(read('src/devices/sound-out/speaker.js'), /if\(inApp\(\)\)voices=voices\.filter\(voice=>voice\.localService!==false\)/); assert.match(read('windows/Yoga2/MainForm.cs'), /IsReputationCheckingRequired = false/);
  const android = read('android/app/src/main/java/io/github/wangchengyeh/yoga2/TtsBridge.java'); assert.match(android, /equals\(voiceName\) && !v\.isNetworkConnectionRequired\(\)/); assert.match(android, /VoicePick\.onPhone\(/);
  for (const words of [/NSMicrophoneUsageDescription = "[^"]*辨識出來的字才會給你連上的 AI/g, /NSSpeechRecognitionUsageDescription = "[^"]*這些字才會給你連上的 AI/g]) assert.equal(read('ios/Yoga2.xcodeproj/project.pbxproj').match(words)?.length, 2);
  assert.doesNotMatch(read('src/index.html'), /相機原始畫面不顯示/); for (const f of ['docs/STORE_IOS.md', 'docs/STORE_ANDROID.md']) assert.match(read(f), /自己匯入的教練（GLB）和課程包/, f);
});
test('issue 2774: in an app no sentence goes to a voice on the network; on the web the device\'s own goes first', async () => {
  const { Speaker } = await import('../src/devices/sound-out/speaker.js'), src = read('src/devices/sound-out/speaker.js'); assert.equal(typeof Speaker, 'function'); assert.ok(src.indexOf('if(inApp())voices=') < src.indexOf('utterance.voice=this.systemVoice'));
});

test('issue 2653: what the second privacy check found stays put right: the AI icon as a way in, who asks on Windows, what goes to Microsoft, where the web page\'s AI comes from', () => {
  const both = (a, b) => { assert.ok(zh.includes(a), a); assert.ok(en.includes(b), b); };
  both('按畫面上方的 AI 圖示', 'press the AI icon at the top of the screen'); both('由 App 自己問', 'the app asks by itself'); both('必要的診斷資料一定會送', 'required diagnostic data is always sent');
  assert.ok(webZh.includes('jsDelivr') && webEn.includes('jsDelivr')); assert.match(read('src/devices/ai/litert-web.js'), /cdn\.jsdelivr\.net/); assert.match(read('docs/STORE_IOS.md'), /"AI" icon at the top right/);
  assert.match(read('mac/Info.plist'), /NSSpeechRecognitionUsageDescription<\/key><string>[^<]*辨識出來的字才會給你連上的 AI/); assert.doesNotMatch(read('README.md'), /要用到\*\*相機\*\*/);
  // Windows: neither opens before the person has said yes, and listening waits for the same answer.
  const form = read('windows/Yoga2/MainForm.cs'), speech = read('windows/Yoga2/SpeechBridge.cs'); assert.match(form, /e\.SavesInProfile = false; e\.State = CoreWebView2PermissionState\.Deny;/); assert.match(form, /if \(await consent\.May\(what\)\) e\.State = CoreWebView2PermissionState\.Allow;/); assert.equal(form.match(/CoreWebView2PermissionState\.Allow/g).length, 1);
  assert.ok(speech.indexOf('consent.May(MediaConsent.Microphone)') > 0 && speech.indexOf('consent.May(MediaConsent.Microphone)') < speech.indexOf('RecognizeAsync()'));
});
test('issue 2782: the web version has a policy of its own: each names only what it has, both languages, and leads to the other; the app leads to the apps\', the page to its own', async () => {
  const only = { app: ['WebView2', 'ML Kit', '讓 AI 操作', 'Let an AI', 'Gemma', '%LOCALAPPDATA%'], web: ['我的造型', '建築公司', '寵物店', '客製舞曲', '玩家字串', 'My looks', 'Custom songs', 'player string', 'Qwen3.5'] };
  for (const word of only.app) { assert.ok(privacy.includes(word), word); assert.ok(!web.includes(word), `web: ${word}`); } for (const word of only.web) { assert.ok(web.includes(word), word); assert.ok(!privacy.includes(word), `app: ${word}`); }
  const link = f => `<a href="https://wangchengyeh.github.io/Yoga2/${f}">`; assert.ok(zh.includes(link('privacy-web.html')) && en.includes(link('privacy-web.html#en'))); assert.ok(webZh.includes(link('privacy.html')) && webEn.includes(link('privacy.html#en')));
  for (const [half, day] of [[zh, '2026 年 12 月 28 日'], [en, '28 December 2026'], [webZh, '2027 年 1 月 1 日'], [webEn, '1 January 2027']]) assert.ok(half.includes(`生效日期：${day}`) || half.includes(`Effective ${day}`), day); for (const f of ['docs/STORE_IOS.md', 'docs/STORE_ANDROID.md']) assert.doesNotMatch(read(f), /privacy-web/);
  const { ownPolicy } = await import('../src/flow/menu.js'), a = { href: 'https://wangchengyeh.github.io/Yoga2/privacy.html' }, doc = { querySelector: q => (q.includes('privacy.html') ? a : null) }; ownPolicy(doc, true); assert.match(a.href, /\/privacy\.html$/); ownPolicy(doc, false); assert.match(a.href, /\/privacy-web\.html$/);
});
test('issue 2861: whoever uses the app in English gets the English half of the policy and the support page, and the support page answers the same questions in both', async () => {
  const { ownPolicy } = await import('../src/flow/menu.js'), at = 'https://wangchengyeh.github.io/Yoga2/';
  const open = (app, inEnglish) => { const links = [{ href: `${at}privacy.html` }, { href: `${at}support.html` }]; ownPolicy({ querySelector: () => links[0], querySelectorAll: () => links }, app, inEnglish); return links.map(l => l.href.replace(at, '')); };
  assert.deepEqual(open(true, true), ['privacy.html#en', 'support.html#en']); assert.deepEqual(open(false, true), ['privacy-web.html#en', 'support.html#en']); assert.deepEqual(open(false, false), ['privacy-web.html', 'support.html']);
  for (const f of ['privacy.html', 'privacy-web.html', 'support.html']) { const [first, second] = read(f).split('<div class="en">'); assert.match(second, /^\s*<h1 id="en">/, f); assert.match(first, /<\/h1>\n<p><a href="#en" lang="en">English<\/a><\/p>/, f); }
  const [zhHelp, enHelp] = read('support.html').split('<div class="en">').map(half => (half.match(/<li><b>/g) ?? []).length); assert.equal(zhHelp, enHelp);
});
test('issue 2880: what the relay stores and for how long is said the same in both languages, in the store texts and in the forms', () => {
  for (const words of ['90 天沒用就刪掉', '約兩小時刪掉', '不存，也不寫進紀錄', '刪掉這個連線', '<b>雲端中轉站</b>', '<b>個人中轉站</b>']) assert.ok(zh.includes(words), words);
  for (const words of ['after 90 days without use', 'after about two hours', 'not stored and not logged', 'Delete this connection', '<b>Cloud relay</b>', '<b>Personal relay</b>']) assert.ok(en.includes(words), words);
  assert.match(read('src/index.html'), /id="cloud-forget"[^>]*>刪掉這個連線</);
  for (const f of ['docs/STORE_IOS.md', 'docs/STORE_ANDROID.md']) { const t = read(f); assert.match(t, /選「雲端 AI」時會經過開發者的中轉站，不存/, f); assert.match(t, /with “Cloud AI” they pass through the developer’s relay, which does not store them/, f); assert.match(t, /90 天沒用也會刪/, f); }
});
test('issue 2808: the two ways have one name each, in the menu, the consent and the policy: 雲端中轉站 and 個人中轉站', () => {
  const html = read('src/index.html'), menu = html.match(/<section id="cloud-ways".*?<\/section>/s)[0]; assert.match(menu, />雲端中轉站：/); assert.match(menu, />個人中轉站：/);
  for (const words of ['這次經過雲端中轉站。', '這次經過個人中轉站。']) assert.ok(html.includes(words), words); assert.doesNotMatch(html + zh + read('docs/REMOTE.md'), /自己裝的中轉站/);
  assert.match(html, /<a id="cloud-own-download" class="text-button" href="https:\/\/github\.com\/WangChengYeh\/MCPTunnelKit\/releases\/tag\/relay-v0\.4\.0" target="_blank" rel="noopener">下載個人中轉站<\/a>/, 'where the program is');
});
test('issue 2983: the Nightclub\'s custom songs (web only): what is sent, to which AI, who can play them, how they go, in both languages and as the host does it', () => {
  for (const words of ['你說或寫的主題、選的舞風和語言', 'Google 的 AI：Gemini 寫歌名和歌詞，Lyria 作曲和唱', '主題原本的文字，主機做完就刪掉，做不成也一樣', '知道你的玩家字串或名字的人，可以看到並播放你的歌', '<li><b>舞曲</b>：玩家字串和歌名。', '你的造型、房子和舞曲列在它底下', '正在做的那一首的主題（做好就不留）']) assert.ok(webZh.includes(words), words);
  for (const words of ['the theme you say or write, the dance style and the language', "Google's AI: Gemini writes the title and the lyrics, Lyria makes the music and sings", 'deletes the text of your theme as soon as the song is made, or could not be made', 'Anyone who knows your player string or name can see and play your songs', '<li><b>A song</b>: your player string', 'your outfits, buildings and songs list under it', 'the theme of the one being made (not once it is done)']) assert.ok(webEn.includes(words), words);
  const page = read('src/flow/my-songs.js'), host = read('report-server/nightclub.py'), job = read('scripts/nightclub-job.mjs');
  assert.match(page, /JSON\.stringify\(\{ prompt: .+?, style, lang: .+?, \.\.\.\(title \?/); assert.doesNotMatch(page, /keep\(\{ state: '(done|failed)'[^}]*prompt/); assert.match(read('src/show-kit/dance-party.js'), /text: '移除舞曲'/);
  assert.match(job, /'--model', 'gemini-/); assert.match(job, /'--model', 'lyria-/);
  assert.match(host, /finally:\s+shutil\.rmtree\(folder/); assert.doesNotMatch(host, /self\.write\([^)]*prompt/); assert.match(host, /hide from owner's list \(files stay on Drive\)/);
});
