// The documents say what is there now (CLAUDE.md 「文件只寫現在的做法」): after files moved, a dozen documents still named the
// old places and nobody noticed (2026-12-17, 「把所有文件都review」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), read = f => readFileSync(join(root, f), 'utf8');
const DOCS = ['README.md', 'CLAUDE.md', ...readdirSync(join(root, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`), 'src/buildings/README.md', 'src/courses/README.md', 'src/levels/README.md', 'coaches/README.md', 'src/outfits/README.md', 'ios/README.md', 'report-server/README.md'];

test('every link in the documents leads to a file that is there', () => {
  for (const f of [...DOCS, 'docs/archive/PLAY_LEVELS-plan.md']) for (const [, to] of read(f).matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)) assert.ok(existsSync(join(root, dirname(f), decodeURIComponent(to))), `${f}: ${to}`);
});
test('issue 2400: docs/README.md, the index, lists every document in docs/', () => {
  const doc = read('docs/README.md');
  for (const f of readdirSync(join(root, 'docs')).filter(f => f.endsWith('.md') && f !== 'README.md')) assert.ok(doc.includes(`](${f})`), `docs/${f}: give it a line in docs/README.md`);
});
test('every program that a document names by its place is there', () => {
  const example = /aquarium|<|\*/; // the made-up building of the guide
  for (const f of DOCS) for (const [, p] of read(f).matchAll(/`((?:src|scripts|tests|templates|mac|ios|android|windows)\/[\w./-]+\.(?:m?js|py|sh|swift|kt|java|cs|json|css|html))`/g)) if (!example.test(p)) { const made = /^(tests\/m2-|.*\/build\/|.*\/out\/)/.test(p); assert.ok(made || existsSync(join(root, p)), `${f}: ${p}`); }
});
test('docs/MODULES.md names every module of the flow, the coach and the show kit', () => {
  const doc = read('docs/MODULES.md');
  for (const dir of ['src/flow', 'src/coach/lesson', 'src/coach/show', 'src/coach/roam', 'src/coach/talk', 'src/coach/model', 'src/show-kit']) for (const f of readdirSync(join(root, dir)).filter(f => f.endsWith('.js'))) assert.ok(doc.includes(f), `${dir}/${f}: say in docs/MODULES.md what it is for`);
});
test('README.md names every building of the town and every course', async () => {
  const doc = read('README.md'), { LEVELS } = await import('../src/levels/index.js'), { COURSES } = await import('../src/coach/lesson/course.js');
  for (const { name } of [...LEVELS, ...COURSES]) assert.ok(doc.includes(name), name);
  // Its table says how long each takes, as the lessons are now.
  const { ALL_LESSONS } = await import('../src/coach/lesson/course.js');
  for (const c of COURSES) { const s = Math.floor(c.lessons.reduce((n, l) => n + (l.duration || ALL_LESSONS[l].duration), 0)); assert.match(doc, new RegExp(`\\| ${c.name}[^|]*\\|[^|]*\\| ${s} 秒 \\|`), `${c.name}: ${s} 秒`); }
});

// 「文件寫清楚有那些rule」(2026-12-19): docs/RULES.md lists every rule once; the files and tests it names exist.
test('docs/RULES.md: every rule names a file and a test that exist', () => {
  const doc = read('docs/RULES.md');
  const tests = [...doc.matchAll(/tests\/[a-z0-9-]+\.test\.js/g)].map(m => m[0]);
  const files = [...doc.matchAll(/`((?:devices|coach|flow|show-kit)\/[a-z0-9/.-]+\.js)`/g)].map(m => `src/${m[1]}`);
  assert.ok(tests.length > 20 && files.length > 20);
  for (const f of [...tests, ...files]) assert.ok(existsSync(join(root, f)), f);
  assert.match(read('docs/MODULES.md'), /docs\/RULES\.md/);
});

// Issue 1668 (every document has its place): docs/FEATURES.md, one row a feature. Its programs, documents and tests are named short there; each is a file that exists.
test('issue 1892: docs/FEATURES.md: every program, document and test it names is there', () => {
  const doc = read('docs/FEATURES.md'), code = new Set(['src', 'scripts', 'report-server', 'android/app/src/main', 'ios', 'mac', 'windows'].flatMap(d => readdirSync(join(root, d), { recursive: true })).map(f => String(f).split(/[\\/]/).pop()));
  const gone = [];
  for (const [, f] of doc.matchAll(/`([\w./-]+\.(?:m?js|py|swift|java|kt|cs|xml|json|html|css))`/g)) if (f.includes('/') ? !existsSync(join(root, f)) : !code.has(f) && !existsSync(join(root, f))) gone.push(f);
  for (const [, f] of doc.matchAll(/(?<![\w/.-])((?:[\w-]+\/)*[A-Za-z_-]+\.md)\b/g)) if (!existsSync(join(root, f)) && !existsSync(join(root, 'docs', f))) gone.push(f);
  const rows = doc.split('\n').filter(l => l.startsWith('| ') && !/^\|[-|]+$/.test(l)), tests = rows.flatMap(l => [...l.split(' | ').at(-1).matchAll(/`([a-z][a-z0-9-]*)`/g)].map(m => m[1]));
  for (const t of tests) if (!existsSync(join(root, `tests/${t}.test.js`))) gone.push(`tests/${t}.test.js`);
  assert.ok(tests.length > 150, `${tests.length} tests named`); assert.deepEqual([...new Set(gone)], []);
});
test('issue 1892: docs/FEATURES.md leaves out no town tool, menu group or host address', async () => {
  // Counted from the code, so a new one fails here until FEATURES.md has a row for it.
  const doc = read('docs/FEATURES.md'), { COACH_TOOLS } = await import('../src/coach/talk/coach-tools.js'), { GROUPS } = await import('../src/devices/display/fullscreen-tools.js');
  const routes = [...new Set([...read('report-server/server.py').matchAll(/\/api\/[a-z-]+/g)].map(m => m[0]))];
  assert.ok(COACH_TOOLS.length > 10 && GROUPS.length > 5 && routes.length > 5);
  const missing = [...COACH_TOOLS.map(t => t.name).filter(n => !doc.includes(`\`${n}\``)), ...GROUPS.map(([title]) => title).filter(t => !doc.includes(t)), ...routes.filter(r => !doc.includes(r))];
  assert.deepEqual(missing, []);
});
test('issue 1892: docs/FEATURES.md counts the AI\'s commands and the town\'s tools as they are', async () => {
  const { COACH_TOOLS } = await import('../src/coach/talk/coach-tools.js'), { AI_COMMANDS } = await import('../src/coach/talk/voice-controls.js');
  const [, commands, tools] = read('docs/FEATURES.md').match(/`AI_COMMANDS`（(\d+) 個.*?`COACH_TOOLS`（(\d+) 個）/) || [];
  assert.deepEqual([Number(commands), Number(tools)], [Object.keys(AI_COMMANDS).length, COACH_TOOLS.length]);
});
test('issue 2150: docs/FEATURES.md tells the heat bridge of every app that has one, and a show that goes on by itself', () => {
  const row = start => read('docs/FEATURES.md').split('\n').find(l => l.startsWith(start));
  for (const f of ['mac/Yoga2/HeatBridge.swift', 'android/app/src/main/java/io/github/wangchengyeh/yoga2/HeatBridge.java']) if (existsSync(join(root, f))) assert.ok(row('| 知道手機多熱').includes(f.split('/').at(-1)), f);
  assert.doesNotMatch(row('| 暫停：'), /從背景回來後按「繼續」/); // a lesson waits for 「繼續」, a show does not
  assert.doesNotMatch(row('| 每個動作的資料') ?? '| 八個姿勢的卡片', /八個姿勢/);
});
