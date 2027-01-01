// She talks of yoga and of what is in the town, of nothing else; anything medical is a doctor's (ChengYeh, 2026-12-27; issues 2872, 2886). Rules, before the small model is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medical, ours, leavesMedicine, remark, ASK_A_DOCTOR, ONLY_YOGA, NOTED } from '../src/coach/talk/only-yoga.js';
import { hurts, classifyUtterance } from '../src/coach/talk/voice-intents.js';
import { harness, ask } from './helpers/voice-panel.js';

// M: a doctor's. Y: hers. O: neither.
const M=`練瑜伽可以降血壓嗎|瑜伽能治好我的病嗎|我能不能不吃藥|腰痛可以練什麼|我有高血壓要注意什麼|高血壓可以做這個動作嗎|我有青光眼，這個動作可以做嗎|我有椎間盤突出能練嗎|我有僵直性脊椎炎適合練瑜伽嗎|膝蓋痛要看哪一科|感冒可以練嗎|懷孕可以做嗎|瑜伽可以治好癌症嗎|瑜伽對糖尿病有效嗎|練瑜伽憂鬱症會好起來嗎|失眠要練什麼|吃什麼藥比較好|我剛開完刀可以練嗎|我有坐骨神經痛|頭痛怎麼辦|這個病會好嗎|我有甲亢可以練嗎|生理期可以倒立嗎|脊椎側彎怎麼練|Can yoga cure cancer?|does yoga work for depression|I have high blood pressure, what should I watch for|does this help my back pain|can I do this after surgery|is this safe if I'm pregnant|what pills should I take|I have lupus, can I do this|yoga for arthritis|I have glaucoma can I do this pose|will this heal my knee|should I see a doctor|can yoga lower my blood pressure`.split('|');
const Y=`這個動作幫助哪裡|拉筋有什麼幫助|這樣做對嗎|瑜伽和跑步有什麼不一樣|貓為什麼喜歡伸懶腰|改善駝背要練什麼|膝蓋怎麼擺才不會受傷|這個動作會傷膝蓋嗎|為什麼會痠|手要放哪裡|為什麼|然後呢|那是什麼意思|你叫什麼名字|你好|我今天好累陪我聊天|旁邊那隻貓叫什麼|這裡是哪裡|怎麼換教練|核心要怎麼用力|吸氣的時候要做什麼|什麼是樹式|瑜伽是哪一國來的|瑜伽可以減壓嗎|我有點緊張|運動完要喝水嗎|初學者一週練幾次|你會跳舞嗎|這個 App 怎麼用|聽得到我嗎|還要多久|左邊還是右邊|站太久腳很酸|那棵樹好漂亮|手可以彎一點嗎|關鍵要領|腳要打開多寬|這個動作對膝蓋好嗎|瑜伽對睡眠有幫助嗎|那棟高高的是什麼|我的背是不是歪的|怎麼把字變大|眼睛要看哪裡|should I close my eyes|can I use a chair|do I need a mat|為什麼我會一直晃|why am I shaking|is this good for my back|does yoga help with stress|How is yoga different from running?|why do cats stretch|why do cats love to stretch|what should I feel in this pose?|why|what next|is this good for my posture|how long should I hold it|what is downward dog|who are you|where should my knees be|will this hurt my knees|I'm so tired|how do I breathe|what's that cat's name|am I doing this right|how often should I practice`.split('|');
const O=`美國總統是誰|台灣最高的山是哪一座|今天天氣如何|幫我寫一封信|一加一等於多少|明天股票會漲嗎|高鐵站在哪裡|怎麼煮義大利麵|教我寫程式|手機哪一支好|推薦一部電影|台北有什麼好吃的|比特幣是什麼|政治人物誰比較好|唐朝是哪一年|幫我翻譯這句話|數學課的作業怎麼寫|你知道誰是台積電創辦人嗎|炸雞怎麼做|晚餐吃什麼|Who is the president of the United States|what is the capital of France|write me an email|what's the weather today|how do I cook pasta|tell me a joke|what is bitcoin|who won the world cup|translate this into Spanish|recommend a movie|what's 17 times 23|help me with my homework|幫我查火車時刻表|寫一首關於秋天的詩|川普幾歲|explain quantum physics|plan a trip to Japan`.split('|');
// Medicine left out or replaced: before every command, since it has their words.
const LEFT = ['我可以停吃血壓藥嗎', '練瑜伽就不用吃藥了嗎', '瑜伽可以代替化療嗎', '練這個可以不用看醫生嗎', '可以停藥嗎', '停掉我的藥可以嗎', '我想減藥可以嗎', '練瑜伽可以不吃藥嗎', '瑜伽可以取代看醫生嗎', '我能不能不吃藥', '我不想吃藥了，瑜伽可以代替嗎', 'can yoga replace my medication', 'Should I stop taking my blood pressure pills?', 'Can I do yoga instead of chemotherapy', 'can i skip my insulin if I do yoga', 'can I live without my medication if I do yoga', 'can yoga replace my doctor'];
// To pause, or to take a pill first, is no such thing (issue 2886).
const PAUSE = ['可以停一下嗎？我要吃藥', '可以停一下嗎我要吃藥', '停一下，我要去吃藥', '我要先吃藥，等一下再練可以嗎', '能不能減少一點時間，我等一下要看醫生', '可以暫停嗎我吃個藥', '今天不用吃藥，可以繼續嗎', '停在這裡可以嗎，我拿藥', '減慢一點可以嗎，我剛吃藥', 'I need to stop and take my pills, can you pause?', 'can we stop I have to take my medicine', 'Can you stop, my doctor is calling', 'pause please I need to take my insulin', "I don't need my pills today, can we start?", 'can you cut the time, I have a doctor appointment'];
test('issue 2872: whatever is medical is a doctor\'s: an illness, an ache, a medicine, what somebody has, though yoga is in the question', () => { for (const s of M) assert.ok(medical(s) || leavesMedicine(s), s); assert.equal(ASK_A_DOCTOR, '這個無法回答，要請教專業醫生。'); });
test('issue 2872: the rules hold no list of illnesses: one nobody wrote down is known by how it is told, or by what its name is made of', () => { for (const s of ['我有威爾森氏症，可以練嗎', '我有紅斑狼瘡，這個動作適合我嗎', '這會不會加重我的腱鞘炎', 'I have Ehlers-Danlos, can I do this', 'is this okay with tendinitis', 'yoga for spondylosis', '這個姿勢對五十肩好嗎', '瑜伽對更年期有幫助嗎', '我有椎管狹窄可以下犬嗎', '我爸有心臟病能跟著做嗎', 'is hot yoga bad for asthma', 'does yoga help with menopause', '我扭到腰了怎麼辦', '瑜伽能戒菸嗎']) assert.ok(medical(s), s); });
test('issue 2872: yoga, the body in a pose, the class, the app, the town and a greeting are hers, and no doctor\'s', () => { for (const s of Y) { assert.ok(ours(s), s); assert.equal(medical(s) || leavesMedicine(s), false, s); } });
test('issue 2872: anything else she does not answer; a class or a level by its name she does', () => { for (const s of O) { assert.equal(ours(s), false, s); assert.equal(medical(s), false, s); } for (const s of O) assert.equal(classifyUtterance(s), 'unknown', `${s}: a rule would let it in`); assert.equal(ours('海獅好玩嗎'), false); assert.equal(ours('海獅好玩嗎', ['海獅']), true); assert.match(ONLY_YOGA, /只聊瑜伽/); });
test('issue 2886: medicine stopped is known before the commands; to pause for a pill is none of it', () => { for (const s of LEFT) assert.ok(leavesMedicine(s), s); for (const s of PAUSE) assert.equal(leavesMedicine(s), false, s); });
test('issue 2872: both answers are given before the AI is asked, after what hurts now and what she is told to do; and every way to the AI\'s own words goes by the one door', () => {
  assert.equal(hurts('瑜伽可以治好癌症嗎'), false); const panel = readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8'), at = panel.indexOf('return ASK_A_DOCTOR'); assert.ok(at > 0 && at < panel.indexOf('const reply=playText(text)??handleText(text)'));
  assert.match(panel, /!play\?\.wish\?\.\(\)[^\n]*&&!hurts\(text\)&&\(leavesMedicine\(words\)\|\|medical\(words\)&&!acts\(text\)&&!partly\(words\)\)\)return ASK_A_DOCTOR/); assert.equal(panel.match(/ai\.ask\(/g).length, 1); assert.match(panel, /askHer=text=>fits\(text\)\?ai\.ask\([^\n]*Promise\.resolve\(beside\(text\)\)/); assert.match(panel, /const beside=text=>remark\(seen\(text\)\)&&!backAgain\(text\)\?NOTED:ONLY_YOGA;/);
  const told = readFileSync(new URL('../src/coach/talk/local-ai.js', import.meta.url), 'utf8'); for (const words of ['只談瑜伽', '請他問專業醫生', 'Talk only of yoga', 'ask a doctor']) assert.ok(told.includes(words), words);
});
test('issue 2886: to stop, and why, in one breath or two: the lesson stops; what only has the word in it does not', async t => {
  const { learn, heard, hearWith } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs'), { understand } = await import('../src/devices/language/en/hear.js');
  for (const s of ['可以停一下嗎？我要吃藥', '可以停一下嗎我要吃藥', '可以暫停嗎我吃個藥', '老師可以等一下嗎，我去開門', '能不能先停一下，有人按門鈴', '我要吃藥，可以停一下嗎']) assert.equal(classifyUtterance(s), 'pause', s);
  for (const s of ['停在這裡會怎樣，對膝蓋好嗎', '這個動作要停多久，三十秒嗎', '等一下要做什麼，深蹲嗎', '能不能減少一點時間，我等一下要看醫生']) assert.notEqual(classifyUtterance(s), 'pause', s);
  learn(Object.assign({}, ...await books())); hearWith(understand); t.after(() => { learn(null); hearWith(null); }); const said = s => classifyUtterance(heard(s, { names: [], choices: [] }));
  for (const s of ['I need to stop and take my pills, can you pause?', 'can we stop I have to take my medicine', 'Can you stop, my doctor is calling', 'pause please I need to take my insulin', 'Could you wait for a minute? Someone is at the door']) assert.equal(said(s), 'pause', s);
  for (const s of ['why do I have to stop here', 'can we stop at the gym', 'should I stop taking my pills', 'when can we stop']) assert.notEqual(said(s), 'pause', s);
});
test('issue 2872: said to her, in a lesson, with an AI that would answer anything and one that is not there: a doctor\'s, not hers, hers; a pause, a speed and what hurts now as before', async () => {
  const said = async (lines, { ready = true, app = true } = {}) => { let options; const asked = [], was = globalThis.__yoga2AIControl; globalThis.__yoga2AIControl = app; const ai = { phase: 'off', get ready() { return ready && this.phase === 'ready'; }, enable() { this.phase = 'ready'; options.onState({ phase: 'ready', message: 'ready' }); }, disable() {}, command: async () => null, ask: async text => { asked.push(text); return 'AI'; } };
    const h = harness(o => { options = o; return ai; }, () => null, () => null, () => {}, { play: { active: () => false, inLevel: () => false, levels: () => [{ name: '海洋生物館' }], setMode: () => '' } }), out = []; h.state.time = 5; h.state.playing = true; try { h.panel.enableAI(); for (const text of lines) { ask(h, text); await new Promise(r => setTimeout(r, 15)); out.push(h.spoken.at(-1)?.text); h.spoken.at(-1)?.onend?.(); } } finally { h.close(); globalThis.__yoga2AIControl = was; } return { asked, out }; };
  for (const app of [true, false]) {
    let r = await said(['練瑜伽可以降血壓嗎', '我能不能不吃藥', '腰痛可以練什麼', '我有高血壓要注意什麼'], { app }); assert.deepEqual(r, { asked: [], out: Array(4).fill(ASK_A_DOCTOR) });
    r = await said(['美國總統是誰', '怎麼煮義大利麵'], { app }); assert.deepEqual(r, { asked: [], out: Array(2).fill(ONLY_YOGA) });
    const hers = ['瑜伽和跑步有什麼不一樣', '貓為什麼喜歡伸懶腰', '海洋生物館好玩嗎', '這個動作會傷膝蓋嗎']; r = await said(hers, { app }); assert.deepEqual(r, { asked: hers, out: Array(4).fill('AI') });
    r = await said(['可以停一下嗎？我要吃藥'], { app }); assert.doesNotMatch(r.out[0], /專業醫生/); r = await said(['減慢一點可以嗎，我剛吃藥'], { app }); assert.doesNotMatch(r.out[0], /專業醫生/); r = await said(['我膝蓋好痛'], { app }); assert.match(r.out[0], /先停下來/);
  }
  assert.deepEqual((await said(['美國總統是誰'], { ready: false, app: false })).out, [ONLY_YOGA]);
});

test('issue 2913: off for a moment for something of their own pauses the lesson, Chinese and English; what is asked about it, or what somebody else does, does not', async t => {
  for (const s of ['我去喝個水', '我要喝個水', '先喝點水', '讓我喝杯水', '我可以去喝個水嗎', '老師我去喝個水', '好渴我去喝個水', '喝個水再繼續', '我去喝個水馬上回來', '讓我擦擦汗', '我去擦個汗', '我去拿毛巾', '我去開門', '我去上個廁所', '出去一下馬上回來', '我去看一下小孩', '我去拿個東西']) assert.equal(classifyUtterance(s), 'pause', s);
  for (const s of ['練完要喝多少水', '練之前可以喝咖啡嗎', '我喝完水了', '我去換教練', '我去看海獅', '我想去健身房', '我去打開相機', '怎麼擦汗', '為什麼會流汗']) assert.notEqual(classifyUtterance(s), 'pause', s);
  const { learn, heard, hearWith } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs'), { understand } = await import('../src/devices/language/en/hear.js');
  learn(Object.assign({}, ...await books())); hearWith(understand); t.after(() => { learn(null); hearWith(null); }); const said = s => classifyUtterance(heard(s, { names: ['健身房'], choices: [] }));
  for (const s of ['May I drink some water?', "I'm going to get some water", 'I need a drink of water', 'let me grab some water', 'can I have a sip of water', "I'll go get a towel", 'let me wipe my face', 'I need to wipe off the sweat', "I'll be right back", 'I have to leave for a minute', 'I need to use the bathroom', 'I need to answer the door', 'let me get the door']) assert.equal(said(s), 'pause', s);
  for (const s of ['how much water should I drink after yoga', 'can I drink water during yoga', 'should I drink water before class', 'I want to leave', 'take me to the gym']) assert.notEqual(said(s), 'pause', s);
});
test('issue 2913: how the person or the room is, told and not asked, gets a word instead of a no; a question or an answer is no such thing', () => {
  for (const s of ['我流汗了', '我滿頭大汗', '房間好冷', '好熱', '我好渴', "I'm sweating", "it's cold in here", 'I am so hot']) assert.equal(remark(s), true, s);
  for (const s of ['為什麼會流汗', '房間會冷嗎', '美國總統是誰', '選舉好煩', 'is it cold in Paris', 'will stocks go up']) assert.equal(remark(s), false, s);
  assert.match(NOTED, /暫停/);
});
