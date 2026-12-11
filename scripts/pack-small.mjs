// Phone-size copies of the packed pictures (the person, 2026-12-12: smaller pictures are fine on a
// phone; 「圖像錯是程式bug」, a wrong picture is a bug, not a smaller one). For every .jpg a manifest
// lists, writes <name>.s.jpg beside it at SMALL px on its long side, and puts it in the manifest as
// the entry's `small` (file, bytes, sha256); `smallBytes` is the manifest's total on a phone.
// Runs at the end of scripts/pack-shows.mjs, and alone: node scripts/pack-small.mjs
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const SMALL = 256;
export const smallName = file => file.replace(/\.jpe?g$/i, '.s.jpg');

export async function packSmall(out = 'public/shows') {
  const ids = (await readdir(out, { withFileTypes: true })).filter(d => d.isDirectory() && d.name !== 'pool').map(d => d.name);
  const lines = [];
  for (const id of ids) {
    const path = `${out}/${id}/manifest.json`;
    if (!existsSync(path)) continue;
    const m = JSON.parse(await readFile(path, 'utf8'));
    for (const f of m.files) {
      if (!/\.jpe?g$/i.test(f.file) || /\.s\.jpg$/.test(f.file)) continue;
      const file = smallName(f.file), to = `${out}/${file}`;
      if (!existsSync(to)) execFileSync('python3', ['-I', '-c', `import sys;from PIL import Image;i=Image.open(sys.argv[1]);w,h=i.size;k=min(1,${SMALL}/max(w,h));i.convert("RGB").resize((max(1,round(w*k)),max(1,round(h*k))),Image.LANCZOS).save(sys.argv[2],"JPEG",quality=82)`, `${out}/${f.file}`, to]);
      const bytes = await readFile(to);
      f.small = { file, bytes: (await stat(to)).size, sha256: createHash('sha256').update(bytes).digest('hex') };
    }
    m.smallBytes = m.files.reduce((s, f) => s + (f.small?.bytes ?? f.bytes), 0);
    await writeFile(path, JSON.stringify(m, null, 2) + '\n');
    lines.push(`${id}: ${(m.bytes / 1e6).toFixed(2)} MB, on a phone ${(m.smallBytes / 1e6).toFixed(2)} MB`);
  }
  return lines;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log((await packSmall()).join('\n'));
