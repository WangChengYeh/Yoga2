// Score a run: the same parser the app uses turns each reply into a command (or none).
import { readFileSync, writeFileSync } from 'node:fs';
const root = process.env.HOME + '/Documents/Claude/Yoga2';
const { aiCommandPhrase } = await import(root + '/src/coach/talk/voice-controls.js');
const out = [];
for (const file of process.argv.slice(2)) {
  const run = JSON.parse(readFileSync(file, 'utf8'));
  let right = 0, wrong = 0, missed = 0; const rows = [];
  for (const r of run.results) {
    const got = aiCommandPhrase(r.reply), ok = got === r.expect;
    if (ok) right++; else if (got) wrong++; else missed++;
    rows.push(`| ${r.text} | ${r.expect ?? '(chat)'} | ${got ?? '(answer)'} | ${r.seconds.toFixed(2)} | ${ok ? '✓' : got ? '✗ wrong' : '✗'} |`);
  }
  const secs = run.results.map(r => r.seconds).sort((a, b) => a - b), med = secs[Math.floor(secs.length / 2)];
  out.push(`## ${run.model} · ${run.backend}\n\nRight ${right}/${run.results.length}, wrong action ${wrong}, missed ${missed}; median ${med.toFixed(2)} s, load ${run.loadSeconds.toFixed(1)} s\n\n| Sentence | Expected | Model ran | Seconds | OK |\n|---|---|---|---|---|\n${rows.join('\n')}\n`);
  console.log(`${run.model} ${run.backend}: right ${right}/${run.results.length} wrong ${wrong} missed ${missed} median ${med.toFixed(2)}s load ${run.loadSeconds.toFixed(1)}s`);
}
writeFileSync(process.env.HOME + '/Documents/Claude/runs/litert/SUMMARY.md', '# LiteRT-LM on the Mac, 34 voice sentences\n\n' + out.join('\n'));
