import test from 'node:test';
import assert from 'node:assert/strict';
import {coverTexels,seamTexels} from './paint-seams.js';

const W=32,at=(x,y)=>y*W+x,square=(l,t,r,b)=>[l,t,r,t,r,b,l,t,r,b,l,b].map(v=>v/W);

test('issue 3124: the texels of a face are those whose middle lies on it',()=>{
 const on=coverTexels(square(4,4,8,8),W);assert.equal(on.reduce((a,b)=>a+b),16);assert.ok(on[at(4,4)]&&on[at(7,7)]);assert.ok(!on[at(3,4)]&&!on[at(8,7)]);
 assert.equal(coverTexels([0,0,0,0,0,0,NaN,0,1,0,1,1],W).reduce((a,b)=>a+b),0,'a face without a size');
});

test('issue 3124: paint goes on into the empty room round a piece, in the color next to it, and no further than it may',()=>{
 const on=coverTexels(square(8,8,16,16),W),loc=Uint32Array.from([...on.keys()].filter(p=>on[p])),{at:spill,from,region}=seamTexels(loc,on,W,3),of=p=>loc[from[spill.indexOf(p)]];
 assert.equal(of(at(7,10)),at(8,10));assert.equal(of(at(5,10)),at(8,10));assert.equal(spill.indexOf(at(4,10)),-1);assert.equal(of(at(18,18)),undefined);assert.equal(of(at(17,17)),at(15,15));
 assert.ok(spill.every(p=>!on[p]));assert.deepEqual(region,[5,5,14,14]);
});

test('issue 3124: the room beside another piece, and that piece, keep their color',()=>{
 const on=coverTexels([...square(4,4,12,12),...square(16,4,24,12)],W),loc=Uint32Array.from([...on.keys()].filter(p=>on[p]&&p%W<12)),{at:spill}=seamTexels(loc,on,W,8);
 assert.ok(spill.includes(at(12,8))&&spill.includes(at(13,8)));assert.ok(!spill.includes(at(14,8))&&!spill.includes(at(15,8)));assert.ok(!spill.some(p=>on[p]));
});

test('issue 3124: part of a piece painted: its inner edge stays sharp',()=>{
 const on=coverTexels(square(0,0,32,32),W),{at:spill}=seamTexels(Uint32Array.of(at(10,10),at(11,10)),on,W);assert.equal(spill.length,0);
 assert.deepEqual([...seamTexels(new Uint32Array(0),on,W).at],[]);
});
