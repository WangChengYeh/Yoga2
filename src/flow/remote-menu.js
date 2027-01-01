// 流程層・選單裡的每一項，AI 也做得到 (docs/REMOTE.md, issue 2477; ChengYeh, 2026-12-26: 「所有 menu 上说的动作都要可以 MCP」): every control of the ⋯ menu and
// of the two bars has a place here, by its id: a setting that is read and turned (get_settings, set_setting), a command that does the same, or a reason
// why it stays the person's. tests/remote-menu.test.js looks at the page itself: a new control with no place here does not pass.
import { el } from '../devices/display/dom.js?v=0.21.21';

/** Settings: name → [the control's id, what it is]. Turned as the person turns them: the control's own listeners do the rest, and it is remembered as theirs, where theirs is (FORGOTTEN). */
export const SETTINGS = Object.freeze({
  power_saving: ['quality', '省電模式：畫面和場景簡單一點'], skeleton: ['coach-skeleton-toggle', '教練骨架'], body_marks: ['body-marks-toggle', '受力點和肌肉'],
  auto_framing: ['auto-frame', '上課時自動取景'], camera_distance: ['camera-zoom', '3D 相機遠近，倍'], camera_debug: ['camera-debug', '一直顯示使用者的相機和骨架畫面'],
  coach_prompts: ['guidance-toggle', '帶練語音：口令要不要說'], coach_replies: ['voice-output', '教練語音回覆：回答要不要說'], prompt_seconds: ['hint-speech-interval', '姿勢語音間隔，秒'],
  camera_fps: ['camera-fps', '相機每秒幾張'], pose_fps: ['analysis-fps', '辨識姿勢每秒最多幾次'], render_fps: ['render-fps', '3D 每秒最多幾張'],
  auto_workload: ['auto-workload', '忙碌時自動降規'], cpu_factor: ['cpu-factor', 'CPU 降載倍數，1 是不降'], gpu_factor: ['gpu-factor', 'GPU 降載倍數，1 是不降'],
  ai_wait_seconds: ['response-seconds', 'App 自己的 AI 最多想幾秒'], ai_prompt_seconds: ['hint-llm-cooldown', 'App 自己的 AI 多久補充一次，秒；1 秒內答得完的裝置才會補充'], ai_context: ['ai-context-window', 'App 自己的 AI 一次讀多少字（token）'],
  performance_minutes: ['task-window', '效能監測看多長'], developer: ['developer-toggle', '開發者選項：選單多顯示開發者的項目'],
});

/** Of these only till the page is loaded again (another course, the app opened anew): then as the app begins. An AI is told so (issue 2657: 「會記住」 was said of all). */
export const FORGOTTEN = Object.freeze(['power_saving', 'skeleton', 'auto_framing', 'camera_debug', 'coach_prompts', 'coach_replies', 'performance_minutes']);

/** Done by a command of its own. */
export const BY_COMMAND = Object.freeze({
  'tour-start': 'start_tour', 'yoga-start': 'start_full_class', 'mv-start': 'start_mv', 'sound-toggle': 'set_sound', 'mic-toggle': 'set_microphone', 'voice-toggle': 'set_microphone', 'talk-button': 'wait_event', 'play-mode': 'go_to_town', 'reset-view': 'camera',
  seek: 'seek', play: 'play', 'stage-play': 'play', restart: 'restart', 'stage-course': 'start_lesson', 'voice-stop': 'be_quiet', 'voice-input': 'say', 'local-ai-retry': 'set_local_ai',
  'task-baseline': 'performance_mark', 'task-reset': 'performance_mark', 'pack-template': 'get_course_pack', 'pack-copy': 'get_course_pack', 'pack-file': 'add_course_pack', 'pack-text': 'add_course_pack', 'pack-apply': 'add_course_pack',
  'screen-shot': 'screenshot', 'local-ai-copy': 'get_context', 'audio-copy': 'get_performance', 'level-choices': 'choose', 'coach-glb': 'add_coach_file', 'coach-reset': 'restore_coach', 'report-note': 'fill_report',
});

