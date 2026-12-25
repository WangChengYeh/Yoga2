// 流程層・讓 AI 操作 (docs/REMOTE.md, issue 2271): what a connected AI can do, one list for REST, MCP and the guide (remote-http.js).
// Every command goes the way its button or its spoken word goes; the town's and the levels' are the coach's own tools (coach/talk/coach-tools.js).
// Not here, on purpose: the camera and the microphone, 回報問題 (it uploads publicly), anything that deletes or uploads the person's
// things, the server's own switch and key.
import { COACH_TOOLS, LEVEL_TOOLS, describeTool, parseShowPhrase } from '../coach/talk/coach-tools.js?v=0.20.57';
import { SPEEDS } from '../coach/lesson/course.js?v=0.20.57';

const none = { type: 'object', properties: {}, additionalProperties: false };
const takes = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const SAY_MOST = 200; // characters she is given to say at once
const GROUPS = [
  ['看現在', [
    ['get_state', '現在在哪裡、上課進度、速度、選單開著沒、教練有沒有在講話。', none],
    ['is_speaking', '教練現在有沒有在講話（speaking），或有話排著要講（waiting）。你要出聲以前先問。', none],
    ['list_lessons', '全部課程和每個動作（start_lesson 用的 course 和 number）。', none],
    ['list_levels', '小鎮的關卡：號碼、名稱、過了沒（go_level 用的 number）。', none],
    ['screenshot', '拍一張現在的 3D 畫面（JPEG）。不含相機。', none],
  ]],
  ['說話', [
    ['say', `讓教練說一句話，也寫在畫面上。AI 要對使用者說的話都用這個，不要自己出聲：只有一個聲音。最多 ${SAY_MOST} 個字；她正在講就排在後面。`, takes({ text: { type: 'string', minLength: 1, maxLength: SAY_MOST } })],
  ]],
  ['上課', [
    ['start_lesson', '回瑜伽館開始一堂課。course：課程的 id，不寫是現在這一堂；number：從第幾個動作開始，不寫是第 1 個。換到別的課程時頁面會重新載入，約 5 到 20 秒後 get_state 才有回答。', takes({ course: { type: 'string' }, number: { type: 'integer', minimum: 1, maximum: 99 } }, [])],
    ['play', '繼續上課或繼續表演。', none], ['pause', '暫停上課或暫停表演。', none],
    ['repeat', '現在這個動作再做一次。', none], ['restart', '這堂課從頭開始。', none],
    ['seek', '跳到這堂課的第幾秒（get_state 的 lesson.seconds）。', takes({ seconds: { type: 'number', minimum: 0, maximum: 36000 } })],
    ['speed', '上課的速度。', takes({ rate: { type: 'number', enum: [...SPEEDS] } })],
  ]],
  ['選單和畫面', [
    ['open_menu', '打開選單（教練會停下來等）。', none], ['close_menu', '關上選單。', none],
    ['start_tour', 'Tour：從第 1 關每一關走一次。', none], ['stop_tour', '停止 Tour。', none],
    ['start_yoga', 'Yoga：在瑜伽館一堂接一堂上完每堂課。', none], ['stop_yoga', '停止 Yoga。', none],
    ['set_option', '顯示選項：power_saving 省電模式、skeleton 教練骨架、body_marks 受力點和肌肉。', takes({ name: { type: 'string', enum: ['power_saving', 'skeleton', 'body_marks'] }, on: { type: 'boolean' } })],
    ['view', '上課時從哪一面看教練；reset 還原遠近和角度。', takes({ side: { type: 'string', enum: ['front', 'side', 'back', 'reset'] } })],
  ]],
  ['小鎮和關卡', [
    ['go_to_town', '離開瑜伽館，到外面的小鎮。走路、跳舞、坐計程車、移動鏡頭都要先到小鎮。', none],
    ...COACH_TOOLS.map(t => [t.name, t.description, { additionalProperties: false, ...t.inputSchema }]),
    ['again_level', '這一關再做一次（過關後）。', none],
    ['skip_show', '跳過表演，直接上課。', none],
  ]],
];
export const REMOTE_GROUPS = Object.freeze(GROUPS.map(([name, tools]) => Object.freeze({ name, tools: Object.freeze(tools.map(([n, description, inputSchema]) => Object.freeze({ name: n, description, inputSchema }))) })));
export const REMOTE_TOOLS = Object.freeze(REMOTE_GROUPS.flatMap(g => g.tools));
const TOOL = new Map(REMOTE_TOOLS.map(t => [t.name, t])), COACH = new Set([...COACH_TOOLS.map(t => t.name), 'again_level']), OF_LEVELS = new Set(LEVEL_TOOLS);

