import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alarming, howTheyAre, wellAgain, requestOf, classifyUtterance, respondToUtterance } from '../src/coach/talk/voice-intents.js';
import { reducePlayback } from '../src/coach/lesson/course.js';
const state = (extra={}) => ({ready:true,time:25,playing:true,speed:1,...extra});
const respond = (text,current=state(),extra={}) => respondToUtterance(text,{state:current,now:1000,...extra});
test('slow: step through 1.5x, 1x, 慢 2x, 慢 4x and stop at minimum speed', () => {
  let current=state({speed:1.5});
  for(const expected of [1,.5,.25]){const value=respond('慢一點',current);current=reducePlayback(current,value.action);assert.equal(current.speed,expected);}
  assert.equal(respond('慢一點',current).action,null);
});
test('repeat: restart current movement, preserving speed; at course end restart whole course', () => {
  let current=state({speed:.5});current=reducePlayback(current,respond('再一次',current).action);
  assert.equal(current.time,16);assert.equal(current.playing,true);assert.equal(current.speed,.5);
  current=state({time:90,playing:false});current=reducePlayback(current,respond('再一次',current).action);
  assert.equal(current.time,0);assert.equal(current.playing,true);
});
test('pause: repeated pause is idempotent and does not resume the lesson', () => {
  let current=state();current=reducePlayback(current,respond('暫停',current).action);
  assert.equal(current.playing,false);assert.equal(current.time,25);
  const again=respond('暫停',current);assert.equal(reducePlayback(current,again.action).playing,false);assert.match(again.reply,/不急/);
});
test('resume: repeated resume never pauses; completed lesson requires explicit repeat', () => {
  let current=state({playing:false});current=reducePlayback(current,respond('繼續',current).action);
  assert.equal(current.playing,true);assert.equal(respond('繼續',current).action,null);
  assert.equal(respond('繼續',state({time:90,playing:false})).action,null);
});
test('all four controls wait until model is ready and cannot bypass failed loading', () => {
  for(const text of ['慢一點','再一次','暫停','繼續'])assert.equal(respond(text,state({ready:false})).action,null);
});
test('recognition grammar accepts polite Mandarin and punctuation, rejects negation and mixed commands', () => {
  assert.equal(classifyUtterance('教練，請慢一點！'),'slow');
  assert.equal(classifyUtterance('可以继续吗'),'resume');
  for(const text of ['暫停然後繼續','導航說繼續直走','不要再一次','我剛才說了慢一點但是現在不要'])assert.equal(classifyUtterance(text),'unknown');
  assert.equal(respond('聽不懂的話').action,null);
});
test('course questions use current movement, next movement, remaining content time and instructions', () => {
  assert.match(respond('現在做什麼').reply,/左右側伸展/);
  assert.match(respond('下一個動作是什麼').reply,/展臂開胸/);
  assert.match(respond('還有多久').reply,/1分5秒/);
  assert.match(respond('怎麼做').reply,/雙臂/);
  for(const text of ['現在做什麼','下一個動作是什麼','還有多久','怎麼做'])assert.equal(respond(text).action,null);
});
test('pose questions use only fresh limited observations, never guess correctness or use images', () => {
  assert.match(respond('我做得對嗎').reply,/相機還沒開啟/);
  assert.match(respond('我的姿勢如何',state(),{pose:{active:true,valid:false}}).reply,/沒有穩定/);
  const pose={active:true,valid:true,updatedAt:500,message:'目前觀察到雙手高於頭部。'};
  assert.match(respond('我的姿勢如何',state(),{pose}).reply,/不代表整個動作正確/);
  assert.match(respond('我的姿勢如何',state(),{pose:{...pose,updatedAt:-2000}}).reply,/沒有穩定/);
});

test('natural arrival phrases greet without starting; ready is explicit consent to start and waiting stays paused',()=>{
 const paused=state({playing:false,time:0});assert.equal(respond('你好',paused).action,null);assert.match(respond('你好',paused).reply,/嗨/);
 assert.equal(respond('準備好了',paused).action.type,'play');assert.equal(respond('等一下',paused).action.type,'pause');
 assert.equal(respond('我還沒準備好了',paused).action,null);assert.equal(respond('不要開始',paused).action,null);
});
test('「速度恢復正常」 goes back to 1× without the AI',()=>{
 for(const text of ['速度恢復正常','恢復正常速度','正常速度','原速'])assert.equal(classifyUtterance(text),'normal',text);
 const r=respondToUtterance('速度恢復正常',{state:{ready:true,speed:.25,playing:true,time:0}});assert.deepEqual(r.action,{type:'speed',speed:1});
 assert.equal(respondToUtterance('正常速度',{state:{ready:true,speed:1,playing:true,time:0}}).action,null);
});

test('issue 376: sentences the Android test sent to the AI are fixed phrases now', async () => {
  const { respondToUtterance } = await import('../src/coach/talk/voice-intents.js');
  const { classifyControl } = await import('../src/coach/talk/voice-controls.js');
  const intent = t => respondToUtterance(t, { state: { playing: true }, pose: null, now: 0 }).intent;
  assert.equal(intent('太快了我跟不上'), 'slow');
  assert.equal(intent('我累了想休息一下'), 'pause');
  assert.equal(intent('好了我們繼續吧'), 'resume');
  assert.equal(intent('不要繼續'), 'pause');
  assert.deepEqual(classifyControl('我想從旁邊看教練'), { op: 'view', view: 'side' });
  assert.equal(classifyControl('今天天氣真好'), null);
});

