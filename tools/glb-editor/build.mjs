import {build} from 'esbuild';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const dir=path.dirname(fileURLToPath(import.meta.url));
const result=await build({entryPoints:[path.join(dir,'editor.js')],bundle:true,minify:true,
  write:false,platform:'browser',format:'iife',target:'es2021',legalComments:'inline'});
const template=await readFile(path.join(dir,'layout.html'),'utf8');
if(!template.includes('/*APP*/'))throw Error('Missing application marker');
const license=await readFile(path.join(dir,'node_modules/three/LICENSE'),'utf8');
const validatorLicense=await readFile(path.join(dir,'node_modules/gltf-validator/LICENSE'),'utf8');
const validatorNotices=await readFile(path.join(dir,'node_modules/gltf-validator/NOTICES'),'utf8');
const html=template.replace('/*APP*/',()=>result.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script'))
  .replace('</head>',()=>`<!-- Three.js license\n${license}\n-->\n<!-- Khronos glTF Validator\n${(validatorLicense+'\n'+validatorNotices).replaceAll('--','—')}\n--></head>`);
await mkdir(path.join(dir,'dist'),{recursive:true});
await writeFile(path.join(dir,'dist/GLB-Editor.html'),html);
console.log('Built dist/GLB-Editor.html');
