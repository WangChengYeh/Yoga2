import { COURSES, COURSE, LESSONS, lessonStart, courseFrame } from './course.js?v=0.11.3';

// Every control used while practising can be said instead of tapped. Matching
// is on the whole utterance after polite words are removed, so a sentence that
// only mentions a control ("相機看得到我嗎") is not a command. Things that send
// data, pick files, delete or need consent stay tap-only on purpose.
const ON = '(?:打開|開啟|開|打开|开启|开|顯示|显示|啟用|启用)', OFF = '(?:關閉|關掉|關|关闭|关掉|关|隱藏|隐藏|停用|不要|取消)';
const toggles = [
  { id: 'camera-toggle', names: '相機|相机|鏡頭|镜头|攝影機|摄影机', label: '相機', kind: 'pressed' },
  { id: 'fullscreen-toggle', names: '全螢幕|全屏|全螢幕模式|全屏模式', label: '全螢幕', kind: 'pressed' },
  { id: 'quality', names: '省電模式|省电模式|省電|省电', label: '省電模式', kind: 'pressed' },
  { id: 'ai-skeleton-toggle', names: 'ai骨架|我的骨架|學員骨架|学员骨架|相機骨架|相机骨架', label: 'AI 骨架', kind: 'checkbox' },
  { id: 'coach-skeleton-toggle', names: '教練骨架|教练骨架', label: '教練骨架', kind: 'checkbox' },
  { id: 'guidance-toggle', names: '帶練語音|带练语音|帶練聲音|带练声音|口令', label: '帶練語音', kind: 'checkbox' },
  { id: 'voice-output', names: '教練語音回覆|教练语音回复|語音回覆|语音回复|回答聲音|回答声音', label: '教練語音回覆', kind: 'checkbox' },
  { id: 'student-only', names: '僅顯示學員|仅显示学员|只顯示學員|只显示学员|只看學員|只看学员|只看我', label: '僅顯示學員', kind: 'checkbox' },
  { id: 'auto-frame', names: '自動取景|自动取景', label: '自動取景', kind: 'checkbox' },
  { id: 'camera-debug', names: '除錯畫面|除错画面|相機除錯|相机除错', label: '相機除錯畫面', kind: 'checkbox' },
];
const buttons = [
  { id: 'human-calibrate', say: '校正站姿|校正位置|校正', reply: '好，校正站姿。請站在原位，面向手機。' },
  { id: 'human-align', say: '重設學員姿勢|重设学员姿势|重設姿勢|重设姿势', reply: '好，重設學員姿勢。' },
  { id: 'reset-view', say: '重設視角|重设视角|視角重設|视角重设|回到預設視角|回到预设视角', reply: '好，視角已重設。' },
  { id: 'audio-retry', say: '重試聲音|重试声音|再播一次聲音|再播一次声音', reply: '好，重試聲音。' },
  { id: 'local-ai-retry', say: '重試ai教練|重试ai教练|重新啟動ai教練|重新启动ai教练', reply: '好，重新啟動 AI 教練。' },
  { id: 'app-version', say: '檢查更新|检查更新|更新版本|載入最新版本|载入最新版本', reply: '好，檢查並載入最新版本。' },
];
const views = { front: '正面|前面', side: '側面|侧面|旁邊|旁边', back: '背面|後面|后面|背後|背后' };
const speeds = [
  [1, '一倍速|1倍速|正常速度|原速|正常播放|恢復速度|恢复速度', '一倍速'],
  [.5, '慢兩倍|慢两倍|慢2倍|慢動作兩倍|慢动作两倍|慢動作2倍|慢动作2倍|半速|零點五倍|零点五倍|0.5倍', '慢動作兩倍'],
  [.25, '慢四倍|慢4倍|慢動作四倍|慢动作四倍|慢動作4倍|慢动作4倍|最慢|零點二五倍|零点二五倍|0.25倍', '慢動作四倍'],
  [1.5, '一點五倍|一点五倍|1.5倍|快一點|快一点|加快|快一些', '一點五倍速'],
];
const ORDINAL = { '一': 0, '1': 0, '二': 1, '兩': 1, '两': 1, '2': 1, '三': 2, '3': 2 };
const normalize = text => String(text || '').normalize('NFKC').toLowerCase().replace(/[\s，。！？、,!?：:；;「」]/g, '')
  .replace(/^(?:教練|教练|老師|老师|luna)/, '').replace(/^(?:請你|请你|麻煩你|麻烦你|請|请|幫我|帮我|可以|我要|我想|要)/, '')
  .replace(/(?:一下|好嗎|好吗|可以嗎|可以吗|嗎|吗|吧|謝謝|谢谢)$/, '');
