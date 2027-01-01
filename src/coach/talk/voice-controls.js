import { english, tr } from '../../devices/language/index.js?v=0.21.17';
import { coachBackground } from './coach-background.js?v=0.21.17';
import { COURSES, COURSE, LESSONS, lessonStart, courseFrame, courseOf, nextOnFloor } from '../lesson/course.js?v=0.21.17';
import { el, one } from '../../devices/display/dom.js?v=0.21.17';
import { needsTap } from '../../devices/display/pick-picture.js?v=0.21.17';
import { inApp } from '../../devices/platform/index.js?v=0.21.17';
import { classifyUtterance, hurts, notLoaded, unwell } from './voice-intents.js?v=0.21.17';

// Every control used while practising can be said instead of tapped. Matching
// is on the whole utterance after polite words are removed, so a sentence that
// only mentions a control ("相機看得到我嗎") is not a command. Things that send
// data, pick files, delete or need consent stay tap-only on purpose, except 回報問題
// (issue 297, the person: 「有語音，用語音給」 the one-line description).
const ON = '(?:打開|開啟|開|打开|开启|开|顯示|显示|啟用|启用)', OFF = '(?:關閉|關掉|關|关闭|关掉|关|隱藏|隐藏|停用|不要|取消)';
const toggles = [
  { id: 'camera-toggle', names: '相機|相机|鏡頭|镜头|攝影機|摄影机', label: '相機', kind: 'pressed' },
  { id: 'fullscreen-toggle', names: '全螢幕|全屏|全螢幕模式|全屏模式', label: '全螢幕', kind: 'pressed' },
  { id: 'quality', names: '省電模式|省电模式|省電|省电', label: '省電模式', kind: 'pressed' },
  { id: 'coach-skeleton-toggle', names: '教練骨架|教练骨架', label: '教練骨架', kind: 'checkbox' },
  { id: 'body-marks-toggle', names: '受力點|受力点|受力點和肌肉|受力点和肌肉|用力的肌肉|用力肌肉|肌肉', label: '受力點和肌肉', kind: 'checkbox' },
  { id: 'guidance-toggle', names: '帶練語音|带练语音|帶練聲音|带练声音|口令', label: '帶練語音', kind: 'checkbox' },
  { id: 'voice-output', names: '教練語音回覆|教练语音回复|語音回覆|语音回复|回答聲音|回答声音', label: '教練語音回覆', kind: 'checkbox' },
  { id: 'auto-frame', names: '自動取景|自动取景', label: '自動取景', kind: 'checkbox' },
  { id: 'camera-debug', names: '除錯畫面|除错画面|相機除錯|相机除错', label: '強制打開相機除錯畫面', kind: 'checkbox' },
];
const buttons = [
  { id: 'reset-view', say: '重設視角|重设视角|視角重設|视角重设|回到預設視角|回到预设视角', reply: '好，視角已重設。' },
  { id: 'audio-retry', say: '重試聲音|重试声音|再播一次聲音|再播一次声音', reply: '好，重試聲音。' },
  { id: 'local-ai-retry', say: '重試ai教練|重试ai教练|重新啟動ai教練|重新启动ai教练', reply: '好，重新啟動 AI 教練。' },
  { id: 'screen-shot', say: '截圖|截图|截個圖|截个图|截一張圖|截一张图|螢幕截圖|屏幕截图|螢幕照|屏幕照|拍螢幕照|拍屏幕照|拍一張螢幕照|拍一张屏幕照|擷取螢幕|撷取屏幕|擷取一張螢幕照|撷取一张屏幕照|拍下畫面|拍下画面|拍下現在的畫面|拍下现在的画面', reply: '好，擷取一張螢幕照。' },
  { id: 'app-version', say: '檢查更新|检查更新|更新版本|載入最新版本|载入最新版本', reply: '好，檢查並載入最新版本。' },
];
const FULL = 'fullclass(?:es)?(?:模式)?', MV = '(?:mv|(?:音樂|音乐)(?:影片|錄影帶|录影带))(?:模式)?';
const views = { front: '正面|前面', side: '側面|侧面|旁邊|旁边', back: '背面|後面|后面|背後|背后' };
const speeds = [
  [1, '一倍速|1倍速|正常速度|原速|正常播放|恢復速度|恢复速度', '一倍速'],
  [.5, '慢兩倍|慢两倍|慢2倍|慢動作兩倍|慢动作两倍|慢動作2倍|慢动作2倍|半速|零點五倍|零点五倍|0.5倍', '慢動作兩倍'],
  [.25, '慢四倍|慢4倍|慢動作四倍|慢动作四倍|慢動作4倍|慢动作4倍|最慢|零點二五倍|零点二五倍|0.25倍', '慢動作四倍'],
  [1.5, '一點五倍|一点五倍|1.5倍', '一點五倍速'],
];
// 「快一點」: one step faster than now, as 「慢一點」 is one slower (voice-intents.js). After 「慢一點」 it went from half to one and a half times at once.
const FASTER = { op: 'speed', speed: 1.5, label: '一點五倍速', up: true }, stepUp = now => (now < .5 ? .5 : now < 1 ? 1 : 1.5);
// 一…十 or 1…10 → index 0…9 (courses and their lessons grow; see src/courses/).
const NUMERAL = { '一': 1, '二': 2, '兩': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
const ordinalIndex = word => (NUMERAL[word] ?? Number(word)) - 1;
const ORDINAL_WORD = '[一二兩两三四五六七八九十]|10|[1-9]';
const spoken = text => String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}.]/gu, ''); // punctuation, brackets, symbols: nobody says them, and 0.5倍 keeps its point
const normalize = text => spoken(text)
  .replace(/^(?:教練|教练|老師|老师|luna)/, '').replace(/^(?:請你|请你|麻煩你|麻烦你|請|请|幫我|帮我|可以|我要|我想|要)/, '')
  .replace(/(?:一下|好嗎|好吗|可以嗎|可以吗|嗎|吗|吧|謝謝|谢谢)$/, '');
