// Issue 984: what is said to a show works the show, not the lesson behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShowPhrase } from '../src/coach/talk/coach-tools.js';

test('a show\'s buttons, said', () => {
  for (const [name, words] of Object.entries({ show_pause: ['暫停', '先暫停一下', '停一下', '等一下', '停下來'], show_resume: ['繼續', '好，繼續', '繼續吧', '開始', '接著演'], show_skip: ['跳過', '跳過表演', '我不想看了', '直接上課', '去做瑜伽'], show_photo: ['拍照', '幫我拍照', '拍張照片', '拍一張照片', '拍照吧'], show_faster: ['快一點', '快點', '講快一點'] }))
    for (const said of words) assert.equal(parseShowPhrase(said)?.name, name, said);
  for (const said of ['回地圖', '你好', '慢一點', '下一個動作', '停車場在哪', '我想從旁邊看教練', '拍手', '開始的時候是誰', '']) assert.equal(parseShowPhrase(said), null, said);
});

test('each does what its button does, and nothing outside a show', async () => {
  const { createShowSaid, SHOW_PAUSE } = await import('../src/flow/show-said.js'), log = []; let phase = 'show', ended = false, can = false;
  const said = createShowSaid({ phase: () => phase, player: { waitsForTap: false }, photo: { view: { get can() { return can; } }, press: w => log.push(w) }, game: () => ({ view: { ended, acting: false } }), pause: { hold: r => log.push('hold ' + r), release: r => log.push('release ' + r) }, dispatch: e => log.push(e.type), render() {} });
  assert.ok(said('show_pause')); assert.ok(said('show_resume')); assert.match(said('show_photo'), /鐵塔/); can = true; said('show_photo'); said('show_skip'); ended = true; said('show_skip'); assert.equal(said('show_faster'), null);
  assert.deepEqual(log, ['hold ' + SHOW_PAUSE, 'release ' + SHOW_PAUSE, 'take', 'skip', 'show-done']); phase = 'lesson'; assert.equal(said('show_pause'), null); assert.equal(log.length, 5); assert.equal(said('go_level'), null);
});

test('issue 2150: 「跳過」 that lands just after the show is over was the show\'s: the lesson keeps its first move', async () => {
  const { createShowSaid } = await import('../src/flow/show-said.js'), log = []; let t = 5000;
  const said = createShowSaid({ phase: () => 'lesson', now: () => t, player: {}, photo: {}, game: () => ({ view: {} }), pause: null, dispatch: e => log.push(e.type), render() {} });
  assert.equal(said('show_skip'), null, 'no show before it'); said.over(); t += 1500; assert.equal(said('show_skip'), '好，我們去上課。'); assert.equal(said('show_pause'), null, 'only 跳過'); t += 4000; assert.equal(said('show_skip'), null, 'later it is the lesson\'s'); assert.deepEqual(log, []);
});

test('issue 984: a choice or 「快一點」 said while the show is paused goes on with the show; it is not taken as talk', async () => {
  const { createShowSaid, SHOW_PAUSE } = await import('../src/flow/show-said.js'), log = []; let acting = false; const pause = { reasons: [SHOW_PAUSE], release: r => { log.push('release ' + r); pause.reasons = []; } };
  const said = createShowSaid({ phase: () => 'show', player: {}, photo: {}, game: () => ({ view: { acting, options: [{ index: 0, text: '還給他' }] }, choose: i => log.push('choose ' + i), hurry: () => log.push('hurry') }), pause, dispatch() {}, render() {} });
  assert.equal(said('show_choose', { said: '還給他' }), '好。'); acting = true; pause.reasons = [SHOW_PAUSE]; assert.equal(said('show_faster'), '好。');
  assert.deepEqual(log, ['release ' + SHOW_PAUSE, 'choose 0', 'release ' + SHOW_PAUSE, 'hurry']);
});

test('issue 987: the choices on the screen, said', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), cabin = ['✨ 換新玻璃（金幣3）', '🛏️ 掛厚毯子當窗簾（舒適↑但毯子沒了）', '🪵 冒雪撿木材（木材↑↑體溫↓）', '🪓 砍牆壁的木頭（木材↑↑↑但更冷）'].map((text, index) => ({ text, index })), coaches = ['Luna', '阿橘', '阿中'].map((text, index) => ({ text, index }));
  for (const [said, index] of [['第一個', 0], ['選第三個', 2], ['3號', 2], ['最後一個', 3], ['換新玻璃', 0], ['掛毯子', null], ['厚毯子', 1], ['撿木材', 2], ['我要砍牆壁', 3], ['第九個', null], ['你好', null], ['木', null]]) assert.equal(choiceSaid(said, cabin)?.index ?? null, index, said);
  for (const [said, index] of [['阿橘', 1], ['換阿橘', 1], ['我要阿中', 2], ['luna', 0], ['換成 Luna', 0], ['教練', null]]) assert.equal(choiceSaid(said, coaches)?.index ?? null, index, said);
  const { createShowSaid } = await import('../src/flow/show-said.js'), log = []; let phase = 'choose'; const wardrobe = { view: { options: [{ index: 0, text: 'Luna', lacks: '現在的教練' }, { index: 1, text: '阿橘' }] }, choose: i => log.push('coach ' + i) };
  const said = createShowSaid({ phase: () => phase, player: {}, photo: {}, game: () => ({ view: { acting: false, options: cabin }, choose: i => log.push('act ' + i) }), pause: { reasons: [], release() {} }, dispatch() {}, render() {}, wardrobe });
  assert.equal(said('show_choose', { said: '換阿橘' }), '好。'); assert.match(said('show_choose', { said: 'Luna' }), /現在的教練/); phase = 'show'; said('show_choose', { said: '撿木材' }); phase = 'lesson'; assert.equal(said('show_choose', { said: '第一個' }), null); assert.deepEqual(log, ['coach 1', 'act 2']);
});

