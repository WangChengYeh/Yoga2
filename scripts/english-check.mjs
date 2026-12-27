// Which Chinese of the app has no English yet: node scripts/english-check.mjs [part of a file's name]. tests/english.test.js fails on what this finds.
// Reads the code, not the running app: every Chinese text in src/ (a text put together, `第 ${n} 關`, counts as 「第 {0} 關」) and every text of the page.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';
import { learn, tr } from '../src/devices/language/index.js';

const SRC = new URL('../src/', import.meta.url), HAN = /[\u3400-\u9fff]/;

/** Not for a person to read, so without English: what the app listens for, letters it looks up, code for the graphics card. A whole file, or the texts that match. */
export const NOT_SHOWN = {
  'flow/company.js': /^[对對][馆館]樓?/, 'flow/my-buildings.js': /^零一二三/, 'coach/lesson/panel.js': /^一二三四/, 'flow/report-panel.js': /^yoga2-/, 'coach/body/marks.js': /^uniform /, 'show-kit/twin.js': /^#include /, 'logs/task-performance-panel.js': /^<svg/,
  'devices/platform/index.js': /./ /* the Chinese for a computer instead of a phone; English says “device” */, 'devices/bars/hint.js': /^有傷，/, 'courses/lessons/lunge.js': /^向前[馬马]步$/, 'courses/references.js': /./ /* what a pose was compared with */, 'courses/packs/yoga1-standing.js': /./ /* its shown texts: tests/english-voice.test.js */, 'coach/talk/voice-controls.js': /^[^。]*$/, 'coach/talk/coach-tools.js': /^[^。]*$/ /* the same, and examples for the Chinese AI; what is shown of them: tests/english-ai.test.js */, 'coach/talk/voice-intents.js': /^[^。，]*$|\(\?/ /* words listened for; her answers have a 。 */,
};
/** Not in English yet, a part at a time (the person, 2026-12-27: 「立刻做中英版讓使用者選」). Take a file off when its English is there; add none. */
export const STILL = ['app.js', 'coach/lesson/pose-places.js', 'devices/platform/remote-switch.js',
  'flow/remote-body.js', 'flow/remote-coach.js', 'flow/remote-commands.js', 'flow/remote-events.js', 'flow/remote-guide.js', 'flow/remote-http.js', 'flow/remote-menu.js', 'flow/remote-packs.js', 'flow/remote-speech.js', 'flow/remote-things.js', 'flow/remote.js', 'flow/screen-words.js'];

const parts = n => n.type === 'Literal' && typeof n.value === 'string' ? [n.value]
  : n.type === 'TemplateLiteral' ? n.quasis.flatMap((q, i) => i < n.expressions.length ? [q.value.cooked, null] : [q.value.cooked])
    : n.type === 'BinaryExpression' && n.operator === '+' ? [...parts(n.left), ...parts(n.right)] : [null];
const asksEnglish = n => n.type === 'CallExpression' && n.callee.name === 'english', returns = n => n.type === 'ReturnStatement' || n.type === 'BlockStatement' && returns(n.body.at(-1));
/** Every Chinese text written in this code: [{ line, text }]. */
export function textsOf(code) {
  const out = [];
  const visit = n => {
    if (!n || typeof n.type !== 'string') return;
    // Written for Chinese alone, with its English beside it: `english() ? … : 中文`, and what stands after `if (english()) return …`.
    if (n.type === 'ConditionalExpression' && asksEnglish(n.test)) { visit(n.consequent); return; }
    if (n.type === 'BlockStatement') { for (const step of n.body) { visit(step); if (step.type === 'IfStatement' && asksEnglish(step.test) && returns(step.consequent)) return; } return; }
    const p = parts(n);
    if (p.some(x => x !== null)) {
      let i = 0, text = '', hole = false; for (const x of p) { if (x === null) { if (!hole) text += `{${i++}}`; hole = true; } else { if (x) hole = false; text += x; } }
      if (HAN.test(text)) out.push({ line: n.loc.start.line, text });
      const inner = m => { if (m.type === 'TemplateLiteral') m.expressions.forEach(visit); else if (m.type === 'BinaryExpression' && m.operator === '+') { inner(m.left); inner(m.right); } else if (m.type !== 'Literal') visit(m); }; inner(n); return;
    }
    for (const k in n) if (!['loc', 'range', 'start', 'end', 'type'].includes(k)) { const v = n[k]; if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === 'object') visit(v); }
  };
  visit(espree.parse(code, { ecmaVersion: 2024, sourceType: 'module', loc: true })); return out;
}
/** Every Chinese text on the page itself. */
export function pageTexts(html) {
  const bare = html.replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>/g, ''), out = new Set();
  for (const m of bare.matchAll(/>([^<]+)</g)) if (HAN.test(m[1])) out.add(m[1].trim());
  for (const m of bare.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]*)"/g)) if (HAN.test(m[1])) out.add(m[1]);
  return [...out].filter(t => t !== '中文' && t !== '中文／English').map(t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
}
export async function books() { return Promise.all(readdirSync(new URL('devices/language/en/', SRC)).filter(f => f !== 'index.js' && f !== 'hear.js').map(async f => (await import(new URL(`devices/language/en/${f}`, SRC))).default)); }
/** What the phone and computer apps hand to the page to show (their own windows have the English beside the Chinese: inEnglish). */
export const SHELLS = ['android/app/src/main/java', 'android/app/src/debug/java', 'ios/Yoga2', 'mac/Yoga2', 'windows/Yoga2'].flatMap(d => readdirSync(new URL(`../${d}/`, import.meta.url), { recursive: true }).map(f => `${d}/${String(f).replaceAll('\\', '/')}`))
  .filter(f => /\.(?:java|kt|swift|cs)$/.test(f) && !/(?:SelfTest|RemoteCheck|TestSound|PracticeView|MainForm)\.|mac\/Yoga2\/main\.swift/.test(f));
export const shellTexts = code => code.split('\n').flatMap((l, i) => (/^\s*(?:\/\/|\*|\/\*)/.test(l) ? [] : [...l.replace(/\s\/\/ .*$/, '').replace(/\\\((?:[^()]|\([^()]*\))*\)|\$\{[^{}]*\}|\$\w+/g, '7').replace(/\{[^{}"]*\}/g, m => (HAN.test(m) ? m : '7')).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => ({ line: i + 1, text: m[1] })).filter(t => HAN.test(t.text))));
/** → [{ file, line, text }] without English; all: also the files that are STILL to come. */
export async function missing({ all = false } = {}) {
  learn(...await books()); const out = [], seen = new Set();
  const look = (file, line, text) => { if (seen.has(text) || !HAN.test(tr(text))) return; seen.add(text); out.push({ file, line, text }); };
  try {
    for (const t of pageTexts(readFileSync(new URL('index.html', SRC), 'utf8'))) look('index.html', 0, t);
    for (const file of readdirSync(SRC, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.js') && !f.startsWith('devices/language/')).sort()) {
      if (!all && STILL.includes(file)) continue; const code = readFileSync(new URL(file, SRC), 'utf8'); if (!HAN.test(code)) continue;
      for (const { line, text } of textsOf(code)) if (!NOT_SHOWN[file]?.test(text)) look(file, line, text);
    }
    for (const file of SHELLS) for (const { line, text } of shellTexts(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))) look(file, line, text);
  } finally { learn(null); }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv[2] || '', found = (await missing({ all: true })).filter(m => m.file.includes(only));
  for (const m of found) console.log(`${m.file}:${m.line}\t${m.text.replaceAll('\n', '\\n')}`); console.log(`${found.length} without English`);
}
