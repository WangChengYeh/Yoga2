// 手機還剩多少記憶體 (docs/DEBUGGING.md 「3D 被收走時」). A page cannot ask; the apps say it: an iPhone how much iOS still gives this app
// (os_proc_available_memory, mac/Yoga2/HeatBridge.swift, every 5 s), Android how much the whole phone has free (HeatBridge.java, asked).
/** → bytes, or null where nobody says (the web page, Mac, Windows). */
export function freeMemory(win = globalThis.window) {
  try { const n = Number(win?.Yoga2HeatNative?.freeMemory?.() ?? win?.__yoga2FreeMemory); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; /* the app is closing */ }
}
