// 平台 (#1657): the one reading of which app this page runs in — 'ios', 'android', 'mac', 'windows' — or '' for the web page.
// Each app's shell sets window.__yoga2App. iPhone and Mac set it before the page's first script; Android sets it in AppHead, the
// page's first script (#1657); Windows sets it as the page loads, which may be after app.js has read it: an app read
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
/** An iPhone or iPad, page or app; an iPad that says it is a Mac counts (#1667: three copies, one missed it). Read it here only. */
export function isIOS(win = globalThis.window) {
  const ua = win?.navigator?.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (win?.navigator?.maxTouchPoints || 0) > 1);
}
/** A phone or tablet: iOS (above) or Android. */
export const isPhone = (win = globalThis.window) => isIOS(win) || /Android/i.test(win?.navigator?.userAgent || '');
/** The Mac or the Windows app. */
export const onComputer = (win = globalThis.window) => ['mac', 'windows'].includes(appOf(win));
const english = () => globalThis.document?.documentElement?.lang === 'en'; // devices/language: this file asks nobody
/** The same words on the web page, which is on a phone or on a computer (issue 2784). In English they say “device” from the start. */
export const ofWeb = text => (english() ? text : text.replace(/([這那一])支手機/g, '$1台裝置').replaceAll('手機', '裝置'));
/** Words written for the phones as a computer has them (issue 2783): this computer, on a network that may be a cable. Elsewhere as they are. */
export const ofDevice = (text, win = globalThis.window) => (onComputer(win) && !english() ? text.replace(/([這那一])支手機/g, '$1台電腦').replaceAll('手機', '電腦').replaceAll('同一個 Wi-Fi', '同一個網路') : text);
