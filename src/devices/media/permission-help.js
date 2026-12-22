// 裝置・權限被拒之後 (#1588, the quality check 2026-12-21: 「權限被拒後沒有回頭的路」): the messages said 「請在瀏覽器允許相機」 in the
// apps too, there was no way to the settings, and a refused button still read as on. The one place that knows where each
// kind of app turns a permission back on, and opens that page where the app can (iPhone: Settings > the app; Android: the
// app's page in Settings). The camera and microphone buttons (flow/default-media.js) and the messages (body-camera/session.js,
// mic/listener.js) ask here.
import { appOf } from '../platform/index.js?v=0.19.134';
const app = (win = globalThis.window) => appOf(win);
/** Where the person turns it back on, in words. what: '相機' or '麥克風'. */
export function whereToAllow(what, win = globalThis.window) {
  return ({
    ios: `按${what}按鈕到「設定 > Yoga 3D City」打開${what}`,
    android: `按${what}按鈕到手機的「設定 > 應用程式 > Yoga 3D City > 權限」允許${what}`,
    mac: `到「系統設定 > 隱私權與安全性 > ${what}」允許 Yoga Avatar 3D City`,
    windows: `到「設定 > 隱私權與安全性 > ${what}」允許 Yoga Avatar 3D City`,
  })[app(win)] || `在瀏覽器網址列旁的網站設定允許${what}`;
}
/** Opens the app's page in the system settings. → true when it could (the iPhone and Android apps). */
export function openSettings(win = globalThis.window) {
  try {
    const ios = win?.webkit?.messageHandlers?.yoga2OpenSettings; if (app(win) === 'ios' && ios) { ios.postMessage(1); return true; }
    const android = win?.Yoga2SettingsNative; if (app(win) === 'android' && android?.open) return Boolean(android.open());
  } catch { /* an older app */ }
  return false;
}
/** Whether a tap on the refused button can take the person to the settings. */
export const canOpenSettings = (win = globalThis.window) => (app(win) === 'ios' && Boolean(win?.webkit?.messageHandlers?.yoga2OpenSettings)) || (app(win) === 'android' && Boolean(win?.Yoga2SettingsNative?.open));
