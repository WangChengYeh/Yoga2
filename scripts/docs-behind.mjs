// Which documents may be behind (docs/RULES.md 「工作方式」 18; ChengYeh, 2026-12-24: 「要持續修改文件」). A document that says
// 「對照到 vX.Y.Z」 was read against the code of that version: this lists the code it names that has changed since. It says where to
// look, not what is wrong; whoever looked, and put right what was, moves the version on.
//   node scripts/docs-behind.mjs            (after each release; needs the repo's tags: git fetch --tags)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The version a document was last read against, or null. */
export const checkedAt = text => /對照到 v(\d+\.\d+\.\d+)/.exec(text)?.[1] ?? null;
/** The changed files a document names: by path (from the repo's top or from src/), or by the file's name in code marks. */
export const named = (text, changed) => changed.filter(f => text.includes(f.replace(/^src\//, '')) || text.includes(`\`${f.split('/').at(-1)}\``));
export const documents = () => ['README.md', ...readdirSync('docs').filter(f => f.endsWith('.md')).map(f => `docs/${f}`)].map(file => ({ file, text: readFileSync(file, 'utf8') })).map(d => ({ ...d, at: checkedAt(d.text) })).filter(d => d.at);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const now = JSON.parse(readFileSync('package.json', 'utf8')).version;
  for (const { file, text, at } of documents()) {
    if (at === now) { console.log(`${file}：對照到 v${at}，就是現在這一版`); continue; }
    // A release puts its version into every import (?v=): a file where nothing else changed is not a change.
    const diff = execFileSync('git', ['diff', '-U0', `v${at}`, 'HEAD', '--', 'src', 'report-server'], { encoding: 'utf8', maxBuffer: 1 << 28 }), changed = [];
    for (const part of diff.split(/^diff --git /m).slice(1)) {
      const lines = sign => part.split('\n').filter(l => l.startsWith(sign) && !l.startsWith(sign.repeat(3))).map(l => l.slice(1).replace(/\?v=[\d.]+/g, '')).join('\n');
      if (lines('+') !== lines('-')) changed.push(/ b\/(\S+)/.exec(part)[1]);
    }
    const list = named(text, changed); console.log(`${file}：對照到 v${at}，現在是 v${now}；它寫到的程式有 ${list.length} 個改過${list.length ? `\n${list.map(f => `  ${f}`).join('\n')}` : ''}`);
  }
}
