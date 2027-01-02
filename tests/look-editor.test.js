// 造型編輯 (the person, 2027-01-02, issue 3124): the coach who is there, edited in the GLB Editor over the page of the Cosplay 館, and put on in place.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { createLookEditor } from '../src/flow/look-editor.js';
import { editorPage, librariesOf } from '../src/devices/display/editor-frame.js';
import { MENU } from '../src/devices/display/editor-menu.js';
import { createWardrobe } from '../src/flow/wardrobe.js';
import { withPicture } from '../src/coach/model/glb-picture.js';
import { EDITED, MINE, callCoach, coachUnder, isEdited } from '../src/coach/model/coaches.js';
import { learn, tr } from '../src/devices/language/index.js';
import { ADDONS } from '../scripts/vendor-web.mjs';
import { EDITOR_FILES } from '../scripts/editor-files.mjs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), layout = read('tools/glb-editor/layout.html'), script = read('tools/glb-editor/editor.js');

const make = ({ name = null, fails = null, edited = true, hidden = '', looks = {} } = {}) => {
  const did = [], said = [], told = []; let who = name, clock = 0, does = null, shown = false;
  const editor = { edited, open: async (bytes, { name: as, limit, save }) => { did.push(['open', as, bytes.byteLength, limit]); editor.saver = save; }, select: () => {}, notice: t => said.push(t), glb: async () => vm.runInNewContext('new Uint8Array([7, 8, 9]).buffer') /* made in the frame: no ArrayBuffer of this page */ };
  const box = { remove() { shown = false; } }, kept = {};
  const e = createLookEditor({ url: './tools/glb-editor/', document: { baseURI: 'http://x/Yoga2/' }, glb: async () => new ArrayBuffer(5), name: () => who, limit: () => 2048, hidden: () => hidden, now: () => clock,
    page: ({ url }) => { did.push(['page', url]); shown = true; return { box, ready: Promise.resolve(editor), controls: d => { does = d; } }; }, held: on => did.push(['held', on]), tell: t => t && told.push(t), clothes: { forget: n => did.push(['forget', n]) },
    change: { use: async (bytes, as, { before }) => { assert.ok(bytes instanceof ArrayBuffer, 'this page’s own bytes'); if (fails) throw new Error(fails); before(); did.push(['use', as, [...new Uint8Array(bytes)].join(), shown]); who = as; } },
    looks: { save: async (glb, as) => { kept.look = { glb, name: as }; }, load: async () => kept.look || null, ...looks }, save: async (blob, file) => { did.push(['save', file, blob.size]); return 'download'; } });
  return { e, editor, did, said, told, kept, get does() { return does; }, get shown() { return shown; }, later: ms => { clock += ms; }, be: n => { who = n; } };
};

