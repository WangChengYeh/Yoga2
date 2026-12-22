// Put into the page before anything of it runs: what the random person sees, hears and notices.
(() => {
  const me = window.__person = { heard: [], canvases: [] }, now = () => Math.round(performance.now());
  // Every canvas, so that a phone taking the graphics memory can be played (issue 796: what was drawn on them is gone too).
  const make = document.createElement.bind(document); document.createElement = (name, ...a) => { const e = make(name, ...a); if (String(name).toLowerCase() === 'canvas') me.canvases.push(e); return e; };
  // A voice as on an iPhone: it takes the sound from the music after .8 s, and a sentence begun just after the music was started has no sound and no end.
  let saying = null, music = -1e9; const S = window.speechSynthesis, resume = AudioContext.prototype.resume;
  AudioContext.prototype.resume = function () { if (this.state !== 'running') { music = performance.now(); if (saying) me.heard.push({ at: now(), problem: `音樂搶走了她的聲音：${saying.text}` }); } return resume.call(this); };
  Object.defineProperty(S, 'speaking', { get: () => Boolean(saying) }); Object.defineProperty(S, 'pending', { get: () => false });
  S.cancel = () => { saying = null; };
  S.speak = u => { if (!u.text.trim()) return; saying = u; const mute = performance.now() - music < 500; me.heard.push({ at: now(), said: u.text, ...(mute ? { problem: `這句沒聲音：${u.text}` } : {}) });
    setTimeout(() => { if (saying === u) u.onstart?.({}); }, 10); if (mute) return;
    setTimeout(() => { if (saying === u) window.__yoga2SoundPause?.(); }, 800); setTimeout(() => { if (saying === u) { saying = null; u.onend?.({}); } }, 400 + u.text.length * 200 / (u.rate || 1)); };

  const seen = e => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (r.width < 8 || r.height < 8 || x < 0 || y < 0 || x > innerWidth || y > innerHeight || e.disabled || e.checkVisibility?.() === false) return null; const top = document.elementFromPoint(x, y); return top && e.contains(top) ? { x, y, r } : null; };
  const name = e => (e.getAttribute('aria-label') || e.textContent || e.title || e.id || '').replace(/\s+/g, ' ').trim().slice(0, 24) || e.id;
  /** What there is to choose from now: buttons and lists, and in the 3D whatever a tap would reach. */
  me.look = () => {
    const out = [];
    for (const e of document.querySelectorAll('button,summary,[role=button],input[type=checkbox],input[type=range],select')) { const at = seen(e); if (at) out.push({ kind: e.tagName === 'SELECT' ? 'select' : 'button', id: e.id, name: name(e), x: at.x, y: at.y, ...(e.tagName === 'SELECT' ? { options: [...e.options].filter(o => !o.disabled).map(o => o.value) } : {}) }); }
    const canvas = [...document.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0], box = canvas?.getBoundingClientRect(), things = new Map();
    if (box && window.__yoga2At) for (let i = 0; i < 16; i++) for (let j = 0; j < 30; j++) { const x = box.x + box.width * (i + .5) / 16, y = box.y + box.height * (j + .5) / 30; if (document.elementFromPoint(x, y) !== canvas) continue; const t = window.__yoga2At((x - box.x) / box.width * 2 - 1, 1 - (y - box.y) / box.height * 2); if (t) { const k = `${t.kind}:${t.name}`; if (!things.has(k)) things.set(k, { ...t, points: [] }); things.get(k).points.push([x, y]); } }
    return [...out, ...things.values()];
  };
  me.state = () => { const L = window.__yoga2Levels?.state || {}, play = window.__yoga2Tools?.state; return { phase: L.phase, level: L.level || null, town: Boolean(play?.active), doing: play?.doing || null, menu: Boolean(window.__yoga2MenuOpen?.()), paused: window.__yoga2Pause?.().reasons || [], camera: window.__yoga2CameraSource?.().source, loading: !document.getElementById('loading')?.hidden, frames: window.__yoga2FramesDrawn?.(), sound: window.__yoga2SoundContext?.() }; };
  // As much of it as its list lets through: what is scrolled away under the bottom bar lies on nothing.
  const shown = (e, r) => { let [l, t, right, b] = [r.x, r.y, r.right, r.bottom]; for (let p = e.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowY !== 'visible') { const q = p.getBoundingClientRect(); l = Math.max(l, q.x); t = Math.max(t, q.y); right = Math.min(right, q.right); b = Math.min(b, q.bottom); } return { x: l, y: t, right, bottom: b }; };
  /** Buttons on top of each other, or with words cut off. */
  me.layout = () => {
    const b = [...document.querySelectorAll('button,summary')].map(e => ({ e, at: seen(e) })).filter(x => x.at), out = [];
    for (let i = 0; i < b.length; i++) { const { e, at: { r } } = b[i]; if (e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflow !== 'visible') out.push(`字被切掉：${name(e)}`); if (r.right > innerWidth + 2 || r.x < -2) out.push(`超出畫面：${name(e)}`);
      for (let j = i + 1; j < b.length; j++) { const q = shown(b[j].e, b[j].at.r), r = shown(e, b[i].at.r); if (e.contains(b[j].e) || b[j].e.contains(e)) continue; const w = Math.min(r.right, q.right) - Math.max(r.x, q.x), h = Math.min(r.bottom, q.bottom) - Math.max(r.y, q.y); if (w > 6 && h > 6) out.push(`按鈕疊在一起：${name(e)}／${name(b[j].e)}`); } }
    return out;
  };
  /** The system takes the graphics memory and gives it back. */
  me.memory = async () => { const gl = [...document.querySelectorAll('canvas')].map(c => { try { return c.getContext('webgl2'); } catch { return null; } }).find(Boolean), ext = gl?.getExtension('WEBGL_lose_context'); if (!ext) return; ext.loseContext(); await new Promise(r => setTimeout(r, 200)); for (const c of me.canvases) if (c !== gl.canvas) try { const g = c.getContext('2d'); if (g) c.width = c.width; /* eslint-disable-line no-self-assign -- setting the width clears a 2D canvas */ } catch { /* not a drawn one */ } ext.restoreContext(); };
  /** How much of a photo is black, and whether it is one flat colour. */
  me.judge = async data => { const b = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob()), c = new OffscreenCanvas(64, 138), g = c.getContext('2d'); g.drawImage(b, 0, 0, 64, 138); const d = g.getImageData(0, 0, 64, 138).data; let black = 0, sum = 0, sq = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v < 22) black++; sum += v; sq += v * v; } return { black: +(black / n).toFixed(2), spread: Math.round(Math.sqrt(sq / n - (sum / n) ** 2)) }; };
})();
