// The Chrome on this computer, for every script that draws the app: CHROMIUM_BIN, or the usual places on a Mac, Windows and Linux.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';

export function findChrome(env = process.env, platform = process.platform, exists = existsSync) {
  if (env.CHROMIUM_BIN) return env.CHROMIUM_BIN;
  if (platform === 'win32') return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).map(d => `${d}\\Google\\Chrome\\Application\\chrome.exe`).find(p => exists(p)) || null;
  if (platform === 'darwin') { const app = ['/Applications', `${env.HOME}/Applications`].map(d => `${d}/Google Chrome.app/Contents/MacOS/Google Chrome`).find(p => exists(p)); if (app) return app; }
  for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* next */ }
  return null;
}

/** A port nobody uses, from the system. Each script guessed one in a range of its own, the ranges met, and a second script drove the first one's
 *  Chrome: a pose review ended a web full test in its last minute (2026-12-23). */
export const freePort = () => new Promise((ok, no) => { const s = createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** What the picture tools draw with: a Mac's graphics card, which leaves its processor free (the person, 2026-12-25: 「改用顯示卡」); elsewhere
 *  (GitHub's machines have no graphics card) and with YOGA2_SOFTWARE=1, the processor. */
export const drawWith = (env = process.env, platform = process.platform) => platform === 'darwin' && !env.YOGA2_SOFTWARE
  ? ['--use-angle=metal', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
