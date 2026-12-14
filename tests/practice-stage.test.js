import test from 'node:test';import assert from 'node:assert/strict';import {createPracticeMat} from '../src/devices/display/stage.js';
test('practice mats are matching shadow-receiving boxes',()=>{
 const a=createPracticeMat(),b=createPracticeMat();assert.equal(a.geometry.type,'BoxGeometry');assert.deepEqual(a.geometry.parameters,b.geometry.parameters);assert.equal(a.receiveShadow,true);for(const m of [a,b]){m.geometry.dispose();m.material.dispose();}
});