const whole = (text, alternatives) => new RegExp(`^(?:${alternatives})$`).test(text);

// Returns null when the words are not a control command.
export function classifyControl(raw) {
  const text = normalize(raw);
  if (!text || text.length > 30) return null;
  if (whole(text, '你會什麼|你会什么|可以說什麼|可以说什么|有哪些指令|語音指令|语音指令|有什麼指令|有什么指令|怎麼用語音|怎么用语音|說明|说明')) return { op: 'help' };
  for (const t of toggles) {
    if (whole(text, `${ON}(?:${t.names})|(?:${t.names})${ON}`) || (t.id === 'fullscreen-toggle' && whole(text, '全螢幕|全屏|進入全螢幕|进入全屏|放大畫面|放大画面'))) return { op: 'toggle', id: t.id, kind: t.kind, value: true, label: t.label };
    if (whole(text, `${OFF}(?:${t.names})|(?:${t.names})${OFF}`) || (t.id === 'fullscreen-toggle' && whole(text, '離開全螢幕|离开全屏|退出全螢幕|退出全屏|縮小畫面|缩小画面'))) return { op: 'toggle', id: t.id, kind: t.kind, value: false, label: t.label };
  }
  if (whole(text, '僅顯示學員|仅显示学员|只顯示學員|只显示学员|只看學員|只看学员|只看我')) return { op: 'toggle', id: 'student-only', kind: 'checkbox', value: true, label: '僅顯示學員' };
  if (whole(text, '顯示教練|显示教练|兩個都顯示|两个都显示|顯示兩個人|显示两个人')) return { op: 'toggle', id: 'student-only', kind: 'checkbox', value: false, label: '僅顯示學員' };
  if (whole(text, '關閉聆聽|关闭聆听|停止聆聽|停止聆听|不要聽了|不要听了|別聽了|别听了|停止聽|停止听')) return { op: 'listen-off' };
  if (whole(text, '停止語音|停止语音|安靜|安静|不要說話|不要说话|閉嘴|闭嘴|別說了|别说了')) return { op: 'click', id: 'voice-stop', reply: '好，先安靜，帶練語音已關閉。' };
  for (const b of buttons) if (whole(text, b.say)) return { op: 'click', id: b.id, reply: b.reply };
  for (const [view, names] of Object.entries(views)) if (whole(text, `(?:看|轉到|转到|切換到|切换到|換到|换到|從|从)?(?:${names})(?:看|視角|视角)?`)) return { op: 'view', view };
  for (const [speed, names, label] of speeds) if (whole(text, `(?:調成|调成|改成|換成|换成|用)?(?:${names})(?:播放|速度)?`)) return { op: 'speed', speed, label };
  if (whole(text, '從頭開始|从头开始|從頭重播|从头重播|重新開始|重新开始|從頭來|从头来|重頭開始|重头开始')) return { op: 'restart' };
  if (whole(text, '跳到下一個|跳到下一个|跳到下一個動作|跳到下一个动作|換下一個|换下一个|換下一個動作|换下一个动作|下一個動作開始|下一个动作开始|跳過這個動作|跳过这个动作|跳過|跳过')) return { op: 'lesson', step: 1 };
  if (whole(text, '上一個|上一个|上一個動作|上一个动作|回到上一個|回到上一个|回到上一個動作|回到上一个动作|跳到上一個|跳到上一个')) return { op: 'lesson', step: -1 };
  const ordinal = text.match(/^(?:跳到|做|練|练|去|到)?第([一二兩两三123])個?(?:動作|动作)$/);
  if (ordinal) return { op: 'lesson', index: ORDINAL[ordinal[1]] };
  const course = text.match(/^(?:切換到|切换到|換到|换到|改成|上|開始|开始|去|到|選|选)?(?:基本)?課程([一二12])$|^(?:切換到|切换到|換到|换到|改成|上|開始|开始|去|到|選|选)?(?:基本)?课程([一二12])$/);
  if (course) return { op: 'course', id: COURSES[ORDINAL[course[1] || course[2]]]?.id };
  for (const [index, lesson] of LESSONS.entries()) if (whole(text, `(?:跳到|做|練|练|去|到)?${lesson.name}`)) return { op: 'lesson', index };
  // Everyday ways of saying a command, anywhere in a short sentence.
  if (text.length <= 20) {
    if (/太慢|快一點|快一点|快點|快点/.test(text)) return { op: 'speed', speed: 1.5, label: '一點五倍速' };
    if (/速度正常|正常速度|原本的速度|原來的速度|原来的速度/.test(text)) return { op: 'speed', speed: 1, label: '一倍速' };
    if (/不想做|跳過|跳过|換下一個|换下一个/.test(text)) return { op: 'lesson', step: 1 };
    if (/畫面太小|画面太小|看不清楚畫面|看不清楚画面|放大畫面|放大画面/.test(text)) return { op: 'toggle', id: 'fullscreen-toggle', kind: 'pressed', value: true, label: '全螢幕' };
    if (/不要講話|不要讲话|不要說話|不要说话|別講了|别讲了|太吵/.test(text)) return { op: 'click', id: 'voice-stop', reply: '好，先安靜，帶練語音已關閉。' };
  }
  return null;
}

