import * as THREE from 'three';
export function createPracticeMat(){
 const mat=new THREE.Mesh(new THREE.BoxGeometry(.72,.018,1.65),new THREE.MeshStandardMaterial({color:0x557667,roughness:.95}));
 mat.name='Yoga2PracticeMat';mat.position.y=.0105; /* its top is where her soles are, 2 cm over the ground (#1906) */ mat.receiveShadow=true;return mat;
}
/** The mat turns to lie across (coach/lesson/course.js matAcross) or back, and lies back metres behind where she stands (a floor lesson, coach/lesson/rig.js matBack), in about half a second; seconds: since the last frame. */
export function turnPracticeMat(stage,across,seconds,back=0){
 const mat=stage?.getObjectByName('Yoga2PracticeMat');if(!mat)return;
 const k=1-Math.exp(-Math.max(0,seconds)/.15),near=(left)=>Math.abs(left)<.005?left:left*k;
 mat.rotation.y+=near((across?Math.PI/2:0)-mat.rotation.y);mat.position.z+=near(-back-mat.position.z);
}
/** She and her mat in a lesson, turned by turn (radians). Standing she is in the middle of the picture; as she goes down (down 0 to 1) the middle of the mat comes there. */
export function placeStage(stage,turn,down){
 const back=-(stage.getObjectByName('Yoga2PracticeMat')?.position.z||0)*down;stage.rotation.set(0,turn,0);stage.position.set(Math.sin(turn)*back,0,Math.cos(turn)*back);
}
