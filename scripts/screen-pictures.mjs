// The screens to look at (ChengYeh, 2026-12-24, of tests that all passed while a railing stood before the mat: 「這完全不夠」):
// the yoga hall, its menu, the town, the rooms (dressing room, builders, pet shop), and every level's show, lesson and result, each as a phone held upright, a phone on its
// side and a desktop window. Claude opens every picture (docs/RULES.md 「工作方式」 19); what can be measured fails here:
//   - in a lesson, something solid between the camera and the coach or the mat;
//   - in a lesson, a part of the coach outside the picture;
//   - buttons on top of each other, words cut off, a page wider than the screen.
//
//   npm run test:pictures                       (--levels 4,7  --sizes upright,side,desktop  --coach orange  --url https://…
//                                               --pet black: a cat goes with her (orange, black, grey, shiba)  --moments 8: of each show, 3 unless said
//                                               --shows: the shows alone, no lesson and no result  --lang en: the app in English, and every word still Chinese is told
//                                               --quick: of each lesson its first moment, not a look every 3 s
//                                               --in-the-way: of every show only whether something of the place stands before the coach, looked at every second of it
//                                               (--every 1), upright and on its side unless --sizes says so; a picture of each fault: docs/RULES.md 「基本檢查」)
// Writes test-results/pictures/<coach>/ (with -en): <place>-<size>.jpg, result.json. No sound; no report is sent and no AI is downloaded.
import { closeWithTool } from './close-with-tool.mjs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { drawWith, findChrome, freePort } from './chrome.mjs';
import { SILENT_PAGE } from './silent-page.mjs';
import { COACHES } from '../src/coach/model/coaches.js';
import { LEVELS } from '../src/levels/index.js';
import { CHAPTERS } from '../src/levels/chapters.js';
import { levelOrder, isLesson, ROOMS } from '../src/coach/roam/level-layout.js';
import { MY_PETS_KEY, TOWN_PETS } from '../src/flow/my-pets.js';
import { inFront, inShot, outside } from './screen-pictures/judge.mjs';

const arg = (name, or = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1]; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SIZES = { upright: [390, 844, true], side: [926, 428, true], desktop: [1280, 900, false] };
const inTheWay = process.argv.includes('--in-the-way'), every = Number(arg('every', '1')), sizes = arg('sizes', inTheWay ? 'upright,side' : 'upright,side,desktop').split(','), only = arg('levels', '').split(',').filter(Boolean).map(Number);
const coach = COACHES.find(c => c.id === arg('coach', 'luna'));
if (!coach || sizes.some(s => !SIZES[s])) { console.error(`--coach ${COACHES.map(c => c.id).join('|')}, --sizes ${Object.keys(SIZES).join(',')}`); process.exit(2); }
const pet = arg('pet'), moments = Number(arg('moments', '3')), showsOnly = process.argv.includes('--shows'), quick = process.argv.includes('--quick'), inEnglish = arg('lang') === 'en';
if ((pet && !TOWN_PETS.some(t => t.id === `town:${pet}`)) || !(moments >= 1)) { console.error(`--pet ${TOWN_PETS.map(t => t.id.slice(5)).join('|')}, --moments 1 or more`); process.exit(2); }
const out = resolve('test-results/pictures', `${pet ? `${coach.id}-${pet}` : coach.id}${inEnglish ? '-en' : ''}`); await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const server = arg('url') ? null : createServer(async (q, r) => { let path = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html'; if (path.includes('..')) { r.writeHead(400); return r.end(); }
  try { const d = await readFile(join(process.cwd(), path)); r.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } });
