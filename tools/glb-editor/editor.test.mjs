import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('template contains the offline editor controls',async()=>{
 const html=await readFile(new URL('./layout.html',import.meta.url),'utf8');
 for(const id of ['choose','export','grow','sensitivity','growLoops','selectionUndo','photoFile','project','uniform','outlineToggle','outlineWidth','outlineOpacity'])
  assert.ok(html.includes(`id="${id}"`),id);
 assert.ok(html.includes('/*APP*/'));
});
test('editor has no bundled model profiles or personal paths',async()=>{
 const source=await readFile(new URL('./editor.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/fabrics\.json|\/Users\/|textileUV|luna-source\.json/);
});