test('issue 1978: 下一關 and 再一次 as people say them; the photo\'s own buttons, said, in the show and on the result page', async () => {
  const { parseLevelPhrase, parseShowPhrase, describeTool } = await import('../src/coach/talk/coach-tools.js'), { classifyUtterance } = await import('../src/coach/talk/voice-intents.js'), { createShowSaid } = await import('../src/flow/show-said.js');
  for (const t of ['下一關', '我要下一關', '我想去下一關', '帶我去下一關', '下一關好了']) assert.equal(parseLevelPhrase(t)?.name, 'next_level', t);
  for (const t of ['再一次', '再做一次', '再玩一次', '我要再來一次', '再來一遍']) { assert.equal(parseLevelPhrase(t)?.name, 'again_level', t); assert.equal(classifyUtterance(t), 'repeat', t); }
  assert.equal(parseShowPhrase('存照片').name, 'photo_save'); assert.equal(parseShowPhrase('幫我存照片').name, 'photo_save'); assert.equal(parseShowPhrase('關照片').name, 'photo_close'); assert.equal(describeTool({ name: 'photo_save' }), '存照片');
  let phase = 'result', view = { can: true, open: false }; const pressed = [], said = createShowSaid({ phase: () => phase, player: {}, photo: { get view() { return view; }, press: w => pressed.push(w) }, game: () => ({}), pause: null, dispatch() {}, render() {} });
  assert.match(said('show_photo'), /拍一張/); assert.equal(said('photo_save'), null, 'none open'); view = { can: true, open: true }; said('photo_save'); said('photo_close'); assert.deepEqual(pressed, ['take', 'save', 'close']);
  view = { can: false, open: false }; assert.equal(said('show_photo'), null); assert.equal(said('show_pause'), null); phase = 'show'; assert.match(said('show_photo'), /鐵塔/);
});

test('issue 1978: a story\'s plain answers and its ending, said: 「算」, 「還」, 「完成」', async () => {
  const { choiceSaid, parseShowPhrase } = await import('../src/coach/talk/coach-tools.js'), { createShowSaid } = await import('../src/flow/show-said.js'), brave = [{ text: '算，堅持就是勇敢' }, { text: '不算，要看為了什麼' }];
  assert.equal(choiceSaid('算', brave), brave[0]); assert.equal(choiceSaid('不算', brave), brave[1]); assert.equal(choiceSaid('我', brave), null); assert.equal(choiceSaid('還', [{ text: '還給他，欠的要還' }, { text: '不還，太危險了' }]).text, '還給他，欠的要還');
  let view = { ended: false }; const sent = [], said = createShowSaid({ phase: () => 'show', player: {}, photo: {}, game: () => ({ view }), pause: null, dispatch: e => sent.push(e.type), render() {} });
  assert.equal(parseShowPhrase('完成').name, 'show_end'); assert.equal(said('show_end'), null, 'not while it plays'); view = { ended: true }; assert.equal(said('show_end'), '好。'); assert.deepEqual(sent, ['show-done']);
});

test('issue 2074: 「你還嗎？」「算勇敢嗎？」 answered as people say it: 「不要還」「當然不還」「算勇敢」「不算勇敢」', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), give = [{ text: '還給他，欠的要還' }, { text: '不還，太危險了' }], brave = [{ text: '算，堅持就是勇敢' }, { text: '不算，還要想對不對' }], flee = [{ text: '不逃走' }, { text: '先做瑜伽暖身' }];
  for (const [options, answers] of [[give, { 當然要還: 0, 我會還: 0, 應該還: 0, 不要還: 1, 不會還: 1, 當然不還: 1, 我不會還: 1, 不應該還: 1, 不知道: null, 會: null }], [brave, { 算勇敢: 0, 我覺得算: 0, 不算勇敢: 1, 當然不算: 1, 不一定: null }], [flee, { 不要逃走: 0, 不會逃走: 0, 逃走: null }]])
    for (const [said, index] of Object.entries(answers)) assert.equal(choiceSaid(said, options), index == null ? null : options[index], said);
});
test('issue 2150: a choice said by its whole name is that one, though a longer name holds the same words; asked politely too', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), of = (...names) => names.map((text, index) => ({ text, index }));
  const block = of('我的字串', '房子的 ID', '公開的房子', '公開的字串'), made = of(...Array.from({ length: 11 }, (_, i) => `造型 ${i + 1}`)), send = of('① 說說想要的房子', '② 加一張照片', '③ 送出', '我的街區');
  for (const [list, said, want] of [[block, '我的字串', 0], [block, '公開的字串', 3], [made, '造型 1', 0], [made, '造型 11', 10], [send, '可以送出嗎', 2], [send, '能不能送出', 2], [send, '幫我送出', 2]]) assert.equal(choiceSaid(said, list)?.index, want, said);
  assert.equal(choiceSaid('可以', of('可以', '不行'))?.index, 0);
});