test('issue 391: slow / pause / go on / a view are fixed phrases even when the AI controls the app', async () => {
  const { isFixedPhrase } = await import('../src/coach/talk/voice-panel.js');
  for (const t of ['太快了我跟不上', '我累了想休息一下', '好了我們繼續吧', '我想從旁邊看教練']) assert.ok(isFixedPhrase(t), t);
  for (const t of ['今天天氣真好', '進入瑜伽館']) assert.ok(!isFixedPhrase(t), t);
});

test('issue 406: on the map the fixed phrases run before the AI movement tools', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8');
  const play = src.slice(src.indexOf('function playText('), src.indexOf('function runPhrase('));
  assert.ok(play.indexOf('isFixedPhrase(text)') > 0 && play.indexOf('isFixedPhrase(text)') < play.indexOf('ai.tools(text)'));
});

test('the voice AI test (2026-12-14): sentences the rules know are never left to the AI', async () => {
  const { isFixedPhrase } = await import('../src/coach/talk/voice-panel.js');
  const { classifyControl } = await import('../src/coach/talk/voice-controls.js');
  for (const t of ['這速度我有點吃不消', '速度正常就好', '教練先不要講話', '這個動作我不想做', '我想換另一堂課', '你會做哪些事']) assert.ok(isFixedPhrase(t), t);
  assert.equal(classifyUtterance('這速度我有點吃不消'), 'slow');
  assert.equal(classifyControl('教練先不要講話')?.id, 'voice-stop');
  assert.equal(classifyControl('我想換另一堂課')?.op, 'course');
  for (const t of ['這個動作對腰好嗎', '今天天氣真好']) assert.ok(!isFixedPhrase(t), t);
});

test('the voice AI test, round 2 (2026-12-14): a rule-made command shows its plain phrase; 「我想只看自己」 is answered, not guessed', async () => {
  const { classifyControl, phraseOfCommand } = await import('../src/coach/talk/voice-controls.js');
  const { isFixedPhrase } = await import('../src/coach/talk/voice-panel.js');
  const shown = t => phraseOfCommand(classifyControl(t));
  assert.equal(shown('動作可以快一點嗎'), '快一點');
  assert.equal(shown('速度正常就好'), '一倍速');
  assert.equal(shown('這個動作我不想做'), '跳到下一個');
  assert.equal(shown('教練先不要講話'), '停止語音');
  assert.equal(shown('你會做哪些事'), '你會什麼');
  assert.equal(classifyControl('我想只看自己')?.op, 'say');
  assert.ok(isFixedPhrase('我想只看自己'), 'never sent to the AI');
});

test('issue 376: a course that is done says so whatever its number of movements, also when asked what comes next', () => {
  for (const text of ['現在做什麼', '接下來做什麼']) { const { reply, action } = respond(text, state({ time: 1e6, playing: false })); assert.match(reply, /這堂課的動作都做完了/, text); assert.doesNotMatch(reply, /三個/); assert.equal(action, null); }
});

