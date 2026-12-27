import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setupFullscreenTools,GROUPS} from '../src/devices/display/fullscreen-tools.js';
const voiceParts={};
function harness(){
 class Node{constructor(id){this.id=id;this.childNodes=[];this.listeners={};this.value=id;this.open=false;}get nextSibling(){const a=this.parentNode?.childNodes||[];return a[a.indexOf(this)+1]||null;}insertBefore(node,before){if(node.parentNode){const old=node.parentNode.childNodes;old.splice(old.indexOf(node),1);}let index=before?this.childNodes.indexOf(before):this.childNodes.length;if(index<0)throw Error('Invalid marker');this.childNodes.splice(index,0,node);node.parentNode=this;return node;}appendChild(node){return this.insertBefore(node,null);}addEventListener(type,fn){this.listeners[type]=fn;}hasAttribute(name){return name==='data-view'&&this.id==='front';}closest(){return this;}removeChild(node){this.childNodes.splice(this.childNodes.indexOf(node),1);node.parentNode=null;return node;}}
 const studio=new Node('studio'),actions=new Node('actions'),menu=new Node('practice-settings'),panel=new Node('practice-settings-content');
 const nodes=Object.fromEntries(['task-performance','camera-options','performance-options','media-startup','local-ai-options','guidance-control','fullscreen-toggle','camera-toggle','quality','report-problem','report-local-controls','report-download','report-logs','bones','views','front','coach-card','pack-card'].map(id=>[id,new Node(id)]));nodes['practice-settings']=menu;nodes['practice-settings-content']=panel;
 const voiceOptions=new Node('voice-options');voiceOptions.appendChild(nodes['task-performance']);voiceOptions.appendChild(nodes['camera-options']);voiceOptions.appendChild(nodes['performance-options']);voiceOptions.appendChild(nodes['guidance-control']);voiceOptions.appendChild(nodes['local-ai-options']);voiceOptions.appendChild(nodes['media-startup']);
 nodes['report-local-controls'].appendChild(nodes['report-download']);
 for(const id of ['fullscreen-toggle','camera-toggle','report-local-controls','report-problem','quality'])actions.appendChild(nodes[id]);studio.appendChild(actions);studio.appendChild(nodes.bones);const column=new Node('practice-column');column.appendChild(nodes['coach-card']);column.appendChild(nodes['pack-card']);studio.appendChild(nodes.views);actions.appendChild(menu);menu.appendChild(panel);
 const document={getElementById:id=>nodes[id],querySelector:s=>s==='.skeleton-controls'?nodes.bones:s==='.view-tools'?nodes.views:(voiceParts[s]||null),createComment:()=>new Node('marker'),createElement:tag=>new Node(tag)};
 const tools=setupFullscreenTools({document});return {tools,nodes,menu,panel,studio,actions,voiceOptions};
}
test('fullscreen: 退出全螢幕 heads the ⋯ menu, the controls sit in groups that open on a tap',()=>{
 const h=harness();h.nodes.bones.value='user-settings';h.tools.setActive(true);
 const groups=h.panel.childNodes.filter(n=>n.className==='menu-group');
 assert.equal(h.panel.childNodes[0],h.nodes['fullscreen-toggle']);
 assert.deepEqual(groups.map(g=>g.childNodes[0].textContent),['語音與 AI','教練與畫面','課程','相機','效能','螢幕照與回報']); // 問教練 (#1585) has no parts in this page: no group
 assert.deepEqual(GROUPS.map(g=>g[0]),['語音與 AI','問教練','教練與畫面','課程','相機','效能','螢幕照與回報']); // ChengYeh, 2026-12-27
 assert.ok(groups.every(g=>g.open===false));
 const inGroup=id=>groups.find(g=>g.childNodes[1].childNodes.includes(h.nodes[id]))?.childNodes[0].textContent;
 assert.deepEqual(['views','bones','coach-card','pack-card','media-startup','camera-options','guidance-control','local-ai-options','quality','performance-options','task-performance','report-problem','report-local-controls'].map(inGroup),
  ['教練與畫面','教練與畫面','教練與畫面','課程','相機','相機','語音與 AI','語音與 AI','效能','效能','效能','螢幕照與回報','螢幕照與回報']);
 for(const id of ['report-download'])assert.equal(h.nodes[id].parentNode,h.nodes['report-local-controls']);
 assert.equal(h.nodes['camera-toggle'].parentNode,h.actions);assert.equal(h.menu.open,false);assert.equal(h.nodes.bones.value,'user-settings');
 h.nodes.bones.value='changed-while-fullscreen';h.tools.setActive(false);assert.equal(h.nodes['guidance-control'].parentNode,h.voiceOptions);assert.equal(h.nodes['local-ai-options'].parentNode,h.voiceOptions);assert.equal(h.nodes.bones.parentNode,h.studio);assert.equal(h.nodes['coach-card'].parentNode.id,'practice-column');assert.equal(h.nodes.bones.value,'changed-while-fullscreen');assert.deepEqual(h.actions.childNodes.filter(n=>n.id!=='marker').map(n=>n.id),['fullscreen-toggle','camera-toggle','report-local-controls','report-problem','quality','practice-settings']);
 assert.equal(h.panel.childNodes.length,0);
});
test('repeated fullscreen toggles preserve nodes, settings and original placement without duplicates',()=>{
 const h=harness(),original=h.nodes['quality'];for(let i=0;i<4;i++){h.menu.open=true;h.tools.setActive(true);h.tools.setActive(false);}assert.equal(h.nodes['quality'],original);assert.equal(h.actions.childNodes.filter(n=>n===original).length,1);assert.equal(h.panel.childNodes.length,0);assert.equal(h.menu.open,false);
});
test('issue 1873: a view chosen shuts the menu; 回報問題, 下載除錯包 and the quality keep it open: what the report answers is in there, under its button',()=>{
 const h=harness();h.tools.setActive(true);h.menu.open=true;h.panel.listeners.click({target:h.nodes.front});assert.equal(h.menu.open,false);
 for(const id of ['report-problem','report-download','quality']){h.menu.open=true;h.panel.listeners.click({target:h.nodes[id]});assert.equal(h.menu.open,true,id);}
});
test('older entry without a settings menu remains usable',()=>{assert.doesNotThrow(()=>setupFullscreenTools({document:{getElementById:()=>null}}).setActive(true));});

