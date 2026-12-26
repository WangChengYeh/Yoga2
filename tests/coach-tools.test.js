import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COACH_TOOLS, checkTool, parseToolLines, parseMovement, chineseNumber, replyFor, toolMessages, MAX_STEPS } from '../src/coach/talk/coach-tools.js';

const short = steps => steps?.map(s => [s.name, ...Object.values(s.arguments)].join(' '));

test('the tools are in MCP shape: name, description, JSON-schema input', () => {
  for (const tool of COACH_TOOLS) {
    assert.match(tool.name, /^[a-z_]+$/); assert.ok(tool.description.length > 4);
    assert.equal(tool.inputSchema.type, 'object'); assert.ok(tool.inputSchema.properties);
  }
  assert.deepEqual(COACH_TOOLS.map(t => t.name), ['walk', 'turn', 'face', 'jump', 'dance', 'camera', 'back_to_mat', 'stop', 'back_to_practice', 'take_taxi', 'leave_taxi', 'go_level', 'next_level', 'back_to_map']);
});

test('arguments are checked and clamped', () => {
  assert.deepEqual(checkTool('walk', { direction: 'east', distance_cm: 99999 }).arguments, { direction: 'east', distance_cm: 2000 });
  assert.deepEqual(checkTool('turn', { direction: 'left', degrees: 1 }).arguments, { direction: 'left', degrees: 5 });
  assert.equal(checkTool('walk', { direction: 'up', distance_cm: 10 }), null);
  assert.equal(checkTool('fly', {}), null);
  assert.equal(checkTool('jump', { times: 'many' }), null);
});

test('numbers in Chinese', () => {
  for (const [text, n] of [['九十', 90], ['一百二十', 120], ['兩', 2], ['十五', 15], ['三百', 300], ['35', 35], ['2.5', 2.5], ['半', .5], ['一千', 1000]]) assert.equal(chineseNumber(text), n, text);
  assert.equal(chineseNumber('很多'), null);
});

test('fixed phrases: walk, turn, face, jump, dance, back, stop', () => {
  const cases = [
    ['向左轉九十度', ['turn left 90']], ['往右轉', ['turn right 90']], ['向右轉半圈', ['turn right 180']], ['轉一圈', ['turn right 360']], ['旋轉', ['turn right 360']],
    ['向前走兩公尺', ['walk forward 200']], ['往後走五十公分', ['walk backward 50']], ['向東走三步', ['walk east 180']], ['往北走', ['walk north 100']],
    ['教練向左走30公分', ['walk left 30']], ['後退', ['walk backward 100']], ['往你的右手邊走五十公分', ['walk right 50']], ['朝我這邊走過來一點', ['walk west 100']], ['過來', ['walk west 100']], ['往東邊走三公尺', ['walk east 300']], ['面向西邊', ['face west']],
    ['轉過去背對我', ['face east']], ['面對我', ['face west']], ['轉身', ['turn right 180']], ['靠我近一點', ['camera closer']], ['再近一點', ['camera closer']], ['鏡頭拉遠一點', ['camera farther']], ['從側面看', ['camera side']], ['跳三下', ['jump 3']], ['跳舞', ['dance happy 24']], ['來一段舞道吧', ['dance happy 24']], ['跳支轉圈的舞', ['dance spin 24']], ['回到瑜伽墊', ['back_to_mat']], ['可以迴到電子上了', ['back_to_mat']], ['從側麵看', ['camera side']], ['停下來', ['stop']],
    ['俯瞰街景', ['camera overview']], ['鳥瞰小鎮', ['camera overview']], ['看全景', ['camera overview']], ['我要俯瞰', ['camera overview']],
    ['向前走一公尺然後向左轉九十度', ['walk forward 100', 'turn left 90']],
    ['向左轉 90度 ，然後往前走兩公呎。', ['turn left 90', 'walk forward 200']],
  ];
  for (const [text, want] of cases) assert.deepEqual(short(parseMovement(text)), want, text);
  for (const text of ['不要跳舞了好不好啊','慢一點', '今天天氣真好', '手臂要舉多高', '向左轉的動作要注意什麼呢我想知道']) assert.equal(parseMovement(text), null, text);
});