/** What is wrong with the arguments, in words, or null. */
export function wrongArguments({ inputSchema: s }, args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return '參數要是一個 JSON 物件。';
  for (const key of Object.keys(args)) if (!Object.hasOwn(s.properties, key)) return `沒有「${key}」這個參數。`;
  for (const key of s.required || []) if (args[key] === undefined) return `少了參數「${key}」。`;
  for (const [key, value] of Object.entries(args)) {
    const want = s.properties[key];
    const right = want.type === 'integer' ? Number.isInteger(value) : want.type === 'number' ? Number.isFinite(value) : typeof value === want.type;
    if (!right) return `「${key}」要是 ${want.type}。`;
    if (want.enum && !want.enum.includes(value)) return `「${key}」只能是 ${want.enum.join('、')}。`;
    if (value < want.minimum || value > want.maximum) return `「${key}」要在 ${want.minimum} 到 ${want.maximum}。`;
    if (want.type === 'string' && (value.trim().length < (want.minLength || 0) || value.length > (want.maxLength ?? 200))) return `「${key}」要有字，最多 ${want.maxLength ?? 200} 個字。`;
  }
  return null;
}

/**
 * app: what the page gives (app.js): ready(), state() → what get_state says, courses() → [{ id, name, current, lessons: [{ number, name, seconds }] }], levels() → the
 * levels' flow or null, town() → play-mode's { active(), api } or null, lesson: { start(number), open(course, number), dispatch(action) }, inLesson(), inHall() (in the yoga hall, no Tour on),
 * menu: { open(), close() }, press(id): the button's own press, option(name) → { on, press() }, view(side), say(text) → false when her voice is off,
 * speaking() → { speaking, waiting }, picture() → { mime, base64 } | Promise.
 * → { list(), call(name, args) → Promise<{ ok, text?, data?, image?, error?, why? }> }; why: 'unknown' | 'arguments' | 'now' (it cannot be done now) | 'failed'.
 */
