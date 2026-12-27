// Chinese or English (the person, 2026-12-27: 「立刻做中英版讓使用者選」): docs/MODULES.md 「語言」, docs/RULES.md 「中英文」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { books, missing, STILL, textsOf } from '../scripts/english-check.mjs';
import { drawInEnglish, english, learn, sourceText, tr, untranslated, watchPage } from '../src/devices/language/index.js';

test('issue 2830: every Chinese text of the app has its English', async () => {
  const none = await missing();
  assert.deepEqual(none.map(m => `${m.file}:${m.line} ${m.text}`), [], 'write the English in src/devices/language/en/ in the same change (docs/RULES.md 「中英文」)');
  assert.deepEqual(STILL.filter(f => !existsSync(`src/${f}`)), [], 'a file that is gone');
});

test('issue 2830: the English has no Chinese in it, keeps every number the Chinese has, and says each thing once', async () => {
  const wrong = [], holes = t => [...new Set([...t.matchAll(/\{(\d+)[^}]*\}/g)].map(m => m[1]))].sort().join();
  for (const book of await books()) for (const [zh, en] of Object.entries(book)) { if (/[\u3000-\u303f\u3400-\u9fff\uff01-\uff5e]/.test(en)) wrong.push(`Chinese left: ${zh}`); if (holes(zh) !== holes(en) && zh !== '個') wrong.push(`${zh} → ${en}`); }
  assert.deepEqual(wrong, []);
  const where = new Map(), twice = []; for (const book of await books()) for (const [zh, en] of Object.entries(book)) { if (where.has(zh) && where.get(zh) !== en) twice.push(`${zh}: ${where.get(zh)} | ${en}`); where.set(zh, en); }
  assert.deepEqual(twice, [], 'two books say it differently');
});

test('issue 2830: Chinese is untouched: tr() gives back what it was given', () => { learn(null); assert.equal(english(), false); for (const t of ['第 3 關完成了！', '', '  開始 ', null, 5]) assert.equal(tr(t), t); });

test('issue 2830: texts put together by the program, sentences, numbers and capitals', t => {
  t.after(() => learn(null));
  learn({ '第 {0} 關': 'Level {0}', '第 {0} 關完成了！{1}': 'Level {0} complete! {1}', '好。': 'Okay.', '左': 'left', '{0}手': '{0} hand', '看不到{0}': 'can’t see your {0}', '{0} 棟': '{0} {0:building|buildings}', '的': '_’s ', '好，{0}。': 'Okay, {0}.' });
  assert.equal(tr('第 12 關'), 'Level 12'); assert.equal(tr('第 2 關完成了！好。'), 'Level 2 complete! Okay.'); assert.equal(tr('看不到左手'), 'Can’t see your left hand');
  assert.equal(tr('1 棟'), '1 building'); assert.equal(tr('3 棟'), '3 buildings'); assert.equal(tr('的'), '’s '); assert.equal(tr(' 好。\n'), ' Okay.\n'); assert.equal(tr('好。第 3 關'), 'Okay. Level 3');
  assert.equal(tr('Yoga 3D City'), 'Yoga 3D City'); assert.equal(tr('好，紅色燈塔。'), 'Okay, 紅色燈塔.', 'a person\'s own words stay as they are'); assert.ok(untranslated().includes('好，紅色燈塔。'));
});

test('issue 2830: the page is watched: what is written later is English too, and the Chinese can be asked for', t => {
  t.after(() => learn(null)); learn({ '開始': 'Start', '停止': 'Stop', '自己': 'own' });
  let told; class MutationObserver { constructor(f) { told = f; } observe() {} }
  const own = (skip = false) => ({ closest: () => (skip ? {} : null) }), word = (data, parentElement = own()) => ({ nodeType: 3, data, parentElement });
  const attrs = { 'aria-label': '停止' }, a = word('開始'), mine = word('開始', own(true));
  const body = { nodeType: 1, closest: () => null, childNodes: [a, mine], getAttribute: n => attrs[n] ?? null, setAttribute: (n, v) => { attrs[n] = v; } };
  watchPage({ body, title: '開始', defaultView: { MutationObserver } });
  assert.equal(a.data, 'Start'); assert.equal(attrs['aria-label'], 'Stop'); assert.equal(sourceText(a), '開始'); assert.equal(mine.data, '開始', 'translate="no" is left alone');
  const later = word('停止'); told([{ type: 'childList', addedNodes: [later] }]); assert.equal(later.data, 'Stop'); later.data = 'x'; assert.equal(sourceText(later), 'x');
});

