// A building of a player's own, packed for 我的街區 (issue 1007; src/buildings/README.md 「建築公司」): its four files, as Claude made them in a
// working tree, into one zip, with a manifest; then on our Drive where the host gives it out by the request's ID.
//   node scripts/building-pack.mjs <request id> <level id> [--drive <folder>]       level id: own-<8 hex> (the request's first 8)
//   node scripts/building-pack.mjs --sign-all          every building on the Drive packed before there were signatures (issue 2080) signed, as a new version
//   node scripts/building-pack.mjs <request id> --read          print what was asked (and where its photo is), and mark it as being built
//   node scripts/building-pack.mjs <request id> --refuse <why>  not built: the player is told why
// The zip's entries are stored, not compressed (every phone reads them), named as in src/: levels/<id>.js, buildings/<id>.js,
// venues/<id>.js, shows/<id>.js. Writes <drive>/buildings/<request id>/building.zip and state.json { state: 'done', name, version }.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
// look.jpg: the front of the building from `npm run building` (its first third), for the lists a player chooses from (issues 1084, 1075).
async function look(id, to) {
  const from = join(root, 'test-results', 'building', id, 'building.jpg'); if (!existsSync(from)) { console.log(`  no picture to choose by: run npm run building -- ${id} first`); return; }
  try { const tall = Number(/pixelHeight: (\d+)/.exec(execFileSync('sips', ['-g', 'pixelHeight', from], { encoding: 'utf8' }))[1]); execFileSync('sips', ['-c', String(tall), String(tall), '--cropOffset', '0', '0', from, '--out', to], { stdio: 'ignore' }); }
  catch { await writeFile(to, await readFile(from)); }
}
import { existsSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';
import { globSync } from 'node:fs';

import { readZip } from '../src/devices/code/bundle.js';
import { SIGNATURE, checkSigned, signedText } from '../src/devices/code/signed.js';
import { publicJwk, signBytes } from './building-key.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const crc = (() => { const t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); return b => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
/** files: [[name, Buffer]] → a zip with stored entries. */
export function storedZip(files) {
  const parts = [], central = []; let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name, 'utf8'), c = crc(data), head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt32LE(c, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(0x800, 8); dir.writeUInt32LE(c, 16); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(data.length, 24); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(at, 42);
    parts.push(head, n, data); central.push(dir, n); at += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, cd, end]);
}
/** files as for storedZip, without a signature → the zip, signed with this Mac's key (src/devices/code/signed.js checks it). */
export async function signedZip(files, key) {
  const signature = signBytes(await signedText(new Map(files)), key);
  return storedZip([...files, [SIGNATURE, Buffer.from(JSON.stringify({ signature }))]]);
}
/** The Google Drive folder yoga2 on this Mac (Drive for desktop). */
export function driveFolder() { for (const base of [join(homedir(), 'Library/CloudStorage')]) { if (!existsSync(base)) continue; for (const d of globSync(join(base, 'GoogleDrive-*/*/yoga2'))) return d; } return null; }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf('--drive'), drive = at < 0 ? driveFolder() : resolve(args.splice(at, 2)[1]), [request, id] = args;
  const stop = t => { console.error(t); process.exit(1); };
  if (request === '--sign-all') {
    if (!drive) stop('No Google Drive folder yoga2 on this computer.');
    const mine = [publicJwk()];
    for (const zipFile of globSync(join(drive, 'buildings', '*', 'building.zip'))) {
      const folder = join(zipFile, '..'), asked = basename(folder), files = await readZip(await readFile(zipFile)), was = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8'));
      if (await checkSigned(files, asked, { keys: mine }).then(() => true, () => false)) { console.log(`${asked.slice(0, 4)}…: signed already`); continue; }
      // Only one untouched since we packed it: its file is as old as the version its state names (a minute, for the Drive).
      if (files.has(SIGNATURE) || Math.abs(statSync(zipFile).mtimeMs - Date.parse(was.version)) > 60000 || JSON.parse(new TextDecoder().decode(files.get('manifest.json'))).id !== `own-${asked.slice(0, 8)}`) { console.log(`${asked.slice(0, 4)}…: NOT signed: it is not as we packed it; look at it, then pack it again`); process.exitCode = 1; continue; }
      await writeFile(zipFile, await signedZip([...files].map(([n, b]) => [n, Buffer.from(b)]))); await writeFile(join(folder, 'state.json'), JSON.stringify({ ...was, version: new Date().toISOString() }));
      console.log(`${asked.slice(0, 4)}…: signed (${was.name})`);
    }
    process.exit();
  }
  if (id === '--read' || id === '--refuse') {
    if (!/^[0-9a-f]{16}$/.test(request || '') || !drive) stop('usage: node scripts/building-pack.mjs <request id> --read | --refuse <why>');
    const folder = join(drive, 'buildings', request); if (!existsSync(join(folder, 'request.json'))) stop(`No request ${request} on the Drive.`);
    // A made one being made again keeps its name and version, so the towns keep it until the new one is packed (issue 1241); refused, it is as it was before, with why.
    const was = await readFile(join(folder, 'state.json'), 'utf8').then(JSON.parse, () => ({}));
    if (id === '--refuse') { const why = args.slice(2).join(' ').trim() || '這一棟蓋不了。'; await writeFile(join(folder, 'state.json'), JSON.stringify(was.version ? { state: 'done', name: was.name, version: was.version, why } : { state: 'failed', why })); console.log(`refused: ${why}`); process.exit(); }
    const asked = JSON.parse(await readFile(join(folder, 'request.json'), 'utf8'));
    await writeFile(join(folder, 'state.json'), JSON.stringify({ state: 'building', ...(was.version ? { name: was.name, version: was.version } : {}) }));
    console.log(`asked (${asked.at || ''}): ${asked.text}`); if (existsSync(join(folder, 'photo.jpg'))) console.log(`photo: ${join(folder, 'photo.jpg')}`);
    for (let n = 1; existsSync(join(folder, `redo-${n}.json`)); n++) { const r = JSON.parse(await readFile(join(folder, `redo-${n}.json`), 'utf8')); console.log(`redo ${n} (${r.at || ''}): ${r.text}`); if (existsSync(join(folder, `redo-${n}.jpg`))) console.log(`photo: ${join(folder, `redo-${n}.jpg`)}`); } console.log(`build it as own-${request.slice(0, 8)}`); process.exit();
  }
  if (!/^[0-9a-f]{16}$/.test(request || '') || !/^own-[0-9a-f]{8}$/.test(id || '') || id.slice(4) !== request.slice(0, 8)) stop('usage: node scripts/building-pack.mjs <request id: 16 hex> own-<its first 8> [--drive <folder>]');
  if (!drive) stop('No Google Drive folder yoga2 on this computer.');
  const level = (await import(pathToFileURL(join(root, 'src/levels', `${id}.js`)).href)).default; if (level.id !== id || level.venue !== id) stop(`src/levels/${id}.js: its id and venue must be ${id}`);
  const files = [['levels', id], ['buildings', id], ['venues', id], ...(level.show ? [['shows', id]] : [])].map(([dir, name]) => { const p = join(root, 'src', dir, `${name}.js`); if (!existsSync(p)) stop(`missing src/${dir}/${name}.js`); return [`${dir}/${name}.js`, p]; });
  const manifest = { id, name: level.name, level: `levels/${id}.js`, building: `buildings/${id}.js`, venue: `venues/${id}.js`, show: level.show ? `shows/${id}.js` : null };
  const zip = await signedZip([['manifest.json', Buffer.from(JSON.stringify(manifest))], ...await Promise.all(files.map(async ([name, p]) => [name, await readFile(p)]))]);
  const out = join(drive, 'buildings', request); await mkdir(out, { recursive: true });
  await look(id, join(out, 'look.jpg'));
  await writeFile(join(out, 'building.zip'), zip); await writeFile(join(out, 'state.json'), JSON.stringify({ state: 'done', name: level.name, version: new Date().toISOString() })); // a new version: the app takes it again (issue 1076)
  console.log(`${join('buildings', request, 'building.zip')}: ${(zip.length / 1024).toFixed(0)} KB, ${level.name}`);
}
