// 平台 (#1657): the one reading of which app this page runs in — 'ios', 'android', 'mac', 'windows' — or '' for the web page.
// Each app's shell sets window.__yoga2App. iPhone and Mac set it before the page's first script; Android (where the WebView
// cannot add it at document start) and Windows set it as the page loads, which may be after app.js has read it: an app read
// as the web page would offer the host's buildings, outfits and pets (store rule). Their pages are served from fixed
// addresses, known before any script runs, so the address answers when the shell's word has not come yet.
const ORIGINS = { 'https://appassets.androidplatform.net': 'android', 'https://app.yoga2.local': 'windows' };
/** The app this page runs in ('' on the web page). Read it here only (tests/layers.test.js). */
export function appOf(win = globalThis.window) {
  const said = win?.__yoga2App;
  if (said) return String(said);
  try { return ORIGINS[win?.location?.origin] || ''; } catch { return ''; }
}
/** True inside one of the four store apps. */
export const inApp = (win = globalThis.window) => Boolean(appOf(win));
// #1667: "is it an iPhone or iPad" was written three times (app.js, devices/ai/context-settings.js, flow/save-file.js);
// save-file's copy missed the iPad that calls itself a Mac (iPadOS's desktop-class Safari). Read it here only.
const agent = win => String(win?.navigator?.userAgent || '');
/** An iPhone, iPad or iPod, page or app; an iPad passing as a Mac (Macintosh with a touch screen) too. */
export const isIOS = (win = globalThis.window) => /iPhone|iPad|iPod/.test(agent(win)) || (/Macintosh/.test(agent(win)) && win?.navigator?.maxTouchPoints > 1);
/** A phone or tablet: iOS (as isIOS) or Android. */
export const isPhone = (win = globalThis.window) => isIOS(win) || /Android/i.test(agent(win));