// #1585: what the full-screen 3D covers is inert; out of full screen it is not.
test('fullscreen: the page under the 3D is inert, and back again after',async()=>{
 const {setupFullscreenTools}=await import('../src/devices/display/fullscreen-tools.js');
 const mk=(tag,kids=[])=>{const n={tagName:tag,children:kids,parentElement:null,inert:false};for(const k of kids)k.parentElement=n;return n;};
 const header=mk('HEADER'),voice=mk('SECTION'),studio=mk('DIV'),column=mk('DIV',[studio]),main=mk('MAIN',[column,voice]),body=mk('BODY',[header,main,mk('SCRIPT')]);
 const menu={open:false,closest:sel=>sel==='.studio'?studio:null},panel={addEventListener(){},appendChild(){},closest:()=>studio};
 const document={getElementById:id=>id==='practice-settings'?menu:id==='practice-settings-content'?panel:null,querySelector:()=>null,createElement:()=>({appendChild(){}}),createComment:()=>({})};
 const tools=setupFullscreenTools({document});
 tools.setActive(true);assert.equal(header.inert,true);assert.equal(voice.inert,true);assert.equal(studio.inert,false);assert.equal(body.children[2].inert,false,'a script is left alone');
 tools.setActive(false);assert.equal(header.inert,false);assert.equal(voice.inert,false);
});

