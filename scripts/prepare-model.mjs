import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
// The optimized CC0 model is bundled in Git; see its source manifest.
const bytes=await readFile('public/models/luna-v2.glb');
const expected=JSON.parse(await readFile('public/models/luna-source.json','utf8')).output_sha256;
if(createHash('sha256').update(bytes).digest('hex')!==expected)throw new Error('Luna character checksum mismatch');
console.log('Bundled Luna character verified (SHA-256).');
