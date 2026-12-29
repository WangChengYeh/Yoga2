// 流程層・完整測試的記憶體檢查 (docs/BUILD-TEST.md 「記憶體有沒有放掉」). Fetched only when a full test asks for it (window.__yoga2Memory.check()): the web's,
// the iPhone's and Android's run the same one. ChengYeh, 2026-12-29: 「從瑜伽館出去到小鎮，再回到瑜伽館，理論上記憶體不應該變化」,
// 「確定了地圖是乾淨的之後，再來確定每一館都是乾淨的」.
//
// The order says whose a leak is. 1: the hall, the town, the hall, twice. Only when that holds: 2, each level in and out, twice.
// Each trip is made twice and the second is held against the first, because some things are meant to stay once they have come:
//   Luna's pictures      a pose shows a part of her that had not been drawn yet, and that picture is hers from then on. When that comes is chance, so she is
//                        held by herself: at the end no more than LUNA_MORE of what she had (a second copy of her pictures would double it)
//   the town             comes back as it is seen, picture by picture: less than all of it is no leak, more is
//   the lights           the studio's light, made once
//   shaders              programs, not counted here at all
// So a first trip may leave something and a second may not. ALLOWED is for what rounds: a small picture that changes its words (a sign, a score).
import { LEVELS } from '../levels/index.js?v=0.20.140';
import { OVERLOOKS } from './overlook.js?v=0.20.140';
export const ALLOWED = 1e6, NONE = 0.3e6, FEW = 2 /* pictures: one that is drawn anew may be there twice for a moment */, LUNA_MORE = 1.25;
const MB = b => Math.round((b || 0) / 1e5) / 10, all = by => Object.fromEntries(Object.entries(by).map(([who, b]) => [who, MB(b)]));

/** read(phase) → { owner: bytes, total } or null; count() → { owner: pictures } as of that read; textures(): all of them as three.js counts them; peak() → the most there was since the last call, or null. */
export async function checkMemory({ read, count = () => ({}), textures = () => null, peak = () => null, levels, playMode, ids = null, wait = ms => new Promise(done => setTimeout(done, ms)), settle = 2500, most = 120000 }) {
  const steps = [], table = [], counts = new Map(), say = (name, ok, detail) => { steps.push({ name, ok: Boolean(ok), ...(detail ? { detail } : {}) }); return Boolean(ok); };
  const until = async test => { for (let t = 0; t < most; t += 250) { if (test()) return true; await wait(250); } return false; };
  const look = async name => { await wait(settle); const by = read(name); if (by) counts.set(by, count()); if (by) table.push({ at: name, mb: all(by), pictures: counts.get(by), textures: textures(), ...(name.startsWith('in ') ? { peak: MB(peak()) } : {}) }); return by; };
  const done = () => ({ ok: steps.every(s => s.ok), steps, table });
  if (levels.inLevel()) { levels.dispatch({ type: 'map' }); await until(() => !levels.inLevel()); }
  const home = async () => { playMode.setMode(false); return until(() => !playMode.active()); }; // from the town she walks to the hall's door first
  await home(); const first = await look('hall 0');
  if (!first) { say('the graphics card can be read here', false); return done(); }
  const hall = [], town = [];
  for (const n of [1, 2]) { playMode.setMode(true); town.push(await look(`town ${n}`)); if (!await home()) { say('she comes back into the hall', false); return done(); } hall.push(await look(`hall ${n}`)); }
  const rest = by => by.total - (by.luna || 0) - (by.town || 0), same = (a, b) => Math.abs(rest(a) - rest(b)) <= ALLOWED;
  // Luna's and the town's own come as they are seen (above); every other picture is counted: 21 of 16 × 16 stayed after each visit, 0.09 MB, and no MB showed it.
  const others = by => Object.entries(counts.get(by) || {}).reduce((n, [who, k]) => n + (who === 'luna' || who === 'town' ? 0 : k), 0), more = (a, b) => others(b) - others(a);
  say('hall: nothing of the town is on the card', hall.every(h => (h.town || 0) <= NONE), hall.map(all));
  // Held against the hall before the town was ever seen too: a town that stays, stays from the first trip on, and the second adds nothing.
  say('hall, town, hall: the same as before the town', hall.every(h => same(first, h)), [first, ...hall].map(all));
  say('hall, town, hall: the same as the trip before', same(hall[0], hall[1]) && more(hall[0], hall[1]) <= FEW, [first, ...hall].map(h => ({ ...all(h), pictures: counts.get(h) })));
  const whole = Math.max(...town.map(t => t.town || 0)); say('the town: the same as the trip before', same(town[0], town[1]) && Math.abs(town[0].town - town[1].town) <= ALLOWED, town.map(all));
  if (!done().ok) return done(); // a leak here would be every level's too

  playMode.setMode(true); let last = town[1];
  for (const level of LEVELS.filter(l => l.kind !== 'hall' && (!ids || ids.includes(l.id)))) {
    const inside = [], out = [];
    for (const n of [1, 2]) {
      peak(); levels.dispatch({ type: 'go', id: level.id });
      if (!await until(() => ['show', 'choose', 'lesson', 'result'].includes(levels.state.phase))) { say(`${level.id}: she comes in`, false, levels.state.phase); return done(); }
      inside.push(await look(`in ${level.id} ${n}`));
      levels.dispatch({ type: 'map' }); if (!await until(() => !levels.inLevel())) { say(`${level.id}: she comes out`, false, levels.state.phase); return done(); }
      out.push(await look(`out ${level.id} ${n}`));
    }
    if (!OVERLOOKS.includes(level.venue)) say(`${level.id}: inside, nothing of the town is on the card`, inside.every(m => (m.town || 0) <= NONE), inside.map(all));
    say(`${level.id}: out again, nothing of the level is`, out.every(m => (m.venue || 0) + (m.show || 0) <= NONE), out.map(all));
    last = out[1]; say(`${level.id}: the same as the visit before`, rest(out[1]) - rest(out[0]) <= ALLOWED && more(out[0], out[1]) <= FEW && out.every(m => (m.town || 0) <= whole + ALLOWED), out.map(m => ({ ...all(m), pictures: counts.get(m) })));
  }
  say('Luna: each of her pictures once', last.luna <= first.luna * LUNA_MORE, [first, last].map(by => MB(by.luna)));
  return done();
}
