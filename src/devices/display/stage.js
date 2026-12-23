import * as THREE from 'three';
export function createPracticeMat(){
 const mat=new THREE.Mesh(new THREE.BoxGeometry(.72,.018,1.65),new THREE.MeshStandardMaterial({color:0x557667,roughness:.95}));
 mat.name='Yoga2PracticeMat';mat.position.y=.0105; /* its top is where her soles are, 2 cm over the ground (#1906) */ mat.receiveShadow=true;return mat;
}
/** The mat turns to lie across (coach/lesson/course.js matAcross) or back, in about half a second; seconds: since the last frame. */
export function turnPracticeMat(stage,across,seconds){
 const mat=stage?.getObjectByName('Yoga2PracticeMat');if(!mat)return;
 const left=(across?Math.PI/2:0)-mat.rotation.y;mat.rotation.y+=Math.abs(left)<.005?left:left*(1-Math.exp(-Math.max(0,seconds)/.15));
}
