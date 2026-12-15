import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {inspectGLBBytes,validateGLBProfile,MAX_GLB_BYTES} from '../src/coach/model/glb-file.js';
import {loadUploadedAvatar} from '../src/coach/model/glb-avatar.js';
import {prepareStandingCoach} from '../src/coach/lesson/rig.js';
import {worldSample} from './helpers/world-pose-samples.js';
import {inspectHumanoidRig} from '../src/coach/lesson/humanoid-rig.js';
import * as THREE from 'three';
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}};
function bytes(json){const text=new TextEncoder().encode(JSON.stringify(json)),n=Math.ceil(text.length/4)*4,buffer=new ArrayBuffer(20+n),v=new DataView(buffer);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,buffer.byteLength,true);v.setUint32(12,n,true);v.setUint32(16,0x4e4f534a,true);new Uint8Array(buffer,20).fill(32);new Uint8Array(buffer,20,text.length).set(text);return buffer;}
const basic=()=>({asset:{version:'2.0'},accessors:[{count:3}],meshes:[{primitives:[{attributes:{POSITION:0}}]}]});
test('GLB rejects corrupt, external, compressed and over-budget models before loading',()=>{
 assert.throws(()=>inspectGLBBytes(new ArrayBuffer(30)),/GLB/);
 const j=basic();assert.equal(inspectGLBBytes(bytes(j)).triangles,1);j.buffers=[{uri:'https://example.com/private.bin'}];assert.throws(()=>inspectGLBBytes(bytes(j)),/內嵌/);j.buffers=[{uri:'data:application/octet-stream;base64,AA=='}];assert.throws(()=>inspectGLBBytes(bytes(j)),/內嵌/);delete j.buffers;
 j.extensionsUsed=['KHR_draco_mesh_compression'];assert.throws(()=>inspectGLBBytes(bytes(j)),/Draco/);delete j.extensionsUsed;j.accessors[0].count=200001;assert.throws(()=>inspectGLBBytes(bytes(j)),/減面/);
 assert.throws(()=>validateGLBProfile({schema:3,glb:new Blob([new Uint8Array(MAX_GLB_BYTES+1)])}),/30 MB/);
 assert.throws(()=>validateGLBProfile({schema:3,glb:new Blob([new Uint8Array(40)]),boneMap:{Hips:3}}),/對照/);
});
test('bundled textured GLB passes embedded image and mesh budgets',()=>{const data=readFileSync('public/models/luna-v2.glb');const info=inspectGLBBytes(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));assert.ok(info.vertices>0);});
