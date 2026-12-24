// 網路・玩家字串 (docs/MODULES.md; issue 1084 「我可以輸入一個string, 就可以拿到這個string 的所有資源，building and 教練」): this device's
// player string, 64 random bits made once and kept. It goes with every request to our host (host.js: X-Player-Id), so the host knows whose a
// building or a coach is; a friend who is given it can list them and choose. It only lists: to change anything the host wants this device's own
// key too (playerKey, issue 2088). The string is shown to people; the key is shown to nobody, is in no list, no report and no log.
export const PLAYER_KEY = 'yoga2.player.v1';
/** What was given as a player string: a device's (16 hex, found inside what was pasted) or a name (names.json); '' when neither. */
export const stringOf = given => { const t = String(given || '').trim().toLowerCase(); return t.match(/[0-9a-f]{16}/)?.[0] || (/^[a-z][a-z0-9_-]{2,31}$/.test(t) ? t : ''); };
export const PLAYER_SECRET = 'yoga2.playerKey.v1';
/** This device's key, 256 random bits made once and kept; the host keeps only its hash (report-server/player_keys.py). '' when nothing can be stored. */
export function playerKey({ storage = globalThis.localStorage } = {}) {
  try { const kept = storage?.getItem(PLAYER_SECRET); if (/^[0-9a-f]{64}$/.test(kept || '')) return kept; const made = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); storage.setItem(PLAYER_SECRET, made); return made; } catch { return ''; }
}
/** Why the host did not let this device change a player's things (player_keys.py `why`), as steps to take; any other answer in the host's own words. */
export const refused = ({ why, code, error } = {}) => (why === 'key' ? '這支手機還不能修改這個字串的東西。在原本的手機打開 建築公司 → 我的街區 → 綁定新手機，拿 6 位數；再到這支手機的 建築公司 → 我的街區 → 輸入綁定碼。'
  : why === 'old' && code ? `要先確認這些是你做的。請按 ⋯ →「回報問題」，在說明裡打上確認碼 ${code}（7 天內有效）。` : error || '');
const make = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
/** Binding a new phone (the person: 「做「綁定碼」功能」): this device takes the string a binding code was for. */
export function usePlayer(id, { storage = globalThis.localStorage } = {}) {
  if (!/^[0-9a-f]{16}$/.test(id || '')) return false; try { storage?.setItem(PLAYER_KEY, id); return true; } catch { return false; }
}
export function playerId({ storage = globalThis.localStorage, id = make } = {}) {
  try { const kept = storage?.getItem(PLAYER_KEY); if (/^[0-9a-f]{16}$/.test(kept || '')) return kept; const made = id(); storage?.setItem(PLAYER_KEY, made); return made; } catch { return ''; }
}
