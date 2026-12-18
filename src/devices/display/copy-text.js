// 顯示・複製 (docs/MODULES.md; issue 1083 「給我id 沒給 copy icon，要怎麼copy paste」): the one way to put text on the clipboard.
// The browser's clipboard first; where it is refused (an older WebView, no permission) a hidden box copied by the page. → true when it is copied.
export async function copyText(text, { win = globalThis } = {}) {
  try { await win.navigator.clipboard.writeText(String(text)); return true; } catch { /* the older way below */ }
  const doc = win.document; if (!doc?.createElement) return false;
  const box = doc.createElement('textarea'); box.value = String(text); box.setAttribute('readonly', ''); box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  doc.body.appendChild(box);
  try { box.select(); box.setSelectionRange?.(0, box.value.length); return doc.execCommand?.('copy') === true; } catch { return false; } finally { box.remove(); }
}
