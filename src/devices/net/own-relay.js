// 網路・自己電腦上的中轉站，網頁版 (issue 2808; MCPTunnelKit docs/PROTOCOL.md 1): what ios/Yoga2/OwnRelay.swift is in the iPhone app, for the web page. The computer's page
// shows an address and a pairing code of twelve letters. The code is never sent: each side proves that it knows it, the relay first, and an address that does not is told nothing more.
//   readOwn(words, { tests }) → { place: { origin, host, odd }, code } or throws an Error whose message is 'address' | 'https' | 'public' | 'code'
//   pairOwn(place, code, { name, fetch }) → { key } or { why } (in words)
// A free ngrok address answers a browser with ngrok's own warning page first. fetch can carry the header that skips it, so pairing goes through; a browser's WebSocket cannot,
// so the line after it most likely does not (seen with curl only, 2026-12-28). The menu says so (src/index.html, #cloud-own-web).

const LETTERS = /^[A-HJKMNP-Z2-9]{12}$/, ANSWER = 15000;
const wrong = why => new Error(why);
/** Is it an ngrok address of the kind that shows a browser its warning page? */
export const ngrokFree = host => /\.ngrok(-free)?\.(app|dev)(:\d+)?$/.test(host || '');

/** What was typed or pasted: 「https://… ABCD-EFGH-JKLM」. Looked at before anything is sent: https and a public name, nothing else. tests: also http://127.0.0.1:<port>. */
export function readOwn(words, { tests = false } = {}) {
  const parts = String(words || '').trim().split(/\s+/).filter(Boolean); if (!parts.length) throw wrong('address');
  const place = checkOwn(parts[0], { tests }), code = parts.slice(1).join('').replace(/-/g, '').toUpperCase();
  if (!LETTERS.test(code)) throw wrong('code');
  return { place, code };
}
export function checkOwn(typed, { tests = false } = {}) {
  const bare = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+\/?$/.test(typed); let at; try { at = new URL(bare ? `https://${typed}` : typed); } catch { throw wrong('address'); }
  const scheme = at.protocol.replace(':', ''), name = at.hostname.toLowerCase() /* URL gives xn-- as it is */, port = at.port ? `:${at.port}` : '';
  const clean = !at.username && !at.password && !/[?#]/.test(typed) && ['/', '/mcp'].includes(at.pathname);
  if (tests && scheme === 'http' && name === '127.0.0.1' && port && clean) return { origin: `http://127.0.0.1${port}`, host: `127.0.0.1${port}`, odd: false };
  if (scheme !== 'https') throw wrong('https');
  if (!clean) throw wrong('address');
  // An AI in the cloud has to reach it too: no number, no name of a home network.
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(name) || /(^|\.)(localhost|local|internal|lan|home|arpa|test|invalid|example)$/.test(name)) throw wrong('public');
  const shown = name + port; // URL drops :443 itself
  return { origin: `https://${shown}`, host: shown, odd: name.includes('xn--') };
}

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const nonce = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
/** who: 'relay' shows it first, then 'device'. The address is in it: passed on to the real relay by somebody between, it is no proof. */
export async function proof(who, code, origin, first, second) {
  const enc = new TextEncoder(), key = await crypto.subtle.importKey('raw', enc.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(`${who}\n${origin}\n${first}\n${second}`)));
}
/** The same, compared without stopping at the first letter that differs. */
export async function shows(given, code, origin, first, second) {
  const mine = await proof('relay', code, origin, first, second), theirs = String(given || '');
  let diff = mine.length ^ theirs.length; for (let i = 0; i < mine.length; i++) diff |= mine.charCodeAt(i) ^ (theirs.charCodeAt(i) || 0); return diff === 0;
}
const isNonce = t => /^[\w-]{43}$/.test(t || ''), isKey = t => /^[\w-]{22}\.[\w-]{43}$/.test(t || '');

/** The two steps over the network. Follows no other address it is sent to, and sends no cookie. */
export async function pairOwn(place, code, { name = 'Web', fetch = (...a) => globalThis.fetch(...a) } = {}) {
  const post = async (path, body) => {
    try {
      const r = await fetch(place.origin + path, { method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json', ...(ngrokFree(place.host) ? { 'ngrok-skip-browser-warning': '1' } : {}) }, body: JSON.stringify(body), ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(ANSWER) } : {}) });
      return [r.status, await r.json().catch(() => ({}))];
    } catch { return [0, {}]; }
  };
  const first = nonce(), [status, said] = await post('/api/remote/pair/hello', { nonce: first });
  if (status !== 200 || !isNonce(said?.nonce) || typeof said.proof !== 'string') return { why: status === 409 ? '那台電腦現在沒有在等配對。請在電腦上按「顯示配對碼」，再貼一次。' : status === 429 ? '試太多次了，一小時後再試。' : status === 0 ? '連不到這個網址，請看網路和電腦上的程式。' : '這個網址不是中轉站。' };
  if (!await shows(said.proof, code, place.origin, first, said.nonce)) return { why: '這不是你那台電腦，已經停下來，什麼都沒有給它。請照電腦上顯示的再貼一次。' };
  const [s2, got] = await post('/api/remote/pair', { nonce: said.nonce, proof: await proof('device', code, place.origin, first, said.nonce), name });
  if (s2 !== 200 || !isKey(got?.key) || got.url !== `${place.origin}/mcp`) return { why: s2 === 403 ? '配對碼不對，或過期了。請在電腦上再產生一個。' : '沒有配對成，請再試一次。' };
  return { key: got.key };
}
