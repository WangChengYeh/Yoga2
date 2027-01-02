// Run with npm run test:browser. Set CHROME_PATH on non-macOS systems.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {PNG} from 'pngjs';

const dir=await mkdtemp(path.join(tmpdir(),'glb-uv-'));
const app=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist/GLB-Editor.html');
function image(color){
 const p=new PNG({width:128,height:128});
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const i=(y*128+x)*4;p.data.set([...color(x,y),255],i);
 }
 return PNG.sync.write(p);
}
const base=[180,140,120];
function fixture(){
 const pos=Buffer.alloc(48),uv=Buffer.alloc(32),idx=Buffer.alloc(12);
 [-1,-1,0,1,-1,0,1,1,0,-1,1,0].forEach((v,i)=>pos.writeFloatLE(v,i*4));
 [0,1,1,1,1,0,0,0].forEach((v,i)=>uv.writeFloatLE(v,i*4));
 [0,1,2,0,2,3].forEach((v,i)=>idx.writeUInt16LE(v,i*2));
 const tex=image(()=>base),views=[],blocks=[];let offset=0;
 for(const b of [pos,uv,idx,tex]){
  views.push({buffer:0,byteOffset:offset,byteLength:b.length});
  const pad=Buffer.alloc((-b.length)&3);blocks.push(b,pad);offset+=b.length+pad.length;
 }
 const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:'UV plane'}],
  meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},indices:2,material:0}]}],
  buffers:[{byteLength:offset}],bufferViews:views,
  accessors:[{bufferView:0,componentType:5126,count:4,type:'VEC3',min:[-1,-1,0],max:[1,1,0]},
   {bufferView:1,componentType:5126,count:4,type:'VEC2'},
   {bufferView:2,componentType:5123,count:6,type:'SCALAR'}],
  materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0}}],
  textures:[{source:0}],images:[{bufferView:3,mimeType:'image/png'}]};
 let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
 const header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
 [0x46546c67,2,28+json.length+offset,json.length,0x4e4f534a].forEach((v,i)=>header.writeUInt32LE(v,i*4));
 binHeader.writeUInt32LE(offset,0);binHeader.writeUInt32LE(0x004e4942,4);
 return Buffer.concat([header,json,binHeader,...blocks]);
}
function unpack(b){
 const n=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n);
 assert.equal(b.readUInt32LE(8),b.length);
 for(const v of doc.bufferViews)assert.ok((v.byteOffset||0)+v.byteLength<=bin.length);
 const view=doc.bufferViews[doc.images[0].bufferView];
 return {doc,bin,png:PNG.sync.read(bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength))};
}
let browser;
try{
 const original=fixture(),photo=image((x,y)=>[30+Math.floor(x/4),100+Math.floor(y/4),210]);
 const model=path.join(dir,'plane.glb'),photoPath=path.join(dir,'photo.png');
 await writeFile(model,original);await writeFile(photoPath,photo);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(app).href);
 await page.locator('#choose').setInputFiles(model);
 await page.waitForFunction(()=>document.title.includes('plane.glb'));
 await page.locator('#region').click();await page.locator('#circle').click();
 const b=await page.locator('#trace').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+90,y,{steps:10});await page.mouse.up();
 assert.match(await page.locator('#fabricLabel').textContent(),/可填補/);
 await page.locator('#photoFile').setInputFiles(photoPath);await page.locator('#project').click();
 await page.locator('#pFeather').fill('3');await page.locator('#pScale').fill('120');
 assert.equal(await page.locator('#pFeatherValue').textContent(),'3 px');
 await page.locator('#apply').click();
 await page.keyboard.press('Control+z');await page.keyboard.press('Control+Shift+z');
 const download=page.waitForEvent('download');await page.locator('#export').click();
 const out=path.join(dir,'edited.glb');await (await download).saveAs(out);
 const src=unpack(original),edited=unpack(await readFile(out));
 assert.deepEqual(edited.doc.meshes,src.doc.meshes);
 assert.deepEqual(edited.doc.accessors,src.doc.accessors);
 for(let i=0;i<3;i++){
  const v=src.doc.bufferViews[i],w=edited.doc.bufferViews[i];
  assert.deepEqual(edited.bin.subarray(w.byteOffset,w.byteOffset+w.byteLength),src.bin.subarray(v.byteOffset,v.byteOffset+v.byteLength));
 }
 const pixel=(p,x,y)=>Array.from(p.data.subarray((y*p.width+x)*4,(y*p.width+x)*4+3));
 assert.deepEqual(pixel(edited.png,0,0),base);
 assert.deepEqual(pixel(edited.png,127,127),base);
 assert.notDeepEqual(pixel(edited.png,64,64),base);
 assert.ok(pixel(edited.png,70,64)[0]>pixel(edited.png,58,64)[0],'photo increases to the right in UV');
 assert.ok(pixel(edited.png,64,70)[1]>pixel(edited.png,64,58)[1],'photo increases downward in UV');
 let changed=0;for(let i=0;i<edited.png.data.length;i+=4)
  if(base.some((v,k)=>edited.png.data[i+k]!==v))changed++;
 assert.ok(changed>0&&changed<128*128);
 await page.locator('#choose').setInputFiles(out);
 await page.waitForFunction(()=>document.title.includes('edited.glb'));
 assert.deepEqual(errors,[]);
 // Execute the same JavaScript API exposed by the offline HTML.
 const scripted=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 scripted.on('pageerror',e=>errors.push(e.message));
 scripted.on('dialog',d=>d.accept());
 scripted.on('console',m=>{if(m.type()==='error')console.error('script console',m.text())});
 await scripted.goto(pathToFileURL(app).href);
 const scriptPath=path.join(dir,'task.glb-task.js');
 await writeFile(scriptPath,`export default async function({open,selectUV,loadPhoto,project,apply,exportGLB}){
  await open('plane.glb');
  selectUV({material:0,polygon:[[.25,.25],[.75,.25],[.75,.75],[.25,.75]]});
  await loadPhoto('photo.png');project({feather:3});apply();await exportGLB('scripted.glb');
 }`.replaceAll(/\.(\d+)/g,'0.$1'));
 const scriptedDownload=scripted.waitForEvent('download');
 await scripted.locator('#scriptFiles').setInputFiles([scriptPath,model,photoPath]);
 const sd=await scriptedDownload.catch(async e=>{console.error('toast',await scripted.locator('#toast').textContent());throw e});const scriptedPath=path.join(dir,'scripted.glb');await sd.saveAs(scriptedPath);
 const scriptedResult=unpack(await readFile(scriptedPath));
 assert.deepEqual(scriptedResult.doc.meshes,src.doc.meshes);
 assert.deepEqual(scriptedResult.doc.accessors,src.doc.accessors);
 assert.deepEqual(pixel(scriptedResult.png,0,0),base);
 assert.notDeepEqual(pixel(scriptedResult.png,64,64),base);
 assert.deepEqual(errors,[]);
 await scripted.close();
 console.log('Chrome UV photo projection, scripted workflow, export and reload passed; '+changed+' texels changed.');
}finally{await browser?.close();await rm(dir,{recursive:true,force:true})}