export const HELP_TEXT = '可以說：開始、暫停、繼續、再一次、從頭開始、下一個動作、上一個動作、第二個動作、基本課程二、慢兩倍、慢四倍、一倍速、快一點、看正面、看側面、看背面、打開相機、關閉相機、全螢幕、離開全螢幕、打開教練骨架、只看學員、校正站姿、停止語音、關閉聆聽。';

// Carries out a command against the page. Returns the sentence to say back.
export function runControl(command, { document: doc, dispatch, getState, navigate = url => globalThis.location.assign(url), listenOff = () => {} }) {
  const $ = id => doc.getElementById(id);
  const state = getState();
  if (command.op === 'help') return HELP_TEXT;
  if (command.op === 'toggle') {
    const control = $(command.id);
    if (!control || control.disabled || control.hidden) return `現在不能切換${command.label}。`;
    const on = command.kind === 'checkbox' ? control.checked : control.getAttribute('aria-pressed') === 'true';
    if (on === command.value) return `${command.label}已經是${command.value ? '開啟' : '關閉'}的。`;
    if (command.kind === 'checkbox') { control.checked = command.value; control.dispatchEvent(new Event('change', { bubbles: true })); }
    else control.click();
    return `好，${command.value ? '開啟' : '關閉'}${command.label}。`;
  }
  if (command.op === 'click') {
    const control = $(command.id);
    if (!control || control.disabled || control.hidden) return '這個功能現在沒有出現，暫時不能用。';
    control.click();
    return command.reply;
  }
  if (command.op === 'listen-off') { listenOff(); return '好，先不聽了。要再用語音，請點開啟聆聽。'; }
  if (command.op === 'view') {
    const control = doc.querySelector(`[data-view="${command.view}"]`);
    if (!control) return '現在不能切換視角。';
    control.click();
    return `好，從${{ front: '正面', side: '側面', back: '背面' }[command.view]}看。`;
  }
  if (!state.ready && ['speed', 'restart', 'lesson'].includes(command.op)) return '教練還沒載入完成，請稍候。';
  if (command.op === 'speed') { dispatch({ type: 'speed', speed: command.speed }); return `好，改成${command.label}。`; }
  if (command.op === 'restart') { dispatch({ type: 'restart' }); return '好，從頭開始。'; }
  if (command.op === 'lesson') {
    const now = courseFrame(state.time), index = command.index ?? (now.complete && command.step < 0 ? LESSONS.length - 1 : now.index + command.step);
    if (index < 0) return '這已經是第一個動作。';
    if (index >= LESSONS.length) return '這是最後一個動作了。';
    dispatch({ type: 'seek', time: lessonStart(index), pause: !state.playing });
    return `好，${LESSONS[index].name}。`;
  }
  if (command.op === 'course') {
    const target = COURSES.find(course => course.id === command.id);
    if (!target) return '沒有這個課程。';
    if (target.id === COURSE.id) return `現在就是${target.name}。`;
    navigate(`?course=${target.id}`);
    return `好，換到${target.name}。`;
  }
  return null;
}

