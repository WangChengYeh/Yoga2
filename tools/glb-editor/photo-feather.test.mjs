import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blendPhoto,selectionEdgeDistances,featherOpacity} from './photo-feather.js';

test('feather distances run inward from selection edges and holes',()=>{
 const loc=[];
 for(let y=2;y<9;y++)for(let x=3;x<10;x++)loc.push(y*16+x);
 const d=selectionEdgeDistances(loc,16,[3,2,7,7]);
 assert.equal(d[0],0);
 assert.equal(d[3*7+3],3);
 const hole=loc.filter(p=>p!==5*16+6);
 const hd=selectionEdgeDistances(hole,16,[3,2,7,7]);
 assert.ok(hd[hole.indexOf(5*16+5)]<1);
});
test('feather preserves the center and blends smoothly at the boundary',()=>{
 assert.equal(featherOpacity(0,32),0);
 assert.equal(featherOpacity(16,32),0.5);
 assert.equal(featherOpacity(40,32),1);
 assert.equal(featherOpacity(0,0),1);
});

// A part S × S seen straight on: skin that grows lighter to the right, and a photo on it. → the color at x, y and the steps at the edge
const S=80,pack=(r,g,b)=>(255<<24|b<<16|g<<8|r)>>>0;
function paste({photo=()=>[60,90,160,255],turned=p=>p,inside=()=>true,...how}={}){
 const at=[],xy=[],before=[],seen=[];
 for(let y=0;y<S;y++)for(let x=0;x<S;x++)if(inside(x,y)){at.push([x,y]);xy.push(...turned([x,y]));before.push(pack(180+x/2,140,120));seen.push(...photo(x,y))}
 const {colors,feather}=blendPhoto({xy:Float32Array.from(xy),before:Uint32Array.from(before),photo:Uint8ClampedArray.from(seen),...how});
 const color=(x,y)=>{const i=at.findIndex(p=>p[0]===x&&p[1]===y);return [...colors.slice(4*i,4*i+3)]};
 return {color,feather,step:(x,y)=>Math.max(...color(x,y).map((v,k)=>Math.abs(v-[180+x/2,140,120][k])))};
}
const RIM=[[0,40],[79,40],[40,0],[40,79],[0,0],[79,79]];
test('a pasted photo without blending is the photo itself, edge and all',()=>{
 const p=paste({feather:0,match:0});assert.deepEqual(p.color(40,40),[60,90,160]);assert.deepEqual(p.color(0,40),[60,90,160]);
});
test('the edge of a blended photo is the color that was there, and nothing jumps on the way in',()=>{
 const p=paste({match:.6});for(const [x,y] of RIM)assert.ok(p.step(x,y)<=6,`${x},${y}: ${p.step(x,y)}`);
 assert.ok(p.feather>=6&&p.feather<=128);
 for(let x=1;x<S;x++){const a=p.color(x-1,40),b=p.color(x,40);assert.ok(Math.max(...a.map((v,k)=>Math.abs(v-b[k])))<=12,`a jump at ${x}: ${a} ${b}`)}
});
test('the colors alone, edge not faded: the edge meets what is round it, and the photo keeps its own pattern',()=>{
 const stripes=(x)=>x%16<8?[60,90,160,255]:[100,130,200,255],p=paste({photo:stripes,feather:0,match:1});
 for(let x=20;x<60;x+=16){const dark=p.color(x-x%16+3,40),light=p.color(x-x%16+11,40);for(let k=0;k<3;k++)assert.ok(Math.abs(light[k]-dark[k]-40)<12,`${dark} ${light}`)}
 const even=paste({feather:0,match:1});for(const [x,y] of RIM)assert.ok(even.step(x,y)<=8,`${x},${y}: ${even.step(x,y)}`);assert.ok(even.step(40,40)<=8);
});
test('less leading keeps the photo’s own colors in the middle',()=>{
 const far=m=>Math.abs(paste({feather:0,match:m}).color(40,40)[0]-60);assert.equal(far(0),0);assert.ok(far(.3)<far(.6)&&far(.6)<far(1));assert.ok(far(.3)<20);
});
test('a photo smaller than the part, and a see-through one: outside it nothing changes, and its own edge fades too',()=>{
 const p=paste({photo:(x,y)=>x>20&&x<60&&y>20&&y<60?[60,90,160,255]:[0,0,0,0],match:.6});
 assert.equal(p.step(5,5)<1,true);assert.equal(p.step(18,40)<1,true);assert.ok(p.step(21,40)<=8,String(p.step(21,40)));assert.ok(p.step(40,40)>40);
});
test('a tiny part, a thin one, one with a hole, and one seen from the side are colors all the same',()=>{
 for(const inside of [(x,y)=>x<2&&y<2,(x,y)=>y===7,(x,y)=>(x-40)**2+(y-40)**2>100])for(const turned of [p=>p,([x,y])=>[x*.02,y*3]]){const p=paste({inside,turned,match:.6});const c=p.color(...(inside(1,1)?[1,1]:[3,7]));assert.ok(c.every(v=>Number.isFinite(v)&&v>50),String(c))}
 const one=blendPhoto({xy:new Float32Array(2),before:new Uint32Array([pack(1,2,3)]),photo:new Uint8ClampedArray([9,9,9,255]),match:1});assert.equal(one.colors.length,4);
 assert.deepEqual([...blendPhoto({xy:new Float32Array(2),before:new Uint32Array([pack(1,2,3)]),photo:new Uint8ClampedArray(4)}).colors.slice(0,3)],[1,2,3]);
});
test('a part of a million texels is blended while a finger waits',()=>{
 const n=1e6,xy=new Float32Array(2*n),photo=new Uint8ClampedArray(4*n).fill(200),before=new Uint32Array(n).fill(pack(180,140,120));for(let i=0;i<n;i++){xy[2*i]=i%1000;xy[2*i+1]=Math.floor(i/1000)}
 const from=performance.now();blendPhoto({xy,before,photo,match:.6});assert.ok(performance.now()-from<1500);
});
test('as it is set at first, a photo of one plain color is still seen on her',()=>{
 const set=+readFileSync(new URL('./layout.html',import.meta.url),'utf8').match(/id="pMatch"[^>]*value="(\d+)"/)[1]/100,p=paste({match:set});
 assert.ok(p.step(40,40)>65,String(p.step(40,40))); // of 140: more would be led away than stays
});
