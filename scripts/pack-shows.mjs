// Makes public/shows/ from the assets on this Mac: for every venue and show in src/levels/index.js,
// the scanned textures it lists (Poly Haven, CC0) shrunk to 512 px into the shared pool, and the
// show's sound (the Avatar demo's synthesized music and effects, no recorded voice) as AAC.
// Writes a manifest per venue / show (files, bytes, sha256, source) and CREDITS.md.
//   npm run pack-shows            SCENE_ASSETS (default ~/Documents/Claude/assets/scene),
//                                 AVATAR_REPO (default ~/Documents/Claude/Avatar) at AVATAR_REF (default origin/main)
// Without these folders nothing is written and the venues run with plain colours, as in the demos.
import { mkdir, readFile, writeFile, stat, rm, readdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { VENUES, SHOWS } from '../src/levels/index.js';

const SCENE = process.env.SCENE_ASSETS || `${homedir()}/Documents/Claude/assets/scene`;
const REPO = process.env.AVATAR_REPO || `${homedir()}/Documents/Claude/Avatar`, REF = process.env.AVATAR_REF || 'origin/main';
// The demo's sound script at that commit (not the checkout's working files, which may be behind).
const DEMO = `${tmpdir()}/yoga2-avatar-demo`;
let COMMIT = '';
const OUT = 'public/shows', POOL = `${OUT}/pool`;
const sha = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const entry = async (file, source) => ({ file: file.slice(OUT.length + 1), bytes: (await stat(file)).size, sha256: await sha(file), source });
const credits = new Map();

async function texture(name) {
  const files = [];
  for (const kind of ['diff', 'nor', 'arm']) {
    const from = `${SCENE}/tex/${name}_${kind}.jpg`, to = `${POOL}/tex/${name}_${kind}.jpg`;
    if (!existsSync(from)) continue;
    await mkdir(`${POOL}/tex`, { recursive: true });
    if (!existsSync(to)) execFileSync('python3', ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]);i.convert("RGB").resize((512,512),Image.LANCZOS).save(sys.argv[2],"JPEG",quality=82)', from, to]);
    files.push(await entry(to, `Poly Haven ${name} (CC0), 512 px`));
  }
  if (files.length) credits.set(name, `https://polyhaven.com/a/${name}`);
  return files;
}
// A scanned model (Poly Haven glTF): the .gltf and .bin as they are, its textures at 512 px.
async function model(name) {
  const from = `${SCENE}/model/${name}`, to = `${POOL}/model/${name}`, files = [];
  if (!existsSync(`${from}/${name}.gltf`)) return files;
  const walk = async (dir, rel = '') => {
    for (const f of await readdir(`${dir}${rel}`, { withFileTypes: true })) {
      const r = `${rel}/${f.name}`;
      if (f.isDirectory()) { await walk(dir, r); continue; }
      const src = `${from}${r}`, dst = `${to}${r}`;
      await mkdir(dst.replace(/\/[^/]+$/, ''), { recursive: true });
      if (!existsSync(dst)) {
        if (/\.(jpe?g|png)$/i.test(f.name)) execFileSync('python3', ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]);w,h=i.size;k=min(1,512/max(w,h));i=i.resize((max(1,int(w*k)),max(1,int(h*k))),Image.LANCZOS);(i.convert("RGB").save(sys.argv[2],"JPEG",quality=82) if sys.argv[2].lower().endswith((".jpg",".jpeg")) else i.save(sys.argv[2]))', src, dst]);
        else await copyFile(src, dst);
      }
      files.push(await entry(dst, `Poly Haven ${name} (CC0)${/\.(jpe?g|png)$/i.test(f.name) ? ', 512 px' : ''}`));
    }
  };
  await walk(from);
  credits.set(name, `https://polyhaven.com/a/${name}`);
  return files;
}
async function sound(name, id) {
  const wav = `${tmpdir()}/yoga2-${name}.wav`, to = `${OUT}/${id}/audio.m4a`;
  await mkdir(`${OUT}/${id}`, { recursive: true });
  execFileSync('python3', ['scripts/show-audio.py', DEMO, name, wav], { stdio: 'inherit' });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-c:a', 'aac', '-b:a', '96k', to]);
  await rm(wav, { force: true });
  return [await entry(to, `WangChengYeh/Avatar demo/make_audio.py @ ${COMMIT} ${name}(), synthesized, no recorded voice`)];
}

if (!existsSync(SCENE) || !existsSync(REPO)) { console.error(`Needs ${SCENE} and ${REPO}: nothing written.`); process.exit(1); }
COMMIT = execFileSync('git', ['-C', REPO, 'rev-parse', '--short', REF]).toString().trim();
await rm(DEMO, { recursive: true, force: true }); await mkdir(DEMO, { recursive: true });
for (const f of ['make_audio.py', 'cuts.json']) await writeFile(`${DEMO}/${f}`, execFileSync('git', ['-C', REPO, 'show', `${REF}:demo/${f}`]));
const summary = [];
for (const [kind, list] of [['venue', VENUES], ['show', SHOWS]]) for (const [id, load] of Object.entries(list)) {
  const mod = (await load()).default, files = [];
  for (const name of mod.assets?.tex || []) files.push(...await texture(name));
  for (const name of mod.assets?.models || []) files.push(...await model(name));
  if (mod.assets?.audio) files.push(...await sound(mod.assets.audio, id));
  if (!files.length) continue;
  await mkdir(`${OUT}/${id}`, { recursive: true });
  const bytes = files.reduce((s, f) => s + f.bytes, 0);
  await writeFile(`${OUT}/${id}/manifest.json`, JSON.stringify({ id, kind, bundled: true, bytes, files }, null, 2) + '\n');
  summary.push(`${kind} ${id}: ${files.length} files, ${(bytes / 1e6).toFixed(2)} MB`);
}
await writeFile(`${OUT}/CREDITS.md`, `# 表演的素材\n\n場景的掃描來自 [Poly Haven](https://polyhaven.com)，CC0（可以自由使用），縮成 512 px：\n\n${[...credits].map(([n, u]) => `- [${n}](${u})`).join('\n')}\n\n聲音：WangChengYeh/Avatar 的 demo/make_audio.py 用程式合成的音樂和音效，沒有錄下來的人聲（口白由裝置的語音現場念）。\n`);
console.log(summary.join('\n'));