export function createRemoteCommands(app) {
  const no = error => ({ ok: false, why: 'now', error }), did = (text, data) => ({ ok: true, text, ...(data === undefined ? {} : { data }) });
  const NO_LESSON = '現在沒有在上課。先用 start_lesson。';
  const show = name => app.levels()?.command({ name, arguments: {} }, 'remote') ?? null; // null: no show on now
  const lesson = (action, text) => { if (!app.inLesson()) return no(NO_LESSON); app.menu.close(); app.lesson.dispatch({ ...action, by: 'remote' }); return did(text); };
  const run = (which, start) => {
    const flow = app.levels(); if (!flow) return no('小鎮還在準備，等一下再試。');
    if (Boolean(flow.tourRunning) === start) return no(start ? 'Tour 或 Yoga 正在走，先停下來。' : '現在沒有在走。');
    app.press(which); return did(start ? '開始了。' : '停下來了。');
  };
  const does = {
    get_state: () => did('', app.state()),
    is_speaking: () => did('', app.speaking()),
    list_lessons: () => did('', app.courses()),
    list_levels: () => { const s = app.levels()?.state; return s ? did('', s.levels.map(l => ({ number: l.number, name: l.name, done: s.done.includes(l.id) }))) : no('小鎮還在準備，等一下再試。'); },
    async screenshot() { const image = await app.picture(); return image ? { ok: true, text: '現在的 3D 畫面', image } : no('3D 畫面還沒好。'); },
    say: ({ text }) => (app.say(text.trim()) === false ? did('教練的聲音關著，只寫在畫面上。') : did('好，教練會說。')),
    start_lesson({ course, number = 1 }) {
      const all = app.courses(), one = course === undefined ? all.find(c => c.current) : all.find(c => c.id === course);
      if (!one) return { ok: false, why: 'arguments', error: `沒有「${course}」這堂課。用 list_lessons 看有哪些。` };
      const move = one.lessons[number - 1]; if (!move) return { ok: false, why: 'arguments', error: `「${one.name}」只有 ${one.lessons.length} 個動作。` };
      app.menu.close();
      if (one.current && app.inHall()) { app.lesson.start(number); return did(`開始「${one.name}」，從「${move.name}」。`); }
      app.lesson.open(one.id, number); return did(`換到「${one.name}」，從「${move.name}」。頁面重新載入中。`, { reloading: true });
    },
    play() { const said = show('show_resume'); return said ? did(said) : lesson({ type: 'play' }, '繼續。'); },
    pause() { const said = show('show_pause'); if (said) return did(said); if (!app.inLesson()) return no(NO_LESSON); app.lesson.dispatch({ type: 'pause', by: 'remote' }); return did('停下來了。'); },
    repeat: () => lesson({ type: 'repeat' }, '這個動作再做一次。'),
    restart: () => lesson({ type: 'restart' }, '從頭開始。'),
    seek: ({ seconds }) => lesson({ type: 'seek', time: seconds }, `跳到第 ${seconds} 秒。`),
    speed({ rate }) { app.lesson.dispatch({ type: 'speed', speed: rate, by: 'remote' }); return did(`速度 ${rate} 倍。`); },
    open_menu() { app.menu.open(); return did('選單打開了。'); },
    close_menu() { app.menu.close(); return did('選單關上了。'); },
    start_tour: () => run('tour-start', true), stop_tour: () => run('tour-start', false),
    start_yoga: () => run('yoga-start', true), stop_yoga: () => run('yoga-start', false),
    set_option({ name, on }) { const o = app.option(name); if (o.on !== on) o.press(); return did(on ? '打開了。' : '關掉了。'); },
    view({ side }) { if (!app.inLesson()) return no('這是上課用的；在小鎮用 camera。'); app.view(side); return did('好。'); },
    go_to_town() { const town = app.town(); if (!town) return no('小鎮還在準備，等一下再試。'); app.menu.close(); return did(town.active() ? '已經在小鎮了。' : town.api.call('set_play_mode', { on: true }).text || '好，到小鎮。'); },
    skip_show() { const said = show(parseShowPhrase('跳過').name); return said ? did(said) : no('現在沒有表演。'); },
  };
  return {
    list: () => REMOTE_TOOLS,
    async call(name, args = {}) {
      const tool = TOOL.get(name); if (!tool) return { ok: false, why: 'unknown', error: `沒有「${name}」這個指令。` };
      const wrong = wrongArguments(tool, args); if (wrong) return { ok: false, why: 'arguments', error: wrong };
      if (!app.ready() && !['get_state', 'is_speaking', 'list_lessons'].includes(name)) return no('教練還在準備，等一下再試。');
      try {
        if (!COACH.has(name)) return await does[name](args);
        const town = app.town(); if (!town) return no('小鎮還在準備，等一下再試。');
        if (!OF_LEVELS.has(name) && app.levels()?.inLevel()) return no('現在在一關裡面，這個指令是在小鎮用的。先用 back_to_map。');
        app.menu.close(); const r = town.api.call(name, args);
        return r.ok ? did(r.text || describeTool({ name, arguments: args })) : no(r.error);
      } catch (error) { return { ok: false, why: 'failed', error: `沒做成：${String(error?.message || error).slice(0, 120)}` }; }
    },
  };
}