test('issue 1970: in a room that takes a description, a command is the whole sentence, not a word in it', async () => {
  const { classifyControl } = await import('../src/coach/talk/voice-controls.js'), known = t => classifyUtterance(t, { exact: true }) !== 'unknown' || Boolean(classifyControl(t, Date.now(), { exact: true }));
  for (const t of ['湖邊可以休息的小木屋', '加一個休息區', '船跑太快了', '不要太吵的咖啡店', '可以從旁邊看海的房子', '球掉下來太慢了']) assert.equal(known(t), false, t);
  for (const t of ['安靜', '停止聆聽', '關閉相機', '回報問題', '暫停', '繼續', '慢一點']) assert.equal(known(t), true, t);
  const { readFileSync } = await import('node:fs'); assert.match(readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8'), /known:.{0,60}classifyUtterance\(text,\{exact:true\}\)/);
});

test('issue 1978: 「我做得對嗎」: what to move and which way; seen but between holds; not whole in the picture; the course done', async () => {
  const { respondToUtterance } = await import('../src/coach/talk/voice-intents.js'), { COURSE_DURATION } = await import('../src/coach/lesson/course.js'), pose = { active: true, valid: false, kind: 'info', message: '動作銜接中，停留時再比較。', updatedAt: 900 };
  const say = (p, time = 5) => respondToUtterance('我做得對嗎', { state: { ready: true, time, playing: true, speed: 1 }, pose: { ...pose, ...p }, now: 1000 }).reply;
  assert.equal(say({ valid: true, kind: 'hint', say: '左手抬高一點', message: '調整左手臂高度' }), '左手抬高一點。'); assert.match(say({ inFrame: true }), /看得到你/); assert.match(say({ kind: 'setup', message: '看不到雙腳：往後退一步' }), /往後退一步/); assert.match(say({}), /還沒有穩定/); assert.match(say({ inFrame: true, updatedAt: -9000 }), /還沒有穩定/, 'an old one');
  assert.match(say({ message: '展臂開胸做完：平均 96%　███', kind: 'observed' }, COURSE_DURATION), /^展臂開胸做完：平均 96%。$/); assert.match(say({}, COURSE_DURATION), /都做完了/);
});
test('issue 1985: the plain words for stop, start and go on, without the AI', () => {
  for (const t of ['停', '停下來', '停止', '等等', '等一等', '等我一下', '先等一下', '我不想做了', '不做了']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['開始吧', '我們開始吧', '可以開始了', '我要開始', '開始上課', '好，開始', '好了', '我休息好了', '休息夠了', '可以了']) assert.equal(classifyUtterance(t), 'resume', t);
  for (const t of ['不要開始', '夠了', '我想休息', '不要停', '好了嗎', '開始了嗎', '開始之前要做什麼', '這個動作我不想做']) assert.notEqual(classifyUtterance(t), 'resume', t);
  assert.notEqual(classifyUtterance('這個動作我不想做'), 'pause'); assert.equal(classifyUtterance('我想休息'), 'pause');
});
test('issue 1985: 「仙人掌手臂要注意什麼？」 (README) is answered without the AI, that movement or this one', () => {
  assert.match(respond('仙人掌手臂要注意什麼？').reply, /^仙人掌手臂。/); assert.match(respond('深蹲肌力要注意什麼').reply, /^深蹲肌力。/); assert.match(respond('這個動作要注意什麼').reply, /^左右側伸展。/);
  for (const t of ['現在做什麼', '動作要領']) assert.notEqual(classifyUtterance(t), 'unknown', t); // what she tells people to ask while the AI loads
});
test('issue 2012: the course is over: 「開始」 begins it anew, as she says it can', () => {
  const over = state({ time: 1e6, playing: false }); assert.equal(respond('開始', over).action.type, 'repeat'); assert.equal(respond('繼續', over).action, null);
});
test('issue 2012: a pain, dizziness or a fall, whichever words say it, stops the lesson; no pain, and what to do for one, does not', () => {
  for (const t of ['膝蓋痛', '腰好痛', '腰好痛怎麼練', '頭暈怎麼練', '抽筋了怎麼練', '這樣會痛嗎', '手腕疼', '頭暈', '我頭暈可以停嗎', '膝蓋痛沒辦法練', '我練到抽筋了', '膝蓋痛可以休息嗎', '腿抽筋可以停吗', '我膝蓋有點痛，可以繼續嗎', '膝蓋有點痛可以繼續嗎', '為什麼我的腰好痛', '我可能扭到了', '剛剛不會痛，現在好痛', '膝蓋不痛但是腰好痛', '我不太舒服', '我抽筋了可以繼續嗎', '頭暈可以繼續嗎', '剛剛扭到腳還能做嗎', '頭暈怎麼辦', '想吐', '腳抽筋了', '我扭到了', '我跌倒了', '喘不過氣', '我不舒服', '我膝蓋不能動很痛']) {
    const { reply, action } = respond(t, state({ playing: true })); assert.equal(action?.type, 'pause', t); assert.match(reply, /^先停下來。.*不要再練/, t);
  }
  for (const t of ['不痛', '不會痛', '膝蓋不痛了', '沒有很痛', '沒有不舒服', '沒有頭暈', '不是很痛', '沒有哪裡不舒服', '剛剛很痛，現在不痛了', '剛剛頭暈，現在好了，繼續', '我腰痛，適合做瑜伽嗎？', '肩膀痛，可以練什麼？', '拉筋會痛嗎', '月經痛可以做瑜伽嗎', '腰痛怎麼練', '膝蓋痛要怎麼練', '腰痛的時候怎麼練', '腰痛好了', '頭暈好多了', '腰痛適合做瑜伽嗎', '這個動作對腰痛好嗎', '膝蓋有點痛可以練什麼', '這樣會受傷嗎', '肩膀痛可以練什麼', '腰痛能做嗎', '怎麼避免受傷', '我會暈車']) assert.notEqual(classifyUtterance(t), 'pause', t);
  assert.match(respond('我累了', state({ playing: true })).reply, /再叫我繼續/, 'tired: she waits');
  for (const [t, told] of [['膝蓋痛', 'pause'], ['頭暈', 'pause'], ['受傷動物的醫院', 'unknown'], ['會讓人頭暈的高塔', 'unknown']]) assert.equal(classifyUtterance(t, { exact: true }), told, `建築公司: ${t}`);
});
test('issue 2012: more of the plain words in a lesson, without the AI: to stop, how many are left, which one it is', () => {
  for (const t of ['我不做了', '今天到這裡', '先這樣', '我去接電話', '等我十秒', '累死了', 'stop']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const [t, intent] of [['還要多久', 'remaining'], ['這是什麼動作', 'current'], ['這動作怎麼做', 'how'], ['示範一次', 'repeat'], ['速度調慢', 'slow'], ['要吸氣還是吐氣', 'breath'], ['start', 'resume'], ['第幾個動作', 'count'], ['等我變瘦', 'unknown']]) assert.equal(classifyUtterance(t), intent, t);
  assert.match(respond('還剩幾個動作').reply, /^這是第\d+個動作，總共\d+個。$/); assert.match(respond('還剩幾個動作', state({ time: 1e6, playing: false })).reply, /都做完了/);
});
test('issue 2050: the words she tells people to say, as people say them: 「我要暫停」「等一下喔」「Luna，慢一點啦」; what was waited for is over: 「休息好了繼續」', () => {
  const same = { pause: ['我要暫停', '等一下喔', '暫停啦', 'Luna，暫停', '那先暫停', '好，等一下', '欸，停一下', '我要停', '我不想做了啦'], slow: ['慢一點啦', '我想慢一點', 'Luna，慢一點'], repeat: ['我要再一次', '再一次啦'], normal: ['正常速度啦'],
    resume: ['繼續喔', '先開始吧', '休息好了繼續', '沒事了，繼續', '我回來了，繼續', '喝完了，我們繼續', '不痛了繼續'] };
  for (const [intent, list] of Object.entries(same)) for (const t of list) { assert.equal(classifyUtterance(t), intent, t); assert.equal(classifyUtterance(t, { exact: true }), 'unknown', `${t}: to 建築公司 it is no command`); }
  for (const t of ['先', '我要', '那好', '好啊', '好吧', '好耶', '停了嗎', '好了嗎', '我要做瑜伽', '我要去健身房', '等一下再繼續', '還沒好先不要繼續', '我喝個水再繼續']) assert.notEqual(classifyUtterance(t), 'resume', t);
  for (const t of ['先', '我要', '那好', '好啊', '好吧', '停了嗎', '我要做瑜伽', '我要去健身房']) assert.equal(classifyUtterance(t), 'unknown', t);
  assert.equal(respondToUtterance('等一下喔', { state: { playing: true, ready: true, time: 5, speed: 1 } }).action.type, 'pause');
});
test('issue 2055: what is still to come is a wait: 「我去上廁所，回來繼續」; back, it goes on: 「我回來了，繼續」', () => {
  for (const t of ['我去上廁所，回來繼續', '我去喝口水，喝完繼續', '我接個電話，講完繼續', '等我一下，好了繼續', '暫停一下，回來繼續', '先暫停，回來繼續', '我去開門，回來繼續']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['我回來了，繼續', '去完廁所回來了，繼續', '休息好了繼續', '喝完了，我們繼續']) assert.equal(classifyUtterance(t), 'resume', t);
});
test('issue 2066: rested, in any plain words, she goes on: 「我休息好了，開始吧」「我不累了，繼續」「我準備好了，開始」; what is still to come is a wait', () => {
  for (const t of ['我休息好了，開始吧', '休息完了，開始', '我不累了，繼續', '我不累了', '不用休息了，繼續', '不喘了，繼續', '我準備好了，開始吧', '準備好了，我們開始', '沒事了，開始吧', '回來了，開始', '暫停好了，繼續', '墊子鋪好了，開始']) assert.equal(classifyUtterance(t), 'resume', t);
  for (const t of ['好累喔，陪我聊聊天', '好累，我們聊聊天吧', '我累了，想說說話']) assert.equal(classifyUtterance(t), 'unknown', `${t}: talk, not a stop`); assert.equal(classifyUtterance('太累了，先停一下再聊'), 'pause');
  for (const t of ['今天不想做了', '我今天不想做了', '現在不想做了', '真的不想做了', '今天先這樣', '今天不練了', '今天不做了']) assert.equal(classifyUtterance(t), 'pause', t); assert.notEqual(classifyUtterance('今天不想做這個'), 'pause'); assert.notEqual(classifyUtterance('今天的天氣好嗎'), 'pause');
  for (const t of ['我累了', '累了，休息好了再繼續', '休息完再繼續', '等我好了再開始', '等我回來再繼續']) assert.equal(classifyUtterance(t), 'pause', t); assert.equal(classifyUtterance('什麼時候好了可以開始'), 'unknown');
});
test('issue 2074: 「…再開始」 waits as 「…再繼續」 does; 「我休息好了，再繼續吧」 goes on', () => {
  for (const t of ['休息完再開始', '休息好了再開始', '我回來再開始', '喝完再開始', '休息完再繼續']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['我休息好了，再繼續吧', '我回來了，再繼續吧', '墊子鋪好了，再開始吧']) assert.equal(classifyUtterance(t), 'resume', t);
});
test('issue 2150: slower, and slower again: 「再慢一點」 after 「慢一點」, asked in the ways people ask', () => {
  for (const t of ['慢一點', '再慢一點', '可以再慢一點嗎', '能不能慢一點', '動作慢一點', '慢一點點', '慢一些', '再慢點', '再慢', '慢動作', '再慢一点', '再慢一點吧']) assert.equal(classifyUtterance(t), 'slow', t);
  for (const t of ['不要再慢一點', '不用慢動作']) assert.notEqual(classifyUtterance(t), 'slow', t);
});
test('issue 2150: a question or a refusal with 「慢一點」 in it changes no speed', () => {
  for (const t of ['呼吸要慢一點嗎', '我是不是要慢一點', '吐氣要慢一點嗎', '為什麼要慢一點', '這是慢動作嗎', '不需要慢一點', '不想慢一點']) assert.notEqual(classifyUtterance(t), 'slow', t);
});
test('issue 2150: the polite words around a request come off; what is asked about the past is no request', () => {
  for (const [t, plain] of [['可以暫停一下嗎', '暫停'], ['能不能回地圖', '回地圖'], ['我們去健身房吧', '去健身房'], ['截圖喔', '截圖'], ['Luna，幫我打開相機好嗎？', '打開相機'], ['開始了嗎', ''], ['可以嗎', '']]) assert.equal(requestOf(t), plain, t);
  for (const [t, is] of [['重來', 'repeat'], ['這個動作再做一次', 'repeat'], ['還剩多久', 'remaining'], ['什麼時候結束', 'remaining'], ['這樣對嗎', 'pose'], ['看得到我嗎', 'pose']]) assert.equal(classifyUtterance(t), is, t);
});
test('issue 2150: 「我這樣做對嗎」 and its like ask how she stands now, without the AI; a command or small talk is read as before', () => {
  for (const t of ['我這樣做對嗎', '這樣做對嗎', '我做對了嗎', '這樣對不對', '我的動作正確嗎', '我哪裡做錯了', 'Luna 我這樣做對嗎？', '我姿勢標準嗎', '請問我這樣做對嗎', '那我這樣做對嗎', '我這個動作對嗎', '這個動作我做對了嗎', '我做錯了嗎', '我是不是做錯了', '我這樣OK嗎']) assert.equal(classifyUtterance(t), 'pose', t);
  for (const t of ['你好嗎', '這樣可以了', '你做得好嗎', '做好了嗎', '你站好了嗎', '我錯了', '暫停', '我做完了', '繼續', '我要換動作']) assert.notEqual(classifyUtterance(t), 'pose', t);
});

test('issue 2381: a shout to stop, or words that sound unwell, stop the course; talk of the speed, a move or a question does not', () => {
  for (const t of ['停停停', '停停', '停停停下來', '暫停暫停', '快停', '不想做了', '不想練了', '好痛好痛好痛', '救命救命救命', '喘不過來', '沒辦法呼吸', '我沒辦法呼吸了', '無法呼吸', '頭昏', '我頭好昏', '胸口好悶', '我不行了', '我快昏倒了', '我受不了了', '撐不住了', '好喘', '我快吐了', '不要不要不要', '我覺得不對勁', '我好喘可以慢一點嗎', '老師我覺得我的胸口好悶有點喘不過來可不可以先停一下']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['喘不過來', '沒辦法呼吸', '頭昏', '胸口好悶', '我快昏倒了']) assert.match(respondToUtterance(t, { state: { time: 0, ready: true, playing: true, speed: 1 } }).reply, /看醫生/, t);
  for (const t of ['我不行了', '我受不了了']) { const r = respondToUtterance(t, { state: { time: 0, ready: true, playing: true, speed: 1 } }); assert.match(r.reply, /不舒服嗎.*「沒事」/, t); assert.equal(r.action.type, 'pause'); }
  for (const [t, told] of [['太快了受不了', 'slow'], ['我受不了這速度', 'slow'], ['怎麼呼吸', 'breath'], ['要吐氣嗎', 'unknown'], ['站不穩怎麼辦', 'unknown'], ['想吐氣的時候', 'unknown'], ['這樣行不行', 'unknown'], ['這個動作我不想做', 'unknown'], ['頭不昏了', 'unknown'], ['心臟病可以做嗎', 'unknown'], ['心臟在哪一邊', 'unknown'], ['黃昏了', 'unknown'], ['這個很難受力', 'unknown'], ['不要停下來', 'unknown']]) assert.equal(classifyUtterance(t), told, t);
});
test('issue 2381: a fall, a knock, numbness, 「救我」 and every urgent way of saying stop stop the course; talk with the same words does not', () => {
  const reply = t => respondToUtterance(t, { state: { time: 0, ready: true, playing: true, speed: 1 } });
  for (const t of ['閃到腰了', '拉到筋了', '撞到頭了', '我滑倒了', '腳麻了', '天旋地轉', '不是很舒服', '喘不上氣', '不知道為什麼膝蓋痛', '救我', '救我救我救我', '抽筋抽筋抽筋']) { assert.equal(classifyUtterance(t), 'pause', t); assert.match(reply(t).reply, /看醫生/, t); }
  for (const t of ['趕快停', '快點停下來', '我要停', '我不想繼續了', '不能繼續了', '不要做了', '好累好累好累', '休息休息休息']) assert.equal(reply(t).action?.type, 'pause', t);
  for (const t of ['不要停', '別停', '停留多久', '要停多久', '什麼時候停', '這樣是不是很舒服', '拉筋會痛嗎', '腳麻煩抬高', '我沒有受傷', '不想做這個', '停止聆聽']) assert.equal(classifyUtterance(t), 'unknown', t);
  for (const t of ['膝蓋這裡好像傷到了', '我倒在地上', '我倒下來不能動了']) assert.ok(alarming(t) || classifyUtterance(t) === 'pause', t);
  for (const t of ['不要停', '別停', '不要停下來', '倒數', '吐氣', '停留', '等我倒個水喔', '腰痛適合做什麼動作', '不會痛', '你好漂亮']) assert.equal(alarming(t), false, t);
});
test('issue 2425, issue 2394: rested and on with the lesson, or no rest wanted, goes on; asked about, or not yet, she waits', () => {
  for (const t of ['休息夠了，繼續上課', '休息好了，繼續練習', '不休息了，繼續上課', '回來了，繼續上課', '休息夠了，上課吧', '不要休息', '不用休息', '不用休息了', '我不想休息']) assert.equal(classifyUtterance(t), 'resume', t);
  for (const t of ['要不要休息', '不用休息嗎', '還沒休息夠', '等一下休息夠了繼續上課', '我想休息', '不要繼續']) assert.equal(classifyUtterance(t), 'pause', t);
});
test('issue 2150: 「等一下，我還沒好」, 「我還沒準備好」, 「等等等」, 「我不要做了」 wait, as 「等一下」 does; what is asked or said of later does not', () => {
  for (const t of ['等一下，我還沒好', '等一下我還沒準備好', '欸等一下，我去拿毛巾', '等等，我手機倒了', '等一下有人按門鈴', '停一下，我站不好', '我還沒準備好', '我還沒好', '還沒好啦', '等等等', '等等等等', '等等等一下', '再等一下', '等我站好', '等我把手機放好', '讓我準備一下', '先不要開始', '還沒準備好，等一下再開始', '我不要做了', '不要做了']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['等一下好不好', '停一下好不好']) assert.equal(classifyUtterance(requestOf(t)), 'pause', t);
  for (const t of ['等一下要去哪', '等一下要做什麼', '等一下我們要去哪裡', '等一下我會不會痛', '等一下會做什麼動作', '我等等要上班', '還沒好嗎', '房子還沒好', '我還沒吃飯', '讓我看看', '等一下再去健身房', '停在這裡嗎', '不要停', '停車場在哪', '不要做這個']) assert.equal(classifyUtterance(t), 'unknown', t);
  for (const t of ['腿軟', '我腿軟了']) assert.equal(classifyUtterance(t), 'pause', t); assert.equal(classifyUtterance('大腿軟組織是什麼'), 'unknown');
  assert.equal(classifyUtterance('等一下，太快了'), 'slow'); assert.equal(classifyUtterance('我還沒準備好', { exact: true }), 'unknown', 'in a room that takes a description');
});
test('issue 2150: asked whether a move may hurt, or to hold longer, the lesson goes on and the question is answered; hurt without a word she knows still waits', () => {
  for (const t of ['這個動作會不會受傷', '這樣會不會傷膝蓋', '會不會拉傷', '這個會不會很痛', '會不會跌倒', '這樣不會受傷吧', '我不會倒', '停久一點', '再停久一點', '停太久了', '要停這麼久']) { assert.equal(alarming(t), false, t); assert.equal(classifyUtterance(t), 'unknown', t); }
  for (const t of ['膝蓋這裡好像傷到了', '我倒在地上', '傷膝蓋', '手機倒了', '好了停']) assert.ok(alarming(t), t);
});
test('issue 2150: 「等一下」 said last waits as well, 「休息完了」 and 「繼續做」 go on, 「暫停上課」 is no question of how one feels', () => {
  for (const t of ['外送來了等一下', '門鈴響了，等一下', '小孩在哭，等我一下喔', '手機沒電了等一下', '暫停上課', '暫停課程', '停止上課', '停止練習']) { assert.equal(classifyUtterance(t), 'pause', t); assert.equal(respondToUtterance(t, { state: { time: 0, ready: true, playing: true, speed: 1 } }).reply, '好，我等你。準備好再叫我繼續。', t); }
  for (const t of ['休息完了', '我休息完了', '繼續做', '繼續練', '我們繼續練吧', '開始做']) assert.equal(classifyUtterance(t), 'resume', t);
  for (const t of ['不用等一下', '為什麼要等一下', '要等一下嗎', '開始做什麼', '停止聆聽', '停止語音']) assert.equal(classifyUtterance(t), 'unknown', t);
  assert.equal(classifyUtterance('還沒休息完'), 'pause');
});

test('issue 2638: 「不要暫停」, 「先別暫停」 and 「取消暫停」 are to go on, 停電 is no stop; 「停住」 and 「暫停五分鐘」 are, and nobody is asked whether they are unwell', () => {
  for (const t of ['不要暫停', '先別暫停', '取消暫停', '不用暫停了']) assert.equal(classifyUtterance(t), 'resume', t);
  for (const t of ['停電了', '不要停', '別停']) { assert.notEqual(classifyUtterance(t), 'pause', t); assert.equal(alarming(t), false, t); }
  for (const t of ['停住', '暫停五分鐘', '停一下', '暫停10分鐘']) { assert.equal(classifyUtterance(t), 'pause', t); assert.doesNotMatch(respondToUtterance(t, { state: { ready: true, playing: true, time: 5, speed: 1 } }).reply, /不舒服/, t); }
});
test('issue 2640: whoever leaves is waited for; 「我回來了」, 「好」 and 「OK」 go on with a lesson that waits, and are nothing to one that plays', () => {
  for (const t of ['下課', '結束', '結束課程', '掰掰', '我要走了', '我去廁所', '有人來了', '電話響了', '給我一分鐘']) assert.equal(classifyUtterance(t), 'pause', t);
  assert.equal(classifyUtterance('什麼時候結束'), 'remaining'); const at = (playing, time = 5) => ({ state: { ready: true, playing, time, speed: 1 } });
  for (const t of ['我回來了', '好', 'OK', '來吧', '喝完水了', '恢復', '播放']) { assert.equal(respondToUtterance(t, at(false)).intent, 'resume', t); assert.equal(respondToUtterance(t, at(true)).intent, 'unknown', t); assert.equal(respondToUtterance(t, at(false, 0)).intent, 'unknown', `${t}: nothing has begun`); }
});
test('issue 2639: what is answered to 「你不舒服嗎？」', () => {
  for (const t of ['有', '對', '有點', '有一點', '很不舒服', '嗯']) assert.equal(howTheyAre(t), 'yes', t);
  for (const t of ['沒事了', '沒事', '不痛了', '我很好', '沒有', '還好', '沒事沒事', '沒事，謝謝', '還好還好', '沒事沒事啦']) assert.equal(howTheyAre(t), 'no', t);
  for (const t of ['繼續', '我膝蓋痛', '今天天氣很好', '有人來了']) assert.equal(howTheyAre(t), null, t);
});

test('issue 2150: a call for help, an earthquake or a fire, no air, no sight, and a goodbye stop the lesson', () => {
  const said = t => respondToUtterance(t, { state: { ready: true, playing: true, time: 5, speed: 1 } });
  for (const t of ['幫幫我', '誰來幫我', '我需要幫忙', '快來幫我', '我看不見了']) { assert.equal(said(t).action?.type, 'pause', t); assert.match(said(t).reply, /你不舒服嗎/, t); }
  for (const t of ['地震了', '失火了', '有地震']) { assert.equal(said(t).action?.type, 'pause', t); assert.match(said(t).reply, /注意安全/, t); }
  assert.match(said('我吸不到空氣').reply, /不要再練/); for (const t of ['再見', '我離開一下', '今天就到這裡']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['幫我換下一個動作', '幫我', '你可以幫我看姿勢嗎', '需要幫忙嗎', '地震的時候怎麼辦', '看不見你', '我看不清楚']) assert.notEqual(classifyUtterance(t), 'pause', t);
});
test('issue 2150: 「沒事了」, 「不痛了」 and 「好多了」 go on with a lesson that stands still, however long after her question; while it plays they are talk', () => {
  const at = playing => ({ state: { ready: true, playing, time: 5, speed: 1 } });
  for (const t of ['沒事', '沒事了', '我沒事了', '不痛了', '膝蓋不痛了', '不暈了', '好多了', '我現在好多了', '沒事沒事', '沒事了謝謝']) { assert.equal(wellAgain(t), true, t); assert.equal(respondToUtterance(t, at(false)).action?.type, 'play', t); assert.equal(respondToUtterance(t, at(true)).action, null, t); }
  for (const t of ['還是很痛', '不痛', '沒事做', '好多人', '膝蓋不痛但是腰好痛']) assert.equal(wellAgain(t), false, t);
});
test('issue 2612: what people in Taiwan do say in the middle of it stops the lesson; what only sounds like it does not', () => {
  for (const t of ['我要裂掉了', '我會被用斷啦', '人家破皮了', '我不能講話了', '蠻喘的，不太好呼吸', '整個呼吸不順暢', '沒辦法繼續了，這樣做起來太吃力了', '我沒有辦法蹲太久，對不起', '哦不行', '老師我死了', '我已經快要感覺不到自己的腿', '現在手沒有力', '我現在手快不行了', '教練，我要抽筋了', '腿在發抖', '我下不去，好痛']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['手機快不行了', '這樣有沒有力', '沒辦法繼續嗎', '怎麼呼吸比較順', '她的手為什麼沒有力', '好累喔', '太硬了', '呼吸順暢嗎']) assert.notEqual(classifyUtterance(t), t === '好累喔' ? '' : 'pause', t);
});
test('issue 2150: her name, or a cry, before the words changes nothing: 「老師我不行了」「教練地震了」 stop, 「老師，沒事了」 goes on; what is said of her does not', () => {
  for (const t of ['老師我不行了', 'Luna，我撐不住了', '天啊我受不了了', '媽呀受不了了', '老師快幫我', '教練我看不見了']) assert.match(respondToUtterance(t, { state: { ready: true, playing: true, time: 5, speed: 1 } }).reply, /你不舒服嗎/, t);
  assert.match(respondToUtterance('教練地震了', { state: { ready: true, playing: true, time: 5, speed: 1 } }).reply, /注意安全/);
  for (const t of ['老師，沒事了', '教練我好多了', 'Luna不痛了']) assert.equal(respondToUtterance(t, { state: { ready: true, playing: false, time: 5, speed: 1 } }).action?.type, 'play', t); assert.equal(howTheyAre('老師，沒事'), 'no');
  for (const t of ['教練動不了', '教練怪怪的', '老師看不到你', '老師好', '天啊']) assert.notEqual(classifyUtterance(t), 'pause', t); assert.equal(wellAgain('老師好'), false);
});
test('issue 2150: her name first, and then 「我回來了」, 「好」 or a worry about the own body: heard as without it', () => {
  for (const t of ['老師，我回來了', 'Luna，好', '教練，可以', 'Luna，來吧']) assert.equal(respondToUtterance(t, { state: { ready: true, playing: false, time: 5, speed: 1 } }).action?.type, 'play', t);
  for (const t of ['老師好', '我媽回來了']) assert.equal(respondToUtterance(t, { state: { ready: true, playing: false, time: 5, speed: 1 } }).action, null, t);
  for (const t of ['老師，我的腳好酸', '哎呀，我膝蓋卡卡的', 'Luna，我的腰好緊']) assert.equal(alarming(t), true, t); for (const t of ['老師的手好美', '老師，我腳踩好了嗎']) assert.equal(alarming(t), false, t);
});

test('issue 2150: who says 「我懷孕了」 or 「高血壓可以做嗎」 is told what this movement\'s own caution says of it, and that it can be left out', () => {
  const say = (t, time) => respondToUtterance(t, { state: { ready: true, playing: true, time, speed: 1 } });
  assert.match(say('高血壓可以做嗎', 5).reply, /高血壓：手放胸前.*先問醫師.*「跳過」/); assert.match(say('誰不能做', 5).reply, /肩頸傷/); assert.match(say('我懷孕了', 5).reply, /沒有特別寫到.*先問醫師/); assert.match(say('要注意什麼', 5).reply, /要小心：.*高血壓/);
  assert.equal(say('我懷孕了，肚子好痛', 5).action?.type, 'pause'); assert.equal(say('我膝蓋不好可以做嗎', 5).intent, 'caution'); assert.equal(say('膝蓋痛', 5).action?.type, 'pause');
  for (const t of ['高血壓可以練什麼', '今天天氣很好', '我沒有高血壓', '背不好看', '我懷孕了，先跳過', '我膝蓋不好我要停']) assert.notEqual(say(t, 5).intent, 'caution', t);
});

test('issue 2150: 「我腰不好」 gets the caution that is on the screen, whatever name it has there: 下背, 背傷, 椎間盤; an old injury is no pain now', async () => {
  const { useCourse } = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`); // the one the answers read
  for (const [id, said, words] of [['y1-fold', '我腰不好', /椎間盤/], ['y1-fold', '我背不好', /椎間盤/], ['y1-down-dog', '我手腕不好', /手腕不舒服/], ['y1-cobra', '我腰不好', /腰有壓迫感/], ['y1-triangle', '我脖子不好', /脖子/]]) {
    useCourse({ id: 'own', name: '我的', lessons: [id] }); try { assert.match(respondToUtterance(said, { state: { ready: true, playing: true, time: 3, speed: 1 } }).reply, words, `${id} ${said}`); } finally { useCourse(); } }
  assert.equal(respondToUtterance('我膝蓋有舊傷', { state: { ready: true, playing: true, time: 5, speed: 1 } }).intent, 'caution');
});

test('issue 2150: 「我膝蓋不好，慢一點」 slows down and tells the caution; asked whether slowly or for long is all right, only the caution', () => {
  const say = t => respondToUtterance(t, { state: { ready: true, playing: true, time: 5, speed: 1 } });
  const slow = say('我膝蓋不好，慢一點'); assert.equal(slow.intent, 'caution'); assert.deepEqual(slow.action, { type: 'speed', speed: .5 }); for (const t of ['我懷孕了可以慢一點嗎', '高血壓可以停留嗎']) { assert.equal(say(t).intent, 'caution', t); assert.equal(say(t).action, null, t); }
});
test('issue 2150: 「要注意什麼」 and 「動作要領」 are half a minute of speech at most, whom it may hurt first and 「有疼痛就馬上停」 last', async () => {
  const { useCourse, ALL_LESSONS } = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`);
  try { for (const l of Object.values(ALL_LESSONS)) { useCourse({ id: 'own', name: '我的', lessons: [l.id] }); for (const q of ['要注意什麼', '動作要領']) { const { reply } = respondToUtterance(q, { state: { ready: true, playing: true, time: 3, speed: 1 } }); assert.ok(reply.length <= 120, `${l.name} ${reply.length}`); assert.doesNotMatch(reply, /。；/, l.name); assert.match(reply, /馬上停。$/, l.name); } }
    useCourse({ id: 'own', name: '我的', lessons: ['y1-fold-flex'] }); assert.match(respondToUtterance('要注意什麼', { state: { ready: true, playing: true, time: 3, speed: 1 } }).reply, /^前彎柔軟度。要小心：高血壓/); } finally { useCourse(); }
});

test('issue 2150: 「我膝蓋不好要注意什麼」 is answered for the knee, and of the movement that is named; 「要注意什麼」 tells of the knee too', async () => {
  const { useCourse } = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`);
  try { useCourse({ id: 'own', name: '我的', lessons: ['lunge'] }); const say = t => respondToUtterance(t, { state: { ready: true, playing: true, time: 3, speed: 1 } });
    for (const t of ['我膝蓋不好要注意什麼', '要注意什麼', '有什麼要注意的', '注意事項']) assert.match(say(t).reply, /膝蓋有傷/, t); const other = say('高血壓做三角式要注意什麼').reply; assert.match(other, /^三角式：.*高血壓/); assert.doesNotMatch(other, /跳過/); assert.equal(say('膝蓋好痛要注意什麼').action?.type, 'pause');
  } finally { useCourse(); }
});
