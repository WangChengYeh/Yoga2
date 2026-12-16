// The Chrome on this computer, for every script that draws the app: CHROMIUM_BIN, or the usual places on a Mac, Windows and Linux.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export function findChrome(env = process.env, platform = process.platform, exists = existsSync) {
  if (env.CHROMIUM_BIN) return env.CHROMIUM_BIN;
  if (platform === 'win32') return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).map(d => `${d}\\Google\\Chrome\\Application\\chrome.exe`).find(p => exists(p)) || null;
  if (platform === 'darwin') { const app = ['/Applications', `${env.HOME}/Applications`].map(d => `${d}/Google Chrome.app/Contents/MacOS/Google Chrome`).find(p => exists(p)); if (app) return app; }
  for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* next */ }
  return null;
}
