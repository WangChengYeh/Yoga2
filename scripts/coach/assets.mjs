// npm run coach-assets     MakeHuman's own asset pack (hair, clothes, skins; CC0), 281 MB, into ~/.yoga2/makehuman. Once.
import { createHash } from 'node:crypto';
import { createWriteStream, createReadStream, existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { PACK } from './tools.mjs';

const URL_ = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip', SHA = 'b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107';
if (existsSync(join(PACK, 'hair'))) { console.log(`Already there: ${PACK}`); process.exit(0); }
await mkdir(PACK, { recursive: true }); const zip = join(PACK, 'pack.zip');
console.log(`Downloading 281 MB from files.makehumancommunity.org into ${PACK} …`);
const r = await fetch(URL_); if (!r.ok) { console.error(`The download failed: HTTP ${r.status}`); process.exit(1); }
await pipeline(Readable.fromWeb(r.body), createWriteStream(zip));
const hash = createHash('sha256'); await pipeline(createReadStream(zip), hash);
if (hash.digest('hex') !== SHA) { await rm(zip); console.error('The file is not the one this was made with, so it is deleted. Report it: coaches/README.md 「卡住了」.'); process.exit(1); }
// unzip on a Mac and Linux; tar on Windows opens a zip too.
if (spawnSync('unzip', ['-q', '-o', zip, '-d', PACK]).status !== 0 && spawnSync('tar', ['-xf', zip, '-C', PACK]).status !== 0) { console.error(`Could not open ${zip}: install unzip, then run this again.`); process.exit(1); }
await rm(zip); console.log('Ready.');