test('issue 2150: a choice named to refuse it or to ask about it is not chosen; the usual words before a choice are no hindrance', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), of = (...names) => names.map((text, index) => ({ text, index }));
  const coaches = of('Luna', '阿中', '阿橘'), pets = of('寵物 1', '寵物 2', '柴犬'), wallet = of('還給他', '不還，留著');
  for (const [list, said] of [[coaches, '不要換阿橘'], [coaches, '不要阿中'], [coaches, '阿橘是誰'], [pets, '不要放走寵物 1'], [pets, '別放走寵物 1'], [pets, '不要柴犬']]) assert.equal(choiceSaid(said, list), null, said);
  for (const [list, said, want] of [[coaches, '換阿橘', 2], [pets, '放走寵物 1', 0], [wallet, '我選擇還給他', 0], [wallet, '那就還給他吧', 0], [wallet, '好，還給他', 0], [wallet, '那不還', 1]]) assert.equal(choiceSaid(said, list)?.index, want, said);
});
test('issue 2150: a choice said with her name before it is the choice', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), options = [{ text: '阿中' }, { text: 'Luna' }, { text: '阿橘' }]; for (const [t, want] of [['教練，第一個', '阿中'], ['老師，第三個', '阿橘'], ['Luna，換阿橘', '阿橘'], ['Luna', 'Luna'], ['老師', undefined]]) assert.equal(choiceSaid(t, options)?.text, want, t);
});
test('issue 2150: where a name is a choice, it is one with 吧 or 好了 behind it too', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), options = [{ text: '阿中' }, { text: 'Luna' }, { text: '阿橘' }];
  for (const [t, want] of [['Luna吧', 'Luna'], ['Luna好了', 'Luna'], ['Luna就好', 'Luna'], ['Luna，阿中', '阿中'], ['Luna，第三個', '阿橘'], ['不要Luna', undefined]]) assert.equal(choiceSaid(t, options)?.text, want, t);
});
test('issue 2150: a show that stands still goes on with 「我回來了」; one that plays is told nothing', async () => {
  const { createShowSaid, SHOW_PAUSE } = await import('../src/flow/show-said.js'), pause = { reasons: [SHOW_PAUSE], release(r) { this.reasons = this.reasons.filter(x => x !== r); } };
  const said = createShowSaid({ phase: () => 'show', player: {}, photo: {}, game: () => ({}), pause, dispatch() {}, render() {} }); assert.equal(said('show_back'), '好，繼續。'); assert.deepEqual(pause.reasons, []); assert.equal(said('show_back'), null);
  assert.equal(parseShowPhrase('老師，繼續')?.name, 'show_resume');
});

test('issue 2150: a yes or a no to 「你還嗎？」 is a choice, and so are the words of a choice with some left out; a plain 「我不行了」 is none', async () => {
  const { choiceSaid } = await import('../src/coach/talk/coach-tools.js'), knife = [{ text: '還給他，欠的要還' }, { text: '不還，太危險了' }], brave = [{ text: '算，堅持就是勇敢' }, { text: '不算，亂衝不是勇敢' }], first = [{ text: '🧘 先做瑜伽暖身' }, { text: '直接聽故事' }];
  for (const t of ['不行', '不會', '不要', '不行，太危險了', '不可以還']) assert.equal(choiceSaid(t, knife), knife[1], t); for (const t of ['要', '還']) assert.equal(choiceSaid(t, knife), knife[0], t);
  for (const t of ['我不行了', '好', '我好累']) assert.equal(choiceSaid(t, knife), null, t); assert.equal(choiceSaid('是', brave), brave[0]); assert.equal(choiceSaid('不是', brave), brave[1]);
  assert.equal(choiceSaid('先暖身', first), first[0]); assert.equal(choiceSaid('不行', first), null, 'no yes or no asked');
  const pet = [{ text: '我的寵物' }, { text: '不帶寵物' }], end = [{ text: '不逃走' }, { text: '飲下毒芹' }]; assert.equal(choiceSaid('帶寵物', pet), null, 'the opposite'); assert.equal(choiceSaid('不帶寵物', pet), pet[1]); assert.equal(choiceSaid('要', end), null); assert.equal(choiceSaid('不要逃走', end), end[0]);
});
