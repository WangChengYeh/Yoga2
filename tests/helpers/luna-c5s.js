// The one Luna who is in the app though a few checks do not pass on her (ChengYeh, 2026-12-31: 「Luna GLB 直接過，ChatGPT 要負責」; issue 2949).
// The limits stay; each check says how far she may be from it, as measured, and no further. The next GLB is measured like any other.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
export const C5S = createHash('sha256').update(readFileSync('public/models/luna-v2.glb')).digest('hex').startsWith('16155caaf272');