// For the AI coach: when the fixed phrases above do not match, the local model
// may turn free speech ("太快了我跟不上") into one of these codes. Each code is
// run as its plain phrase through the same rules, so the AI can only do what a
// spoken command can do. Codes are plain words a 0.5B model copies reliably.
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
  ['student_only', '只看學員', '只看自己、教練不要出現'],
  ['show_coach', '顯示教練', '教練和學員都顯示'],
  ['quiet', '停止語音', '教練不要說話、安靜'],
  ['calibrate', '校正站姿', '重新校正站的位置'],
  ['course_1', '基本課程一', '換到基本課程一'],
  ['course_2', '基本課程二', '換到基本課程二'],
  ['help', '你會什麼', '問可以說哪些指令'],
]);
const AI_PHRASE = Object.fromEntries(AI_COMMANDS.map(([code, phrase]) => [code, phrase]));
const SHOTS = [['太快了', '慢一點'], ['我想喝水', '暫停'], ['再做一次', '再一次'], ['這個好難不想做', '跳到下一個'], ['你好嗎', '無'], ['手臂要舉多高', '無']];
// Measured on Qwen2.5 0.5B (docs/VOICE.md): about half of free sentences map
// right, and a few map wrong, so the app asks before doing what the AI picked.
export function aiCommandMessages(text) {
  return [
    { role: 'system', content: `判斷使用者是不是要操作瑜伽 app。是的話，從清單選一個指令原文輸出；不是（聊天、提問、說身體感受）就輸出「無」。只輸出指令原文或「無」。\n清單：\n${AI_COMMANDS.map(([, phrase, meaning]) => `${phrase}：${meaning}`).join('\n')}` },
    ...SHOTS.flatMap(([said, answer]) => [{ role: 'user', content: said }, { role: 'assistant', content: answer }]),
    { role: 'user', content: String(text).slice(0, 60) },
  ];
}
// The model's answer → the phrase to run, or null for 無 or anything unclear.
export function aiCommandPhrase(output) {
  const answer = String(output || '').trim().replace(/^[「"']|[」"'。.！!]$/g, '');
  const code = answer.toLowerCase().match(/^[a-z_0-9]+$/)?.[0];
  if (code) return AI_PHRASE[code] || null;
  const hits = AI_COMMANDS.map(([, phrase]) => phrase).filter((phrase) => answer.startsWith(phrase));
  return hits.sort((a, b) => b.length - a.length)[0] || null;
}
// Short yes / no answers to "你是要「…」嗎？".
export const isYes = (text) => /^(?:對|对|是|是的|好|好的|要|沒錯|没错|對的|对的|嗯|恩|ok|yes)(?:啊|呀|喔|哦|吧)?$/.test(normalize(text));
