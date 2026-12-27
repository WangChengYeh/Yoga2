// The 課程包 card: upload or paste a course pack, download or copy the template, remove an uploaded
// pack (a replaced built-in pack comes back). A change reloads the page, like changing course,
// so every part of the app reads the same courses. Text from a pack reaches the page only as
// textContent.
import { PACK_LIST, PACK_ERRORS, checkPack, courseURL } from '../coach/lesson/course.js?v=0.20.127';
import { BUILT_IN_PACKS } from '../courses/index.js?v=0.20.127';
import { saveFile, savedMessage } from '../devices/platform/save-file.js?v=0.20.127';
import { savedPacks, keepPack, dropPack, canGoBack, goBack, PACK_MAX_BYTES } from '../courses/pack.js?v=0.20.127';
import { el } from '../devices/display/dom.js?v=0.20.127';
import { trAll } from '../devices/language/index.js?v=0.20.127';
import { copyText } from '../devices/display/copy-text.js?v=0.20.127';

export const packText = (id) => savedPacks().find((t) => { try { return JSON.parse(t).id === id; } catch { return false; } })
  ?? (BUILT_IN_PACKS.find((p) => p.id === id) ? `${JSON.stringify(trAll(BUILT_IN_PACKS.find((p) => p.id === id)), null, 2)}\n` : null); // the app's own in the language that is on, its guide too; the person's as they wrote it

export function setupPackPanel({ doc = document, win = window, reload = (course) => { win.location.href = courseURL(win.location.href, course); } } = {}) {
  const $ = (id) => el(doc, id), status = $('pack-status');
  if (!status) return null;
  const say = (text) => { status.textContent = text; };
  const template = () => packText(BUILT_IN_PACKS[0].id);
  function add(text) {
    try {
      const pack = checkPack(text);
      // A browser that blocks storage: the page starts again with a new course's address, and the pack would be gone (src/index.html own-storage).
      if (globalThis.localStorage?.lasts === false) { say(`沒有加入「${pack.name}」：這個瀏覽器不讓網頁存東西。請在瀏覽器設定允許這個網站儲存資料，或換一個瀏覽器，再加一次。`); return false; }
      keepPack(text, pack.id);
      say(`已加入「${pack.name}」：${pack.courses.join('、')}。重新載入中…`);
      reload(pack.courseIds[0]);
      return true;
    } catch (error) { say(`沒有加入：${error.message}`); return false; }
  }
  // The apps save through save-file.js (share sheet on iPhone, 下載 on Android).
  async function save(name, text, what) {
    let result = '';
    try { result = await saveFile(new win.Blob([text], { type: 'application/json' }), name, { win, doc }); } catch { /* reported below */ }
    say(result === 'download' ? `已下載${what}。` : savedMessage(result, name));
  }
  async function copy(text, what) {
    if (await copyText(text, { win })) say(`已複製${what}，可以貼給 AI 或貼到文字檔。`);
    else { $('pack-paste').open = true; $('pack-text').value = text; $('pack-text').select?.(); say(`無法自動複製：${what}已放在下面的框裡，請全選複製。`); }
  }
  $('pack-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (file.size > PACK_MAX_BYTES) { say('沒有加入：課程包太大，最多 200 KB。'); return; }
    add(await file.text());
  });
  $('pack-apply').addEventListener('click', () => { const text = $('pack-text').value.trim(); if (text) add(text); else say('框裡還沒有文字。'); });
  $('pack-template').addEventListener('click', () => save('yoga2-course-pack.json', template(), '範本'));
  $('pack-copy').addEventListener('click', () => copy(template(), '範本'));
  const list = $('pack-list');
  list.replaceChildren(...PACK_LIST.map((pack) => {
    const li = doc.createElement('li'), title = doc.createElement('strong'), note = doc.createElement('small'), actions = doc.createElement('div');
    title.textContent = pack.name;
    note.textContent = `${pack.uploaded ? (pack.builtIn ? '你上傳的版本，取代內建的' : '你上傳的') : '內建'}：${pack.courses.join('、')}`;
    actions.className = 'avatar-actions';
    const button = (label, act) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', act); actions.append(b); };
    button('下載', () => save(`yoga2-course-pack-${pack.id}.json`, packText(pack.id), `「${pack.name}」`));
    if (canGoBack(pack.id, false)) button('退回上一版', () => { goBack(pack.id, false); say(`「${pack.name}」退回上一版。重新載入中…`); reload(null); });
    if (pack.uploaded) button(pack.builtIn ? '還原內建的' : '移除', () => { dropPack(pack.id); say(`已${pack.builtIn ? '還原' : '移除'}「${pack.name}」。重新載入中…`); reload(null); });
    li.append(title, note, actions);
    return li;
  }));
  if (PACK_ERRORS.length) say(`有 ${PACK_ERRORS.length} 個存著的課程包讀不了，先略過：${PACK_ERRORS.map((e) => `${e.id ?? '?'}（${e.message}）`).join('；')}`);
  return { add };
}
