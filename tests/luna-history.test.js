// issue 2437: which of the folders in tools/coach-glb made the Luna in the app, and which are only history.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const of = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), folder = 'tools/coach-glb';

test('issue 2437: the table of Luna\'s steps ends at the Luna in the app, each step beginning where the one before it ended', () => {
  const { output_sha256: live } = JSON.parse(of('public/models/luna-source.json'));
  const rows = [...of(`${folder}/README.md`).matchAll(/^\| (\*\*現在\*\*|歷史) \| `([^`]+)` \| [^|]+ \| [^|]+ \| `(\w{8})` \| `(\w{8})` \|$/gm)].map(([, now, what, from, made]) => ({ now: now !== '歷史', what, from, made }));
  assert.ok(rows.length > 15); assert.deepEqual(rows.map(r => r.now), rows.map((_, i) => i === rows.length - 1), 'only the last one is now');
  assert.equal(rows.at(-1).made, live.slice(0, 8), 'a new Luna: add its row (docs/GLB_CHANGE.md 3)');
  for (let i = rows.findIndex(r => r.what === 'luna_aurora'); i < rows.length; i++) assert.equal(rows[i].from, rows[i - 1].made, rows[i].what);
  const folders = readdirSync(new URL(`../${folder}/`, import.meta.url), { withFileTypes: true }).filter(d => d.isDirectory() && d.name.startsWith('luna_')).map(d => d.name);
  assert.deepEqual(folders.filter(f => !rows.some(r => r.what === f)), [], 'a folder nobody can tell is current or history');
  for (const f of folders) if (f !== rows.at(-1).what) { let text = ''; try { text = of(`${folder}/${f}/README.md`); } catch { assert.fail(`${f} has no README.md: nobody can do its step again`); } assert.doesNotMatch(text, /^cmp .*public\/models\/luna-v2\.glb/m, `${f}: what it made then is not the Luna of today`); assert.doesNotMatch(text, /--record\b/, `${f}: done again, it would write over today's record`); }
});