test('issue 3124: the coach who is there is opened in it; 「穿上」 puts the edited one on in place, under her name, and keeps it', async () => {
  const a = make({ hidden: '換上的衣服不在裡面' }); assert.equal(await a.e.open(), true); assert.equal(a.e.isOpen, true);
  assert.deepEqual(a.did, [['held', true], ['page', 'http://x/Yoga2/tools/glb-editor/'], ['open', `Luna${EDITED}`, 5, 2048]]); assert.deepEqual(a.said, ['換上的衣服不在裡面']);
  assert.equal(await a.e.open(), false, 'one at a time'); assert.equal(await a.does.putOn(), true);
  assert.deepEqual(a.did.slice(3), [['forget', `Luna${EDITED}`], ['held', false], ['use', `Luna${EDITED}`, '7,8,9', false]], 'the editor is gone before the coach is changed: a phone does not hold both'); assert.equal(a.told.at(-1), '穿上改好的造型了。'); assert.equal(a.e.isOpen, false);
  assert.equal(a.e.kept, null, 'it is on her'); a.be('阿橘'); assert.equal(a.e.kept, 'Luna', 'another coach: the edited one can be had again'); assert.equal(await a.e.again(), true); assert.equal(a.did.at(-1)[1], `Luna${EDITED}`);
});
test('issue 3124: one that cannot be used leaves the editor and the edit there; an edit not put on is asked about once before it is closed', async () => {
  const a = make({ name: `阿橘${EDITED}`, fails: '骨架不相容' }); await a.e.open(); assert.equal(a.did[2][1], `阿橘${EDITED}`, 'edited again: the same name');
  assert.equal(await a.does.putOn(), false); assert.equal(a.e.isOpen && a.shown, true); assert.equal(a.said.at(-1), '骨架不相容'); assert.equal(a.kept.look, undefined);
  a.later(9000); a.does.close(); assert.equal(a.e.isOpen, true); assert.match(a.said.at(-1), /還沒穿上/); a.later(9000); a.does.close(); assert.equal(a.e.isOpen, true, 'asked long ago: asked again'); a.later(1000); a.does.close(); assert.equal(a.e.isOpen, false); assert.deepEqual(a.did.at(-1), ['held', false]);
  const b = make({ edited: false, name: 'mine.glb' }); await b.e.open(); assert.equal(b.did[2][1], `mine${EDITED}`); await b.does.exportIt(); assert.deepEqual(b.did.at(-1), ['save', 'yoga2-coach-look.glb', 3]); b.does.close(); assert.equal(b.e.isOpen, false, 'nothing edited: nothing asked');
});
test('issue 3124: closed while it comes, and no network: nothing stays over the page', async () => {
  const a = make(), going = a.e.open(); a.e.close(); assert.equal(await going, false); assert.equal(a.shown || a.e.isOpen, false); assert.deepEqual(a.told, []);
  const told = [], failed = [], b = createLookEditor({ url: 'x/', document: { baseURI: 'http://x/' }, page: () => ({ box: { remove() {} }, ready: Promise.reject(new Error('offline')) }), glb: async () => new ArrayBuffer(1), tell: t => t && told.push(t), onFailure: (m, code) => failed.push(code) });
  assert.equal(await b.open(), false); assert.equal(b.isOpen, false); assert.match(told[0], /沒有打開/); assert.deepEqual(failed, ['LOOK_EDITOR_FAILED']);
});
test('issue 3124: the editor is the one in tools/glb-editor, runs from the site with the page\'s own three, and can reach no network', () => {
  const map = `<script type="importmap">${read('index.html').match(/<script type="importmap">(.*?)<\/script>/)[1]}</script>`, libraries = librariesOf({ baseURI: 'http://x/Yoga2/', querySelector: () => ({ textContent: map.replace(/<[^>]+>/g, '') }) });
  const page = editorPage(layout, { base: 'http://x/Yoga2/tools/glb-editor/', script, libraries, version: '9.9.9' }), csp = page.match(/Content-Security-Policy" content="([^"]+)"/)[1], imports = JSON.parse(page.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
  assert.match(csp, /default-src 'none'/); assert.match(csp, /connect-src data: blob:(;|$)/); assert.doesNotMatch(csp.match(/script-src[^;]*/)[0], /blob:|\*/, 'no script of a file the person was given');
  assert.ok(page.includes('<script type="module" src="http://x/Yoga2/tools/glb-editor/editor.js?v=9.9.9"></script>')); assert.ok(!page.includes('/*APP*/'));
  for (const [, from] of script.matchAll(/^import [^'"]*from ['"]([^'"]+)['"]/gm)) {
    if (from.startsWith('./')) { assert.equal(imports[`http://x/Yoga2/tools/glb-editor/${from.slice(2)}`], `http://x/Yoga2/tools/glb-editor/${from.slice(2)}?v=9.9.9`); assert.ok(existsSync(new URL(`../tools/glb-editor/${from}`, import.meta.url))); }
    else if (from === 'three') assert.match(imports.three, /^http:\/\/x\/Yoga2\/vendor\//); else assert.ok(from.startsWith('three/addons/') && ADDONS.includes(from.slice(13)), `${from}: on the site too (scripts/vendor-web.mjs)`);
  }
  assert.doesNotMatch(script, /^import [^\n]*gltf-validator/m, 'asked for only when a script of one’s own exports'); assert.match(script, /window\.glbEditor=\{/);
  for (const id of ['result', 'combine', 'export', 'pick', 'region', 'finish', 'photoOpen', 'project', 'uniform', 'smooth']) assert.ok(layout.includes(`id="${id}"`), id);
});
test('issue 3124: each app’s self-test opens the editor in its own web view: the coach comes out as a GLB, 執行腳本 only where it may be, nothing is put on', async () => {
  const run = async ({ size = 2e5, has = () => false, scripts = false, editor = {} } = {}) => { const did = [], glb = new Uint8Array(size); glb.set([...'glTF'].map(c => c.charCodeAt(0)));
    const e = createLookEditor({ url: './e/', scripts, document: { baseURI: 'http://x/' }, glb: async () => new ArrayBuffer(5), name: () => null, change: { use: async () => did.push('use') }, looks: { save: async () => did.push('save'), load: async () => null }, page: () => ({ box: { remove: () => did.push('gone') }, has, controls() {}, ready: Promise.resolve({ open: async () => {}, select() {}, notice() {}, glb: async () => glb.buffer, ...editor }) }) });
    const r = await e.selfTest(); assert.equal(e.isOpen, false); assert.deepEqual(did, ['gone']); return r; };
  const good = await run(); assert.equal(good.ok, true, JSON.stringify(good)); assert.equal((await run({ scripts: true, has: () => true })).ok, true);
  assert.equal((await run({ size: 50 })).ok, false, 'an empty model'); assert.equal((await run({ has: () => true })).ok, false, 'a script tool in an app'); assert.equal((await run({ editor: { glb: async () => { throw Error('no'); } } })).ok, false);
  assert.equal((await createLookEditor({ document: {} }).selfTest()).ok, false, 'no editor');
  for (const f of ['ios/Yoga2/SelfTest.swift', 'mac/Yoga2/SelfTest.swift', 'windows/Yoga2/SelfTest.cs', 'scripts/android-self-test.mjs']) assert.match(read(f), /await window\.__yoga2LookEditor\(\)/, f);
});

test('issue 3124: the web page and the apps have it, each with the editor\'s files and their address; 執行腳本 only the web page', () => {
  const build = read('scripts/build.mjs'), frame = read('src/devices/display/editor-frame.js');
  assert.match(read('index.html').slice(0, 1500), /data-look-editor-url="\.\/tools\/glb-editor\/"/); assert.match(build, /data-look-editor-url="\.\/tools\/glb-editor\/"/); assert.match(build, /for \(const file of EDITOR_FILES\) await cp\(/);
  for (const f of EDITOR_FILES) { assert.ok(existsSync(new URL(`../tools/glb-editor/${f}`, import.meta.url)), f); if (f.endsWith('.js')) for (const [, from] of read(`tools/glb-editor/${f}`).matchAll(/^import [^'"]*['"]\.\/([^'"]+)['"]/gm)) assert.ok(EDITOR_FILES.includes(from), `${f} asks for ${from}: the apps have to carry it`); }
  assert.match(read('src/app.js'), /createLookEditor\(\{ url: document\.documentElement\.dataset\.lookEditorUrl \|\| '', scripts: custom /); assert.match(frame, /if \(!scripts\) for \(const id of \['runScript', 'scriptFiles'\]\) el\(doc, id\)\.remove\(\)/); assert.equal(createLookEditor().there, false);
  for (const scripts of [true, false]) { let given; createLookEditor({ url: './e/', scripts, document: { baseURI: 'http://x/' }, glb: async () => new ArrayBuffer(1), page: p => { given = p; return { box: { remove() {} }, ready: new Promise(() => {}), controls() {} }; } }).open(); assert.equal(given.scripts, scripts); }
  const java = read('android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java'); assert.match(java, /!request\.isForMainFrame\(\) && "about"\.equals\(url\.getScheme\(\)\)\) return false/, 'the frame the page writes opens in Android');
  const texts = edit => { const w = createWardrobe({ edit }); w.enter(); return w.view.options.map(o => o.text); };
  assert.ok(!texts(null).includes('造型編輯')); assert.deepEqual(texts({ there: true, kept: 'Luna', read: async () => null }).slice(-2), ['造型編輯', '改好的造型']);
});
test('issue 3124: an edited coach is still that coach by name, and is not one of 我的造型', () => {
  assert.equal(coachUnder(`阿中${EDITED}`).id, 'man'); assert.equal(coachUnder(`阿中${MINE}`).id, 'man'); assert.equal(isEdited(`阿中${MINE}`), false); assert.equal(callCoach(`阿橘${EDITED}`), '阿橘'); callCoach(null);
  const made = [{ id: 'a', number: 1, coach: 'Luna', worn: true }], w = on => { const r = createWardrobe({ current: () => on, mine: { made, view: { state: 'worn', line: '' }, watch() {} } }); r.enter(); r.choose(r.view.options.findIndex(o => o.text === '我的造型')); return r.view; };
  assert.equal(w(`Luna${MINE}`).options[0].lacks, '穿著'); assert.equal(w(`Luna${EDITED}`).options[0].lacks, undefined, 'the one it was made of can be put on again'); assert.equal(w(`Luna${EDITED}`).note, '現在：Luna・造型編輯');
});
test('issue 3124: a picture Luna has on goes into her file before it is opened; nothing else in the file moves', async () => {
  const part = glb => { const b = Buffer.from(glb), n = b.readUInt32LE(12); return { b, doc: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n) }; }, luna = readFileSync('public/models/luna-v2.glb'), jpg = readFileSync('public/coaches/luna-sporty.jpg');
  const was = part(luna), now = part(await withPicture(luna, 'Body', jpg)), at = now.doc.textures[now.doc.materials.find(m => m.name === 'Body').pbrMetallicRoughness.baseColorTexture.index].source, view = now.doc.bufferViews[now.doc.images[at].bufferView];
  assert.equal(now.b.readUInt32LE(8), now.b.length); assert.equal(now.doc.buffers[0].byteLength, now.bin.length); assert.ok(now.bin.subarray(0, was.bin.length).equals(was.bin)); assert.ok(now.bin.subarray(view.byteOffset, view.byteOffset + view.byteLength).equals(jpg));
  const same = (x, y) => assert.equal(JSON.stringify(x), JSON.stringify(y)); same(now.doc.meshes, was.doc.meshes); same(now.doc.images.filter((_, i) => i !== at), was.doc.images.filter((_, i) => i !== at)); await assert.rejects(withPicture(luna, 'Nobody', jpg), /No picture/);
});
test('issue 3124: every word of the editor seen in the app has its English', async t => {
  t.after(() => learn(null)); const books = await Promise.all(['editor', 'page', 'devices', 'town'].map(async n => (await import(`../src/devices/language/en/${n}.js`)).default)); learn(...books);
  const stage = layout.slice(layout.indexOf('<header>'), layout.indexOf('<div id="start">')) + layout.slice(layout.indexOf('<div id="angles"'), layout.indexOf('<footer>')) + layout.slice(layout.indexOf('<dialog id="guide"'), layout.indexOf('</dialog>')), HAN = /[\u3400-\u9fff]/, none = [];
  const HIDDEN = ['選區', '開啟', '匯入照片取色', '均勻填色', '均勻附近顏色', '照片貼到選區', '完成', '檢視面板', '物件與設定', '場景', '關閉面板', '另存', '另存 GLB (⌘/Ctrl S)']; // not in the app, or called otherwise there (WORDS)
  for (const [, text, attribute] of stage.matchAll(/>([^<>]+)<|(?:title|aria-label)="([^"]+)"/g)) { const s = (text || attribute).trim(); if (HAN.test(s) && !HIDDEN.includes(s) && HAN.test(tr(s))) none.push(s); }
  // What editor.js says on its own, without files, scripts, parts moved or the view's settings.
  const painting = script.slice(script.indexOf('let regionMode='), script.indexOf('// A script selects UVs')).replaceAll("'目前已有填色。請先另存 GLB，再開啟副本編輯其他材質。'", '').replaceAll("'填補完成，按右上角「另存 GLB」儲存副本。'", '');
  for (const [, s] of painting.matchAll(/(?:notice|Error)\('([^']*[\u3400-\u9fff][^']*)'\)/g)) if (HAN.test(tr(s)) && !['實例群組暫不支援表面選區', '請先隱藏部分物件，再進行選區檢查', '每次請只圈選一種布料。', '缺少照片'].includes(s)) none.push(s);
  for (const s of ['676 個面 · 1 個物件', '可填補 92,940 個像素請圈選模型表面', '可填補 60,191 個像素', '填補預覽 · 外圍取樣 1,204 點', '已新增 3,000 個貼圖像素', 'Luna・造型編輯', '現在：Luna・造型編輯', '顯示 20 / 21 個物件', '材質 Head · 87,081 個三角形', '隱藏 Head · 1', '顯示 Head · 1', '已刪除 Head · 1，可按復原', '已復原 · Head · 1', '腳本失敗：腳本必須匯出 default async function', '開啟模型', ...MENU.map(m => m.text), ...read('src/devices/display/editor-menu.js').match(/'[^'\n]*[\u3400-\u9fff][^'\n]*'/g).map(q => q.slice(1, -1))]) if (HAN.test(tr(s))) none.push(`${s} → ${tr(s)}`);
  assert.deepEqual(none, []);
});

test('issue 3124: no tool of the editor is left out in the app: each is in the menu or on the page, and its style hides only the frame round them', () => {
  const css = read('tools/glb-editor/in-app.css').replace(/\/\*[\s\S]*?\*\//g, ''), gone = [...css.matchAll(/([^{}]+)\{[^{}]*display:none/g)].map(m => m[1].trim());
  const FRAME = ['.logo', 'header>strong', '#file', '#panel', '.divider', '#start', 'aside', 'footer'];
  assert.equal(gone[0], `.in-app :is(${FRAME.join(',')})`); // an empty model's page, names, and the panel's own frame: what is in the panel is in the menu
  for (const rule of gone.slice(1)) assert.match(rule, /svg|\.spacer|\.review|#app-still/, rule); // while a change is looked at, a picture in a button
  // Every control: inside a piece the menu takes, or not in anything hidden.
  const held = MENU.flatMap(m => m.holds), part = (from, to) => layout.slice(layout.indexOf(from), layout.indexOf(to)), ids = html => [...html.matchAll(/<(?:button|select|input)\b[^>]*\bid="([^"]+)"/g)].map(m => m[1]);
  const inside = { '#settings': ids(part('<section id="settings"', '</aside>')), '#objects': ids(part('<section id="objects"', '<section id="settings"')), '#tools': ids(part('<div id="tools"', '<div id="toast"')), '#anim': ids(part('<div id="anim"', '<div class="loaded" id="editbar"')), '#wireControls': ids(part('<div id="wireControls"', '<div id="tools"')), '#targetLabel': ['paintTarget'], 'label:has(#alpha)': ['alpha'], '.open': [] };
  const there = new Set(held.flatMap(h => inside[h] || [h.slice(1)]));
  for (const id of ids(part('<aside hidden>', '</aside>'))) assert.ok(there.has(id) || ['objtab', 'settab', 'close'].includes(id), `${id} is in the panel, and not in the menu`);
  for (const id of ['home', 'focus', 'spin', 'wire', 'wireOpacity', 'grid', 'full', 'bones', 'bg', 'light', 'fov', 'save', 'restore', 'reset', 'paintTarget', 'move', 'delete', 'preview', 'play', 'clip', 'scrub', 'q', 'all', 'solo', 'zoom', 'box', 'zero', 'dX', 'dY', 'dZ', 'png', 'alpha', 'runScript', 'help']) assert.ok(there.has(id), id);
  for (const view of ['front', 'side', 'back', 'top', 'iso']) assert.ok(layout.includes(`data-v="${view}"`)); assert.doesNotMatch(css, /data-v=/); assert.match(read('src/devices/display/editor-frame.js'), /editorMenu\(doc\)/);
});
test('issue 3124: a script run in the app gets a frame with no origin: nothing of the page, and no network', () => {
  const apart = script.slice(script.indexOf('function runApart'), script.indexOf("on('runScript'"));
  assert.match(apart, /setAttribute\('sandbox','allow-scripts'\)/); assert.doesNotMatch(apart, /allow-same-origin|import\(/); assert.match(apart, /e\.source!==box\.contentWindow/); assert.match(script, /if\(inApp\)await runApart\(/);
});
test('issue 3124: a picture or the view\'s settings made in the editor are saved by the app, under the coach\'s name', async () => {
  const a = make(); await a.e.open(); a.editor.saver(new Blob(['abcd'], { type: 'image/png' }), '.png'); await new Promise(r => setTimeout(r)); assert.deepEqual(a.did.at(-1), ['save', 'yoga2-luna-look.png', 4]); assert.match(a.said.at(-1), /下載/);
});
test('issue 3124: before another coach takes her place the edited look is kept; no room for it is said', async () => {
  const a = make({ name: `Luna${EDITED}` }); assert.equal(await a.e.keep(), true); assert.equal(a.kept.look.name, `Luna${EDITED}`); const glb = a.kept.look.glb; await a.e.keep(); assert.equal(a.kept.look.glb, glb, 'there already: not written again'); a.be(null); assert.equal(a.e.kept, 'Luna');
  assert.equal(await make().e.keep(), true, 'not an edited one'); assert.equal(await make({ name: `Luna${EDITED}`, looks: { save: async () => { throw new Error('full'); } } }).e.keep(), false);
});
test('issue 3124: in an edited look 「原來的造型」 is there, in the room and among the clothes; the edited one stays to be put on again', async () => {
  const did = []; let who = `Luna${EDITED}`, kept = 'Luna', room = true; const top = { id: 'a', name: '條紋上衣' }, on = { top, bottom: null };
  const clothes = { all: () => [top], worn: k => on[k], wear: async (k, id) => { did.push([k, id]); on[k] = id ? top : null; return true; } };
  const edit = { there: true, get kept() { return isEdited(who) ? null : kept; }, read: async () => null, keep: async () => room, again: async () => { did.push(['again']); who = `Luna${EDITED}`; return true; } };
  const w = createWardrobe({ current: () => who, clothes, edit, change: { luna: async () => { did.push(['luna']); who = null; return true; } } }), texts = () => w.view.options.map(o => o.text), press = t => w.choose(texts().indexOf(t));
  w.enter(); assert.ok(texts().includes('原來的造型')); assert.ok(!texts().includes('改好的造型'));
  await press('換衣服'); assert.deepEqual(texts(), ['條紋上衣', '改好的造型', '原來的造型', '回上一頁']); await press('改好的造型'); assert.deepEqual(did.pop(), ['top', null]); assert.equal(w.view.options[1].lacks, '穿著');
  on.top = top; room = false; assert.equal(await press('原來的造型'), false); assert.match(w.view.warning, /沒有地方存/); assert.deepEqual(did, [], 'said first'); room = true; w.enter(); await press('換衣服');
  assert.equal(await press('原來的造型'), true); assert.deepEqual(did, [['luna'], ['top', null]], 'in her own clothes'); assert.deepEqual(texts(), ['條紋上衣', '原本的衣服', '改好的造型', '回上一頁']);
  await press('改好的造型'); assert.deepEqual(did.at(-1), ['again']); assert.ok(texts().includes('原來的造型'));
});
test('issue 3124: the wire over the coach is drawn once in a pixel, so a dense face stays visible at a low opacity', () => {
  const wire = script.slice(script.indexOf('function syncWireOverlay'), script.indexOf("id('wireOpacity').oninput")); assert.match(wire, /stencilWrite:true,stencilRef:1,stencilFunc:T\.NotEqualStencilFunc,stencilZPass:T\.ReplaceStencilOp/); assert.match(script, /WebGLRenderer\(\{[^}]*stencil:true/); // without a stencil buffer the test always passes, and the lines pile up again
});
