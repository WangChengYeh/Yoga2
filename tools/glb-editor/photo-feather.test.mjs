import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionEdgeDistances,featherOpacity} from './photo-feather.js';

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
