// English spoken: what she says, how long it takes, what she hears (docs/VOICE.md 「英文」, docs/MODULES.md 「語言」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const V = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, at = f => import(`../src/${f}?v=${V}`); // the very modules the app has: the language is their state
const L = await at('devices/language/index.js'), { BOOKS } = await at('devices/language/en/index.js'), { voiceFor, speechMs, SPEECH_CHAR_MS, SPEECH_PAD_MS } = await at('devices/sound-out/speaker.js');
const { ALL_LESSONS, COURSES } = await at('courses/index.js'), { LESSONS, lessonStart, doneWords } = await at('coach/lesson/course.js'), { GUIDANCE_TIPS } = await at('coach/lesson/guidance.js'), { Echo, isNoise } = await at('devices/mic/index.js');
const I = await at('coach/talk/voice-intents.js'), C = await at('coach/talk/voice-controls.js'), T = await at('coach/talk/coach-tools.js');
const { finishedLine, finishedShort, finishedText } = await at('coach/watch/pose-compare.js'), { effortText } = await at('coach/body/effort.js');
const HAN = /[\u3400-\u9fff]/, english = t => { L.learn(...BOOKS); t.after(() => L.learn(null)); }, clean = text => { const said = L.tr(text); assert.ok(!HAN.test(said) && !/(?:^|\s)_/.test(said), `${text} → ${said}`); return said; };
const LEVELS = ['瑜伽館', '健身房', '沙灘排球', '看房', '運動場', '夜市格鬥', '擂台摔角', 'Cosplay 館', '建築公司', '寵物店', '哲學課堂', '機器人訓練館', '瞭望鐵塔', '海洋生物館'].map((name, i) => ({ name, number: i + 1 }));
const names = [...LEVELS.map(l => l.name), ...COURSES.map(c => c.name), ...Object.values(ALL_LESSONS).map(l => l.name)], hear = (text, more) => L.heard(text, { names, ...more });
L.learn(null);

test('issue 2832: every word of a lesson that is shown or said has its English, a sentence at a time too', t => {
  english(t);
  for (const l of Object.values(ALL_LESSONS)) {
    for (const k of ['name', 'description', 'breath', 'hold', 'muscle', 'caution', 'poseCue', 'tip']) if (typeof l[k] === 'string') clean(l[k]);
    for (const [, said] of l.guidance) if (said) clean(said); for (let s = 0; s < l.duration; s += .5) { const c = l.cue(s); clean(c.label); if (c.cue) clean(c.cue); }
    for (const s of GUIDANCE_TIPS[l.id].match(/[^。]+。?/g)) clean(s); for (const s of String(l.caution || '').split(/[；。]/)) if (s.trim()) clean(s.trim());
  }
  for (const c of COURSES) clean(c.name);
});

test('issue 2832: an English line is said before the next one is due, as the Chinese is', t => {
  english(t); const late = [];
  for (const l of Object.values(ALL_LESSONS)) l.guidance.forEach(([from, said], i) => { if (!said) return; const left = ((l.guidance[i + 1]?.[0] ?? l.duration) - from) * 1000, en = L.tr(said); if (speechMs(en) > left) late.push(`${l.id} ${from}s: ${en} (${speechMs(en)} of ${left} ms)`); });
  assert.deepEqual(late, [], 'say it shorter');
});

test('issue 2832: the voice: Chinese as before; in English an English one, never one of Apple\'s joke voices', t => {
  const v = (name, lang, localService = true, more = {}) => ({ name, lang, localService, ...more }), all = [v('Albert', 'en-US'), v('Bells', 'en-US'), v('Mei-Jia', 'zh-TW'), v('Samantha', 'en-US'), v('Tingting', 'zh-CN')];
  assert.equal(voiceFor('吸氣', all).lang, 'zh-TW'); assert.equal(voiceFor('Breathe in', all).voice.name, 'Mei-Jia', 'the app in Chinese says everything with the Chinese voice'); assert.equal(speechMs('吸氣'), Math.round(2 * SPEECH_CHAR_MS / .95 + SPEECH_PAD_MS));
  english(t);
  assert.deepEqual([voiceFor('Breathe in', all).lang, voiceFor('Breathe in', all).voice.name], ['en-US', 'Samantha']); assert.equal(voiceFor('Breathe in', all.slice(0, 3)).voice, null, 'no teacher\'s voice: the system picks'); assert.equal(voiceFor('Breathe in', [...all.slice(0, 3), v('Daniel', 'en-GB', true, { default: true })]).voice.name, 'Daniel');
  assert.equal(voiceFor('紅色燈塔', all).lang, 'zh-TW', 'a person\'s own Chinese words'); assert.ok(speechMs('Breathe in, arms up') < 2000 && speechMs('Breathe in, arms up') > 1200);
});