test('the AI answer: short lines, at most 3 steps, unclear parts dropped', () => {
  assert.deepEqual(short(parseToolLines('walk forward 120')), ['walk forward 120']);
  assert.deepEqual(short(parseToolLines('turn right 360; jump 3')), ['turn right 360', 'jump 3']);
  assert.deepEqual(short(parseToolLines('walk east 300；dance spin 8\nback_to_mat; stop')), ['walk east 300', 'dance spin 8', 'back_to_mat']);
  assert.deepEqual(short(parseToolLines('「turn left 45」')), ['turn left 45']);
  assert.deepEqual(short(parseToolLines('camera closer')), ['camera closer']);
  assert.deepEqual(short(parseToolLines('camera overview')), ['camera overview']);
  assert.deepEqual(parseToolLines('無'), []);
  assert.deepEqual(parseToolLines('walk up 10'), []);
  assert.equal(parseToolLines('jump 1; jump 1; jump 1; jump 1').length, MAX_STEPS);
});

test('what the coach says back names her own left and right', () => {
  assert.equal(replyFor(parseMovement('向左轉九十度')), '好，向我的左邊轉 90 度。');
  assert.equal(replyFor(parseMovement('向前走兩公尺然後跳三下')), '好，向前走 2 公尺，再跳 3 下。');
  const messages = toolMessages('往前走');
  assert.equal(messages.at(-1).content, '往前走'); assert.match(messages[0].content, /walk 方向 公分/);
});
test('the AI can end 娛樂模式: back_to_practice', () => {
  assert.deepEqual(short(parseToolLines('back_to_practice')), ['back_to_practice']);
  assert.match(toolMessages('好了我們回去練習')[0].content, /back_to_practice/);
});

