import test from 'node:test';
import assert from 'node:assert/strict';
import {faceTexels} from './face-selection.js';

test('selects only texel centers inside the clicked triangle',()=>{
 const a=faceTexels([[0,0],[.5,0],[0,.5]],8,[.1,.1]);
 assert.ok(a.length>0);
 for(const p of a){
  const x=p%8+.5,y=Math.floor(p/8)+.5;
  assert.ok(x+y<=4 && x<4 && y<4);
 }
 const reversed=faceTexels([[0,0],[0,.5],[.5,0]],8,[.1,.1]);
 assert.deepEqual(a,reversed);
});
test('tiny faces retain the clicked texel without expanding',()=>{
 assert.deepEqual(faceTexels([[.1,.1],[.101,.1],[.1,.101]],8,[.1001,.1001]),[0]);
 assert.deepEqual(faceTexels([[0,0],[.1,.1],[.2,.2]],8,[.1,.1]),[]);
});
