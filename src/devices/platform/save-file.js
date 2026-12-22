// 平台・App 的存檔橋 (#1667: it was in flow/save-file.js). Save a file the page made (debug pack ZIP, course pack JSON).
// A browser downloads it from a link. WebKit inside the iPhone app and Android's WebView have no
// downloads (the person, 2026-12-12: 「ZIP 無法下載」), so the app takes the file:
//   iPhone  window.webkit.messageHandlers.yoga2SaveFile.postMessage({name, mime, data})
//           → the share sheet (儲存到「檔案」, AirDrop, mail…); answered when it closes: 'saved',
//           'cancelled' or 'failed' (issue 666; an app from before 0.17.85 answers nothing: 'share')
//   Android window.Yoga2FileNative.save(name, mime, data) → the phone's 下載 folder; returns where
//           once it is written in full, '' if not (it asks nothing, so there is no cancel)
// data is base64. The Mac app keeps its own download (to the Downloads folder).

export function nativeSaver(win = globalThis) {
  const ios = win.webkit?.messageHandlers?.yoga2SaveFile;
  if (ios) return { kind: 'ios', save: async (name, mime, data) => {
    const answer = await ios.postMessage({ name, mime, data });
    return answer === 'saved' ? 'shared' : answer === 'cancelled' ? 'cancelled' : answer === 'failed' ? '' : 'share';
  } };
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
