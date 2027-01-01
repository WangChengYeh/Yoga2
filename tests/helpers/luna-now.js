// The numbers of today's Luna at every place and hold, tests/helpers/luna-now.json, for holding a new GLB against her (WORSE in bent-body.js; issue 2949).
// scripts/bent-body.mjs --write puts a new Luna's own there, with what got worse from the one before: tests/luna-now.test.js wants that list empty.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { worse } from './bent-body.js';

export const NOW = 'tests/helpers/luna-now.json';
export const recorded = () => JSON.parse(readFileSync(NOW, 'utf8'));
/** The Luna a new one takes the place of: main's, as git has it (while a new one is worked on, the file here is already hers), else the file here. */
export function before() { try { return JSON.parse(execFileSync('git', ['show', `origin/main:${NOW}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return recorded(); } }
/** Runtime skinning can regress even with identical GLB bytes. */
export const worseThanNow = (_sha, places, was = before()) => worse(was.places, places);