// A name somebody wrote (a course pack's), as it is heard and safe inside a pattern: 「*新手課」 broke every spoken command.
const spokenName = name => normalize(name).replace(/\./g, '\\.');
const whole = (text, alternatives) => new RegExp(`^(?:${alternatives})$`).test(text);

// 回報問題 by voice (issue 297): 「回報問題，相機跑掉了」 sends with that line; 「回報問題」 alone asks
// 「發生什麼事？」 and the next sentence (within 30 s) is the line. She reads it back and says that everybody will be able to read it; only 「對」 sends it (issue 2620).
const REPORT = '回報問題|回报问题|回報|回报';
let reportAskedAt = 0, reportNote = '' /* the line she has read back, waiting for 「對」 */, reportTold = false /* and told once more */;
const NO_REPORT = /^(?:還是|还是|那|就|先|我|喔|啊|欸|等等)*(?:(?:不用|不要|不必|不想|別|别|不)(?:再)?(?:回報|回报|送出?|傳|传|說|说|寫|写|上傳|上传|公開|公开)?|算了|取消|停止?|沒事|没事|沒有?問題|没有?问题|按錯|按错|說錯|说错)(?:回報|回报|送出?|了|啦|吧|喔|啊|謝謝|谢谢)*$/;
/** Sending is for good and for everybody to see: 「對」 or 「送出」, not a 「嗯」 or a 「好」 that was meant for something else. */
const SEND_IT = /^(?:對|对|是的|沒錯|没错|確定|确定|送|要送|送出)(?:對|对|啊|呀|的|啦|吧|喔|哦|送出?|沒錯|没错)*$/;
const sends = raw => !/[?？]/.test(raw) && SEND_IT.test(spoken(raw).replace(/^(?:教練|教练|luna|請|请|幫我|帮我|我要|可以)+/, ''));
/** Said to 「要送就說「對」」, and neither that nor a no: told once more, nothing sent. */
const NOT_CLEAR = /^(?:好|嗯|ok|可以|行|不對|不对|不是)(?:的|啊|喔|吧|啦|了)*$|^(?:對|对|這樣|这样|可以|要|能)*(?:送出?|對|对)?[嗎吗吧]$/;
const unclear = raw => !sends(raw) && (NOT_CLEAR.test(spoken(raw)) || SEND_IT.test(spoken(raw)));
/** 「她跌倒了」「教練的手怪怪的」「畫面發抖」: what is on the screen, while a report is asked about; 「我…」 is the person. */
const ofPicture = raw => spoken(raw).replace(/^(?:教練|教练|luna|露娜)(?=我)/, '').replace(/我的?(?=[畫画]面|[螢萤屏]幕|[鏡镜][頭头]|相[機机])/, ''), OF_HER = /^(?!.*(?:我|救命)).*(?:她|他|教練|教练|luna|露娜|[鏡镜][頭头]|[頭头][髮发]|[畫画]面|[螢萤屏]幕|影像|相[機机]|[貓猫狗])/;
/** The next sentence is still the report's line: not when it is a cry for help or 「停」, which count as ever; the sentence whole, dropReport() then (voice-panel.js onText). */
export const reportWaits = (raw, now = Date.now()) => reportPending(now) && (!reportNote && OF_HER.test(ofPicture(raw)) || !hurts(raw) && !unwell(raw) && classifyUtterance(raw) !== 'pause') && (!reportNote || sends(raw) || !reportTold && unclear(raw) || NO_REPORT.test(normalize(raw)) || new RegExp(`^(?:${REPORT})`).test(normalize(raw)));
const NO_FAULT = /^(?:[喔哦啦吧]|一?[個个]?(?:問題|问题|錯誤|错误))+$/; // 「回報問題喔」, 「回報一個問題」: nothing told yet
/** 「回報問題，她的手怪怪的」「回報問題，太快了」 in one breath: a fault, not the person ill or a wish. With 「我…」 or a bare 「膝蓋怪怪的」 she stops for them. */
export const reportsFault = raw => { const line = normalize(raw).match(new RegExp(`^(?:${REPORT})(.+)$`))?.[1]; return Boolean(line) && !NO_FAULT.test(line) && !NO_REPORT.test(line) && (OF_HER.test(ofPicture(line)) || !hurts(line) && !unwell(line) && classifyUtterance(line) !== 'pause'); };
export const dropReport = () => { reportAskedAt = 0; reportNote = ''; reportTold = false; };
export const reportPending = (now = Date.now()) => Boolean(reportAskedAt && now - reportAskedAt < 30000);
const reportLine = raw => String(raw || '').replace(new RegExp(`^[\\s\\S]*?(?:${REPORT})[\\s，,。：:、]*`), '').trim().slice(0, 80);