test('issue 2150: the label of a box to write in is English; what stands in it is the person\'s', t => {
  t.after(() => learn(null)); learn({ '開始': 'Start', '停止': 'Stop' });
  const attrs = { 'aria-label': '停止' }, box = { nodeType: 1, nodeName: 'TEXTAREA', closest: s => (/textarea/.test(s) ? box : null), getAttribute: n => attrs[n] ?? null, setAttribute: (n, v) => { attrs[n] = v; } }, mine = { nodeType: 3, data: '開始', parentElement: box }; box.childNodes = [mine];
  let told; class MutationObserver { constructor(f) { told = f; } observe() {} }
  watchPage({ body: { nodeType: 1, closest: () => null, childNodes: [box], getAttribute: () => null, setAttribute() {} }, title: '', defaultView: { MutationObserver } });
  assert.equal(attrs['aria-label'], 'Stop'); assert.equal(mine.data, '開始'); attrs['aria-label'] = '開始'; told([{ type: 'attributes', target: box, attributeName: 'aria-label' }]); assert.equal(attrs['aria-label'], 'Start');
});

test('issue 2830: signs: a word is drawn in English, a letter by itself (the night market) as it is', t => {
  t.after(() => learn(null)); learn({ '計程車': 'Taxi' }); const drawn = []; class CanvasRenderingContext2D { fillText(...a) { drawn.push(a); } strokeText() {} measureText(s) { return { width: s.length }; } }
  drawInEnglish({ CanvasRenderingContext2D }); const g = new CanvasRenderingContext2D(); g.fillText('計程車', 1, 2, 3); g.fillText('茶', 0, 0); assert.deepEqual(drawn, [['Taxi', 1, 2, 3], ['茶', 0, 0]]); assert.equal(g.measureText('計程車').width, 4);
});