if (server) await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = arg('url') || `http://127.0.0.1:${server.address().port}/`, chrome = findChrome(); if (!chrome) { console.error('Set CHROMIUM_BIN to an installed Chrome/Chromium.'); process.exit(2); }
const profile = await mkdtemp(join(tmpdir(), 'yoga2-pictures-')), debug = await freePort();
const browser = spawn(chrome, ['--headless=new', '--mute-audio', '--js-flags=--stack-size=500', `--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, '--no-first-run', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  ...drawWith(), 'about:blank'], { stdio: 'ignore' });
closeWithTool(browser);
const pictures = [], wrong = [], bad = (where, what) => { wrong.push({ where, what }); console.log(`FAIL ${where}: ${what}`); };
try {
  let target; for (let i = 0; i < 60 && !target; i++) { await sleep(500); try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(t => t.type === 'page'); } catch { /* not up yet */ } }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiting = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') bad('page', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]); };
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const page = async body => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(f,ms)=>{const end=Date.now()+ms;while(Date.now()<end){if(await f())return true;await sleep(200);}return false;},L=window.__yoga2Levels;${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.error || r.result?.exceptionDetails) throw new Error(r.error?.message || r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
  const turnTo = async size => { const [width, height, mobile] = SIZES[size]; await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: inTheWay ? .4 : mobile ? 2 : 1, mobile, screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }); await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 }); };
  for (const d of ['Page', 'Runtime', 'Network']) await send(`${d}.enable`);
  await send('Network.setBlockedURLs', { urls: ['*api.github.com*', '*trycloudflare*', '*ngrok*', '*huggingface*', '*.litertlm*'] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: SILENT_PAGE }); for (const f of ['./random-person/in-page.js', './screen-pictures/in-page.js']) await send('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(new URL(f, import.meta.url), 'utf8') });
  if (inEnglish) await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('yoga2.language', 'en');` });
  if (pet) await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem(${JSON.stringify(MY_PETS_KEY)}, ${JSON.stringify(JSON.stringify({ list: [], with: `town:${pet}` }))})` });
  await turnTo(sizes[0]); await send('Page.navigate', { url });
  for (let i = 0; ; i++) { if (i > 300) throw new Error('the page did not get ready in 90 s'); try { if (await page(`return Boolean(L && document.getElementById('loading')?.hidden)`)) break; } catch { /* loading */ } await sleep(300); }
  if (coach.file) await page(`const v = new URL(document.querySelector('script[src*="app.js?v="]').src), from = p => new URL(p + v.search, v).href, { coachFile } = await import(from('./coach/model/coaches.js')), glb = await (await fetch(coachFile(${JSON.stringify(coach.file)}))).blob(), files = new DataTransfer(); files.items.add(new File([glb], ${JSON.stringify(coach.name)} + '.glb'));
    const e = document.getElementById('coach-glb'); e.files = files.files; e.dispatchEvent(new Event('change', { bubbles: true })); if (!await until(() => document.getElementById('coach-glb-status').textContent.includes(${JSON.stringify(coach.name)}), 90000)) throw new Error('the coach was not changed');`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y: 300, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 195, y: 300, button: 'left', clickCount: 1 }); await sleep(1500);

  /** In English: what has been shown or said since the last look and has no English (devices/language), and what stands on the page in Chinese now. Each once. */
  const told = new Set(), stillChinese = async () => {
    const now = await page(`const known = globalThis[Symbol.for('yoga2.shared')]?.language?.missing ?? [], seen = []; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) if (/[\\u3400-\\u9fff]/.test(n.data) && n.parentElement.checkVisibility() && !n.parentElement.closest('[translate="no"],script,style,#language-zh')) seen.push(n.data.trim()); return [...new Set([...known, ...seen])];`);
    return now.filter(l => !told.has(l) && told.add(l));
  };

  /** The same moment in every size. lesson: she and the mat must be seen. */
  const take = async (place, { lesson = false } = {}) => {
    for (const size of sizes) {
      await turnTo(size); await sleep(2500);   // the camera finds its place for the new shape
      const where = `${place}-${size}`, look = await page(`const s = await window.__pictures.look(); return { ...s, wide: document.documentElement.scrollWidth > innerWidth + 1, layout: window.__person.layout() };`);
      const data = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result?.data;
      if (!data) { bad(where, 'no picture'); continue; }
      await writeFile(join(out, `${where}.jpg`), Buffer.from(data, 'base64'));
      pictures.push({ where, ...look }); console.log(`     ${where}`);
      if (inEnglish) for (const l of await stillChinese()) bad(where, `still Chinese: ${l}`);
      if (look.wide) bad(where, 'the page is wider than the screen');
      for (const l of new Set(look.layout)) bad(where, l);
      if (lesson) for (const l of [...inFront(look), ...outside(look)]) bad(where, l);
    }
    await turnTo(sizes[0]); await sleep(500);
  };

  /** The whole lesson, a look every 3 s of it, in every size: the camera rises and turns with the pose, so one moment says little of the rest. A picture of the first of each fault. */
  const wholeLesson = async n => {
    for (const size of sizes) {
      await turnTo(size); await sleep(2500);
      const end = await page(`return Number(document.getElementById('seek').max)`), said = new Set();
      for (let t = 1.5; t < end - 12; t += 3) { // not to its end: the course goes on by itself between two looks, and past it comes the result page
        const look = await page(`const e = document.getElementById('seek'); e.value = ${t}; e.dispatchEvent(new Event('input', { bubbles: true })); await sleep(1500); const s = await window.__pictures.look(); if (L.state.phase !== 'map' && L.state.phase !== 'lesson') throw new Error('the lesson was over while looking at ${Math.round(t)} s: ' + L.state.phase); return { ...s, at: Number(e.value) };`);
        const fresh = [...inFront(look), ...outside(look)].map(l => l.replace(/ \d+%$/, '')).filter(l => !said.has(l)); if (!fresh.length) continue;
        const where = `${n}-at-${Math.round(t)}s-${size}`, data = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result?.data; if (data) await writeFile(join(out, `${where}.jpg`), Buffer.from(data, 'base64'));
        pictures.push({ where, ...look }); for (const l of fresh) { said.add(l); bad(where, l); }
      }
    }
    await turnTo(sizes[0]); await sleep(500);
  };

  /** The whole show, a look every second of it, in every size: nothing of the place stands before her in any shot. What the show gives her to hold or to play with is hers. */
  const wholeShow = async (n, seconds) => {
    let looks = 0; if (!seconds) throw new Error('how long its show is is not known: nothing was looked at');
    for (const size of sizes) {
      await turnTo(size); await sleep(1500); const said = new Set();
      for (let t = .5; t < seconds; t += every) {
        const look = await page(`let s; for (let i = 0; i < 3 && !s?.her.length; i++) { L.holdShow(${t.toFixed(2)}); s = await window.__pictures.look(); } /* a slow machine may not have drawn it in 5 s */ if (L.state.phase !== 'show') throw new Error('the show was over while looking at ${t.toFixed(1)} s: ' + L.state.phase); return s;`); looks++;
        const fresh = inShot(look).filter(l => !said.has(l)); if (!fresh.length) continue;
        const where = `${n}-show-at-${t.toFixed(1)}s-${size}`, data = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result?.data; if (data) await writeFile(join(out, `${where}.jpg`), Buffer.from(data, 'base64'));
        pictures.push({ where, ...look }); for (const l of fresh) { said.add(l); bad(where, l); }
      }
    }
    await turnTo(sizes[0]); console.log(`     ${n}: ${looks} looks`);
  };

  // The yoga hall: the lesson standing, then the menu, a screen at a time.
  if (!inTheWay) {
  await take('hall', { lesson: true });
  await page(`document.getElementById('practice-settings').open = true; await sleep(500);`); await take('menu-top');
  for (const [i, sel] of ['#coach-card', '#pack-card', '#voice-card'].entries()) if (await page(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e || !e.checkVisibility()) return false; e.scrollIntoView({ block: 'start' }); await sleep(300); return true;`)) await take(`menu-${i + 2}${sel.replace('#', '-')}`);
  await page(`document.getElementById('practice-settings').open = false; await sleep(500);`);
  if (await page(`const b = document.getElementById('stage-course'); if (!b.checkVisibility()) return false; b.click(); await sleep(600); return true;`)) { await take('courses'); await page(`document.getElementById('stage-course').click();`); }
  }

  // The town, then every level: three moments of its show, its lesson with the camera and without, its result.
  await page(`document.getElementById('play-mode').click(); if (!await until(() => L.state.phase === 'map', 30000)) throw new Error('no town'); await sleep(4000);`);
  if (!inTheWay) await take('town');
  const wanted = levelOrder(LEVELS, CHAPTERS).filter(l => !only.length || only.includes(l.number)), levels = wanted.filter(l => isLesson(l) && !(inTheWay && l.show === 'nightclub')) /* the songs' shots are looked at by their own: docs/DANCE_MV.md */, rooms = inTheWay ? [] : wanted.filter(l => ROOMS.includes(l.kind));
  if (!levels.length && !rooms.length) throw new Error('no levels to look at');
  for (const level of levels) {
    const n = `${String(level.number).padStart(2, '0')}-${level.id}`;
    try {
      const seconds = await page(`if (L.state.phase !== 'map') { L.dispatch({ type: 'map' }); await until(() => L.state.phase === 'map', 15000); await sleep(1500); }
        L.dispatch({ type: 'go', id: ${JSON.stringify(level.id)} }); if (!await until(() => L.state.phase === 'show' && L.showTime > 1, 90000)) throw new Error('its show did not start: ' + L.state.phase); return L.state.showSeconds || 0;`);
      if (inTheWay) { await wholeShow(n, seconds); await page('L.holdShow(null);'); continue; }
      for (const [i, part] of Array.from({ length: moments }, (_, i) => .15 + (moments > 1 ? .7 * i / (moments - 1) : 0)).entries()) { if (!seconds && i) break; if (seconds) await page(`L.holdShow(${(seconds * part).toFixed(1)}); await sleep(600);`); await take(`${n}-show-${i + 1}`); }
      if (showsOnly) { await page('L.holdShow(null);'); continue; }
      await page(`L.holdShow(null); L.dispatch({ type: 'skip', by: 'pictures' }); if (!await until(() => L.state.phase === 'lesson', 15000)) throw new Error('no lesson: ' + L.state.phase); await sleep(4000);`);
      await take(`${n}-lesson-1`, { lesson: true });
      // Without the camera too: her picture is then the whole screen, seen from farther back (第 4 關's railing stood before that one only).
      await page(`const b = document.getElementById('camera-toggle'); if (b.getAttribute('aria-pressed') === 'true') b.click(); if (!await until(() => b.getAttribute('aria-pressed') === 'false', 10000)) throw new Error('the camera stayed on'); await sleep(8000);`);
      await take(`${n}-lesson-2-no-camera`, { lesson: true });
      if (!quick) await wholeLesson(`${n}-lesson`);
      await page(`L.dispatch({ type: 'lesson-done', by: 'pictures' }); if (!await until(() => L.state.phase === 'result', 8000)) throw new Error('no result: ' + L.state.phase); await sleep(1500);`);
      await take(`${n}-result`);
    } catch (error) { bad(n, error.message.split('\n')[0]); }
  }
  // The rooms have no show and no lesson: one look at each, its name on the wall and its choices.
  for (const room of rooms) {
    const n = `${String(room.number).padStart(2, '0')}-${room.id}`;
    try {
      await page(`if (L.state.phase !== 'map') { L.dispatch({ type: 'map' }); await until(() => L.state.phase === 'map', 15000); await sleep(1500); }
        L.dispatch({ type: 'go', id: ${JSON.stringify(room.id)} }); if (!await until(() => L.state.phase === 'choose', 90000)) throw new Error('the room did not open: ' + L.state.phase); await sleep(4000);`);
      await take(`${n}-room`);
    } catch (error) { bad(n, error.message.split('\n')[0]); }
  }
  ws.close();
} finally { browser.kill(); server?.close(); await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {}); }
await writeFile(join(out, 'result.json'), JSON.stringify({ coach: coach.id, sizes, wrong, pictures }, null, 1));
console.log(`${pictures.length} pictures in ${out}, ${wrong.length} wrong. Now look at every one.`);
process.exit(wrong.length ? 1 : 0);