const LINE = '這條連線自己的開關、key、登入碼和網址：只有人能動', PUBLIC = '會公開上傳，留給人', HERS = '手機要人自己碰一下才放聲音';
/** The person's own, and why. */
export const PERSONS = Object.freeze({
  'language-zh': '換語言會重新開頁，連線會斷，由人決定', 'language-en': '換語言會重新開頁，連線會斷，由人決定',
  'camera-toggle': '打開相機只有人能按：AI 用 ask_camera_on 請人按；關掉用 camera_off', 'media-start': '會打開相機，只有人能按；AI 用 ask_camera_on',
  'ai-mode-local': LINE, 'remote-toggle': LINE, 'remote-copy': LINE, 'remote-key-show': LINE, 'remote-key-new': LINE, 'cloud-toggle': LINE, 'cloud-url-copy': LINE, 'cloud-own-link-copy': '複製到這台裝置的剪貼簿，由人按', 'cloud-own-download': '打開瀏覽器的下載頁，由人按', 'cloud-code-copy': LINE, 'cloud-code': LINE, 'cloud-new-key': LINE, 'cloud-way-relay': LINE, 'cloud-way-host': LINE, 'cloud-way-own': LINE, 'cloud-own-words': LINE, 'cloud-forget': LINE, 'cloud-own-scan': LINE, 'cloud-claude': LINE,
  'ask-person-no': '這是問本人的，只有本人能按', 'ask-person-yes': '這是問本人的，只有本人能按', 'signin-ask-n0': '這是問本人的，只有本人能按', 'signin-ask-n1': '這是問本人的，只有本人能按', 'signin-ask-n2': '這是問本人的，只有本人能按', 'signin-ask-no': '這是問本人的，只有本人能按', 'signin-ask-ok': '這是問本人的，只有本人能按',
  'ai-toggle': LINE, 'webmcp-toggle': LINE, 'ai-consent-no': LINE, 'ai-consent-yes': LINE,
  'report-problem': '會公開上傳：AI 用 fill_report 填好，人看過自己按', 'voice-reply-report': PUBLIC, 'report-dismiss': PUBLIC, 'report-download': '存檔時手機會問人放在哪裡；AI 要看的在 get_context 和 get_performance',
  'local-ai-file': '選手機上的檔案，只有人能選', 'local-ai-redownload': '會下載幾 GB，由人決定',
  'audio-retry': HERS, 'coach-hello': HERS, 'camera-again': '打開相機由人自己按', 'app-version': '會離開正在上的課去更新，由人決定', 'fullscreen-toggle': 'App 本來就是全螢幕', retry: '3D 沒載好時的重新載入，那時 AI 連不進來',
});

const on = c => (c.type === 'checkbox' ? Boolean(c.checked) : c.getAttribute('aria-pressed') === 'true'), choicesOf = c => (c.options ? [...c.options].filter(o => !o.hidden && !o.disabled).map(o => o.value || o.textContent.trim()) : ['on', 'off']);
export function createRemoteMenu(document) {
  const control = name => el(document, SETTINGS[name][0]), now = name => { const c = control(name); return !c ? null : c.options ? c.value : on(c) ? 'on' : 'off'; };
  return {
    /** Every setting as it is: { name, value, choices, about, remembered }. */
    all: () => Object.entries(SETTINGS).filter(([name]) => control(name)).map(([name, [, about]]) => ({ name, value: now(name), choices: choicesOf(control(name)), about, remembered: !FORGOTTEN.includes(name) })),
    /** Turned; → what it is now, or why not. */
    set(name, value) {
      const c = control(name); if (!c) return { ok: false, error: '這支手機上沒有這一項。' }; const choices = choicesOf(c), wanted = choices.find(v => v === value) ?? choices.find(v => value.trim() !== '' && Number(v) === Number(value));
      if (wanted === undefined) return { ok: false, error: `「${name}」只能是 ${choices.join('、')}。` };
      if (now(name) !== wanted) { if (c.options) c.value = wanted; else if (c.type === 'checkbox') c.checked = wanted === 'on'; else { c.click(); return { ok: true, value: now(name) }; } c.dispatchEvent(new (document.defaultView?.Event ?? Event)('change', { bubbles: true })); }
      return { ok: true, value: now(name) };
    },
  };
}
