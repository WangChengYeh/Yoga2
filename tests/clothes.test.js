// 換衣服、換褲子 (the person, 2026-12-18: 「Cosplay 館需要換衣服換褲子，要可以script 自動化，builder 可以拿一張照片，就可以換裝」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OUTFITS } from '../src/outfits/index.js';
import { createClothes, CLOTHES_KEY } from '../src/coach/model/clothes.js';
import { AT_LEAST, createWear, fitted, measure } from '../src/coach/model/wear.js';
import { createWardrobe } from '../src/flow/wardrobe.js';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), memory = (data = {}) => ({ data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: k => { delete data[k]; } });
const make = ({ storage = memory(), offline = false } = {}) => {
  const did = [], body = { wear: (kind, g) => did.push(`${kind} ${g?.id || 'own'}`) }, net = { offline, get: async url => { if (net.offline) throw new Error('offline'); return url; } };
  return { did, storage, net, clothes: createClothes({ storage, net, decode: async () => ({ dispose() {} }), dress: () => body, onFailure: (m, code) => did.push(code) }) };
};
test('the garments are there and are the ones named; a top and trousers to choose from', () => {
  for (const kind of ['top', 'bottom']) assert.ok(OUTFITS.filter(g => g.kind === kind).length >= 2, kind);
  for (const g of OUTFITS) { const bytes = readFileSync(`public/outfits/${g.id}.webp`); assert.equal(bytes.length, g.bytes, g.id); assert.ok(bytes.length < 120_000, g.id); assert.ok(createHash('sha256').update(bytes).digest('hex').startsWith(g.sha), g.id); assert.ok(g.name); }
});
test('a garment covers at least what the coaches came in, whatever its file says', () => {
  const top = fitted('top', { hem: .9, neck: .8, sleeve: -1 }), low = fitted('bottom', { waist: 0, length: .05 });
  assert.equal(top.hem, AT_LEAST.top.hem); assert.equal(top.neck, AT_LEAST.top.neck); assert.equal(low.waist, AT_LEAST.bottom.waist); assert.equal(low.length, AT_LEAST.bottom.length);
});
test('issue 2477: top and trousers are changed each for itself, kept, and put on when that coach comes next', async () => {
  const a = make(), [top] = a.clothes.all('top'), [low] = a.clothes.all('bottom'); await a.clothes.arrive({}); assert.deepEqual(a.did, []);
  assert.equal(await a.clothes.wear('top', top.id), true); assert.equal(await a.clothes.wear('bottom', low.id), true); assert.deepEqual(JSON.parse(a.storage.data[CLOTHES_KEY]), { by: { Luna: { top: top.id, bottom: low.id } } });
  const b = make({ storage: a.storage }); await b.clothes.arrive({}); assert.deepEqual(b.did.sort(), [`bottom ${low.id}`, `top ${top.id}`]);
  assert.equal(await b.clothes.wear('top'), true); assert.equal(b.clothes.worn('top'), null); assert.equal(b.clothes.worn('bottom').id, low.id);
  b.net.offline = true; const other = b.clothes.all('bottom')[1]; assert.equal(await b.clothes.wear('bottom', other.id), false); assert.equal(b.clothes.worn('bottom').id, low.id, 'she keeps what she has on'); assert.ok(b.did.includes('CLOTHES_FAILED'));
  const gone = make({ storage: memory({ [CLOTHES_KEY]: '{"top":"no-more"}' }) }); await gone.clothes.arrive({}); assert.deepEqual(gone.did, []);
});
test('the Cosplay 館: one panel, a page for tops and one for trousers, and back', async () => {
  const { clothes } = make(); await clothes.arrive({}); const w = createWardrobe({ clothes }), pick = text => w.choose(w.view.options.findIndex(o => o.text === text)); w.enter();
  assert.deepEqual(w.view.options.slice(-2).map(o => o.text), ['換衣服', '換褲子']); await pick('換衣服');
  const { name } = clothes.all('top')[0]; assert.deepEqual(w.view.options.map(o => o.text), [...clothes.all('top').map(g => g.name), '原本的衣服', '回上一頁']); assert.equal(await pick(name), true);
  assert.equal(w.view.options.find(o => o.text === name).lacks, '穿著'); await pick('回上一頁'); assert.equal(w.view.options.find(o => o.text === '換衣服').side, name);
  await pick('換褲子'); assert.match(w.view.ask, /褲子/); w.enter(); assert.match(w.view.ask, /教練/);
});
test('every coach of the app can be measured, and a tail wears nothing', async () => {
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const model = await loadCharacter(path), meshes = measure(model); assert.ok(meshes.length, path); let chest = 0, sleeve = 0, leg = 0, tail = 0;
    for (const m of meshes) { const w = m.geometry.attributes.wear; for (let i = 0; i < w.count; i++) { const h = w.getX(i), a = w.getY(i); assert.ok(Number.isFinite(h + a + w.getZ(i) + w.getW(i)), path); if (a === 9) tail++; else if (a > .3 && a < .5) sleeve++; else if (h > .5 && h < .9) chest++; else if (h < -.3 && h > -.6) leg++; } }
    assert.ok(chest > 200 && sleeve > 50 && leg > 100, `${path}: ${chest} ${sleeve} ${leg}`); assert.equal(tail > 100, path.includes('orange'), path); createWear(model).wear('top', { map: null });
  }
});
test('issue 2477: a coach ready to move has bones put in at her arms, and her sleeves are measured as before', async () => {
  for (const path of ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb']) {
    const arms = async ready => { const model = await loadCharacter(path); if (ready) prepareStandingCoach(model); let on = 0, bare = 0; for (const m of measure(model)) { const w = m.geometry.attributes.wear; for (let i = 0; i < w.count; i++) if (w.getY(i) !== 9) { if (w.getY(i) > .1 && w.getY(i) < .6) on++; else if (Math.abs(w.getZ(i)) > 1.35 && w.getX(i) > .5) bare++; } } return { on, bare }; };
    const before = await arms(false), after = await arms(true); assert.ok(after.on > before.on * .97, `${path}: ${after.on} of ${before.on} points on the arms`); assert.ok(after.bare <= before.bare * 1.05 + 5, `${path}: ${before.bare} then ${after.bare} points of the arms taken for trunk`);
  }
});
test('the program: how to use it, and the photo stays on the computer', () => {
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/outfit-photo.mjs', import.meta.url)), ...a], { encoding: 'utf8' });
  assert.match(run().stderr, /usage: npm run outfit-photo/); assert.match(run('no-such.jpg', 'x', '一件', '--top').stderr, /No such photo/); assert.match(run('a.jpg', 'x', '一件', '--sleeve', 'long').stderr, /--sleeve: a number/);
  for (const f of ['scripts/outfit-photo.mjs', 'scripts/coach/read_clothes.py', 'scripts/coach/find_clothes.swift']) assert.doesNotMatch(read(f), /https?:|fetch\(|urllib|URLSession|requests/, f);
});
test('a garment with a shape of its own: the mask in its picture is used, and it lies on the skin (issue 1016)', async () => {
  const model = await loadCharacter('public/models/luna-v2.glb'), wear = createWear(model); let u = null;
  model.traverse(o => { for (const m of [o.material].flat()) if (m?.userData?.wear && !u) { const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>' }; m.onBeforeCompile(shader, null); u = shader; } });
  assert.match(u.fragmentShader, /shaped\.x/); assert.match(u.vertexShader, /1\. - shaped\.x/); wear.wear('top', { map: null, shaped: 1 }); assert.equal(u.uniforms.shaped.value.x, 1); wear.wear('top', { map: null }); assert.equal(u.uniforms.shaped.value.x, 0);
});
test('forget(): what was chosen is put away, and the next coach comes in her own', async () => {
  const a = make(); await a.clothes.arrive({}); await a.clothes.wear('top', a.clothes.all('top')[0].id); a.clothes.forget(); assert.equal(a.storage.data[CLOTHES_KEY], undefined);
});

test('issue 1958: the star sleeve uses the arm cross section and switching tops clears it', async () => {
  const model = await loadCharacter(), dress = createWear(model);
  let uniforms;
  model.traverse(o => {
    if (!o.material?.userData?.wear || uniforms) return;
    const cross = o.geometry.getAttribute('sleeveCross');
    assert.equal(cross.count, o.geometry.getAttribute('position').count);
    assert.ok(cross.array.every(Number.isFinite));
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>' };
    o.material.onBeforeCompile(shader, null);
    uniforms = shader.uniforms;
  });
  for (const id of ['star-tee', 'striped-tee', 'star-tee', null]) {
    dress.wear('top', OUTFITS.find(g => g.id === id) || null);
    dress.wear('bottom', OUTFITS.find(g => g.id === 'track-pants'));
    assert.equal(uniforms.worn.value.z, Number(id === 'star-tee'));
  }
});
test('issue 2360: she is seen in the clothes of last time, not a moment in her own first; a slow network does not hold her back long', () => {
  const app = readFileSync('src/app.js', 'utf8'), wait = 'await Promise.race([dressed, new Promise(done => setTimeout(done, 1500))]); if (coachModel !== model) return;';
  assert.match(app, /const garments = clothes\.arrive\(model, name\)/); assert.match(app, /model\.userData\.dressing = true; const dressed = Promise\.all\(\[garments, outfit\?\.arrive\(\)\]\)/);
  const at = app.indexOf(wait); assert.ok(at > 0 && app.indexOf('model.userData.dressing = false; model.visible = true;') > at && app.indexOf('loadingScreen.hide();', at) > at); assert.match(app, /coachModel && !coachModel\.userData\.dressing && coachModel\.visible === ownEyes/, 'the frames do not show her earlier');
});

test('issue 2477: each coach keeps their own clothes: 阿中\'s top is not on Luna when she comes back, and is on him again; what was kept before for all of them is the first one\'s', async () => {
  const a = make(), [one, two] = a.clothes.all('top'); await a.clothes.arrive({}, null); await a.clothes.wear('top', one.id);
  await a.clothes.arrive({}, '阿中'); assert.equal(a.clothes.worn('top'), null); await a.clothes.wear('top', two.id); await a.clothes.arrive({}, 'Luna'); assert.equal(a.clothes.worn('top').id, one.id); await a.clothes.arrive({}, '阿中'); assert.equal(a.clothes.worn('top').id, two.id);
  const old = make({ storage: memory({ [CLOTHES_KEY]: JSON.stringify({ top: one.id, bottom: null }) }) }); await old.clothes.arrive({}, 'Luna'); assert.equal(old.clothes.worn('top').id, one.id); await old.clothes.arrive({}, '阿橘'); assert.equal(old.clothes.worn('top'), null); await old.clothes.arrive({}, 'Luna'); assert.equal(old.clothes.worn('top').id, one.id);
});

test('issue 2150: a 我的造型 put on puts away its own choice alone: every other coach comes back in what was chosen for them', async () => {
  const a = make(), top = a.clothes.all('top')[0].id; await a.clothes.arrive({}, '阿中'); await a.clothes.wear('top', top); await a.clothes.arrive({}, 'Luna'); await a.clothes.wear('top', top);
  a.clothes.forget('Luna・我的造型'); assert.equal(a.clothes.worn('top'), null, 'taken off her now'); await a.clothes.arrive({}, 'Luna'); assert.equal(a.clothes.worn('top')?.id, top); await a.clothes.arrive({}, '阿中'); assert.equal(a.clothes.worn('top')?.id, top);
});
