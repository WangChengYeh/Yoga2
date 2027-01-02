// 娛樂模式: what the coach can do in the open map, as tools.
// Each tool is in the shape MCP uses ({name, description, inputSchema}), so one list serves
// the local AI (one short line per step, see toolMessages), the fixed phrases (parseMovement)
// and the page (window.__yoga2Tools.list / call). callTool checks and clamps the arguments.
//
// Directions: forward / backward / left / right are the coach's own (the coach faces the camera
// at first, so the coach's left is the screen's right); north / south / east / west are the map's
// (east, the sea, is into the screen at first; signs show them).
import { english } from '../../devices/language/index.js?v=0.21.40';
import { coachBackground } from './coach-background.js?v=0.21.40';

export const LIMITS = Object.freeze({ distanceCm: [10, 2000], degrees: [5, 1080], times: [1, 10], seconds: [2, 30] });
export const DIRECTIONS = Object.freeze(['forward', 'backward', 'left', 'right', 'north', 'south', 'east', 'west']);
/** Where the person watches from, on the map (the mat's side; coach/roam/play-motion.js COMPASS), and the way away from them: the fixed phrases and what the AI is told both take it from here. */
export const TO_PERSON = 'west', FROM_PERSON = 'east';
/** The taxi's three stops as they are said (where they are: coach/roam/taxi-stops.js). */
export const TAXI_STOPS = Object.freeze({ west: '北站', hill: '山頂站', east: '南站' });
export const DANCES = Object.freeze(['happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun', 'diva', 'sweet', 'kpop', 'hiphop', 'waack', 'latin', 'club', 'dunhuang', 'captain', 'lyrical']);

