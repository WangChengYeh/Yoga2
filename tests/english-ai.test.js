// The AI in English: what it is told is English, so that it answers in English; what the app shows of it too (docs/VOICE.md 「英文」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const V = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, at = f => import(`../src/${f}?v=${V}`); // the very modules the app has
const L = await at('devices/language/index.js'), { BOOKS } = await at('devices/language/en/index.js'), { localAIMessages, LocalCoachAI } = await at('coach/talk/local-ai.js');
const C = await at('coach/talk/voice-controls.js'), T = await at('coach/talk/coach-tools.js'), { validHintExplanation } = await at('coach/talk/hint-speech.js'), { ALL_LESSONS } = await at('courses/index.js'), { LESSONS, lessonStart } = await at('coach/lesson/course.js');
const HAN = /[\u3400-\u9fff]/, english = t => { L.learn(...BOOKS); t.after(() => L.learn(null)); }, all = messages => messages.map(m => m.content).join('\n');
const context = { human: { camera: 'active', fresh: true, scores: { inFrame: 6, match: 3, missing: ['左腳', '右腳'], worst: { advice: '左手抬高一點' } } }, coach: { ready: true }, interaction: { hint: { message: '請退後一點', valid: true } } };

test('issue 2833: in English every word the AI is given is English, in every pose and for every size of model', t => {
  english(t);
  for (const lesson of Object.values(ALL_LESSONS)) assert.ok(!HAN.test(L.tr(lesson.muscle || '')), lesson.id);
  LESSONS.forEach((lesson, i) => { for (const size of [1024, 2048, 4096, 16384]) {
    const said = all(localAIMessages('What does this work?', { time: lessonStart(i) + 5, playing: true, speed: 1 }, [{ role: 'user', content: 'hi' }], context, size));
    assert.ok(!HAN.test(said), `${lesson.id} ${size}: ${said.match(/.{0,40}[\u3400-\u9fff].{0,20}/)?.[0]}`);
  } });
  const said = all(localAIMessages('What does this work?', { time: 5 }, [], context, 2048));
  assert.match(said, /You are .*yoga teacher/); assert.match(said, /mainly works:/); assert.match(said, /English/);
  assert.match(all(localAIMessages('Can you see me?', { time: 5 }, [], context, 1024)), /the camera sees them now/);
});

test('issue 2833: in Chinese the AI is told what it was told before', () => {
  assert.match(all(localAIMessages('這練哪裡', { time: 5 }, [], context, 2048)), /你是瑜伽教練.*繁體中文/s);
  assert.match(C.aiCommandMessages('太快了')[0].content, /只輸出指令原文或「無」/); assert.match(T.toolMessages('跳舞')[0].content, /公分/);
});

test('issue 2833: a wish in English: the AI answers with a code, and the app knows what to do with it', t => {
  english(t); const [system, ...shots] = C.aiCommandMessages('it’s going too fast for me');
  assert.ok(!HAN.test(all([system, ...shots])), all([system, ...shots]).match(/.{0,30}[\u3400-\u9fff].{0,20}/)?.[0]);
  for (const [code, phrase] of C.AI_COMMANDS) { assert.ok(system.content.includes(`\n${code}: `), code); assert.equal(C.aiCommandPhrase(code), phrase); assert.equal(C.aiCommandPhrase(`${code}: yes`), phrase); }
  for (const none of ['none', 'None.', '“none”', 'I think you want a rest']) assert.equal(C.aiCommandPhrase(none), null, none);
  for (const m of shots.filter(m => m.role === 'assistant')) assert.ok(m.content === 'none' || C.aiCommandPhrase(m.content), m.content);
  for (const [said, how] of [['let’s go outside for a bit', 'run'], ['could we go out and play?', 'ask'], ['what yoga helps me sleep', 'answer'], ['I’m tired and just want to talk', 'answer']]) assert.equal(C.aiPickFor(said, '離開瑜伽館'), how, said);
});

test('issue 2833: moving the coach about in English: the examples are commands the app can carry out', t => {
  english(t); const messages = T.toolMessages('go over there');
  assert.ok(!HAN.test(all(messages))); for (const m of messages.filter(m => m.role === 'assistant')) assert.equal(Boolean(T.parseToolLines(m.content)?.length), m.content !== 'none', m.content);
});

test('issue 2833: what the app shows of what the AI understood is English', t => {
  english(t); const d = (name, a = {}) => T.describeTool({ name, arguments: a }), shown = [...C.AI_COMMANDS.map(c => c[1]), '慢一點', '一倍速', '暫停', '繼續', '重來', '離開瑜伽館', '進入瑜伽館'];
  for (const direction of ['forward', 'backward', 'left', 'right', 'north', 'south', 'east', 'west']) shown.push(d('walk', { direction, distance_cm: 120 }));
  for (const direction of ['north', 'south', 'east', 'west']) shown.push(d('face', { direction })); for (const direction of ['left', 'right']) shown.push(d('turn', { direction, degrees: 90 })); shown.push(d('jump', { times: 3 }), d('go_level', { number: 3 }), d('take_taxi'));
  for (const style of ['happy', 'arms', 'spin', 'strikeout', 'hit', 'homerun']) shown.push(d('dance', { style, seconds: 10 })); for (const action of ['closer', 'farther', 'front', 'side', 'back', 'overview']) shown.push(d('camera', { action }));
  for (const to of ['west', 'hill', 'east']) shown.push(d('take_taxi', { to })); for (const name of ['back_to_mat', 'leave_taxi', 'stop', 'back_to_practice', 'again_level', 'next_level', 'back_to_map', 'show_pause', 'show_resume', 'show_skip', 'show_photo']) shown.push(d(name));
  for (const s of shown) { assert.ok(!HAN.test(L.tr(s)), s); assert.ok(!HAN.test(L.tr(`你是要「${s}」嗎？說「對」就照做。`)), s); }
});

test('issue 2833: the hello and the explanation of a hint are asked for in English; an explanation that orders a movement is not said', async t => {
  english(t); const asked = [], ai = Object.create(LocalCoachAI.prototype); Object.assign(ai, { contextWindow: 2048, request: messages => { asked.push(all(messages)); return Promise.resolve('Hi.'); } });
  await ai.greet({ time: 0 }, context); assert.ok(asked.length && !HAN.test(asked[0]) && /Greet the person/.test(asked[0]), asked[0]);
  assert.equal(validHintExplanation('It looks like your knee is drifting inward a little.'), 'It looks like your knee is drifting inward a little.');
  for (const bad of ['Raise your left arm higher.', 'That pose is perfect!', 'Your knee is 30 degrees off.', 'This may hurt your back.', 'No']) assert.equal(validHintExplanation(bad), null, bad);
});