// Returns null when the words are not a control command.
export function classifyControl(raw, now = Date.now(), { exact = false /* as classifyUtterance's */ } = {}) {
  const text = normalize(raw), opens = new RegExp(`^(?:${REPORT})(.*)$`);
  if (reportPending(now) && text) {
    if (whole(text, REPORT)) return { op: 'report-ask' }; // said twice: still asked what happened
    // It goes on GitHub for everybody to read: any way of saying no is a no, and who calls for help or a stop is not describing a fault (voice-panel.js reportWaits).
    if (reportNote && sends(raw)) return { op: 'report-send', note: reportNote };
    if (reportNote && unclear(raw)) return { op: 'report-again' };
    return NO_REPORT.test(text) ? { op: 'report-cancel' } : { op: 'report', note: opens.test(text) ? reportLine(raw) : String(raw).trim().slice(0, 80) }; // 「回報問題，…」 once more: its line without those words
  }
  const report = text.match(opens);
  if (report && report[1] && NO_REPORT.test(report[1])) return { op: 'report-cancel' };
  if (report) return report[1] && !NO_FAULT.test(report[1]) ? { op: 'report', note: reportLine(raw) } : { op: 'report-ask' };
  if (!text || text.length > 30) return null;
  // The menu's Full Class (issue 2536), the button's own press.
  if (whole(text, `(?:開始|开始|上|來|来|start|${ON})?(?:一個|一个)?${FULL}`)) return { op: 'full-class', on: true };
  if (whole(text, `(?:停止|停|結束|结束|stop|${OFF})${FULL}|${FULL}(?:停止|結束|结束)`)) return { op: 'full-class', on: false };
  // The menu's MV, the same way.
  if (whole(text, `(?:我?(?:想|要|想要))?(?:開始|开始|播放|播|放|看|進入|进入|來|来|start|play|${ON})?(?:一個|一个)?${MV}`)) return { op: 'mv', on: true };
  if (whole(text, `(?:停止|停|結束|结束|離開|离开|退出|不看|stop|${OFF})${MV}(?:了)?|${MV}(?:停止|結束|结束)`)) return { op: 'mv', on: false };
  if (whole(text, '你會什麼|你会什么|可以說什麼|可以说什么|有哪些指令|語音指令|语音指令|有什麼指令|有什么指令|怎麼用語音|怎么用语音|說明|说明|幫助|帮助|help')) return { op: 'help' };
  for (const t of toggles) {
    if (whole(text, `${ON}(?:${t.names})|(?:把)?(?:${t.names})${ON}`) || (t.id === 'fullscreen-toggle' && whole(text, '全螢幕|全屏|進入全螢幕|进入全屏|放大畫面|放大画面'))) return { op: 'toggle', id: t.id, kind: t.kind, value: true, label: t.label };
    if (whole(text, `${OFF}(?:${t.names})|(?:把)?(?:${t.names})${OFF}`) || (t.id === 'fullscreen-toggle' && whole(text, '離開全螢幕|离开全屏|退出全螢幕|退出全屏|縮小畫面|缩小画面'))) return { op: 'toggle', id: t.id, kind: t.kind, value: false, label: t.label };
  }
  if (whole(text, '關閉聆聽|关闭聆听|關掉聆聽|关掉聆听|關閉麥克風|关闭麦克风|關掉麥克風|关掉麦克风|停止聆聽|停止聆听|不要聽了|不要听了|別聽了|别听了|停止聽|停止听')) return { op: 'listen-off' };
  if (whole(text, `${ON}(?:語音|语音)|不要安靜|不要安静|[你妳]?(?:可以)?(?:說話|说话)[了吧]|(?:取消|解除|關閉|关闭|關掉|关掉|不要)(?:靜音|静音)`)) return { op: 'toggle', id: 'guidance-toggle', kind: 'checkbox', value: true, label: '帶練語音', aloud: true }; // the way back from 「關掉語音」 below
  if (whole(text, '(?:打開|打开|開啟|开启|開|开|先)?(?:靜音|静音)(?:模式)?|先安靜|先安静|停止語音|停止语音|關掉語音|关掉语音|關閉語音|关闭语音|安靜一點|安静一点|安靜|安静|不要說話|不要说话|閉嘴|闭嘴|別說了|别说了')) return { op: 'click', id: 'voice-stop', reply: '好，先安靜，帶練語音已關閉。' };
  for (const b of buttons) if (whole(text, b.say)) return { op: 'click', id: b.id, reply: b.reply };
  for (const [view, names] of Object.entries(views)) if (whole(text, `(?:看|轉到|转到|切換到|切换到|換到|换到|從|从)?(?:${names})(?:看|視角|视角)?`)) return { op: 'view', view };
  // A sentence around it: 「我想從旁邊看教練」 went to the AI, which picked 看正面 (Android test, issue 376).
  if (!exact && !/(?:眼睛?|頭|头|臉|脸|視線|视线).{0,2}要?.{0,2}看|要看.*[嗎吗]$|為什|为什/.test(spoken(raw))) for (const [view, names] of Object.entries(views)) if (new RegExp(`(?:從|从|在)(?:${names})看|看(?:教練|教练|老師|老师|她)?的?(?:${names})`).test(text) && text.length <= 20) return { op: 'view', view };
  for (const [speed, names, label] of speeds) if (whole(text, `(?:調成|调成|改成|換成|换成|用)?(?:${names})(?:播放|速度)?`)) return { op: 'speed', speed, label };
  if (whole(text, '(?:快一[點点]|加快|快一些)(?:播放|速度)?')) return { ...FASTER };
  if (whole(text, '從頭開始|从头开始|從頭重播|从头重播|重新開始|重新开始|從頭來|从头来|重頭開始|重头开始')) return { op: 'restart' };
  if (!exact && whole(text, '換一個動作|换一个动作|換動作|换动作|不要做這個|不要做这个|不要這個動作|不要这个动作|next')) return { op: 'lesson', step: 1 };
  if (whole(text, '下一個|下一个|下個動作|下个动作|做下一個|做下一个|做下一個動作|做下一个动作|到下一個動作|到下一个动作|跳下一個|跳下一个|下一個動作|下一个动作|跳到下一個|跳到下一个|跳到下一個動作|跳到下一个动作|換下一個|换下一个|換下一個動作|换下一个动作|換到下一個|换到下一个|換到下一個動作|换到下一个动作|下一個動作開始|下一个动作开始|跳過這個動作|跳过这个动作|跳過|跳过')) return { op: 'lesson', step: 1 };
  if (whole(text, '上一個|上一个|回上一個|回上一个|回上一個動作|回上一个动作|做上一個動作|做上一个动作|上個動作|上个动作|前一個動作|前一个动作|回到前一個動作|回到前一个动作|上一個動作|上一个动作|回到上一個|回到上一个|回到上一個動作|回到上一个动作|跳到上一個|跳到上一个|換上一個動作|换上一个动作|換到上一個動作|换到上一个动作|換到上一個|换到上一个|換上一個|换上一个')) return { op: 'lesson', step: -1 };
  const TO = '(?:切換到|切换到|換到|换到|換成|换成|改成|改做|換|换|跳到|去?做|練|练|去|到)?'; // a movement is changed to in the words a course is: 「換到深蹲課程」, 「換到展臂開胸」
  const ordinal = text.match(new RegExp(`^${TO}(?:從|从|回到)?第(${ORDINAL_WORD})[個个]?(?:動作|动作)(?:開始|开始)?$`));
  if (ordinal) return { op: 'lesson', index: ordinalIndex(ordinal[1]) };
  const GO = '(?:切換到|切换到|換到|换到|換成|换成|改成|換|换|改|[來来]?[上做練练學学]|開始|开始|去|到|選|选)?'; // 「我想練地板課程」「換成前彎課程」: as a movement's name takes 做 and 練
  for (const target of COURSES) if (spokenName(target.name) && whole(text, `${GO}${spokenName(target.name)}`)) return { op: 'course', id: target.id };
  const course = text.match(new RegExp(`^${GO}(?:基本)?(?:課程|课程)(${ORDINAL_WORD})$`));
  if (course) return { op: 'course', id: COURSES[ordinalIndex(course[1])]?.id };
  for (const [index, lesson] of LESSONS.entries()) if ([lesson.name, ...lesson.also || []].some(name => spokenName(name) && whole(text, `${TO}${spokenName(name)}`))) return { op: 'lesson', index };
  if (/^(?:可以|再|說話|说话|你)*(?:(?:聲音|声音|音量|音樂|音乐)*(?:太)?(?:大聲|大声|小聲|小声)|(?:聲音|声音|音量|音樂|音乐)(?:太)?(?:大|小))(?:一?[點点些])?(?:嗎|吗|了)?$|^我?(?:聽不到|听不到|沒聲音|没声音|沒有聲音|没有声音|聽不見|听不见|聽不清楚|听不清楚)(?:你|聲音|声音|音樂|音乐|你說話|你说话)?$/.test(text)
    && !/(?:聲音|声音|音樂|音乐)太大/.test(text)) return { op: 'say', reply: '我的音量跟著這台裝置，按音量鍵就能調；上面的「聲音」也要開著。' };
  // Everyday ways of saying a command, anywhere in a short sentence.
  if (!exact && text.length <= 20) {
    const declined = /(?:不想要|不[想要用]|別|别)再?(?:跳[過过]|[換换]|快)/.test(text); // 「先不要換下一個」
    if (!declined && /太慢|快一點|快一点|快點|快点/.test(text)) return { ...FASTER };
    if (/速度正常|正常速度|原本的速度|原來的速度|原来的速度/.test(text)) return { op: 'speed', speed: 1, label: '一倍速' };
    // There is no 「only me」 view (the student's avatar was removed): an answer, not a guess (the web AI showed 看正面).
    if (/只看自己|只看我|看我自己/.test(text)) return { op: 'say', reply: '現在沒有只看自己的畫面；可以說「打開相機」，我幫你看姿勢。' };
    if (/你會做哪些|你会做哪些|你會做什麼|你会做什么|你能做什麼|你能做什么|你可以做什麼|你可以做什么|會做哪些事|会做哪些事|(?:可以|能|要)(?:對你|对你|跟你)?(?:說|说)(?:什麼|什么|哪些)/.test(text)) return { op: 'help' };
    if (!declined && /不想做(?:$|了|這|这)|跳過|跳过|換下一個|换下一个/.test(text)) return { op: 'lesson', step: 1 };
    // 「我想換另一堂課」: the next course (the voice AI test, 2026-12-14: both AIs answered 「現在就是基本課程一」).
    if (!declined && /換另一堂課|换另一堂课|換一堂課|换一堂课|換別的課|换别的课|換其他課|换其他课|下一堂課|下一堂课/.test(text)) return { op: 'course', id: COURSES[(COURSES.findIndex(c => c.id === courseOf()) + 1) % COURSES.length]?.id };
    if (/畫面太小|画面太小|看不清楚畫面|看不清楚画面|放大畫面|放大画面/.test(text)) return { op: 'toggle', id: 'fullscreen-toggle', kind: 'pressed', value: true, label: '全螢幕' };
    // The one button for the music and her voice; 「太吵了」 alone is about her.
    if (/(?:音樂|音乐|聲音|声音).{0,2}(?:太吵|太大|關|关)|(?:關|关|停|不要|打開|打开|開|开|播|放).{0,3}(?:音樂|音乐|聲音|声音)$/.test(text)) return { op: 'say', reply: '要開關音樂和我的聲音，請按上面的「聲音」。' };
    if (/不要講話|不要讲话|不要說話|不要说话|別講了|别讲了|太吵/.test(text)) return { op: 'click', id: 'voice-stop', reply: '好，先安靜，帶練語音已關閉。' };
  }
  return null;
}