test('issue 2878: a voice of the device\'s own before one that sends her words away; only without any, that one', t => {
  english(t); const v = (name, lang, localService, more = {}) => ({ name, lang, localService, ...more }), far = [v('Google US English', 'en-US', false), v('Microsoft Aria Online (Natural)', 'en-US', false)], pick = all => voiceFor('Breathe in', all).voice?.name;
  assert.equal(pick([...far, v('Microsoft Hazel', 'en-GB', true)]), 'Microsoft Hazel'); assert.equal(pick([...far, v('Karen', 'en-AU', true)]), 'Karen'); assert.equal(pick([...far, v('Microsoft Zira', 'en-US', true), v('Microsoft Hazel', 'en-GB', true)]), 'Microsoft Zira');
  assert.equal(pick([...far, v('Albert', 'en-US', true)]), undefined, 'the system picks, on the device'); assert.equal(pick(far), 'Google US English');
});

const SAID = {
  pause: ['pause', 'stop', 'Wait a minute', 'hold on', 'Can we take a break?', "I'm tired", 'I need some water', "that's enough for today", 'Give me a second, please', 'I have to go', "I don't want to do this anymore"], resume: ['resume', 'start', "Let's go on", "I'm ready", 'keep going please', "don't stop", 'OK, start', "I'm back"],
  slow: ['slow down', 'Slower, please', 'could you go a bit slower', "that's too fast", "I can't keep up"], normal: ['normal speed', 'back to normal'], repeat: ['again', 'One more time', 'do that again', 'show me again'],
  hello: ['hello', 'Hi Luna'], current: ['what are we doing', "what's this pose called", 'what do I do now'], next: ["what's next"], remaining: ['how much longer', 'how long is left', 'are we done yet'], count: ['how many poses are left'], how: ['how do I do this', 'teach me'], tips: ['key points', 'any tips?'], breath: ['how do I breathe', 'breathe in or out'], pose: ['Am I doing this right?', "how's my form", 'can you see me'],
};
test('issue 2832: spoken English becomes the app\'s own commands', t => {
  english(t);
  for (const [intent, all] of Object.entries(SAID)) for (const said of all) assert.equal(I.classifyUtterance(hear(said)), intent, `${said} → ${hear(said)}`);
  const control = { 'faster': c => c.up, 'half speed': c => c.speed === .5, 'quarter speed': c => c.speed === .25, 'start over': c => c.op === 'restart', 'start from the beginning': c => c.op === 'restart', 'next pose': c => c.step === 1, 'skip this one': c => c.step === 1, 'previous pose': c => c.step === -1, 'the second pose': c => c.index === 1, 'basics two': c => c.id === 'basic2', 'go to the squat class': c => c.id === 'y1-squat',
    'front view': c => c.view === 'front', 'show me the side': c => c.view === 'side', 'from behind': c => c.view === 'back', 'turn on the camera': c => c.id === 'camera-toggle' && c.value, 'camera off': c => c.id === 'camera-toggle' && !c.value, 'full screen': c => c.id === 'fullscreen-toggle' && c.value, 'exit full screen': c => c.id === 'fullscreen-toggle' && !c.value, 'show the skeleton': c => c.id === 'coach-skeleton-toggle' && c.value, 'hide the load points': c => c.id === 'body-marks-toggle' && !c.value,
    'be quiet': c => c.id === 'voice-stop', 'stop listening': c => c.op === 'listen-off', 'take a screenshot': c => c.id === 'screen-shot', 'full class': c => c.op === 'full-class' && c.on, 'play the mv': c => c.op === 'mv' && c.on, 'music video': c => c.op === 'mv' && c.on, 'stop the mv': c => c.op === 'mv' && !c.on, 'stop the full class': c => c.op === 'full-class' && !c.on, 'what can I say': c => c.op === 'help', 'next class': c => c.op === 'course', 'report a problem': c => c.op === 'report-ask', 'Report a problem, her hand goes through her head': c => c.op === 'report' && c.note === 'her hand goes through her head', 'louder': c => c.op === 'say' };
  for (const [said, right] of Object.entries(control)) { const c = C.classifyControl(hear(said)); assert.ok(c && right(c), `${said} → ${hear(said)} → ${JSON.stringify(c)}`); } C.dropReport();
  for (const [said, n] of Object.entries({ 'go to the gym': 2, 'take me to the aquarium': 14, 'beach volleyball': 3, 'level three': 3, 'Go to level twelve': 12, 'the night market': 6 })) assert.equal(T.parseLevelPhrase(hear(said), LEVELS)?.arguments.number, n, said);
  assert.equal(T.parseLevelPhrase(hear('next level'), LEVELS).name, 'next_level'); for (const said of ['back to map', 'show me the map']) assert.equal(T.parseLevelPhrase(hear(said), LEVELS).name, 'back_to_map', said);
  const move = said => (T.parseMovement(hear(said)) || []).map(s => [s.name, ...Object.values(s.arguments)].join(' '));
  for (const [said, steps] of Object.entries({ 'turn left ninety degrees': ['turn left 90'], 'walk forward one metre': ['walk forward 100'], 'take three steps back': ['walk backward 180'], 'walk to the left': ['walk left 100'], 'jump three times': ['jump 3'], 'dance': ['dance happy 24'], 'dance for ten seconds': ['dance happy 10'], 'turn around': ['turn right 180'], 'spin twice': ['turn right 720'], 'look at me': ['face west'], 'come here': ['walk west 100'], 'back to the mat': ['back_to_mat'], 'zoom out': ['camera farther'], 'take a taxi to the hilltop stop': ['take_taxi hill'], 'let me out': ['leave_taxi'], 'get off the taxi': ['leave_taxi'], 'Get out of the taxi, please': ['leave_taxi'], 'I want to get out of the cab': ['leave_taxi'], 'drop me off here': ['leave_taxi'], 'stop dancing': ['stop'], 'walk forward two metres, then jump twice and dance': ['walk forward 200', 'jump 2', 'dance happy 24'] })) assert.deepEqual(move(said), steps, `${said} → ${hear(said)}`);
  assert.equal(T.parseShowPhrase(hear('skip')).name, 'show_skip'); assert.equal(T.parseShowPhrase(hear('take a photo')).name, 'show_photo'); assert.ok(C.isYes(hear('yes'))); assert.ok(!C.isYes(hear('no'))); assert.equal(I.howTheyAre(hear('no')), 'no'); assert.equal(I.howTheyAre(hear("I'm fine")), 'no'); assert.equal(I.howTheyAre(hear('yes')), 'yes');
});

