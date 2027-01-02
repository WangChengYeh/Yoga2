// 顯示／造型編輯的選單 (docs/MODULES.md; the person, 2027-01-02, issue 3124: 「造型編輯 下方有幾個可以選的可以看到網格的，都不見了」「都不該被藏起來，變成menu」
// 「包含右邊的選擇」): all the GLB Editor can do is in the app too. 「更多工具」 opens a menu in the sheet under the picture, where the tools for a part are; what is in
// it are the editor's own buttons and panels (tools/glb-editor/layout.html), moved there with what they do, no second ones.
import { all, el, one } from './dom.js?v=0.21.36';

/** The pages of the menu, and what lies on each: the editor's own pieces, by selector; a piece with a word is asked after its own word. */
export const MENU = Object.freeze([
  { id: 'look', text: '檢視', holds: ['#tools', '#wireControls', '#settings'] },
  { id: 'edit', text: '編輯', holds: ['#targetLabel', '#move', '#delete', '#preview', '#anim'] },
  { id: 'parts', text: '物件', holds: ['#objects'] },
  { id: 'files', text: '檔案', holds: ['.open', '#png', 'label:has(#alpha)', '#runScript', '#help'] },
]);
/** What takes the editor's sheet for something else, so the menu goes: turning, marking, a fill to be looked at, another model. */
const SHUTS = ['pick', 'region', 'preview', 'runScript'];
const NAMES = { home: '全景', focus: '聚焦', spin: '旋轉', wire: '線框', grid: '格線', full: '全螢幕', help: '操作說明' };

/** Put the menu in the editor's page. → { open(page), shut(), get isOpen } */
export function editorMenu(doc) {
  const make = (tag, props = {}, ...inside) => { const e = Object.assign(doc.createElement(tag), props); e.append(...inside); return e; };
  const more = make('button', { id: 'app-more', type: 'button', textContent: '更多工具' }), tabs = make('div', { id: 'app-tabs' }), menu = make('section', { id: 'app-menu', hidden: true }, tabs), pages = new Map();
  menu.setAttribute('aria-label', '更多工具'); tabs.setAttribute('role', 'tablist'); more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', 'app-menu');
  // A small screen hides the words of these in the editor's own style: each says what it is here.
  for (const [id, text] of Object.entries(NAMES)) { const b = el(doc, id); for (const s of all(b, 'span')) s.remove(); b.append(make('span', { textContent: text })); }
  one(doc, '#regionbar').append(el(doc, 'selectionDisplay')); // how the marked part is shown comes after what is done with it: 「貼照片」 stays in sight
  one(doc, '.open span').textContent = '開啟模型'; // two pieces in the page: in English they would stand without a space
  const pieces = new Map(MENU.map(({ id, holds }) => [id, holds.map(what => one(doc.body, what))])); // all found before one is moved: 匯出透明背景 lies in the 場景 panel
  for (const { id, text } of MENU) {
    const tab = make('button', { type: 'button', textContent: text }), page = make('div', { id: `app-${id}`, hidden: true }, ...pieces.get(id)); tab.setAttribute('role', 'tab'); page.setAttribute('role', 'tabpanel');
    tab.onclick = () => turn(id); tabs.append(tab); menu.append(page); pages.set(id, { tab, page });
  }
  one(menu, '#app-edit').append(make('small', { id: 'app-still', textContent: '這個模型沒有動畫。' }));
  const turn = to => { for (const [id, { tab, page }] of pages) { page.hidden = id !== to; tab.classList.toggle('on', id === to); tab.setAttribute('aria-selected', String(id === to)); } menu.scrollTop = 0; };
  const show = on => { menu.hidden = !on; more.classList.toggle('on', on); more.setAttribute('aria-expanded', String(on)); doc.body.classList.toggle('menu', on); };
  one(doc, '#editbar').append(more); one(doc, 'main').append(menu); // on the page first: what was moved is looked for there
  more.onclick = () => show(menu.hidden); for (const id of SHUTS) el(doc, id).addEventListener('click', () => show(false));
  turn('look');
  return { open: page => { turn(page); show(true); }, shut: () => show(false), get isOpen() { return !menu.hidden; } };
}