test('the levels: fixed phrases and the AI lines for 第 N 關, 下一關, 回地圖, 再一次', async () => {
  const { parseLevelPhrase, parseToolLines } = await import('../src/coach/talk/coach-tools.js');
  const name = t => { const s = parseLevelPhrase(t); return s && [s.name, s.arguments.number ?? null]; };
  assert.deepEqual(name('第二關'), ['go_level', 2]); assert.deepEqual(name('去第 3 关'), ['go_level', 3]); assert.deepEqual(name('玩第十二關吧'), ['go_level', 12]);
  assert.deepEqual(name('下一關'), ['next_level', null]); assert.deepEqual(name('進去'), ['next_level', null]);
  assert.deepEqual(name('回地圖'), ['back_to_map', null]); assert.deepEqual(name('回到关卡地图'), ['back_to_map', null]);
  for (const said of ['去地圖', '去小鎮', '打開地圖', '我要去小鎮', '回小鎮']) assert.deepEqual(name(said), ['back_to_map', null], said);
  assert.deepEqual(name('再一次'), ['again_level', null]);
  for (const other of ['往前走兩公尺', '跳舞', '第二個動作', '下一個動作', '暫停']) assert.equal(parseLevelPhrase(other), null, other);
  // By name (「用語音到哪館」), and 「離開」 alone.
  const levels = [{ number: 1, name: '瑜伽館' }, { number: 2, name: '看房' }, { number: 3, name: '沙灘排球' }, { number: 5, name: '健身房' }, { number: 6, name: '夜市格鬥' }, { number: 7, name: '擂台摔角' }];
  const byName = t => { const s = parseLevelPhrase(t, levels); return s && [s.name, s.arguments.number ?? null]; };
  assert.deepEqual(byName('去健身房'), ['go_level', 5]); assert.deepEqual(byName('到看房'), ['go_level', 2]); assert.deepEqual(byName('帶我去沙灘'), ['go_level', 3]);
  assert.deepEqual(byName('我想去擂台'), ['go_level', 7]); assert.deepEqual(byName('去夜市吧'), ['go_level', 6]); assert.deepEqual(byName('去健身館'), ['go_level', 5]);
  assert.deepEqual(byName('離開'), ['back_to_map', null]); assert.deepEqual(byName('出去吧'), ['back_to_map', null]);
  assert.equal(byName('去瑜伽館'), null); assert.equal(byName('去火星'), null); assert.deepEqual(byName('去第 3 關'), ['go_level', 3]);
  assert.deepEqual(parseToolLines('go_level 2').map(s => [s.name, s.arguments]), [['go_level', { number: 2 }]]);
  assert.deepEqual(parseToolLines('next_level; back_to_map').map(s => s.name), ['next_level', 'back_to_map']);
});
test('issue 2055: a show hears 「等一下喔」「Luna，暫停」「繼續啦」 as it hears 「暫停」', async () => {
  const { parseShowPhrase } = await import('../src/coach/talk/coach-tools.js'), of = t => parseShowPhrase(t)?.name ?? null;
  for (const t of ['等一下喔', '暫停喔', 'Luna，暫停', '那先暫停', '等我一下', '欸，停一下']) assert.equal(of(t), 'show_pause', t); assert.equal(of('繼續啦'), 'show_resume'); assert.equal(of('跳過啦'), 'show_skip'); for (const t of ['那', '好了', '我要看', 'Luna']) assert.equal(of(t), null, t);
});
test('issue 2424: 「面向我」 and 「過來」 are the same way for the fixed phrases, for what the AI is told, and for its test sentences', async () => {
  const { TO_PERSON, FROM_PERSON } = await import('../src/coach/talk/coach-tools.js'), { COMPASS } = await import('../src/coach/roam/play-motion.js');
  assert.equal(COMPASS[TO_PERSON], 0, 'she faces the person at first'); assert.equal(COMPASS[FROM_PERSON], Math.PI);
  for (const t of ['轉身面向我', '面對我', '轉過來看著我', '看我這邊']) assert.deepEqual(parseMovement(t), [checkTool('face', { direction: TO_PERSON })], t);
  for (const t of ['過來我這邊', '走過來我這邊', '朝我走過來']) assert.deepEqual(parseMovement(t), [checkTool('walk', { direction: TO_PERSON, distance_cm: 100 })], t);
  const told = toolMessages('你好'), shot = said => told[told.findIndex(m => m.content === said) + 1].content;
  assert.match(told[0].content, new RegExp(`使用者在西邊.*面對我[^＝]*＝face ${TO_PERSON}，背對我＝face ${FROM_PERSON}，朝我走過來[^＝]*＝walk ${TO_PERSON}，離我遠一點＝walk ${FROM_PERSON}`));
  assert.deepEqual(parseToolLines(shot('轉過來看著我')), parseMovement('轉過來看著我'));
  const { cases } = JSON.parse(readFileSync(new URL('./voice-ai/play-cases.json', import.meta.url), 'utf8')), wants = said => [cases.find(c => c.text === said).expect].flat();
  assert.deepEqual(wants('轉過去背對我'), [replyFor(parseMovement('背對我')).slice(2, -1)]); for (const w of wants('朝我這邊走過來一點')) assert.match(w, /^向西走/);
});

test('issue 2644: a dance is as long as was said, or longer when 「久一點」 is; when nobody says, all six moves of every dance are in it', async () => {
  const { danceTime } = await import('../src/devices/sound-out/dance-time.js'), secs = t => parseMovement(t)?.[0]?.arguments.seconds;
  assert.deepEqual(['跳舞三十秒', '跳舞十五秒', '全壘打舞二十秒', '跳舞一分鐘', '跳久一點', '跳舞久一點'].map(secs), [30, 15, 20, 30, 30, 30]); assert.ok(secs('跳舞') < secs('跳久一點'));
  for (const style of ['happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun']) assert.equal(new Set(danceTime(style, secs('跳舞')).parts.map(p => p.name.replace('~', '')).filter(n => !['fill', 'end'].includes(n))).size, 6, style);
  assert.equal(parseMovement('跳三下')[0].name, 'jump');
});
