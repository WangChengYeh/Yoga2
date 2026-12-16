// Where Blender and MakeHuman's asset pack are. COACH_BLENDER and COACH_ASSETS pick others.
import { existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Outside the repository, so that a new clone needs no new download. `sh scripts/ready.sh coach` tells the command that fills it. */
export const PACK = process.env.COACH_ASSETS || join(homedir(), '.yoga2', 'makehuman');

export function findBlender(env = process.env, platform = process.platform) {
  if (env.COACH_BLENDER) return env.COACH_BLENDER;
  if (platform === 'darwin') { const app = ['/Applications', `${env.HOME}/Applications`].map(d => `${d}/Blender.app/Contents/MacOS/Blender`).find(p => existsSync(p)); if (app) return app; }
  if (platform === 'win32') { const dir = `${env.PROGRAMFILES}\\Blender Foundation`; if (existsSync(dir)) { const v = readdirSync(dir).sort().at(-1); if (v) return `${dir}\\${v}\\blender.exe`; } }
  return spawnSync('blender', ['--version']).error ? null : 'blender';
}