export const HELP_TEXT = '可以說：開始、暫停、繼續、再一次、從頭開始、下一個動作、上一個動作、第二個動作、基本課程二、慢兩倍、慢四倍、一倍速、快一點、看正面、看側面、看背面、打開相機、關閉相機、全螢幕、離開全螢幕、打開教練骨架、關閉受力點、停止語音、關閉聆聽、截圖、Full Class（每堂課接著上完）、MV（一首接一首）、回報問題＋發生什麼事。';

/** Asked for a lesson's step when a level is done (its last movement, or the page after it). */
export const LEVEL_DONE = '這一關做完了。可以說「再一次」「下一關」或「回地圖」。';

// Carries out a command against the page. Returns the sentence to say back.
export function runControl(command, { document: doc, dispatch, getState, inLevel = () => false, navigate = url => globalThis.location.assign(url), listenOff = () => {}, camera = null, soundOn = () => true /* the 「聲音」 button */ }) {
  const $ = id => el(doc, id);
  const state = getState();
  if (command.op === 'help') return HELP_TEXT;
  if (command.op === 'say') return command.reply;
  if (command.op === 'toggle') {
    const control = $(command.id);
    if (!control || control.disabled || control.hidden) return `現在不能切換${command.label}。`;
    // The camera is the person's wish (flow/default-media.js): refused by the system its button is neither on nor off, and a press
    // turned the wish over: 「打開相機」 turned it off.
    if (command.id === 'camera-toggle' && camera && control.dataset?.look) {
      if (control.dataset.look === (command.value ? 'on' : 'off')) return `${command.label}已經是${command.value ? '開啟' : '關閉'}的。`;
      const heard = !command.value && $('mic-toggle')?.getAttribute('aria-pressed') === 'true';
      camera(command.value); return heard ? '好，關閉相機，麥克風也一起關了。要再用說的，請按「相機」。' : `好，${command.value ? '開啟' : '關閉'}${command.label}。`; // the microphone goes with the camera (issue 1428)
    }
    const on = command.kind === 'checkbox' ? control.checked : control.getAttribute('aria-pressed') === 'true';
    // 「取消靜音」「可以說話了」: she is to be heard again, whichever switch had silenced her. 「帶練語音已經是開啟的」 was written while nothing sounded.
    if (command.aloud) {
      const answers = $('voice-output'); if (answers && !answers.checked && !answers.disabled) { answers.checked = true; answers.dispatchEvent(new Event('change', { bubbles: true })); }
      if (!on) { control.checked = true; control.dispatchEvent(new Event('change', { bubbles: true })); }
      if (!soundOn()) return '「聲音」關著，所以聽不到我。請按上面的「聲音」。';
      return on ? '好，我在說。' : `好，開啟${command.label}。`;
    }
    if (on === command.value) return `${command.label}已經是${command.value ? '開啟' : '關閉'}的。`;
    const tap = command.id === 'fullscreen-toggle' && command.value && needsTap(command.label); if (tap) return tap;
    if (command.kind === 'checkbox') { control.checked = command.value; control.dispatchEvent(new Event('change', { bubbles: true })); }
    else control.click();
    return `好，${command.value ? '開啟' : '關閉'}${command.label}。`;
  }
  if (command.op === 'click') {
    const control = $(command.id);
    if (command.id === 'app-version' && inApp()) return `現在是 ${control?.textContent || '這一版'}。App 的更新在你下載它的商店裡。`; // update.js: the button only shows it there
    // 重試聲音 has no button on screen any more (issue 219); the hidden button stays as the voice hook.
    if (!control || control.disabled || control.hidden && command.id !== 'audio-retry') return '這個功能現在沒有出現，暫時不能用。';
    control.click();
    return command.reply;
  }
  if (command.op === 'full-class') {
    const control = $('yoga-start'), pressed = c => c?.getAttribute('aria-pressed') === 'true'; if (!control || control.disabled) return '這個功能現在沒有出現，暫時不能用。';
    if (command.on && pressed($('tour-start'))) return 'Tour 正在走。先說「回地圖」停下來，再說「Full Class」。';
    if (pressed(control) === command.on) return command.on ? 'Full Class 已經在上了。' : '現在沒有在上 Full Class。';
    control.click(); return command.on ? '好，開始 Full Class。' : '好，Full Class 停了。';
  }
  if (command.op === 'mv') {
    const control = $('mv-start'), pressed = c => c?.getAttribute('aria-pressed') === 'true'; if (!control || control.disabled) return '這個功能現在沒有出現，暫時不能用。';
    if (command.on && (pressed($('tour-start')) || pressed($('yoga-start')))) return '先說「回地圖」，再說「MV」。'; // one at a time
    if (pressed(control) === command.on) return command.on ? 'MV 已經在放了。' : '現在沒有在放 MV。';
    control.click(); return command.on ? '好，開始放 MV。' : '好，MV 停了。';
  }
  if (command.op === 'report-ask') { if (!$('report-problem')) return '這個功能現在沒有出現，暫時不能用。'; dropReport(); reportAskedAt = Date.now(); return '發生什麼事？請說一句，我會當成回報的說明。'; }
  if (command.op === 'report-again') { reportTold = true; reportAskedAt = Date.now(); return '還沒送。要送請說「對」，不要就說「不要」。'; }
  if (command.op === 'report-cancel') { dropReport(); return '好，不回報了。'; }
  if (command.op === 'report' || command.op === 'report-send') {
    const note = $('report-note'), send = $('report-problem');
    if (!note || !send || send.disabled) { dropReport(); return '回報現在不能用，請稍後再試。'; }
    if (command.op === 'report') { reportNote = command.note; reportTold = false; reportAskedAt = Date.now(); return `要回報：「${command.note}」。會連同日誌和這一刻的畫面公開在網路上，每個人都看得到。要送就說「對」，不要就說「不要」。`; }
    dropReport(); note.value = command.note; send.click();
    return `好，回報：「${command.note}」。拍下這一刻的畫面送出。`;
  }
  if (command.op === 'listen-off') { listenOff(); return '好，先不聽了。相機照舊。要再用，請點麥克風。'; }
  if (command.op === 'view') {
    const control = one(doc, `[data-view="${command.view}"]`);
    if (!control) return '現在不能切換視角。';
    control.click();
    return `好，從${{ front: '正面', side: '側面', back: '背面' }[command.view]}看。`;
  }
  if (!state.ready && ['speed', 'restart', 'lesson'].includes(command.op)) return state.failed ? notLoaded() : '教練還沒載入完成，請稍候。';
  if (command.op === 'speed' && command.up) {
    if (state.speed >= 1.5) return '現在已經是最快的一點五倍速。';
    const speed = stepUp(state.speed); dispatch({ type: 'speed', speed }); return `好，改成${{ .5: '慢動作兩倍', 1: '一倍速', 1.5: '一點五倍速' }[speed]}。`;
  }
  if (command.op === 'speed') { dispatch({ type: 'speed', speed: command.speed }); return `好，改成${command.label}。`; }
  if (command.op === 'restart') { dispatch({ type: 'restart' }); return '好，從頭開始。'; }
  if (command.op === 'lesson') {
    const now = courseFrame(state.time), index = command.index ?? (now.complete && command.step < 0 ? LESSONS.length - 1 : now.index + command.step);
    if (now.complete && command.step > 0) return inLevel() ? LEVEL_DONE : '這堂課的動作都做完了。可以說「再一次」，或「下一堂課」。';
    if (index < 0) return '這已經是第一個動作。';
    if (index >= LESSONS.length) return '這是最後一個動作了。';
    // A lesson asked for by name starts at once (issue 210).
    dispatch({ type: 'seek', time: (command.step === 1 && nextOnFloor(state.time)) || lessonStart(index) }); dispatch({ type: 'play' });
    return `好，${LESSONS[index].name}。`;
  }
  if (command.op === 'course') {
    const target = COURSES.find(course => course.id === command.id);
    if (!target) return '沒有這個課程。';
    if (target.id === courseOf()) return `現在就是${target.name}。`;
    navigate(`?course=${target.id}`);
    return `好，換到${target.name}。`;
  }
  return null;
}