test('issue 2832: pain, feeling ill and danger stop her in English as well; a question about them does not', t => {
  english(t);
  for (const said of ['my knee hurts', 'Ow, my back!', 'I feel dizzy', "I can't breathe", 'I got a cramp', 'I fell down', 'my chest feels tight', 'should I stop if my knee hurts?', 'I pulled a muscle']) assert.equal(I.carefulSays(hear(said)), I.HURT_SAYS, `${said} → ${hear(said)}`);
  for (const said of ['help', 'help me', "I don't feel well", "I can't take it any more", 'something is wrong with me', 'my heart is racing', 'I feel weird']) assert.equal(I.carefulSays(hear(said)), I.UNWELL_SAYS, `${said} → ${hear(said)}`);
  assert.equal(I.carefulSays(hear("there's an earthquake")), I.DANGER_SAYS); assert.ok(I.carefulSays(hear('call an ambulance')));
  for (const said of ['Will yoga help my back pain?', 'what is good for neck pain', "it doesn't hurt anymore", "I'm fine", 'her arm looks broken', 'is this good for people with headaches']) assert.equal(I.carefulSays(hear(said)), null, `${said} → ${hear(said)}`);
  const about = said => I.respondToUtterance(hear(said), { state: { time: lessonStart(0) + 3, playing: true, ready: true, speed: 1 } });
  for (const said of ["I'm pregnant, can I do this?", 'I have high blood pressure', 'I have a bad knee', "who shouldn't do this"]) assert.equal(about(said).intent, 'caution', `${said} → ${hear(said)}`);
  assert.match(clean(about('can I do tree pose with high blood pressure').reply), /^Tree Pose: with high blood pressure/); assert.equal(about('I have a bad knee, slow down').action?.type, 'speed');
});