export const COACH_TOOLS = Object.freeze([
  { name: 'walk', description: '教練走路：方向和距離（公分）。left/right/forward/backward 是教練自己的方向；north/south/east/west 是地圖的方向。',
    inputSchema: { type: 'object', properties: { direction: { type: 'string', enum: DIRECTIONS }, distance_cm: { type: 'integer', minimum: LIMITS.distanceCm[0], maximum: LIMITS.distanceCm[1] } }, required: ['direction', 'distance_cm'] } },
  { name: 'turn', description: '教練原地轉身：向自己的左邊或右邊轉幾度（半圈 180，一圈 360）。',
    inputSchema: { type: 'object', properties: { direction: { type: 'string', enum: ['left', 'right'] }, degrees: { type: 'integer', minimum: LIMITS.degrees[0], maximum: LIMITS.degrees[1] } }, required: ['direction', 'degrees'] } },
  { name: 'face', description: '教練轉向地圖上的一個方向。',
    inputSchema: { type: 'object', properties: { direction: { type: 'string', enum: ['north', 'south', 'east', 'west'] } }, required: ['direction'] } },
  { name: 'jump', description: '教練原地跳幾下。',
    inputSchema: { type: 'object', properties: { times: { type: 'integer', minimum: LIMITS.times[0], maximum: LIMITS.times[1] } }, required: ['times'] } },
  { name: 'dance', description: '教練跳舞幾秒（沒說多久就 24 秒，六種舞步都跳得到；最多 30）：happy 輕快、arms 揮手臂、spin 邊轉邊跳；棒球應援舞：strikeout 三振舞、hit 安打舞、homerun 全壘打舞；舞台風格：diva 天后勁舞、sweet 甜心舞、kpop 韓系花漾舞、hiphop 酷帥街舞、waack 復古放克舞、latin 拉丁天后舞、club 冷酷 DJ 卡點舞、dunhuang 敦煌飛天舞、captain 艦長女團舞、lyrical 深情抒情舞。',
    inputSchema: { type: 'object', properties: { style: { type: 'string', enum: DANCES }, seconds: { type: 'integer', minimum: LIMITS.seconds[0], maximum: LIMITS.seconds[1] } }, required: ['style', 'seconds'] } },
  { name: 'camera', description: '移動鏡頭：closer 拉近、farther 拉遠（每次約三成），front／side／back 從教練的正面、側面、背面看，overview 俯瞰整個小鎮（只在地圖上）。',
    inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['closer', 'farther', 'front', 'side', 'back', 'overview'] } }, required: ['action'] } },
  { name: 'back_to_mat', description: '教練走回瑜伽墊，面向鏡頭。', inputSchema: { type: 'object', properties: {} } },
  { name: 'stop', description: '教練停下來站好（取消還沒做完的動作）。', inputSchema: { type: 'object', properties: {} } },
  { name: 'back_to_practice', description: '回到瑜伽館（離開娛樂模式），繼續瑜伽練習。', inputSchema: { type: 'object', properties: {} } },
  { name: 'take_taxi', description: '去最近的計程車站牌坐計程車；車子北站、山頂站、南站三站一直繞，點站牌或想去的地方才下車。to：要去的那一站（不說就一直繞；已經在車上就是在那一站下車）。',
    inputSchema: { type: 'object', properties: { to: { type: 'string', enum: Object.keys(TAXI_STOPS) } }, required: [] } },
  { name: 'leave_taxi', description: '下計程車：停在站牌就馬上下，在路上就到下一站下。', inputSchema: { type: 'object', properties: {} } },
  // The levels of 娛樂模式 (play-levels.js).
  { name: 'go_level', description: '去第幾關（娛樂模式的關卡；要已經打開的關）。', inputSchema: { type: 'object', properties: { number: { type: 'integer', minimum: 1, maximum: 999 } }, required: ['number'] } },
  { name: 'next_level', description: '去下一關（在地圖上：剛做完那一關的下一關，都還沒做過就是第一關）。', inputSchema: { type: 'object', properties: {} } },
  { name: 'back_to_map', description: '離開這一關，回到關卡地圖。', inputSchema: { type: 'object', properties: {} } },
]);
// Tools the levels take (play-levels.js command()); the rest move the coach or the camera.
export const LEVEL_TOOLS = Object.freeze(['go_level', 'next_level', 'back_to_map', 'again_level']);
const TOOL = Object.fromEntries(COACH_TOOLS.map(t => [t.name, t]));
const clampInt = (value, [min, max]) => { const n = Math.round(Number(value)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null; };

// One tool call → {name, arguments} with every argument checked and clamped, or null.
export function checkTool(name, args = {}) {
  const tool = TOOL[name];
  if (!tool) return null;
  const out = {};
  for (const [key, spec] of Object.entries(tool.inputSchema.properties)) {
    const value = args?.[key]; if (value == null && !tool.inputSchema.required.includes(key)) continue; // left out: it may be
    if (spec.enum) { if (!spec.enum.includes(value)) return null; out[key] = value; }
    else { const n = clampInt(value, [spec.minimum, spec.maximum]); if (n == null) return null; out[key] = n; }
  }
  return { name, arguments: out };
}

// ---- what the coach says back ----
const SAY_DIR = { forward: '向前', backward: '向後', left: '向我的左邊', right: '向我的右邊', north: '向北', south: '向南', east: '向東', west: '向西' };
const SAY_DANCE = { happy: '輕快的舞', arms: '揮手臂的舞', spin: '轉圈的舞', strikeout: '三振舞', hit: '安打舞', homerun: '全壘打舞', diva: '天后勁舞', sweet: '甜心舞', kpop: '韓系花漾舞', hiphop: '酷帥街舞', waack: '復古放克舞', latin: '拉丁天后舞', club: '冷酷 DJ 卡點舞', dunhuang: '敦煌飛天舞', captain: '艦長女團舞', lyrical: '深情抒情舞' };
const sayDistance = cm => cm >= 100 && cm % 100 === 0 ? `${cm / 100} 公尺` : `${cm} 公分`;
export function describeTool({ name, arguments: a }) {
  switch (name) {
    case 'walk': return `${SAY_DIR[a.direction]}走 ${sayDistance(a.distance_cm)}`;
    case 'turn': return `${a.direction === 'left' ? '向我的左邊' : '向我的右邊'}轉 ${a.degrees} 度`;
    case 'face': return `${SAY_DIR[a.direction].replace('向', '面向')}`;
    case 'jump': return `跳 ${a.times} 下`;
    case 'dance': return `跳 ${a.seconds} 秒${SAY_DANCE[a.style]}`;
    case 'camera': return { closer: '鏡頭拉近', farther: '鏡頭拉遠', front: '從正面看', side: '從側面看', back: '從背面看', overview: '俯瞰街景' }[a.action];
    case 'back_to_mat': return '走回瑜伽墊';
    case 'take_taxi': return a?.to ? `坐計程車去${TAXI_STOPS[a.to]}` : '坐計程車繞三站';
    case 'leave_taxi': return '下車';
    case 'stop': return '停下來';
    case 'back_to_practice': return '回到練習';
    case 'go_level': return `去第 ${a.number} 關`;
    case 'show_pause': return '表演暫停'; case 'show_resume': case 'show_back': return '表演繼續'; case 'show_skip': return '跳過表演'; case 'show_photo': return '拍照'; case 'show_end': return '完成'; case 'photo_save': return '存照片'; case 'photo_close': return '關照片'; case 'show_faster': return '快一點'; case 'show_choose': return `選「${a.said}」`;
    case 'next_level': return '去下一關';
    case 'back_to_map': return '回到關卡地圖';
    case 'again_level': return '這一關再做一次';
    default: return name;
  }
}
export const replyFor = steps => steps.length ? `好，${steps.map(describeTool).join('，再')}。` : '';

// ---- the local AI: one short line per step ("walk forward 50; turn left 90"), at most 3 steps ----
export const MAX_STEPS = 3;
const LINE_HELP = [
  'walk 方向 公分：方向 forward backward left right north south east west',
  'turn left|right 度數：原地轉身（半圈 180，一圈 360）',
  'face north|south|east|west：轉向地圖方向',
  'jump 次數',
  'dance happy|arms|spin|strikeout|hit|homerun|diva|sweet|kpop|hiphop|waack|latin|club|dunhuang|captain|lyrical 秒數（strikeout 三振、hit 安打、homerun 全壘打；diva 天后勁舞、sweet 甜心舞、kpop 韓系花漾舞、hiphop 酷帥街舞、waack 復古放克舞、latin 拉丁天后舞、club 冷酷 DJ 卡點舞、dunhuang 敦煌飛天舞、captain 艦長女團舞、lyrical 深情抒情舞）',
  'camera closer|farther|front|side|back|overview：鏡頭拉近、拉遠，從教練正面、側面、背面看，或俯瞰整個小鎮',
  'back_to_mat：回到瑜伽墊',
  'back_to_practice：休息夠了、要回去練瑜伽、回瑜伽館（離開娛樂模式）',
  'take_taxi west|hill|east：坐計程車（west 北站、hill 山頂站、east 南站；沒說哪一站就不寫）；leave_taxi：下計程車',
  'stop：停下來',
  'go_level 號碼：去第幾關；next_level：去下一關；back_to_map：回到關卡地圖',
];
const TOOL_SHOTS = [
  ['往前走兩步', 'walk forward 120'], ['向左轉九十度', 'turn left 90'], ['走到東邊三公尺的地方', 'walk east 300'],
  ['轉一圈然後跳三下', 'turn right 360; jump 3'], ['跳一段舞給我看', 'dance happy 10'], ['回來墊子這邊', 'back_to_mat'], ['好了我們繼續上課吧', 'back_to_practice'], ['三振！', 'dance strikeout 8'], ['全壘打了', 'dance homerun 10'],
  ['轉過來看著我', `face ${TO_PERSON}`], ['靠我近一點', 'camera closer'], ['鏡頭退後一些', 'camera farther'], ['俯瞰街景', 'camera overview'], ['我想玩第二關', 'go_level 2'], ['帶我去下一關', 'next_level'], ['不玩這關了回地圖', 'back_to_map'], ['你今天好嗎', '無'], ['手要舉多高', '無'],
];
const HELP_EN = ['walk direction centimetres: direction is forward backward left right north south east west', 'turn left|right degrees: turn on the spot (half a turn 180, a full turn 360)', 'face north|south|east|west: turn to face that way', 'jump times', 'dance happy|arms|spin|strikeout|hit|homerun|diva|sweet|kpop|hiphop|waack|latin seconds (strikeout, hit, homerun: baseball cheer dances; diva, sweet, kpop, hiphop, waack, latin: Asian pop diva dances)', 'camera closer|farther|front|side|back|overview: nearer, further, the coach from the front, side or back, or the whole town from above',
  'back_to_mat: back to the yoga mat', 'back_to_practice: rested enough, back to yoga, back to the studio', 'take_taxi west|hill|east: ride the taxi (west North stop, hill Hilltop stop, east South stop; leave it out if no stop was named); leave_taxi: get out of the taxi', 'stop: stop and stand', 'go_level number: go to that level; next_level: the next level; back_to_map: back to the level map'];
const SHOTS_EN = [['take two steps forward', 'walk forward 120'], ['turn left ninety degrees', 'turn left 90'], ['go three metres to the east', 'walk east 300'], ['spin around and then jump three times', 'turn right 360; jump 3'], ['show me a dance', 'dance happy 10'], ['come back to the mat', 'back_to_mat'], ['okay, let’s get back to class', 'back_to_practice'], ['strikeout!', 'dance strikeout 8'], ['it’s a home run', 'dance homerun 10'],
  ['turn round and look at me', `face ${TO_PERSON}`], ['come a bit closer to me', 'camera closer'], ['move the camera back a little', 'camera farther'], ['show me the town from above', 'camera overview'], ['I want to play level two', 'go_level 2'], ['take me to the next level', 'next_level'], ['I’m done with this level, back to the map', 'back_to_map'], ['how are you today', 'none'], ['how high should my arms go', 'none']];
export function toolMessages(text) {
  if (english()) return [
    { role: 'system', content: `${coachBackground()}\nIt is break time, for some fun. You move the 3D coach about on a map. Turn what the person says into commands, one step a line, at most ${MAX_STEPS} steps, separated by semicolons; a step is about 60 cm, a metre 100 cm. The person watches the coach from the ${TO_PERSON}: look at me, face me = face ${TO_PERSON}; turn your back to me = face ${FROM_PERSON}; come to me = walk ${TO_PERSON}; go away from me = walk ${FROM_PERSON}. The coach's left hand side = left, right hand side = right (not east or west). If the coach is not asked to move or do something, output “none”. Output only commands or “none”.\nCommands:\n${HELP_EN.join('\n')}` },
    ...SHOTS_EN.flatMap(([said, answer]) => [{ role: 'user', content: said }, { role: 'assistant', content: answer }]), { role: 'user', content: String(text).slice(0, 200) },
  ];
  return [
    { role: 'system', content: `${coachBackground()}\n現在是中場休息時間，給個娛樂。你控制 3D 教練在地圖上走動。把使用者的話換成指令，每行一個步驟，最多 ${MAX_STEPS} 步，用分號隔開；一步約 60 公分，一公尺 100 公分。使用者在${SAY_DIR[TO_PERSON].slice(1)}邊看著教練：面對我、看我這邊＝face ${TO_PERSON}，背對我＝face ${FROM_PERSON}，朝我走過來、過來我這邊＝walk ${TO_PERSON}，離我遠一點＝walk ${FROM_PERSON}。教練的左手邊＝left，右手邊＝right（不是東西）。不是要教練移動或做動作就輸出「無」。只輸出指令或「無」。\n指令：\n${LINE_HELP.join('\n')}` },
    ...TOOL_SHOTS.flatMap(([said, answer]) => [{ role: 'user', content: said }, { role: 'assistant', content: answer }]),
    { role: 'user', content: HEARD.reduce((t, [from, to]) => t.replace(from, to), String(text)).slice(0, 80) },
  ];
}
// The model's answer → checked steps ([] for 無 or anything unclear).
export function parseToolLines(output) {
  const steps = [];
  for (const part of String(output || '').replace(/[`「」“”"]/g, '').split(/[;；\n]/)) {
    const words = part.trim().toLowerCase().split(/[\s,，:：]+/).filter(Boolean);
    if (!words.length) continue;
    const [name, ...rest] = words, nums = rest.filter(w => /^-?\d+(\.\d+)?$/.test(w)).map(Number), word = rest.find(w => !/^-?\d/.test(w));
    let step = null;
    if (name === 'walk') step = checkTool('walk', { direction: word, distance_cm: nums[0] ?? 100 });
    else if (name === 'turn') step = checkTool('turn', { direction: word, degrees: nums[0] ?? 90 });
    else if (name === 'face') step = checkTool('face', { direction: word });
    else if (name === 'jump') step = checkTool('jump', { times: nums[0] ?? 1 });
    else if (name === 'dance') step = checkTool('dance', { style: DANCES.includes(word) ? word : 'happy', seconds: nums[0] ?? DANCE_SECONDS });
    else if (name === 'camera') step = checkTool('camera', { action: word });
    else if (name === 'take_taxi') step = checkTool(name, { to: word in TAXI_STOPS ? word : null });
    else if (name === 'back_to_mat' || name === 'leave_taxi' || name === 'stop' || name === 'back_to_practice' || name === 'next_level' || name === 'back_to_map') step = checkTool(name, {});
    else if (name === 'go_level') step = checkTool('go_level', { number: nums[0] });
    if (step) steps.push(step);
    if (steps.length >= MAX_STEPS) break;
  }
  return steps;
}

// ---- the levels' fixed phrases: 「第二關」「下一關」「回地圖」「再一次」「進去」 → one step, or null ----
// 「再一次」 is the level's only after a level is done (in the lesson it repeats the movement).
// levels: [{number, name}] (play-levels.js state.levels) for going by name: 「去健身房」「到運動場」「帶我去看房」.
// A level is also called by part of its name or its place (the person, 2026-12-12: 「用語音到哪館」).
const LEVEL_WORDS = {
  看房: ['房子', '那間房子', '那棟房子', '豪宅', '别墅', '別墅'],
  沙灘排球: ['沙灘', '沙滩', '排球', '海邊', '海边', '排球場', '排球场'],
  運動場: ['运动场', '操場', '操场', '體操', '体操', '體育館', '體育', '体育'],
  健身房: ['健身', '重訓', '重训'],
  夜市格鬥: ['夜市', '格鬥', '格斗', '打架', '武館', '武'],
  擂台摔角: ['擂台', '摔角', '摔跤', '摔角場'],
  'Cosplay 館': ['cosplay', '換裝', '换装', '變裝', '变装', '換教練', '换教练', '換衣服', '換褲子'],
  建築公司: ['建築公司', '建筑公司', '蓋房子', '盖房子', '蓋樓', '盖楼'],
  寵物店: ['寵物店', '宠物店', '寵物', '宠物', '帶寵物', '带宠物'],
  哲學課堂: ['哲學課堂', '哲学课堂', '哲學', '哲学', '蘇格拉底', '苏格拉底', '哲學課', '哲学课'],
  機器人訓練館: ['機器人', '机器人', '機器人訓練'],
  瞭望鐵塔: ['鐵塔', '铁塔', '山上', '山頂', '山顶', '塔頂', '塔', '瞭望台', '高塔', '風景'],
  海洋生物館: ['海洋', '海洋生物', '水族', '海生', '海洋世界', '企鵝', '企鹅', '水母', '海獅', '海狮', '鯨魚', '鯨鯊', '鲸鱼', '海龜', '魚'],
  夜總會: ['夜總會', '夜总会', '舞廳', '舞厅', '舞池', '夜店', 'club', 'nightclub'],
};
const plainName = text => text.replace(/\s/g, '').toLowerCase().replace(/(?:館|馆)$/, '');
/** The level somebody means by these words: its name, or one of its short ones (館 or not, a verb before it or not: 看企鵝, 打排球). */
export function levelCalled(words, levels = []) {
  const find = want => levels.find(l => l.name && (plainName(l.name) === want || (LEVEL_WORDS[l.name] || []).some(w => plainName(w) === want))), want = plainName(String(words || ''));
  return find(want) || find(want.replace(/^(?:看|打|玩|做|坐|逛|找)/, '')) || null;
}
export function parseLevelPhrase(raw, levels = []) {
  const said = String(raw || '').replace(/[\s，。！？!?、]/g, '').replace(/关/g, '關').replace(/图/g, '圖');
  let m;
  // 「離開」「出去」 alone: out of where she is (the hall: onto the map; a level: back to the map).
  if (/^(?:離開|离开|出去|走出去|出門|出门|我要離開|我要出去)(?:吧|了|啦)?$/.test(said)) return checkTool('back_to_map', {});
  if ((m = said.match(/^(?:去|到|玩|進|进|進入|进入|走去|走到|帶我去|带我去|我要去|我想去)(.+?)(?:館|馆|那關|那一關|吧|玩)*$/))) {
    const level = levelCalled(m[1], levels);
    if (level && !/瑜伽/.test(level.name)) return checkTool('go_level', { number: level.number });
  }
  if ((m = said.match(new RegExp(`^(?:去|到|玩|進|进|開始|开始)?第(${NUM})關(?:吧|好了)?$`)))) { const n = chineseNumber(m[1]); return Number.isInteger(n) && n >= 1 ? checkTool('go_level', { number: n }) : null; }
  if (/^(?:我要|我想|帶我|带我|請|请|直接|可以)*(?:去|到|玩|進入|进入)?下一關(?:吧|了|好了|嗎|吗)?$/.test(said)) return checkTool('next_level', {});
  if (/^(?:我要|我想|帶我)?(?:回|回到|回去|返回|去|到|打開)(?:關卡)?(?:地圖|小鎮)(?:吧|玩|看看)?$/.test(said)) return checkTool('back_to_map', {});
  if (/^(?:這關|这关|這一關)?(?:我要|我想|想|要|那)*(?:再[來来做玩練练]?一[次遍]|重來|重来)(?:吧|好了)?$/.test(said)) return { name: 'again_level', arguments: {} };
  if (/^(?:進去|进去|進入關卡|进入关卡|開始關卡|开始关卡)$/.test(said)) return checkTool('next_level', {});
  return null;
}

/** What one says to a show on the screen: its buttons, said. → { name, arguments } for the level's command() (flow/play-levels.js), or null.
 *  The lesson's own words (voice-intents.js) are for the lesson: said in a show they paused, started and skipped the lesson behind it. */
export function parseShowPhrase(raw) {
  const said = String(raw || '').replace(/[\s，。！？!?、,]/g, '').replace(/^(?:老師|老师|教練|教练|luna|露娜|請|请|幫我|帮我|我要|我想|我|那|欸|誒|诶)+/i, '').replace(/(?:吧|了|啦|喔|哦|囉|啰|耶|啊|呀|好嗎|好吗|一下)+$/, '');
  for (const [name, words] of [
    ['show_pause', /^(?:先)?(?:暫停|暂停|停|停下來|停下来|等|等等|等我|等等我|先等|休息)(?:表演)?$/], ['show_resume', /^(?:好)?(?:繼續|继续|開始|开始|接著演|接着演|播放|繼續演|继续演|開始表演|开始表演)$/],
    ['show_skip', /^(?:跳過|跳过|略過|略过|不看|不要看|不想看)(?:表演|這段|这段)?$|^(?:直接|去|開始|开始)?(?:上課|上课|做瑜伽|練瑜伽|练瑜伽)$/], ['show_photo', /^(?:再)?(?:拍照|照相|拍張照|拍张照|拍一張|拍一张|拍)(?:片|照|照片)?$/], ['photo_save', /^(?:存|儲存|储存|保存|留下|下載|下载)(?:這張|这张)?照片$|^(?:存起來|存起来|存下來|存下来)$/], ['photo_close', /^(?:關|关|關掉|关掉|關閉|关闭|收起|不要|不看)(?:這張|这张)?照片$/], ['show_end', /^(?:完成|結束|结束)$/], ['show_faster', /^(?:講|说|說|演)?(?:快一點|快一点|快點|快点|快)$/],
  ]) if (words.test(said)) return { name, arguments: {} };
  return null;
}

const NOT = /不(?:要|會|会|能|該|该|應該|应该)(?=.)/g; // 「你還嗎？」「不要還」「不會還」 is 「不還」
const bare = text => String(text || '').replace(/[（(][^）)]*[）)]/g, '').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
/** What is said around a choice's name when it is not chosen: 「不要換阿橘」, 「別放走寵物 1」, 「阿橘是誰」. */
const REFUSED = /不|別|别|除了|留著|留着|是(?:誰|谁|什麼|什么)|為什|为什/;
/** The choice somebody means among those on the screen: 「第二個」, or words of its text (「換新玻璃」, 「換阿橘」). options: [{ text, … }]. Two that fit: null. */
/** The choice that is meant: without her name before it (「教練，第一個」), or with it, where the name is the choice (「Luna吧」). */
export const choiceSaid = (raw, options = []) => { const plain = bare(raw).replace(/^(?:老師|老师|教練|教练|luna|露娜)+(?=.)/, ''); return choiceOf(plain, options) || (plain === bare(raw) ? null : choiceOf(raw, options)) || yesOrNo(plain, options) || partly(plain, options); };
/** 「還給他」 or 「不還」: 「不行」「不會」 is the one with 不 before it, 「要」「是」 the other (「會」 alone is half a sentence). Only between two such. */
const NO = /^(?:我|覺得|觉得|當然|当然|應該|应该)*(?:不(?:行|會|会|要|可以|能|是|對|对|應該|应该|好)?|別|别)(?:[還还給给算]|太危險了?|太危险了?|吧|啊|喔|的)*$/, YES = /^(?:我|覺得|觉得|當然|当然|應該|应该)*(?:要|是|對|对|可以|應該|应该)(?:的|啊|喔|吧|[還还]|給他|给他)*$/;
function yesOrNo(said, options) {
  const no = options.filter(o => bare(o.text).startsWith('不')); if (options.length !== 2 || no.length !== 1) return null;
  return NO.test(said) ? no[0] : YES.test(said) ? options.find(o => o !== no[0] && bare(o.text)[0] === bare(no[0].text)[1]) || null : null; // 「要」 is no answer to 「不逃走」 or 「飲下毒芹」
}
/** 「先暖身」 for 「先做瑜伽暖身」: all of its characters stand in one choice, in their order, and are half of it or more. */
function partly(said, options) {
  if (said.length < 3 || REFUSED.test(said)) return null; const hits = options.filter(o => { const text = bare(o.text); if (/^[不別别]/.test(text)) return false; /* 「帶寵物」 is not 「不帶寵物」 */ let i = 0; for (const ch of text) if (ch === said[i]) i++; return i === said.length && said.length * 2 >= text.length; }); return hits.length === 1 ? hits[0] : null;
}
function choiceOf(raw, options) {
  const same = options.filter(o => bare(o.text) && bare(o.text) === bare(raw)); if (same.length === 1) return same[0]; // its whole name: 「我的字串」 beside 「公開的字串」, 「造型 1」 beside 「造型 11」
  const said = bare(raw).replace(/^(?:可不可以|能不能|可以|麻煩|麻烦|請|请)?(?:幫我|帮我)?(?=.{2,}[嗎吗]?$)/, '').replace(/^(?:那就?|就|好(?=[^了的吧啊好])|嗯|我們|我们|還是(?=.)|还是(?=.)|我?決定|我?决定)+/, '').replace(/^(?:我要選|我要选|我選擇|我选择|我選|我选|選擇|选择|選|选|當然|当然|覺得|觉得|應該|应该|我要|我想|我|會(?=.)|会(?=.))+/, '').replace(NOT, '不').replace(/(?:吧|好了|好|啊|嗎|吗)$/, ''), nth = said.match(new RegExp(`^第?(${NUM})(?:個|个|項|项|號|号)(?:選項|选项)?$`));
  if (nth) return options[chineseNumber(nth[1]) - 1] || null;
  if (said === '最後一個' || said === '最后一个') return options.at(-1) || null;
  if (said.length === 1) { const begun = options.filter(o => bare(o.text).startsWith(said)); return begun.length === 1 ? begun[0] : null; } // 「算勇敢嗎？」「算」
  const fits = options.filter(o => { const text = bare(o.text).replace(NOT, '不'), first = bare(String(o.text).split(/[，,]/)[0]).replace(NOT, '不') /* 「算，堅持就是勇敢」: 「算勇敢」 */; return text && !text.startsWith(`不${said}`) /* 「逃走」 is not 「不逃走」 */ && (text === said || (first && first !== text && said.startsWith(first) && said.length <= first.length + 3) || (said.length >= 2 && text.includes(said)) || (text.length >= 2 && said.length <= text.length + 4 && said.includes(text) && !REFUSED.test(said.replace(text, '')))); });
  return fits.length === 1 ? fits[0] : null;
}

// ---- fixed phrases (no AI needed): 「向左轉九十度」「往前走兩公尺」「跳三下」「跳舞」「回到墊子」 ----
const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
// 「九十」「一百二十」「35」「2.5」「半」 → number (null if none).
export function chineseNumber(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s === '半') return .5;
  let total = 0, current = 0, seen = false;
  for (const ch of s) {
    if (ch in DIGIT) { current = DIGIT[ch]; seen = true; }
    else if (ch === '十') { total += (current || 1) * 10; current = 0; seen = true; }
    else if (ch === '百') { total += (current || 1) * 100; current = 0; seen = true; }
    else if (ch === '千') { total += (current || 1) * 1000; current = 0; seen = true; }
    else if (ch === '半') { total += .5; }
    else return null;
  }
  return seen ? total + current : null;
}
const NUM = '[0-9.零〇一二兩两三四五六七八九十百千半]+';
const DIR_WORD = { 左手邊: 'left', 左手边: 'left', 左手: 'left', 右手邊: 'right', 右手边: 'right', 右手: 'right', 東邊: 'east', 东边: 'east', 西邊: 'west', 西边: 'west', 南邊: 'south', 南边: 'south', 北邊: 'north', 北边: 'north', 前: 'forward', 前面: 'forward', 後: 'backward', 后: 'backward', 後面: 'backward', 后面: 'backward', 左: 'left', 左邊: 'left', 左边: 'left', 右: 'right', 右邊: 'right', 右边: 'right', 東: 'east', 东: 'east', 西: 'west', 南: 'south', 北: 'north' };
// Words the speech recognizer often mishears (heard on a Mac: 「迴到電子上」 for 「回到墊子上」, 「側麵」, 「公呎」).
const HEARD = [[/迴/g, '回'], [/(?:電子|电子|店子|殿子)/g, '墊子'], [/麵/g, '面'], [/舞道|舞到/g, '舞蹈']];
const clean = text => HEARD.reduce((t, [from, to]) => t.replace(from, to), String(text || '').normalize('NFKC')).replace(/[\s，。！？、,!?「」]/g, '').replace(/^(?:教練|教练|luna|請你|请你|請|请|幫我|帮我)+/i, '').replace(/(?:一下|好嗎|好吗|吧|喔|哦)$/, '');
function distanceCm(amount, unit) {
  const n = chineseNumber(amount);
  if (n == null) return 100;
  if (/公分|厘米|cm/i.test(unit || '')) return n;
  if (/步/.test(unit || '')) return n * 60;
  return n * 100; // 公尺、公呎、米、m, or no unit: metres
}
/** How long she dances when nobody says: all six moves of every dance are in it (devices/sound-out/dance-time.js). 「三十秒」 as said, 「久一點」 as long as there is. */
export const DANCE_SECONDS = 24;
const danceFor = part => { const said = part.match(new RegExp(`(${NUM})(秒|分)`)), n = said && chineseNumber(said[1]); return n ? Math.max(LIMITS.seconds[0], Math.min(LIMITS.seconds[1], Math.round(n * (said[2] === '分' ? 60 : 1)))) : /久|長|长/.test(part) ? LIMITS.seconds[1] : DANCE_SECONDS; };
// Returns checked steps, or null when the words are not a movement.
export function parseMovement(raw) {
  // 「走兩公尺，跳三下，跳舞」: each between the commas is a step of its own, if every one of them is one: without this only the dance was done.
  const said = String(raw ?? '').split(/[，,、；;。]/).filter(part => clean(part));
  if (said.length > 1) { const each = said.map(parseMovement); if (each.every(Boolean) && each.flat().length <= MAX_STEPS) return each.flat(); }
  const text = clean(raw);
  if (!text || text.length > 30) return null;
  const steps = [];
  for (const part of text.split(/然後|然后|再|接著|接着|之後|之后/).filter(Boolean)) {
    let m, step = null;
    if ((m = part.match(new RegExp(`^(?:向|往|朝)(?:你的|妳的|你|妳)?(前面|後面|后面|左手邊|左手边|右手邊|右手边|左手|右手|左邊|左边|右邊|右边|前|後|后|左|右|東邊|东边|西邊|西边|南邊|南边|北邊|北边|東|东|西|南|北)(?:走|移動|移动|跑|退|走過去|走过去)(?:(${NUM})(公分|厘米|cm|公尺|公呎|米|m|步))?$`, 'i'))))
      step = checkTool('walk', { direction: DIR_WORD[m[1]], distance_cm: m[2] ? distanceCm(m[2], m[3]) : 100 });
    else if ((m = part.match(new RegExp(`^走(${NUM})(公分|厘米|cm|公尺|公呎|米|m|步)$`)))) step = checkTool('walk', { direction: 'forward', distance_cm: distanceCm(m[1], m[2]) });
    // Towards the person: 「朝我這邊走過來」「過來一點」「過來我這邊」.
    else if ((m = part.match(new RegExp(`^(?:朝我|向我|往我)?(?:這邊|这边|這裡|这里)?(?:走過來|走过来|過來|过来|靠過來|靠过来)(?:(${NUM})(公分|厘米|cm|公尺|公呎|米|m|步))?(?:一點|一点|一些)?(?:到?我(?:這邊|这边|這裡|这里))?$`))))
      step = checkTool('walk', { direction: TO_PERSON, distance_cm: m[1] ? distanceCm(m[1], m[2]) : 100 });
    else if ((m = part.match(/^(?:後退|后退|退後|退后)$/))) step = checkTool('walk', { direction: 'backward', distance_cm: 100 });
    else if ((m = part.match(new RegExp(`^(?:向|往)?(左|右)(?:轉|转)(?:(${NUM})(度|圈))?$`)))) {
      const n = m[2] ? chineseNumber(m[2]) : null;
      step = checkTool('turn', { direction: m[1] === '左' ? 'left' : 'right', degrees: n == null ? 90 : m[3] === '圈' ? n * 360 : n });
    }
    else if ((m = part.match(new RegExp(`^(?:旋轉|旋转|轉|转)(${NUM})?(圈)?$`)))) {
      const n = m[1] ? chineseNumber(m[1]) : 1;
      step = checkTool('turn', { direction: 'right', degrees: m[2] || !m[1] ? (n ?? 1) * 360 : n });
    }
    else if ((m = part.match(/^(?:面向|面朝|轉向|转向|朝向)(東|东|西|南|北)(?:邊|边|方)?$/))) step = checkTool('face', { direction: DIR_WORD[m[1]] });
    else if (/^(?:轉過來|转过来|轉身|转身)?(?:面對|面对|面向|看著|看着|看向|看)(?:我(?:這邊|这边)?|鏡頭|镜头)$|^轉過來$|^转过来$/.test(part)) step = checkTool('face', { direction: TO_PERSON });
    else if (/^(?:轉過去|转过去|轉過身|转过身)?(?:背對|背对)(?:我|鏡頭|镜头)$/.test(part)) step = checkTool('face', { direction: FROM_PERSON });
    else if (/^(?:轉身|转身|轉過去|转过去|轉過身|转过身|向後轉|向后转)$/.test(part)) step = checkTool('turn', { direction: 'right', degrees: 180 });
    else if ((m = part.match(new RegExp(`^跳(?:(${NUM})(?:下|次))?$`)))) step = checkTool('jump', { times: m[1] ? chineseNumber(m[1]) : 1 });
    // Baseball cheers: 「三振」「安打」「全壘打」 (with or without 舞) are the cheer dances.
    else if (/三振|安打|全壘打|全垒打|全打/.test(part) && part.length <= 12 && !/不|別|别|停/.test(part)) step = checkTool('dance', { style: /三振/.test(part) ? 'strikeout' : /安打/.test(part) ? 'hit' : 'homerun', seconds: danceFor(part) });
    // Stage & classical dance styles: 「天后勁舞」「甜心舞」「韓系花漾舞」「酷帥街舞」「復古放克舞」「拉丁天后舞」「冷酷 DJ 卡點舞」「敦煌飛天舞」「艦長女團舞」「深情抒情舞」. Only with 跳 or 舞 in it.
    else if (/跳|舞|dance/i.test(part) && /天后|勁舞|劲舞|vogue|甜心|可愛舞|可爱舞|花漾|開花|开花|韓舞|韩舞|韓系|韩系|k-?pop|街舞|酷帥|酷帅|hip-?hop|放克|復古|复古|迪斯可|disco|waack|拉丁|森巴|桑巴|latin|bossa|冷酷|卡點|卡点|電音|电音|\bdj\b|club|敦煌|飛天|飞天|dunhuang|艦長|舰长|女團|女团|警報|警报|captain|抒情|深情|現代舞|现代舞|lyrical|ballad/i.test(part) && part.length <= 14 && !/不|別|别|停/.test(part)) step = checkTool('dance', { style: /抒情|深情|現代舞|现代舞|lyrical|ballad/i.test(part) ? 'lyrical' : /艦長|舰长|女團|女团|警報|警报|captain/i.test(part) ? 'captain' : /敦煌|飛天|飞天|dunhuang/i.test(part) ? 'dunhuang' : /冷酷|卡點|卡点|電音|电音|\bdj\b|club/i.test(part) ? 'club' : /拉丁|森巴|桑巴|latin|bossa/i.test(part) ? 'latin' : /街舞|酷帥|酷帅|hip-?hop/i.test(part) ? 'hiphop' : /放克|復古|复古|迪斯可|disco|waack/i.test(part) ? 'waack' : /甜心|可愛|可爱/.test(part) ? 'sweet' : /花漾|開花|开花|韓|韩|k-?pop/i.test(part) ? 'kpop' : 'diva', seconds: danceFor(part) });
    // Any short sentence about dancing (「跳舞」「來段舞蹈吧」「跳支舞給我看」), unless it says not to.
    else if (/舞/.test(part) && part.length <= 10 && !/不|別|别|停/.test(part)) step = checkTool('dance', { style: /轉|转|圈/.test(part) ? 'spin' : /手/.test(part) ? 'arms' : 'happy', seconds: danceFor(part) });
    // 「跳久一點」「再跳久一點」: a dance, longer than she dances by herself.
    else if (/^(?:可以)?跳(?:得)?(?:更|再)?(?:久|長|长)(?:一點|一点|一些|點|点)?$/.test(part)) step = checkTool('dance', { style: 'happy', seconds: LIMITS.seconds[1] });
    else if (/^(?:可以)?(?:回到?|回去|走回)(?:瑜伽墊|墊子|垫子)(?:上|那邊|那边)?(?:了|吧|去)?$|^(?:回來|回来|回到原位|回原位)$/.test(part)) step = checkTool('back_to_mat', {});
    // The camera: 「靠我近一點」「再近一點」「鏡頭拉遠」「從側面看」.
    else if (/^(?:鏡頭|镜头|畫面|画面)?(?:靠我|靠)?(?:近|拉近|靠近|放大)(?:一點|一点|一些|點|点)?$|^(?:鏡頭|镜头)(?:拉近|靠近|近一點|近一点)$/.test(part)) step = checkTool('camera', { action: 'closer' });
    else if (/^(?:鏡頭|镜头|畫面|画面)?(?:離我|离我)?(?:遠|远|拉遠|拉远|縮小|缩小)(?:一點|一点|一些|點|点)?$|^(?:鏡頭|镜头)(?:拉遠|拉远|退後|退后)(?:一點|一点|一些)?$/.test(part)) step = checkTool('camera', { action: 'farther' });
    // The bird's-eye view of the town, only when asked (issue 206: 「人説俯瞰街景，才 zoom out」).
    else if (/^(?:(?:我要|我想|讓我|让我)?(?:看)?(?:俯瞰|鳥瞰|鸟瞰)(?:一下)?(?:街景|小鎮|小镇|全景|整個小鎮|整个小镇|地圖|地图)?|(?:看|看看|看一下)?(?:全景|街景|整個小鎮|整个小镇)(?:圖|图)?)$/.test(part)) step = checkTool('camera', { action: 'overview' });
    else if ((m = part.match(/^(?:從|从)?(正面|側面|侧面|背面|後面|后面)(?:看)?$/))) step = checkTool('camera', { action: /正/.test(m[1]) ? 'front' : /側|侧/.test(m[1]) ? 'side' : 'back' });
    else if (/^(?:我要|我想|去|來|来|帶我|带我|我們|我们)*(?:坐|搭|叫)(?:一下|一趟|一台|台|輛|辆)?(?:計程車|计程车|小黃|小黄|出租車|出租车|taxi|車|车|車子|车子)(?:吧|去)?$/i.test(part)) step = checkTool('take_taxi', {});
    // The stops by name, and out of the taxi: 「去山頂站」「坐到南站」「北站下車」「我要下車」.
    else if ((m = part.match(/^(?:我要|我想|我們|我们|帶我|带我|載我|载我|要|去|到|在|坐|搭|計程車|计程车|車|车)*(北站|山頂站|山顶站|南站)(?:下車|下车)?$/))) step = checkTool('take_taxi', { to: Object.keys(TAXI_STOPS).find(id => TAXI_STOPS[id] === m[1].replace('顶', '頂')) });
    else if (/^(?:我要|我想|讓我|让我|要|想|可以|就|先|在|停車|停车|到了|這裡|这里|這邊|这边|這站|这站|下一站)*(?:下車|下车)$/.test(part)) step = checkTool('leave_taxi', {});
    else if (/^(?:停|停下來|停下来|停止|站好|不要動|不要动)$/.test(part)) step = checkTool('stop', {});
    if (!step) return null;
    steps.push(step);
  }
  return steps.length ? steps.slice(0, MAX_STEPS) : null;
}
