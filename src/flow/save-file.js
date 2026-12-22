// Save a file the page made (debug pack ZIP, course pack JSON). A browser downloads it from a link; the iPhone and
// Android apps take it through their bridge (devices/platform/save-file.js, #1667).
import { nativeSaver, blobBase64 } from '../devices/platform/save-file.js?v=0.19.134';
import { isPhone } from '../devices/platform/index.js?v=0.19.134';
export { nativeSaver, blobBase64 };

/** Saves blob as name. Returns 'shared' (iPhone: the share sheet finished), 'cancelled' (closed without
 *  saving), 'share' (an older iPhone app: the sheet opened, the end unknown), the Android folder it went to,
 *  'download' (browser link), or '' when the app could not save it. Never says saved before it is. */
export async function saveFile(blob, name, { win = globalThis, doc = win.document, share = false } = {}) {
  const native = nativeSaver(win);
  if (native) return native.save(name, blob.type || 'application/octet-stream', await blobBase64(blob));
  // share: a photo. On a phone's browser the share sheet puts it among the photos (儲存影像); a download goes to 「檔案」.
  if (share && isPhone(win) && win.File && win.navigator.canShare) {
    const file = new win.File([blob], name, { type: blob.type });
    if (win.navigator.canShare({ files: [file] })) { try { await win.navigator.share({ files: [file] }); return 'shared'; } catch (error) { if (error?.name === 'AbortError') return 'cancelled'; /* refused: as a download */ } }
  }
  const url = win.URL.createObjectURL(blob);
  const a = doc.createElement('a'); a.href = url; a.download = name; doc.body.append(a); a.click(); a.remove();
  win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
  return 'download';
}

/** What to tell the person after saveFile. */
export function savedMessage(result, name) {
  if (result === 'share') return `已開啟分享選單：選「儲存到檔案」就能存下 ${name}。`;
  if (result === 'shared') return `已存好（或分享出去）：${name}。`;
  if (result === 'cancelled') return `沒有存 ${name}（分享選單已關閉）。`;
  if (result === 'download') return '';
  if (result) return `已存到手機的「${result}」：${name}。`;
  return `無法儲存 ${name}，請再試一次。`;
}