test('issue 2150: what an English person says in a lesson without the AI: \"my back is killing me\" is pain, \"back\" alone the pose before, \"finish\" and \"done\" stop; the end of the class is in English in the menu', t => {
  english(t);
  for (const said of ['my back is killing me', 'This is killing me']) assert.equal(I.carefulSays(hear(said)), I.HURT_SAYS, said);
  for (const said of ['back', 'go back']) assert.equal(C.classifyControl(hear(said))?.step, -1, `${said} → ${hear(said)}`); for (const said of ["I'm back", 'rested']) assert.equal(I.classifyUtterance(hear(said)), 'resume', said);
  for (const said of ['end', 'finish', 'finished', 'quit', 'done', "I'm done"]) assert.equal(I.classifyUtterance(hear(said)), 'pause', `${said} → ${hear(said)}`);
  assert.equal(hear('done', { choices: ['好了', '再一次'] }), '好了', 'a choice on the screen comes first'); clean(doneWords().split('，')[0]);
});

test('issue 2150: while she waits for a house, what is said is of the house; going somewhere, pain and \"stop\" stay what they are', t => {
  english(t); const wish = said => hear(said, { wish: true });
  for (const said of ['a pet shop', 'I want a tower', 'a robot', 'a castle with a broken window', 'I want a house on fire', 'make it bigger', 'make it smaller', 'add a garden', 'make it pink']) assert.equal(wish(said), said);
  assert.equal(wish('start over'), '重新說'); assert.equal(wish('go to the pet shop'), '去寵物店'); assert.equal(wish('back to the map'), '回地圖'); assert.equal(wish('stop'), '停'); assert.equal(wish('send it'), '送出');
  for (const said of ['my knee hurts', 'ouch', 'I want a break, my back hurts', 'the room is spinning']) assert.equal(I.carefulSays(wish(said)), I.HURT_SAYS, said);
  assert.equal(hear('a pet shop'), '去寵物店', 'anywhere else it is the place'); assert.equal(C.classifyControl(hear('start over'))?.op, 'restart');
});

test('issue 2150: \"the first one\" is the first choice, though another has \"first\" in its words; \"help me choose\" is no cry for help', t => {
  english(t); const choices = ['最有智慧的人', '先做瑜伽暖身'], pick = said => hear(said, { choices });
  assert.equal(pick('the first one'), '第1個'); assert.equal(pick('first'), '第1個'); assert.equal(pick('the second one'), '第2個'); assert.equal(pick('warm up'), choices[1]); assert.equal(pick('the wisest man'), choices[0]);
  for (const said of ['help me choose', 'help me with this pose', 'can you help me find a class']) assert.equal(I.carefulSays(hear(said)), null, said);
  for (const said of ['help me', 'help me please', 'help me up', 'please help me', 'help me with my knee, it hurts']) assert.ok(I.carefulSays(hear(said)), said);
});

test('issue 2150: what is put together from two lines, or from numbers, is all English: a greeting before what can be said, the choices read out, a course\'s result, the angles, the muscles at work', t => {
  english(t); for (const text of ['嗨，我在這裡。可以說「去健身房」到別的地方，叫我「轉身」「跳舞」，或說「回瑜伽館」。', '好，不急。我在這裡。可以說畫面上的選項，或說「回地圖」。', '可以選：最有智慧的人。或是：先做瑜伽暖身。', '選「第1個」', '吻合 83%・保持 3.1 秒 · 影像角度 120° · 參考 179°']) clean(text);
  assert.match(clean('嗨，我在這裡。可以說畫面上的選項，或說「回地圖」。'), /^Hi, I’m here\. /); assert.match(clean('可以選：最有智慧的人。或是：先做瑜伽暖身。'), /\. Or: /);
  const done = { average: 91, best: 97, held: 50.1, curve: '▅▇█' }; for (const l of Object.values(ALL_LESSONS)) { clean(finishedLine(done, l.name)); clean(finishedText(done, l.name)); for (const s of finishedShort(done, l.name)) clean(s); }
  const work = (joint, muscle, level = '中') => ({ joint, muscle, percent: 50, level }); for (const joint of ['左腰', '右腰', '轉身']) clean(effortText({ muscles: [work(joint, '腹斜肌'), work('左髖', '臀中肌', '重')], stretch: [{ muscle: '背闊肌', percent: 80 }] }));
});