// For the AI coach: when the fixed phrases above do not match, the local model
// may turn free speech ("太快了我跟不上") into one of these codes. Each code is
// run as its plain phrase through the same rules, so the AI can only do what a
// spoken command can do. Codes are plain words a small model copies reliably.
export const AI_COMMANDS = Object.freeze([
  ['slower', '慢一點', '放慢速度（太快、跟不上、慢慢來）'],
  ['faster', '快一點', '加快速度（太慢、快一點）'],
  ['normal', '一倍速', '恢復正常速度'],
  ['pause', '暫停', '暫停（休息、等一下、累了、喝水）'],
  ['resume', '繼續', '繼續或開始帶練（好了、可以了、來吧）'],
  ['repeat', '再一次', '這個動作再做一次（沒看清楚、再來）'],
  ['restart', '從頭開始', '整堂課從頭開始'],
  ['next', '跳到下一個', '跳到下一個動作（跳過、這個不做）'],
  ['previous', '上一個動作', '回到上一個動作'],
  ['camera_on', '打開相機', '打開相機（看我、幫我看姿勢）'],
  ['camera_off', '關閉相機', '關閉相機'],
  ['fullscreen', '全螢幕', '畫面放大、全螢幕'],
  ['exit_fullscreen', '離開全螢幕', '離開全螢幕、畫面縮小'],
  ['view_front', '看正面', '從正面看教練'],
  ['view_side', '看側面', '從側面看教練'],
  ['view_back', '看背面', '從背面看教練'],
  ['coach_skeleton_on', '打開教練骨架', '顯示教練的骨架線'],
  ['coach_skeleton_off', '關閉教練骨架', '不顯示教練的骨架線'],
  ['screenshot', '截圖', '擷取一張螢幕照（截圖、拍下現在的畫面、存這個畫面）'],
  ['quiet', '停止語音', '教練不要說話、安靜'],
  ['play_on', '離開瑜伽館', '離開瑜伽館、到外面的小鎮玩（娛樂模式；中場休息、給個娛樂、想玩一下、輕鬆一下）'],
  ...COURSES.map((course, index) => [`course_${index + 1}`, course.name, `換到${course.name}`]),
  ['help', '你會什麼', '問可以說哪些指令'],
]);
/** The same for an AI that is spoken to in English: it answers with the code. */
const MEANS = { slower: 'slow down (too fast, can’t keep up, take it easy)', faster: 'speed up (too slow)', normal: 'back to normal speed', pause: 'pause (rest, wait, tired, a drink of water)', resume: 'go on, or start the class (ready, okay now)', repeat: 'do this pose once more (didn’t see it)', restart: 'the whole class from the beginning', next: 'go to the next pose (skip this one)', previous: 'back to the pose before',
  camera_on: 'turn on the camera (watch me, check my form)', camera_off: 'turn off the camera', fullscreen: 'full screen, bigger picture', exit_fullscreen: 'leave full screen', view_front: 'see the coach from the front', view_side: 'see the coach from the side', view_back: 'see the coach from behind', coach_skeleton_on: 'show the lines of the coach’s skeleton', coach_skeleton_off: 'hide the coach’s skeleton', screenshot: 'take a screenshot', quiet: 'the coach stops talking, be quiet', play_on: 'leave the yoga studio for the town outside (a break, some fun, go out)', help: 'ask which commands there are' };
