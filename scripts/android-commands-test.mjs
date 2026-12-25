// The short commands, through the phone's copy of the app's own recognizer (LocalSpeech.java; issue 2110), silently: recorded
// sentences are handed to it as data (TestSound.heardIn, the dev version only). No microphone, no lesson, no page of the app
// (an empty one is opened, so nothing can speak), and the media volume is 0: it may run at night. Works on every phone, also one that listens with Google's recognizer.
//   ANDROID_SERIAL=… node scripts/android-commands-test.mjs [--out test-results/android-commands] [--voices Meijia,Reed]
// The recordings are made by the Mac's Taiwan voices into <out>/wav, never played, and kept for the next run. They are no real
// people: a run says how this version compares with the last, not how often a person is misheard.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg as argIn, holdVolume, onEveryEnd } from './android-phone-parts.mjs';

const arg = (name, fallback) => argIn(process.argv, name, fallback), PKG = arg('package', 'io.github.wangchengyeh.yoga2.dev'), OUT = arg('out', 'test-results/android-commands'), WAV = join(OUT, 'wav');
const PORT = 9237, ADB = join(process.env.ANDROID_HOME || join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
const adb = (...a) => spawnSync(ADB, a, { encoding: 'utf8', timeout: 60000 }).stdout || '', sh = c => adb('shell', c), sleep = ms => new Promise(r => setTimeout(r, ms));
export const SAID = ['慢一點', '太快了', '放慢', '正常速度', '再一次', '再來一次', '重來', '暫停', '停一下', '等一下', '停', '繼續', '開始', '準備好了', '下一個', '上一個', '看正面', '看側面', '看背面', '怎麼做', '還有多久', '回地圖'];
export const TALK = ['今天天氣很好', '我昨天去看電影', '晚餐想吃什麼', '我的狗很可愛', '你叫什麼名字', '這裡的風景好漂亮', '我姐姐住在台北', '明天要上班', '我剛剛喝了一杯咖啡', '那你念大學的時候呢',
  '我買了一點水果', '他慢慢長大了', '今天有一點冷', '我覺得很開心', '你喜歡聽音樂嗎', '我們晚點再聊', '外面停了很多車', '這本書很有趣', '小朋友在公園玩', '萬一下雨怎麼辦',
  '太慢了', '上一次', '下一次', '再說一次'];
/** What the numbers must reach: measured 172 of 198 commands with this list, 85 without it (docs/VOICE.md). */
const ENOUGH = .8;
mkdirSync(WAV, { recursive: true });

const installed = execFileSync('say', ['-v', '?'], { encoding: 'utf8' }).split('\n').filter(l => /zh_TW/.test(l)).map(l => l.split(/\s+zh_TW/)[0].trim());
const only = arg('voices', '').split(',').filter(Boolean), voices = [...new Map(installed.map(full => [full.split(' (')[0], full]))].filter(([name]) => !only.length || only.includes(name));
/** Half a second of quiet with a little noise, the sentence, and quiet until the recognizer takes it as said. */
function recorded(text, [name, full]) {
  const file = join(WAV, `${name}-${text}.wav`); if (!existsSync(file) || statSync(file).size < 5000) execFileSync('say', ['-v', full, '-o', file, '--data-format=LEI16@16000', text]);
  const wav = readFileSync(file), sound = wav.subarray(wav.indexOf('data') + 8), all = Buffer.alloc(16000 + (sound.length & ~1) + 51200); sound.copy(all, 16000, 0, sound.length & ~1);
  for (let i = 0; i < all.length; i += 2) all.writeInt16LE(Math.max(-32768, Math.min(32767, all.readInt16LE(i) + Math.round((Math.random() + Math.random() - 1) * 20))), i); return all.toString('base64');
}

const volume = holdVolume(sh, 0); let closed = false; const end = () => { if (closed) return; closed = true; sh(`am force-stop ${PKG}`); adb('forward', '--remove', `tcp:${PORT}`); volume.putBack(); }; onEveryEnd(process, end);
const stop = why => { console.log(`FAIL ${why}`); end(); process.exit(1); };
sh(`am force-stop ${PKG}`); sh('input keyevent KEYCODE_WAKEUP'); sh(`am start -n ${PKG}/io.github.wangchengyeh.yoga2.MainActivity --ez selftest true --ez testSound true`);
let target = null;
for (let i = 0; i < 60 && !target; i++) {
  await sleep(300); const socket = sh('cat /proc/net/unix'), pid = sh(`pidof ${PKG}`).trim().split(/\s+/).find(p => p && socket.includes(`webview_devtools_remote_${p}`)); if (!pid) continue;
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); } catch {}
}
if (!target) stop('the app did not come up for inspection');
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(ok => ws.addEventListener('open', ok, { once: true }));
let id = 0; const waiting = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); }); ws.addEventListener('close', () => { if (!closed) stop('the app closed'); });
const send = (method, params = {}) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
await send('Page.navigate', { url: 'about:blank' }); await sleep(1500);
if (await js('typeof window.Yoga2TestSound?.heardIn') !== 'function') stop('not this version: build the dev version from this code');

const known = new Set(SAID), rows = []; let right = 0, taken = 0;
for (const voice of voices) {
  for (const text of [...SAID, ...TALK]) {
    const heard = await js(`window.Yoga2TestSound.heardIn(${JSON.stringify(recorded(text, voice))})`), command = known.has(text), ok = command ? heard === text : !known.has(heard);
    if (command && ok) right++; if (!command && !ok) taken++; rows.push({ voice: voice[0], text, heard, ok });
  }
  console.log(`${voice[0]}: ${rows.filter(r => r.voice === voice[0] && known.has(r.text) && r.ok).length} of ${SAID.length} commands; not: ${rows.filter(r => r.voice === voice[0] && !r.ok).map(r => `${r.text}→${r.heard || '(nothing)'}`).join(' ')}`);
}
const all = voices.length * SAID.length; writeFileSync(join(OUT, 'result.json'), JSON.stringify({ at: new Date().toISOString(), phone: sh('getprop ro.product.model').trim(), app: /versionName=(\S+)/.exec(sh(`dumpsys package ${PKG}`))?.[1], right, all, taken, rows }, null, 1));
const passed = right >= all * ENOUGH && !taken; console.log(`${passed ? 'ok  ' : 'FAIL'} commands heard right: ${right} of ${all}; everyday sentences taken for a command: ${taken} of ${voices.length * TALK.length}; ${OUT}`);
end(); process.exit(passed ? 0 : 1);
