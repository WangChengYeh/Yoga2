// 顯示／選一張圖 (docs/MODULES.md): the person chooses a picture on their device; it comes back as a JPEG no longer than `max` on a side, drawn anew,
// so nothing the file carried besides the picture (where and when it was taken) goes on. Must be called from a tap. null: nothing was chosen.
// A file the browser cannot open (an iPhone's HEIC in Chrome on a computer) fails with `unreadable`: the caller says UNREADABLE.
export const UNREADABLE = '這張照片打不開，請換一張 JPG 或 PNG。';
/** A browser opens the picker only just after a tap: asked by voice alone, what to say instead of a 「好」 that does nothing; else null. */
export const needsTap = name => (globalThis.navigator?.userActivation?.isActive === false ? `這一步要用手按：請按「${name}」。` : null);
export function pickPicture({ document = globalThis.document, max = 1600, quality = .9 } = {}) {
  return new Promise((ok, no) => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.hidden = true; document.body.append(input);
    const end = value => { input.remove(); ok(value); };
    input.addEventListener('cancel', () => end(null));
    input.addEventListener('change', async () => {
      const file = input.files?.[0]; if (!file) return end(null);
      try {
        const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file)), k = Math.min(1, max / Math.max(image.width, image.height)), canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * k); canvas.height = Math.round(image.height * k); const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(image, 0, 0, canvas.width, canvas.height); image.close?.();
        canvas.toBlob(blob => (blob ? end(blob) : (input.remove(), no(Object.assign(new Error('the picture could not be drawn'), { unreadable: true })))), 'image/jpeg', quality);
      } catch (error) { input.remove(); no(Object.assign(new Error('the picture could not be opened', { cause: error }), { unreadable: true })); }
    });
    input.click();
  });
}