const AI_PHRASE = Object.fromEntries(AI_COMMANDS.map(([code, phrase]) => [code, phrase]));
/**
 * The same plain phrase the AI would have picked, for a command the rules ran, so 「這個動作我不想做 → 跳到下一個」
 * shows what happened either way (the voice AI test read the rule-made ones as nothing done, 2026-12-14).
 */
export function phraseOfCommand(c) {
  if (!c) return null;
  if (c.op === 'speed') return c.speed > 1 ? AI_PHRASE.faster : c.speed === 1 ? AI_PHRASE.normal : c.label || null;
  if (c.op === 'lesson' && c.step === 1) return AI_PHRASE.next;
  if (c.op === 'lesson' && c.step === -1) return AI_PHRASE.previous;
  if (c.op === 'restart') return AI_PHRASE.restart;
  if (c.op === 'help') return AI_PHRASE.help;
  if (c.op === 'click' && c.id === 'voice-stop') return AI_PHRASE.quiet;
  if (c.op === 'view') return AI_PHRASE[`view_${c.view}`];
  if (c.op === 'course') return COURSES.find(x => x.id === c.id)?.name || null;
  return null;
}
// Issue 2469: 「晚上睡不著適合練什麼瑜伽」 was 離開瑜伽館 to the model, and the lesson was gone. What the AI picked for a question, where it
// would end the lesson: 'answer', the question is answered instead; 'ask', it could be a wish (「可以出去玩嗎」): she asks first. All else: 'run'.
const ENDS_LESSON = new Set(['play_on', 'restart', ...COURSES.map((_, i) => `course_${i + 1}`)].map(code => AI_PHRASE[code]));
// 「我今天有點累，想聊聊天」 was 離開瑜伽館 too (issue 2779, both phones, each time): who wants to talk, or says how they feel, is answered, unless they name going out.
const TALKS = /聊|陪(?:我|伴)|[說说講讲]{1,2}[話话]|[談谈][心天]|累|心情|[煩烦]|[難难]過|[壓压]力|想哭|寂寞|孤[單单]/, GOES = /出去|出門|出门|小[鎮镇]|[離离][開开]|外面|走走|散步|逛|娛樂|娱乐|去玩|[換换](?:成|到|一)|[從从][頭头]|重新[開开]始/;
export function aiPickFor(text, phrase) {
  if (!ENDS_LESSON.has(phrase)) return 'run';
  const said = String(text);
  if (english()) {
    const low = said.toLowerCase();
    if (/\b(?:talk|chat|tell you|tired|lonely|sad|stress(?:ed)?|anxious|worried|upset|cry|mood)\b/.test(low) && !/\b(?:outside|go out|town|walk|leave|fun|change|switch|start over|beginning)\b/.test(low)) return 'answer';
    if (/^(?:what|which|why|how|who|where|when|is|are|does|do)\b/.test(low)) return 'answer';
    return /^(?:can|could|shall|may|would)\b|\?$/.test(low) ? 'ask' : 'run';
  }
  if (TALKS.test(said) && !GOES.test(said)) return 'answer';
  if (/[什怎][麼么]|為何|为何|[哪誰谁]|多[久少長长]|[適适]合|有[沒没]有|[會会是]不[會会是]|差[別别]|幾|几/.test(said)) return 'answer';
  return /[嗎吗呢？?]|可不可以|能不能|好不好|要不要/.test(said) ? 'ask' : 'run';
}
const SHOTS = [['太快了', '慢一點'], ['我想喝水', '暫停'], ['再做一次', '再一次'], ['這個好難不想做', '跳到下一個'], ['你好嗎', '無'], ['手臂要舉多高', '無'], ['你聽得到嗎', '無'], ['看得到我嗎', '無']];
// A small model maps some free sentences wrong (docs/VOICE.md), so the app asks
// before doing what the AI picked.
export function aiCommandMessages(text) {
  if (english()) return [
    { role: 'system', content: `${coachBackground()}\nDecide whether the person wants to work the yoga app. If so, answer with one code from the list, exactly; if not (small talk, a question, how their body feels), answer “none”. Output only the code or “none”.\nList:\n${AI_COMMANDS.map(([code, phrase]) => `${code}: ${MEANS[code] || `change to the class “${tr(phrase)}”`}`).join('\n')}` },
    ...[['that’s too fast', 'slower'], ['I want some water', 'pause'], ['do it once more', 'repeat'], ['this one is too hard, I don’t want to', 'next'], ['how are you', 'none'], ['how high should my arms go', 'none'], ['can you hear me', 'none'], ['can you see me', 'none']].flatMap(([said, answer]) => [{ role: 'user', content: said }, { role: 'assistant', content: answer }]),
    { role: 'user', content: String(text).slice(0, 160) },
  ];
  return [
    { role: 'system', content: `${coachBackground()}\n判斷使用者是不是要操作瑜伽 app。是的話，從清單選一個指令原文輸出；不是（聊天、提問、說身體感受）就輸出「無」。只輸出指令原文或「無」。\n清單：\n${AI_COMMANDS.map(([, phrase, meaning]) => `${phrase}：${meaning}`).join('\n')}` },
    ...SHOTS.flatMap(([said, answer]) => [{ role: 'user', content: said }, { role: 'assistant', content: answer }]),
    { role: 'user', content: String(text).slice(0, 60) },
  ];
}
// The model's answer → the phrase to run, or null for 無 or anything unclear.
export function aiCommandPhrase(output) {
  const answer = String(output || '').trim().replace(/^[「“"']|[」”"'。.！!]$/g, '');
  const code = answer.toLowerCase().match(english() ? /^[a-z_0-9]+(?=$|[\s:;,.])/ : /^[a-z_0-9]+$/)?.[0]; // in English also 「slower: slow down」
  if (code) return AI_PHRASE[code] || null;
  const hits = AI_COMMANDS.map(([, phrase]) => phrase).filter((phrase) => answer.startsWith(phrase));
  return hits.sort((a, b) => b.length - a.length)[0] || null;
}
// Short yes / no answers to "你是要「…」嗎？".
// 「要」 and 「可以」 are also the polite words normalize takes off the front of a command: alone they are the answer, so the words as said count too.
const YES = /^(?:對|对|是|是的|好|好的|要|我要|可以|沒錯|没错|對的|对的|嗯|恩|ok|yes)(?:啊|呀|喔|哦|吧)?$/;
const once = said => said.replace(/^(.{1,2}?)\1+$/u, '$1'); // 「對對對」 is 「對」
export const isYes = (text) => YES.test(once(spoken(text))) || YES.test(once(normalize(text)));
