import { el, one } from './dom.js?v=0.20.139'; // every element through dom.js (issue 656)
// Move the original controls (and their listeners/state), never duplicate them.
// Full screen (the standard mode): the ⋯ menu holds 退出全螢幕 at the top, then the controls in
// groups that open on a tap, like 效能監測 (the person, 2026-12-12: 「把退出全螢幕放進 ⋯ 內，另外 ⋯
// 就是一群一群，有點它才展開，跟效能監測一樣」).
export const GROUPS = [
  // First (ChengYeh, 2026-12-27: 「Menu 裡 voice and AI 放前面到ask the coach 前」).
  ['語音與 AI', ['guidance-control', 'guidance-status', 'hint-speech-options', 'local-ai-options', 'ai-mode', 'cloud-own-install', 'remote-control', 'webmcp-control', 'cloud-control']],
  // #1585 (「全螢幕時語音按鈕、打字框和教練回覆被藏在 3D 後面」): the app is always full screen, and the voice card's touch
  // commands, the question box, what was heard and answered, and the lesson's speed and progress were under the 3D.
  // What went wrong, and how it stands, first (issue 2419: under the 3D nobody saw why the voice or the camera did nothing).
  ['問教練', ['voice-input-error', 'voice-audio-status', 'voice-status', '.voice-dialogue', '.voice-commands', 'voice-form', '.voice-options']],
  ['教練與畫面', ['.view-tools', '.skeleton-controls', 'auto-frame-control', 'coach-card']],
  // 換教練 (pick a GLB) and 課程包 sit below the 3D view, out of reach in full screen, where the
  // page does not scroll (the person, 2026-12-12: 「upload GLB from local file 不見了」).
  ['課程', ['.remaining-row', '.timeline', '.speed-row', 'pack-card']],
  ['相機', ['camera-status', 'camera-feedback', 'media-startup', 'camera-options', 'camera-debug-control']],
  ['效能', ['quality', 'performance-options', 'task-performance']],
  ['螢幕照與回報', ['menu-report-consent', 'report-note', 'report-problem', 'report-local-controls', 'developer-control']],
];

export function setupFullscreenTools({document}) {
  const menu=el(document,'practice-settings'),panel=el(document,'practice-settings-content');
  if(!menu||!panel)return {setActive(){}};
  const find=key=>key.startsWith('.')?one(document,key):el(document,key);
  const home=element=>{const marker=document.createComment('fullscreen-control');element.parentNode.insertBefore(marker,element);return {element,marker};};
  const exitButton=el(document,'fullscreen-toggle');
  // The version (tap to update) was the only thing left outside full screen (issue 216).
  const version=one(document,'.version-tools'),versionHome=version?.parentNode?home(version):null;
  const exitHome=exitButton?.parentNode?home(exitButton):null;
  const groups=GROUPS.map(([title,keys])=>{
    const members=keys.map(find).filter(element=>element?.parentNode).map(home);
    if(!members.length)return null;
    const group=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');
    group.className='menu-group';summary.textContent=title;body.className='menu-group-body';
    group.appendChild(summary);group.appendChild(body);
    return {group,body,members};
  }).filter(Boolean);
  // A view is looked at: the menu goes out of its way. 回報問題 and 下載除錯包 answer under themselves, in here (report-panel.js, issues 250, 348): it stays.
  panel.addEventListener('click',event=>{const button=event.target.closest?.('button');if(button&&(button.hasAttribute('data-view')||button.id==='reset-view'))menu.open=false;},{capture:true});
  const back=({element,marker})=>marker.parentNode.insertBefore(element,marker.nextSibling);
  // What the full-screen 3D covers is out of reach for the keyboard and a screen reader too (#1585: inert). Each ancestor's
  // other children, from the studio up to the body.
  const covered=()=>{const out=[];for(let at=menu.closest?.('.studio')||panel.closest?.('.studio');at&&at.parentElement;at=at.parentElement)for(const other of at.parentElement.children)if(other!==at&&other.tagName!=='SCRIPT')out.push(other);return out;};
  return {setActive(active){
    menu.open=false;
    if(active){
      if(versionHome)panel.appendChild(versionHome.element);
      if(exitHome)panel.appendChild(exitHome.element);
      for(const {group,body,members} of groups){group.open=false;for(const {element} of members)body.appendChild(element);panel.appendChild(group);}
    }else{
      if(versionHome)back(versionHome);
      if(exitHome)back(exitHome);
      for(const {group,members} of groups){for(const member of members)back(member);group.parentNode?.removeChild(group);}
    }
    // After the move (#1676): what went into the ⋯ menu is no longer covered, so it is not made inert with the rest.
    for(const element of covered())element.inert=Boolean(active);
  }};
}
