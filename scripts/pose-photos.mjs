// 姿勢對照 (src/courses/README.md; the person, 2026-12-21: 「你每個姿勢都要 chrome 去查正確的姿勢，找到圖，比對，手腳的角度都要對」
// 「開發比對用的，課程json 要有link」「使用drive photo 做比對」): one page with each lesson's reference photo, the copy on the
// person's Google Drive (yoga2/pose-photos/<photo.file>, read from the Drive folder synced on this Mac; --drive <folder>
// for another place), beside the coach in that lesson (scripts/pose-sheet.mjs, front, front 45°, side and back at each hold), and what
// was found for hands, feet, arms, legs, trunk and head. Lessons with no photo yet are listed first.
//   node scripts/pose-photos.mjs                 every lesson
//   node scripts/pose-photos.mjs --only y1-tree  one lesson (several: y1-tree,y1-cobra)
// Writes test-results/pose-photos/index.html; open it in a browser (the photos load from their sites).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { ALL_LESSONS } from '../src/courses/index.js';
import { PHOTO_PARTS } from '../src/courses/pack.js';

const arg = (name) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
const only = arg('only')?.split(',');
const out = resolve('test-results/pose-photos'); mkdirSync(out, { recursive: true });
// Google Drive for desktop: ~/Library/CloudStorage/GoogleDrive-<account>/<My Drive>/yoga2/pose-photos.
const cloud = join(homedir(), 'Library/CloudStorage');
const drive = arg('drive') ?? (existsSync(cloud) ? readdirSync(cloud).filter((a) => a.startsWith('GoogleDrive-'))
  .flatMap((a) => readdirSync(join(cloud, a)).map((d) => join(cloud, a, d, 'yoga2/pose-photos'))).find(existsSync) : undefined);
if (!drive) console.log('Google Drive yoga2/pose-photos not found on this Mac; give --drive <folder>');
const lessons = Object.values(ALL_LESSONS).filter((l) => !only || only.includes(l.id));
const PART = { hands: '手掌', feet: '腳掌', arms: '手臂', legs: '腿', trunk: '軀幹', head: '頭' };
const VIEW = { front: '正面', side: '側面', front45: '左前 45°', back: '背面' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

for (const l of lessons) {
  process.stdout.write(`${l.id} … `);
  execFileSync(process.execPath, ['scripts/pose-sheet.mjs', '--only', l.id], { stdio: 'ignore' });
  copyFileSync(resolve('test-results/pose-sheet/poses.png'), resolve(out, `${l.id}.png`));
  console.log('ok');
}
const missing = lessons.filter((l) => !l.photo);
const rows = [...missing, ...lessons.filter((l) => l.photo)].map((l) => {
  const p = l.photo;
  const local = p && drive && existsSync(join(drive, p.file)) && (copyFileSync(join(drive, p.file), resolve(out, 'photo-' + p.file)), 'photo-' + p.file);
  const photo = p ? `${local ? `<a href="${esc(p.drive)}"><img class="ref" src="${esc(local)}" alt="${esc(l.name)} 參考照片"></a>` : `<div class="none">Drive 上找不到 ${esc(p.file)}</div>`}
    <div class="note"><a href="${esc(p.page)}">教學頁</a>・<a href="${esc(p.drive)}">Drive</a></div><div class="note">${esc(VIEW[p.view])}・比對於 ${esc(p.checked)}</div>
    <table>${PHOTO_PARTS.map((k) => `<tr><th>${PART[k]}</th><td>${esc(p.result[k])}</td></tr>`).join('')}</table>` : '<div class="none">還沒有參考照片：照 SOP 用 Chrome 查、比對，寫進 photo。</div>';
  return `<section><h2>${esc(l.name)} <small>${esc(l.id)}</small></h2><div class="pair"><div>${photo}</div><img class="ours" src="${esc(l.id)}.png" alt="${esc(l.name)} 教練"></div></section>`;
}).join('\n');
writeFileSync(resolve(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>姿勢對照</title>
<style>body{font:14px system-ui;margin:16px}section{border-top:1px solid #ccc;padding:8px 0}.pair{display:grid;grid-template-columns:minmax(280px,1fr) 2fr;gap:12px;align-items:start}
.ref{width:100%;max-height:360px;object-fit:contain;background:#eee}.ours{width:100%}.none{color:#b00;padding:24px;background:#fee}th{text-align:left;padding-right:8px;white-space:nowrap}small{color:#888}.note{color:#666}</style>
<h1>姿勢對照：${lessons.length} 個動作，${missing.length} 個還沒比對</h1>
${rows}`);
console.log(`test-results/pose-photos/index.html: ${lessons.length} lessons, ${missing.length} without a photo`);
