// One download per venue / show on the website (the person, 2026-12-12: 「你要打包！」): 180 small
// files over 4G used under half the link (iPhone 13: 3.6 MB in 40 s, the link 1.9 Mbit/s), each
// file waiting its turn. Packs every file a manifest lists into packs/<id>.bin (full size) and
// packs/<id>.s.bin (phone-size pictures, scripts/pack-small.mjs), and records them in the manifest
// as `pack` and `packSmall` (file, bytes, sha256).
// The packs sit at the repository's root, served by GitHub Pages only: the apps read their local
// files one by one (dist/ copies public/, not packs/).
// Format: "YPK1", the header's length (uint32, little-endian), the header (JSON: files, each with
// file, offset, bytes, type), then the files' bytes back to back (offsets count from there).
// Runs at the end of scripts/pack-shows.mjs, and alone: node scripts/pack-bundles.mjs
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const MAGIC = 'YPK1';
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gltf: 'model/gltf+json', bin: 'application/octet-stream', m4a: 'audio/mp4', mp3: 'audio/mpeg' };
export const typeOf = file => TYPES[file.split('.').pop().toLowerCase()] || 'application/octet-stream';

export async function packOne(root, list) {
  const parts = [], files = [];
  let offset = 0;
  for (const file of list) {
    const bytes = await readFile(`${root}/${file}`);
    files.push({ file, offset, bytes: bytes.length, type: typeOf(file) }); parts.push(bytes); offset += bytes.length;
  }
  const head = Buffer.from(JSON.stringify({ files }));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  return Buffer.concat([Buffer.from(MAGIC), len, head, ...parts]);
}

export async function packBundles(out = 'public/shows', packs = 'packs', only = null) {
  await mkdir(packs, { recursive: true });
  const ids = (await readdir(out, { withFileTypes: true })).filter(d => d.isDirectory() && d.name !== 'pool').map(d => d.name);
  const lines = [];
  for (const id of only || ids.sort()) {
    const path = `${out}/${id}/manifest.json`;
    if (!existsSync(path)) continue;
    const m = JSON.parse(await readFile(path, 'utf8'));
    for (const [key, name, pick] of [['pack', `${id}.bin`, f => f.file], ['packSmall', `${id}.s.bin`, f => f.small?.file || f.file]]) {
      const buf = await packOne(out, m.files.map(pick));
      await writeFile(`${packs}/${name}`, buf);
      m[key] = { file: name, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex') };
    }
    await writeFile(path, JSON.stringify(m, null, 2) + '\n');
    lines.push(`${id}: pack ${(m.pack.bytes / 1e6).toFixed(2)} MB, phone ${(m.packSmall.bytes / 1e6).toFixed(2)} MB`);
  }
  return lines;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log((await packBundles()).join('\n'));