test('issue 2830, issue 2844, issue 2856: the page settles the language before anything is drawn, and asks for the English only then', () => {
  const html = readFileSync('src/index.html', 'utf8'), script = html.match(/<script id="language">([\s\S]*?)<\/script>/)[1];
  const page = (search, kept = null, navigator = { languages: ['zh-TW'], userAgent: 'Safari' }, store = kept ? { 'yoga2.language': kept } : {}, window = {}) => { const document = { documentElement: { lang: 'zh-Hant' } }; new Function('location', 'localStorage', 'document', 'window', 'navigator', script)({ search }, { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, key: i => Object.keys(store)[i], get length() { return Object.keys(store).length; } }, document, window, navigator); return { lang: document.documentElement.lang, kept: store['yoga2.language'] ?? null, words: window.yogaWords }; };
  // The first visit follows the device; whoever was here before stays in Chinese; a tool's browser is Chinese unless told.
  const device = (languages, more = {}) => ({ languages, language: languages[0], userAgent: 'Safari', ...more }), first = (languages, more, store) => page('', null, device(languages, more), store);
  assert.deepEqual([first(['en-US']).lang, first(['en-US']).kept, first(['ja', 'en']).lang], ['en', 'en', 'en']); for (const l of [['zh-TW'], ['zh-CN', 'en']]) assert.equal(first(l).lang, 'zh-Hant', l.join());
  // Issue 2856: Chinese or English, whichever the person put first; neither: English. In an app its own list counts, not the one the web view tells.
  for (const [list, lang] of [[['en-US', 'zh-Hant-TW'], 'en'], [['ja', 'zh-TW', 'en'], 'zh-Hant'], [['ja', 'en-US', 'zh-TW'], 'en'], [['ja', 'ko'], 'en'], [['yue-Hant-HK', 'en'], 'zh-Hant'], [['fr-FR', 'zh'], 'zh-Hant'], [['ENG'], 'en'], [[], 'zh-Hant']]) {
    assert.equal(first(list).lang, lang, list.join()); if (list.length) assert.equal(page('', null, device(['ja']), {}, { __yoga2Languages: list }).lang, lang, `an app: ${list}`);
  }
  assert.equal(page('', null, device(['en']), { 'yoga2.memory.v1': '1' }, { __yoga2Languages: ['en'] }).lang, 'zh-Hant'); assert.equal(page('', 'en', device(['zh']), undefined, { __yoga2Languages: ['zh'] }).lang, 'en', 'what was chosen stays');
  assert.equal(first(['en-US'], {}, { 'yoga2.memory.v1': '1' }).lang, 'zh-Hant'); assert.equal(first(['en-US'], {}, { another: '1' }).lang, 'en'); assert.equal(first(['en-US'], { webdriver: true }).lang, 'zh-Hant'); assert.equal(first(['en-US'], { userAgent: 'HeadlessChrome/140' }).lang, 'zh-Hant');
  assert.deepEqual(page(''), { lang: 'zh-Hant', kept: null, words: undefined }); assert.equal(page('', 'en').lang, 'en'); assert.equal(page('?lang=en').kept, 'en'); assert.equal(page('?lang=zh', 'en').lang, 'zh-Hant');
  assert.ok(!/id="language-choice"[^>]*hidden/.test(html), 'the choice is in the menu for everybody');
  const boot = html.match(/<script id="boot-watch">([\s\S]*?)<\/script>/)[1], words = page('?lang=en').words;
  for (const { text } of textsOf(boot).filter(({ text }) => !/provide/.test(text))) assert.ok(words[text], `the page's first words have no English: ${text}`);
  assert.ok(html.indexOf('language/en/index.js') < html.indexOf('src="./app.js') && html.indexOf('id="language"') < html.indexOf('type="importmap"')); assert.match(readFileSync('index.html', 'utf8'), /src="\.\/src\/devices\/language\/en\/index\.js/);
});

test('issue 2866: whatever muscles are at work, on whichever side, the line that names them is English', async t => {
  learn(...await books()); t.after(() => learn(null));
  const { effortText } = await import('../src/coach/body/effort.js'), { STRETCH, STRENGTH } = await import('../src/coach/body/simulator.js');
  const at = { 踝: ['脛前肌', '小腿後側'], 膝: ['股四頭肌', '腿後肌群'], 髖: ['臀中肌', '內收肌', '髂腰肌', '臀大肌'], 腕: ['前臂屈肌', '前臂伸肌'], 肘: ['肱三頭肌', '肱二頭肌'], 肩: ['三角肌前束', '背闊肌', '三角肌中束', '胸大肌'], 腰: ['腹直肌', '豎脊肌', '腹斜肌'], 頸: ['頸前肌群', '頸後肌群'], 轉身: ['腹斜肌'] };
  assert.deepEqual([...new Set(Object.values(at).flat())].sort(), Object.keys(STRENGTH).sort(), 'every muscle the simulator knows');
  for (const [joint, muscles] of Object.entries(at)) for (const muscle of muscles) for (const side of /頸|轉身/.test(joint) ? [''] : joint === '腰' ? ['', '左', '右', '左右'] : ['左', '右', '左右']) for (const level of ['輕', '中', '重']) {
    const zh = effortText({ muscles: [{ joint: side + joint, muscle, percent: 50, level }, { joint: '左肩', muscle: '三角肌中束', percent: 30, level: '中' }], stretch: Object.keys(STRETCH).map(m => ({ muscle: m, percent: 80 })) }), en = tr(zh);
    assert.ok(!/[\u3000-\u9fff\uff01-\uff5e]/.test(en), `${zh} → ${en}`);
  }
  assert.equal(tr('現在用力：左腰腹斜肌（中）').trim(), 'Working: left obliques (medium)'); assert.equal(tr('現在用力：右踝小腿後側（中）').trim(), 'Working: right calf (medium)'); assert.equal(tr('現在用力：左右踝小腿後側（中）').trim(), 'Working: both calves (medium)');
});

test('issue 2866: an English line cut in pages ends where the sense does, not on 「the」 or 「and」, and loses no word', async t => {
  learn(...await books()); t.after(() => learn(null)); const { coachPages } = await import('../src/devices/bars/hint.js');
  assert.deepEqual(coachPages('Follow the coach like a mirror: raise your own left arm and keep the right at your side.', 34), ['Follow the coach like a mirror: raise your own left arm', 'and keep the right at your side.']);
  const long = (await books()).flatMap(b => Object.values(b)).filter(text => text.length > 45 && !/\{/.test(text)); assert.ok(long.length > 500);
  for (const room of [24, 34]) for (const text of long) {
    const pages = coachPages(text, room); assert.equal(pages.join(' ').replace(/ +/g, ' '), text.trim().replace(/ +/g, ' '));
    for (const page of pages.slice(0, -1)) assert.doesNotMatch(page, / (?:the|an?|your|or|of|to|with|keep)$/i, page);
  }
});

test('issue 2866: the language changed in the middle of a class starts the same movement again, not the class from its beginning', async () => {
  const { choose } = await import('../src/devices/language/index.js'), { lessonURL, pageChoice } = await import('../src/coach/lesson/course.js');
  const to = (href, keep) => { let went = ''; choose('en', { URL, localStorage: { setItem() {} }, location: { href, replace: url => { went = url; } } }, keep); return new URL(went); };
  const home = 'https://x.test/?lang=zh&course=basic2&begun=1'; assert.equal(to(home).search, '?lang=en&course=basic2&begun=1', 'nothing begun: as it was');
  const kept = to(home, href => lessonURL(href, 1)); assert.equal(kept.searchParams.get('lang'), 'en'); assert.equal(kept.searchParams.get('course'), 'basic2'); assert.deepEqual(pageChoice(kept.search, 3), { fresh: true, lesson: 1 });
  assert.match(readFileSync('src/app.js', 'utf8'), /setupMenu\(\{ document, pause, .*keep: href => .*state\.time > 0 && !at\.complete && !playMode\?\.active\(\) \? lessonURL\(href, at\.index\) : href/);
});
