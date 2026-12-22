// One result put in the text of a release: node scripts/release-note.mjs FILE "<check>：<result>" (scripts/release.sh note).
// The text belongs to everyone: Agent 2 adds the Android phone's results by hand while the apps are still being built
// (docs/RULES.md 「工作方式」 15). So FILE is the text as it stands on GitHub now, and only this check's own line changes:
//  - a line of the same check that was still waiting (「檢查中」「稍後補上」「還沒…」「由 Agent 2…」) gives way to the new one;
//  - a line with a result stays, and a line that only says the result comes later is not put beside it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const HEADING = '### 檔案與檢查（陸續補上）';
const LATER = /稍後補上|還沒|這次沒|由 Agent 2|要重跑/, WAITING = new RegExp(`${LATER.source}|檢查中`);
const checkOf = line => /^- ([^：]+)：/.exec(line)?.[1];

export function addNote(text, line) {
  const now = `- ${line}`, check = checkOf(now), same = l => Boolean(check) && checkOf(l) === check;
  // Written by a web-only publish; the apps are being added now.
  let lines = text.replace(/\r\n/g, '\n').trimEnd().split('\n').filter(l => !l.startsWith('- App：這一版只更新網頁'));
  if (lines.includes(now) || (LATER.test(line) && lines.some(l => same(l) && !WAITING.test(l)))) return `${lines.join('\n')}\n`;
  const old = lines.findIndex(l => same(l) && WAITING.test(l));
  if (old >= 0) lines[old] = now;
  else {
    if (!lines.includes(HEADING)) lines = [...lines, '', HEADING];
    // After the last line of this part's own list; what follows it (another part, someone's own lines) stays where it is.
    let at = lines.indexOf(HEADING) + 1;
    while (lines[at]?.startsWith('- ')) at++;
    lines.splice(at, 0, now);
  }
  return `${lines.join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, line] = process.argv.slice(2);
  if (!file || !line) { console.error('usage: node scripts/release-note.mjs FILE "<check>：<result>"'); process.exit(2); }
  writeFileSync(file, addNote(readFileSync(file, 'utf8'), line));
}
