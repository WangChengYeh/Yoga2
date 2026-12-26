// Render ONLY the two supplied private GLBs through a fixed fitted camera.
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import { closeWithTool } from '../close-with-tool.mjs';
import {resolve,join,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
const [color,clay,config,out]=process.argv.slice(2).map(x=>resolve(x));
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const cfg=JSON.parse(await readFile(config,'utf8'));
const page=`<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/lib/build/three.module.js","three/addons/":"/lib/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const c=${JSON.stringify(cfg)};
try {
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(c.width,c.height);renderer.setPixelRatio(1);renderer.setClearColor(0xe8e9e4);
 const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xffffff,0x686868,2));const light=new THREE.DirectionalLight(0xffffff,2.4);light.position.set(-1,3,3);scene.add(light);
 const cam=new THREE.OrthographicCamera(-c.width/c.scale/2,c.width/c.scale/2,c.height/c.scale/2,-c.height/c.scale/2,.01,10);cam.position.fromArray(c.position);cam.quaternion.fromArray(c.quaternion);cam.updateMatrixWorld();
 const pictures=[];
 for(const name of ['color','clay']){const model=(await new GLTFLoader().loadAsync('/'+name+'.glb')).scene;scene.add(model);model.updateMatrixWorld(true);renderer.render(scene,cam);pictures.push({name,data:renderer.domElement.toDataURL('image/png')});scene.remove(model);}
 window.result={pictures};
} catch(e){window.result={error:String(e)}}
</script>`;
const server=createServer(async(q,r)=>{try{
 const p=new URL(q.url,'http://localhost').pathname;
 if(p==='/'){r.setHeader('content-type','text/html');return r.end(page);}
 let file=p==='/color.glb'?color:p==='/clay.glb'?clay:null;
 if(!file&&p.startsWith('/lib/')&&!p.includes('..'))file=join(root,'node_modules/three',p.slice(5));
 if(!file){r.statusCode=404;return r.end();}
 r.setHeader('content-type',extname(file)==='.js'?'text/javascript':'application/octet-stream');r.end(await readFile(file));
}catch{r.statusCode=404;r.end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const profile=await mkdtemp(join(tmpdir(),'photo-flow-align-'));
const chrome=closeWithTool(spawn(process.env.CHROMIUM_BIN|| (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'chromium'),['--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port=0','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'}));
let spawnError;chrome.on('error',e=>spawnError=e);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try {
 let target;
 for(let i=0;i<60&&!target;i++){if(spawnError)throw spawnError;await sleep(500);try{const port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];target=(await(await fetch('http://127.0.0.1:'+port+'/json')).json()).find(t=>t.type==='page');}catch{}}
 if(!target)throw Error('Chrome did not start');
 const ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no;});
 let result;ws.onmessage=e=>{result=JSON.parse(e.data).result?.result?.value??result;};
 for(let i=0;i<180&&!result;i++){ws.send(JSON.stringify({id:i+1,method:'Runtime.evaluate',params:{expression:'window.result',returnByValue:true}}));await sleep(500);}
 ws.close();if(!result||result.error)throw Error(result?.error||'Alignment render timed out');
 for(const p of result.pictures)await writeFile(join(out,p.name+'.png'),Buffer.from(p.data.split(',')[1],'base64'));
} finally {chrome.kill();server.close();await sleep(250);await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});}
