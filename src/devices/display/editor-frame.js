// 顯示／編輯器的框 (docs/MODULES.md): the GLB Editor (tools/glb-editor/) is a page of its own; here it runs in a frame in a dialog over the whole page, written from
// its own layout.html and editor.js. The frame may ask nothing of the network (its Content-Security-Policy): what is opened in it stays on the device.
import { APP_VERSION } from '../../release.js?v=0.21.41';
import { english, watchPage } from '../language/index.js?v=0.21.41';
import { el, one } from './dom.js?v=0.21.41';
import { editorMenu } from './editor-menu.js?v=0.21.41';

/** The editor's page for the frame: its own layout, with the app's three (the import map) and its script from the site. base: where tools/glb-editor/ is;
 *  libraries: the page's import map, its addresses whole. */
export function editorPage(layout, { base, script = '', libraries, version = APP_VERSION }) {
  const at = file => new URL(`${file}?v=${version}`, base).href, origin = new URL(base).origin, imports = { ...libraries };
  // Its own files carry the version as the app's do: after a release no old one is read beside a new one.
  for (const [, file] of script.matchAll(/^import [^'"]*['"](\.\/[\w.-]+\.js)['"]/gm)) imports[new URL(file, base).href] = at(file);
  const csp = `default-src 'none'; script-src ${origin} 'unsafe-inline' 'wasm-unsafe-eval'; style-src ${origin} 'unsafe-inline'; img-src data: blob:; connect-src data: blob:; font-src data:`;
  const page = layout.replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]*/, (_, tag) => tag + csp)
    .replace('</head>', () => `<link rel="stylesheet" href="${at('in-app.css')}"><script type="importmap">${JSON.stringify({ imports })}</script></head>`)
    .replace('<script>/*APP*/</script>', () => `<script type="module" src="${at('editor.js')}"></script>`);
  if (!page.includes(csp) || !page.includes('type="module"')) throw new Error('The editor’s page is not as expected');
  return page;
}
/** The page's own import map, with whole addresses (a frame's page has no address of its own). */
export function librariesOf(document) {
  const map = JSON.parse(one(document, 'script[type="importmap"]').textContent).imports;
  return Object.fromEntries(Object.entries(map).filter(([name]) => name.startsWith('three')).map(([name, to]) => [name, new URL(to, document.baseURI).href]));
}

const WORDS = { pick: '轉動', region: '選範圍', finish: '選好了', export: '匯出', photoOpen: '貼照片', project: '貼到選的範圍', uniform: '填顏色', smooth: '抹勻顏色' };
const button = (doc, id, text, primary) => { const b = doc.createElement('button'); b.id = id; b.type = 'button'; b.textContent = text; b.className = primary ? 'primary' : 'border'; return b; };
const relabel = (doc, id, text) => { const b = el(doc, id), last = [...b.childNodes].reverse().find(n => n.nodeType === 3 && n.data.trim()); if (last) last.data = text; };

/** The dialog and the frame in it. net: devices/net. scripts: false leaves 執行腳本 out. onClose(): the person wants out. → { box, ready: the editor (its window.glbEditor), controls(does), has(id): is that control there? } */
export function framed({ document, url, net, scripts = true, onClose }) {
  const box = document.createElement('dialog'), frame = document.createElement('iframe'), wait = document.createElement('p'), stop = button(document, 'look-editor-stop', '離開');
  box.id = 'look-editor'; box.setAttribute('aria-label', '造型編輯'); box.setAttribute('data-html2canvas-ignore', ''); // a report's picture never holds the person's photo
  wait.textContent = '正在打開「造型編輯」…'; wait.setAttribute('role', 'status'); frame.title = '造型編輯'; frame.allow = 'fullscreen'; stop.onclick = onClose;
  box.append(wait, stop, frame); box.addEventListener('cancel', event => { event.preventDefault(); onClose(); }); document.body.append(box); box.showModal();
  const file = async (name) => new TextDecoder().decode(await net.get(new URL(`${name}?v=${APP_VERSION}`, url).href, { what: 'Editor' }));
  const ready = (async () => {
    const [layout, script] = await Promise.all([file('layout.html'), file('editor.js')]);
    frame.srcdoc = editorPage(layout, { base: url, script, libraries: librariesOf(document) });
    for (const end = Date.now() + 30000; ;) { const win = frame.contentWindow; if (win?.glbEditor) return win.glbEditor; if (!box.isConnected || Date.now() > end) throw new Error('The editor did not start'); await new Promise(done => setTimeout(done, 50)); }
  })();
  return { box, ready, has: id => Boolean(frame.contentDocument?.getElementById(id)), controls({ putOn, exportIt, close }) {
    const doc = frame.contentDocument, head = one(doc, 'header'), title = doc.createElement('b'), shut = button(doc, 'app-close', '離開'), wear = button(doc, 'app-wear', '穿上', true);
    title.id = 'app-title'; title.textContent = '造型編輯'; head.prepend(shut, title); head.append(wear); el(doc, 'export').className = 'border'; for (const [id, text] of Object.entries(WORDS)) relabel(doc, id, text); el(doc, 'result').before(el(doc, 'combine')); el(doc, 'export').title = '匯出 GLB';
    editorMenu(doc); if (!scripts) for (const id of ['runScript', 'scriptFiles']) el(doc, id).remove();
    shut.onclick = close; wear.onclick = putOn; el(doc, 'export').onclick = exportIt;
    if (english()) watchPage(doc); wait.remove(); stop.remove(); box.classList.add('ready'); frame.focus();
  } };
}
