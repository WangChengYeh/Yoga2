// 流程層・每一段的顯示記憶體 (docs/RULES.md 「每一段什麼要在顯示卡上」). ChengYeh, 2026-12-29: 「一件一件來…什麼時候要記憶體，什麼時候不要記憶體，都要很清楚」.
// A short while after each step (town, hall, door, show, lesson …) it reads whose is what on the graphics card (devices/gpu/owners.js), writes one line of it to the
// run log (the report has it, and get_performance), and tells the card's ledger what the town holds.
export const SETTLES = 1500;

/** read(): owners.js's, or null. ledger: { reserve, release, holders }. record(type, data). */
export function createMemoryPhases({ read, ledger = null, record = () => {}, line, later = (f, ms) => setTimeout(f, ms), clear = id => clearTimeout(id) }) {
  let waiting = null, last = null;
  const look = phase => {
    const by = read(); if (!by) return null; last = { phase, by };
    if (ledger) { if (by.town) { if (ledger.holders.town !== by.town) ledger.reserve('town', by.town); } else if (ledger.holders.town != null) ledger.release('town'); }
    record('gpu-phase', { phase, code: `${Math.round(by.total / 1e6)}.${line(by)}` }); return by;
  };
  return {
    look,
    /** She has come to another step: read when it stands (each new step takes the last one's place). */
    at(phase) { clear(waiting); waiting = later(() => { waiting = null; look(phase); }, SETTLES); },
    get last() { return last; },
  };
}
