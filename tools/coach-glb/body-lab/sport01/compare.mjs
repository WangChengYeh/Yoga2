// Cosplay's 01 selection uses the same wardrobe on the web and in store builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Texture } from 'three';
import { PETAL } from '../../../../src/coach/model/coaches.js';
import { createClothes } from '../../../../src/coach/model/clothes.js';
import { createOutfit, OUTFIT_KEY } from '../../../../src/coach/model/outfit.js';
import { createWardrobe } from '../../../../src/flow/wardrobe.js';
import { prepareStandingCoach } from '../../../../src/coach/lesson/rig.js';
import { coachMotionAt } from '../../../../src/coach/lesson/course.js';
import { loadCharacter } from '../../../../tests/helpers/character.js';

const asset = g => readFileSync('public/coaches/' + g.file);
const rows = JSON.parse(asset(PETAL.shape));
function memory() {
  const data = new Map();
  return { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
}

async function setup(path,storage = memory()) {
  const model = await loadCharacter(path);
  let mesh;
  model.traverse(o => { if (o.material?.name === 'Body') mesh = o; });
  const plain = { width: 4, height: 4 }, picture = { width: 8, height: 8 };
  mesh.material.map = mesh.material.emissiveMap = new Texture(plain);
  const pose = prepareStandingCoach(model);
  const stand = () => pose(0, 'y1-mountain', coachMotionAt('y1-mountain', 0));
  stand();
  const { position, normal } = mesh.geometry.attributes;
  const state = { room: false, current: model, requests: [], fail: false };
  const net = { async get(url) {
    state.requests.push(url);
    if (state.fail) throw new Error('offline');
    const file = [PETAL, PETAL.shape].find(g => url.includes(g.file));
    return file ? asset(file) : new Uint8Array();
  } };
  const outfit = createOutfit({ storage, net, room: () => state.room, coach: () => state.current, decode: async () => picture });
  const clothes = createClothes({ storage, net, lunaOutfit: () => outfit, decode: async () => new Texture() });
  const wardrobe = createWardrobe({ clothes });
  const pick = text => wardrobe.choose(wardrobe.view.options.findIndex(o => o.text === text));
  const shape = () => rows.map(([i]) => [position.getX(i), position.getY(i), position.getZ(i)]);
  const normals = () => rows.map(([i]) => [normal.getX(i), normal.getY(i), normal.getZ(i)]);
  const before = shape(), beforeNormals = normals();
  await clothes.arrive(model);
  await outfit.arrive();
  return { wardrobe, clothes, outfit, pick, model, state, pose, stand, shape, normals, before, beforeNormals, storage, mesh, plain, picture };
}
const a=await setup(),b=await setup(process.argv[2]);
a.state.room=true;assert.ok(await a.outfit.setPetal(true));
for(let [id,t] of [['y1-mountain',0],['y1-squat',13],['y1-warrior-2',19.5],['y1-tree',12],['y1-child',12]]){
for(let s of [a,b])s.pose(t,id,coachMotionAt(id,t))
for(let k of ['position','normal']){
let A=a.mesh.geometry.attributes[k].array,B=b.mesh.geometry.attributes[k].array
assert.deepEqual(A,B,id+" "+k);console.log(id,k,"OK")
}}
