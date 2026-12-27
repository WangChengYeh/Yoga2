// 裝置・這個分頁這一次 (docs/REMOTE.md 「網頁版」): a switch that stays on only until this tab is closed. The browser keeps a tab's own storage (sessionStorage)
// over a reload and over another course, and brings it back too when a closed tab is opened again, a tab is duplicated or the whole browser is restored.
/** Is this page such a tab, come back or copied, not the one it was in? Chrome 161, seen: all three are 'back_forward' with nothing they came from; the Back button
 *  in the same tab says from where (navigation.activation). A browser that cannot say so counts as come back: then the person is asked again. */
export function tabCameBack(win) {
  try { return win.performance.getEntriesByType('navigation')[0]?.type === 'back_forward' && !win.navigation?.activation?.from; } catch { return false; }
}
/** That switch: on, as this tab has it. gone(): on here, and off by now: a page the browser kept whole and shows again (Back) may have been turned off on the page in between. */
export function tabSwitch(win, name, store = () => win.sessionStorage) {
  const read = () => { try { return store().getItem(name) === 'yes'; } catch { return false; } }; let stood = false; // storage off: never, and nothing is gone
  const set = is => { try { if (is) store().setItem(name, 'yes'); else store().removeItem(name); } catch { /* for this page only */ } stood = read(); };
  if (tabCameBack(win)) set(false); else stood = read();
  return { get on() { return read(); }, set, gone: () => stood && !read() };
}