test('issue 2832: what is no command is left as it was said, for the AI, a report or a house to build', t => {
  english(t);
  for (const said of ["what's the weather today", 'why do cats love to stretch', 'how high should my arms go', 'tell me a joke', 'how long should I hold it', 'I want to talk about my day', 'a red lighthouse by the sea with a dolphin show inside', 'should my back be straight']) assert.equal(hear(said), said);
  const pending = said => hear(said, { pending: true }); assert.equal(pending('the camera went black'), 'the camera went black'); assert.equal(pending('no'), '不要'); assert.equal(pending('yes'), '對'); assert.equal(pending('Yes, send it'), '對'); assert.equal(pending('stop'), '停'); assert.equal(pending('next'), 'next'); assert.equal(pending('my knee hurts'), '我膝蓋好痛');
  const choices = ['還給他，欠的要還', '不還，太危險了'], pick = said => T.choiceSaid(hear(said, { choices }), choices.map(text => ({ text })))?.text; assert.equal(pick('return it'), choices[0]); assert.equal(pick('Keep it, too dangerous'), choices[1]); assert.equal(pick('the second one'), choices[1]); assert.equal(pick('I owe it to him'), choices[0]);
  L.learn(null); assert.equal(hear('slow down'), 'slow down', 'in Chinese nothing is changed'); L.learn(...BOOKS);
});

test('issue 2832: what the English texts tell people to say is understood', t => {
  english(t); const wrong = [], kind = zh => [I.classifyUtterance(zh), C.classifyControl(zh)?.op, C.classifyControl(zh)?.id, C.classifyControl(zh)?.value, T.parseLevelPhrase(zh, LEVELS)?.name, T.parseLevelPhrase(zh, LEVELS)?.arguments.number, JSON.stringify(T.parseMovement(zh)), C.isYes(zh)].join();
  for (const book of BOOKS) for (const [zh, en] of Object.entries(book)) {
    const told = [...zh.matchAll(/「([^」]+)」/g)].map(m => m[1]), says = [...en.matchAll(/“([^”]+)”/g)].map(m => m[1]); if (!/說/.test(zh) || told.length !== says.length) continue;
    told.forEach((q, i) => { if (HAN.test(q) && kind(q) !== kind('甲乙丙') && kind(hear(says[i])) !== kind(q)) wrong.push(`${q} is “${says[i]}” → ${hear(says[i])}: ${kind(q)} / ${kind(hear(says[i]))}`); });
  }
  assert.deepEqual([...new Set(wrong)], []);
  for (const said of L.tr(C.HELP_TEXT).replace(/^You can say: /, '').replace(/\([^)]*\)|, or report.*$/g, '').split(',')) assert.notEqual(kind(hear(said.trim())), kind('甲乙丙'), said);
});

