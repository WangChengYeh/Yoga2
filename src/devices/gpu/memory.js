// Inspect JS descriptors only; no readPixels/getParameter/synchronous GPU queries.
// #1591: the scene is walked again only when three's own counts change (a model, a texture, a target in or out); every 5 s
// otherwise gave the same numbers for a walk over every mesh. fresh: walk anyway (a report).
const walked=new WeakMap();
export function webglMemory(renderer,scene,{fresh=false}={}){
 const m=renderer?.info?.memory,key=renderer&&scene?`${m?.geometries}:${m?.textures}:${renderer.info?.programs?.length}:${scene.children?.length}`:null,kept=scene&&walked.get(scene);
 if(!fresh&&kept&&kept.renderer===renderer&&kept.key===key)return {...kept.result,reused:true};
 const result=walkMemory(renderer,scene);if(scene&&renderer&&result.available)walked.set(scene,{renderer,key,result});return result;
}
function walkMemory(renderer,scene){
 if(!renderer)return {available:false};const arrays=new Set(),textures=new Set(),geometries=new Set(),targets=new Set();let attributeBytes=0,textureEstimateBytes=0,unknownTextures=0;
 const attribute=a=>{const array=a?.data?.array||a?.array;if(array&&!arrays.has(array)){arrays.add(array);attributeBytes+=array.byteLength||0;}};
 const texture=t=>{if(!t?.isTexture||textures.has(t))return;textures.add(t);if(t.isDepthTexture){unknownTextures++;return;}const image=t.image||t.source?.data,w=image?.width,h=image?.height;if(t.isCompressedTexture&&t.mipmaps?.length){textureEstimateBytes+=t.mipmaps.reduce((n,m)=>n+(m.data?.byteLength||0),0);return;}if(w>0&&h>0){const base=image?.data?.byteLength||w*h*4;textureEstimateBytes+=Math.round(base*(t.generateMipmaps?4/3:1));}else unknownTextures++;};
 scene?.traverse(o=>{const g=o.geometry;if(g&&!geometries.has(g)){geometries.add(g);Object.values(g.attributes||{}).forEach(attribute);attribute(g.index);Object.values(g.morphAttributes||{}).flat().forEach(attribute);}attribute(o.instanceMatrix);attribute(o.instanceColor);texture(o.skeleton?.boneTexture);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)for(const value of Object.values(m))if(value?.isTexture)texture(value);if(o.shadow?.map)targets.add(o.shadow.map);});
 const active=renderer.getRenderTarget?.();if(active)targets.add(active);for(const rt of targets){texture(rt.texture);texture(rt.depthTexture);}
 return {available:true,rendererCounts:{geometries:renderer.info?.memory?.geometries??null,textures:renderer.info?.memory?.textures??null,programs:renderer.info?.programs?.length??null},sceneCounts:{geometries:geometries.size,textures:textures.size,renderTargets:targets.size,unknownTextures},attributeUploadBytesEstimate:attributeBytes,textureBytesEstimate:textureEstimateBytes,drawingBuffer:{width:renderer.domElement?.width||0,height:renderer.domElement?.height||0,singleRGBA8SurfaceBytesEstimate:(renderer.domElement?.width||0)*(renderer.domElement?.height||0)*4},scope:'JS resource descriptors,not actual GPU allocations; image textures assume RGBA8+mipmaps,typed textures use backing data size; excludes depth/MSAA/driver overhead and undiscovered render targets. Do not sum with heap or DRAM.'};
}