// #1585: the voice card's parts, the speed and the progress go into the menu in full screen.
test('fullscreen: 問教練 holds the voice card\'s parts; 課程 the progress and the speed',async()=>{
 for(const k of ['.voice-dialogue','.voice-commands','.voice-options','.remaining-row','.timeline','.speed-row']){const n={id:k,parentNode:null,childNodes:[],appendChild(c){c.parentNode=this;this.childNodes.push(c);},insertBefore(c,ref){c.parentNode=this;this.childNodes.splice(Math.max(0,this.childNodes.indexOf(ref)),0,c);},removeChild(c){this.childNodes=this.childNodes.filter(x=>x!==c);c.parentNode=null;}};const home={childNodes:[],appendChild(c){c.parentNode=this;this.childNodes.push(c);},insertBefore(c,ref){c.parentNode=this;const i=this.childNodes.indexOf(ref);this.childNodes.splice(i<0?this.childNodes.length:i+1,0,c);},removeChild(c){this.childNodes=this.childNodes.filter(x=>x!==c);}};home.appendChild(n);voiceParts[k]=n;}
 const h=harness();h.tools.setActive(true);
 const groups=h.panel.childNodes.filter(n=>n.className==='menu-group'),title=g=>g.childNodes[0].textContent,holds=(g,k)=>g.childNodes[1].childNodes.includes(voiceParts[k]);
 const ask=groups.find(g=>title(g)==='問教練'),course=groups.find(g=>title(g)==='課程');
 assert.ok(ask&&['.voice-dialogue','.voice-commands','.voice-options'].every(k=>holds(ask,k)));assert.ok(['.remaining-row','.timeline','.speed-row'].every(k=>holds(course,k)));
 h.tools.setActive(false);for(const k of Object.keys(voiceParts))delete voiceParts[k];
});

// issue 1676: the cards moved into the ⋯ menu (課程包, 換教練, 啟用相機與語音) sat beside the studio, were made inert with
// the rest of the page and only then moved: in the menu they could not be pressed or reached by keyboard.
test('issue 1676: what moves into the ⋯ menu is not inert; the rest of the page is, and none after',()=>{
 class N{constructor(id,tag='DIV'){this.id=id;this.tagName=tag;this.children=[];this.parentElement=null;this.inert=false;this.open=false;}
  get parentNode(){return this.parentElement;}get childNodes(){return this.children;}get nextSibling(){const a=this.parentElement?.children||[];return a[a.indexOf(this)+1]||null;}
  remove(){const p=this.parentElement;if(p)p.children.splice(p.children.indexOf(this),1);this.parentElement=null;}
  appendChild(n){n.remove();this.children.push(n);n.parentElement=this;return n;}removeChild(n){n.remove();return n;}
  insertBefore(n,before){n.remove();const i=before?this.children.indexOf(before):-1;this.children.splice(i<0?this.children.length:i,0,n);n.parentElement=this;return n;}
  closest(s){for(let at=this;at;at=at.parentElement)if(s==='.studio'&&at.id==='studio')return at;return null;}
  addEventListener(){}}
 const body=new N('body'),main=new N('main'),studio=new N('studio'),menu=new N('practice-settings'),panel=new N('practice-settings-content'),header=new N('header');
 const cards=['pack-card','coach-card','media-startup'].map(id=>new N(id));
 studio.appendChild(menu);menu.appendChild(panel);main.appendChild(header);main.appendChild(studio);for(const c of cards)main.appendChild(c);body.appendChild(main);
 const nodes=Object.fromEntries([menu,panel,...cards].map(n=>[n.id,n]));
 const document={getElementById:id=>nodes[id]||null,querySelector:()=>null,createComment:()=>new N('marker','#comment'),createElement:tag=>new N(tag,tag.toUpperCase())};
 const tools=setupFullscreenTools({document});
 tools.setActive(true);
 assert.equal(header.inert,true,'the page under the 3D is inert');
 for(const c of cards){assert.ok(c.closest('.studio'),`${c.id} is in the menu`);assert.equal(c.inert,false,`${c.id} in the menu is not inert`);}
 tools.setActive(false);
 for(const n of [header,...cards])assert.equal(n.inert,false,n.id);
 assert.equal(cards[0].parentElement,main,'back in its place');
});

test('issue 1881: nothing that full screen moves into the ⋯ menu is hidden there by a rule for some screen (an upright phone had no 正面, 側面, 背面, ↺)',()=>{
 const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,''),keys=GROUPS.flatMap(([,k])=>k).map(k=>k.startsWith('.')?k:`#${k}`);
 const hiding=[...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].filter(([,,body])=>/(?:^|;)\s*(?:display:\s*none|visibility:\s*hidden)/.test(body)).flatMap(([,selectors])=>selectors.split(',').map(s=>s.trim()));
 assert.ok(hiding.length>10,'the rules that hide something were read');
 // A state ([hidden], :not([open]), the developer options off) may hide it; a screen's size may not.
 for(const key of keys)assert.deepEqual(hiding.filter(s=>!s.includes('developer-off')).filter(s=>s===key||s.endsWith(` ${key}`)||s.endsWith(`>${key}`)),[],key);
});