test('issue 2832: her answers to the commands are in English', t => {
  english(t); C.dropReport();
  for (const w of ['慢一點', '正常速度', '再一次', '暫停', '繼續', '你好', '這是什麼動作', '接下來做什麼', '還要多久', '還剩幾個動作', '這動作怎麼做', '注意什麼', '怎麼呼吸', '我的姿勢如何', '高血壓可以做嗎', '我膝蓋不好可以做嗎', '我頭暈', '聽不懂的話'])
    for (const speed of [1, .5, .25]) LESSONS.forEach((_, i) => clean(I.respondToUtterance(w, { state: { time: lessonStart(i) + 3, playing: true, ready: true, speed } }).reply));
  for (const l of Object.values(ALL_LESSONS)) for (const w of [`${l.name}要注意什麼`, `懷孕可以做${l.name}嗎`, `高血壓可以做${l.name}嗎`]) clean(I.respondToUtterance(w, { state: { time: 3, playing: true, ready: true, speed: 1 } }).reply);
  for (const line of [I.HURT_SAYS, I.UNWELL_SAYS, I.DANGER_SAYS, I.UNWELL_YES, I.UNWELL_NO, C.HELP_TEXT, C.LEVEL_DONE]) clean(line);
  const button = { getAttribute: () => 'false', dataset: {}, click() {}, dispatchEvent() {}, checked: false }, doc = { getElementById: () => button, querySelector: () => button };
  for (const op of ['打開相機', '關閉相機', '全螢幕', '打開教練骨架', '關閉受力點', '截圖', '看正面', '看側面', '看背面', '快一點', '慢兩倍', '慢四倍', '從頭開始', '下一個', '上一個', '下一堂課', '停止聆聽', '安靜', '開始 Full Class', '大聲一點', '你會什麼', '回報問題']) { const c = C.classifyControl(op); if (c.op === 'toggle') { clean(`好，${c.value ? '開啟' : '關閉'}${c.label}。`); clean(`${c.label}已經是${c.value ? '開啟' : '關閉'}的。`); continue; } clean(C.runControl(c, { document: doc, dispatch() {}, getState: () => ({ ready: true, time: lessonStart(1) + 1, speed: 1 }), navigate() {} })); } C.dropReport();
  const step = (name, args) => ({ name, arguments: args }), all = [...['forward', 'backward', 'left', 'right', 'north', 'south', 'east', 'west'].flatMap(direction => [step('walk', { direction, distance_cm: 100 }), step('walk', { direction, distance_cm: 180 })]), step('turn', { direction: 'left', degrees: 90 }), step('face', { direction: 'west' }), step('jump', { times: 1 }), ...T.DANCES.map(style => step('dance', { style, seconds: 24 })), ...['closer', 'farther', 'front', 'side', 'back', 'overview'].map(action => step('camera', { action })), ...['back_to_mat', 'leave_taxi', 'stop', 'back_to_practice', 'next_level', 'back_to_map', 'again_level', 'show_pause', 'show_resume', 'show_skip', 'show_photo', 'show_end', 'photo_save', 'photo_close', 'show_faster'].map(n => step(n, {})), step('take_taxi', { to: 'hill' }), step('take_taxi', {}), step('go_level', { number: 3 })];
  for (const s of all) { clean(T.describeTool(s)); clean(T.replyFor([s])); clean(T.replyFor([s, all[16], s])); } assert.equal(L.tr(T.replyFor([all[0], all[16]])), 'Okay, walk forward 1 meter, then turn left 90 degrees.');
});

test('issue 2832: her own voice, heard back in English, is hers by its words; the person\'s short orders are the person\'s', t => {
  english(t); let now = 1000; const echo = new Echo({ timer: () => 1, cancelTimer() {}, now: () => now });
  echo.remember('Knees soft, and let your shoulders drop away from your ears.');
  for (const said of ['let your shoulders drop', 'knees soft and let your shoulder drop', 'shoulders drop away from your ears']) assert.ok(echo.is(said), said);
  for (const said of ['how much longer do we hold this', 'slow down', 'stop', 'my knee hurts', 'turn on the camera']) assert.ok(!echo.is(said), said); assert.ok(!echo.likely('what is the next one')); assert.ok(echo.likely('soft and let your'));
  echo.remember('It’s your turn. Say “back to map” or “next level”.'); assert.ok(echo.is('next level', { final: true }), 'she has just told the person to say it'); assert.ok(!echo.is('next level', { final: true }), 'said again, it is the person');
  for (const hum of ['um', 'uh uh', 'Hmm.', 'ha ha ha', '…', 'mm-hmm']) assert.ok(isNoise(hum), hum); for (const word of ['ow', 'stop', 'no', 'help', 'go']) assert.ok(!isNoise(word), word);
});

test('issue 2871: the name of the microphone button has no Chinese left in it when the phone does not understand English', t => {
  english(t); assert.match(clean('麥克風（聽不懂這個語言）'), /^Microphone \(can’t understand this language\)/);
});
