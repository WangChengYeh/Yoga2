// Save a file the page made (debug pack ZIP, course pack JSON).
// A browser downloads it from a link. WebKit inside the iPhone app and Android's WebView have no
// downloads (the person, 2026-12-12: 「ZIP 無法下載」), so the app takes the file:
//   iPhone  window.webkit.messageHandlers.yoga2SaveFile.postMessage({name, mime, data})
//           → the share sheet (儲存到「檔案」, AirDrop, mail…)
//   Android window.Yoga2FileNative.save(name, mime, data) → the phone's 下載 folder; returns where
// data is base64. The Mac app keeps its own download (to the Downloads folder).

export function nativeSaver(win = globalThis) {
  const ios = win.webkit?.messageHandlers?.yoga2SaveFile;
  if (ios) return { kind: 'ios', save: (name, mime, data) => { ios.postMessage({ name, mime, data }); return 'share'; } };
  const android = win.Yoga2FileNative;
  if (android?.save) return { kind: 'android', save: (name, mime, data) => android.save(name, mime, data) || '' };
  return null;
}

export async function blobBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** Saves blob as name. Returns 'share' (iPhone share sheet), the Android folder it went to,
 *  'download' (browser link), or '' when the app could not save it. */
export async function saveFile(blob, name, { win = globalThis, doc = win.document } = {}) {
  const native = nativeSaver(win);
  if (native) return native.save(name, blob.type || 'application/octet-stream', await blobBase64(blob));
  const url = win.URL.createObjectURL(blob);
  const a = doc.createElement('a'); a.href = url; a.download = name; doc.body.append(a); a.click(); a.remove();
  win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
  return 'download';
}

/** What to tell the person after saveFile. */
export function savedMessage(result, name) {
  if (result === 'share') return `已開啟分享選單：選「儲存到檔案」就能存下 ${name}。`;
  if (result === 'download') return '';
  if (result) return `已存到手機的「${result}」：${name}。`;
  return `無法儲存 ${name}，請再試一次。`;
}
