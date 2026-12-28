import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { validateGlbBinary } from "./imageReliefGlb.js";

export const JUNGLE_LUDO_PRESETS = Object.freeze(["lion","snake","monkey","turtle","fox","rat"]);

const PALETTE = Object.freeze({
  lion: { body:0xd99436, dark:0x75401e, light:0xf1c16c, base:0x4b3827 },
  snake:{ body:0x4b9b55, dark:0x245b37, light:0xb6d77a, base:0x354d35 },
  monkey:{body:0x93603e,dark:0x573522,light:0xe5b88a,base:0x514033},
  turtle:{body:0x438c58,dark:0x24543b,light:0xd4b66e,base:0x4b5b3d},
  fox:{body:0xd86d2d,dark:0x713b24,light:0xf4e5cb,base:0x60422f},
  rat:{body:0x92949b,dark:0x565b66,light:0xf0b4b5,base:0x4b4d58}
});

export function normalizePawnKind(value) {
  const key=String(value||"").toLowerCase().trim();
  return JUNGLE_LUDO_PRESETS.includes(key)?key:null;
}

export async function createJunglePawnGlb(kind="lion", quality="Standard") {
  const animal=normalizePawnKind(kind);
  if(!animal) throw new Error("Choose lion, snake, monkey, turtle, fox or rat.");
  const palette=PALETTE[animal], low=quality==="Draft";
  const group=new THREE.Group(); group.name="Jungle Ludo "+animal+" Pawn";
  const mat=(color)=>new THREE.MeshStandardMaterial({color,roughness:.78,metalness:.01,flatShading:true});
  const materials={body:mat(palette.body),dark:mat(palette.dark),light:mat(palette.light),base:mat(palette.base)};
  const add=(geometry,material,x,y,z,sx=1,sy=1,sz=1,rz=0)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.rotation.z=rz;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  const sphere=(m,x,y,z,sx,sy,sz)=>add(new THREE.SphereGeometry(.5,low?8:14,low?6:10),m,x,y,z,sx,sy,sz);
  const cylinder=(m,x,y,z,rt,rb,h,segments=20)=>add(new THREE.CylinderGeometry(rt,rb,h,segments),m,x,y,z);
  // Common circular pedestal; bottom is at y=0 and the pivot is centered on the base.
  cylinder(materials.base,0,.10,0,.72,.78,.20,32);
  cylinder(materials.light,0,.22,0,.48,.48,.06,32);
  if(animal==="lion"){
    sphere(materials.dark,0,.88,0,.72,.78,.58);sphere(materials.body,0,.92,.03,.53,.60,.52);
    sphere(materials.light,0,.72,.42,.35,.25,.18);sphere(materials.dark,0,1.16,.43,.38,.30,.16);
    for(const x of [-.18,.18]){sphere(materials.light,x,1.05,.55,.08,.08,.05);sphere(materials.dark,x,1.07,.59,.035,.045,.025);}
    for(const x of [-.37,.37])sphere(materials.body,x,1.35,0,.18,.18,.15);
  } else if(animal==="snake"){
    for(let i=0;i<7;i++){const t=i/6; sphere(i%2?materials.dark:materials.body,Math.sin(t*Math.PI*2)*.22,.48+t*.83,Math.cos(t*Math.PI*2)*.12,.24,.22,.22);}
    sphere(materials.body,0,1.55,.10,.34,.28,.30);sphere(materials.light,0,1.43,.34,.20,.09,.06);
    for(const x of [-.11,.11])sphere(materials.light,x,1.63,.34,.045,.06,.035);
  } else if(animal==="monkey"){
    sphere(materials.body,0,.90,0,.46,.56,.38);sphere(materials.body,0,1.48,.02,.42,.42,.38);
    sphere(materials.light,0,1.39,.34,.28,.20,.10);
    for(const x of [-.25,.25]){sphere(materials.body,x,1.55,.02,.18,.20,.14);sphere(materials.light,x,1.55,.13,.09,.11,.05);sphere(materials.light,x,1.52,.40,.07,.08,.04);}
    for(const x of [-.27,.27])sphere(materials.body,x,.48,.08,.16,.35,.16);
    const tail=new THREE.TorusGeometry(.25,.07,8,18,Math.PI*1.6);add(tail,materials.dark,.42,.73,-.15,.85,.85,.85,-.4);
  } else if(animal==="turtle"){
    sphere(materials.body,0,.78,0,.58,.38,.52);sphere(materials.dark,0,1.04,0,.53,.43,.48);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;sphere(materials.light,Math.cos(a)*.22,1.05,Math.sin(a)*.22,.13,.12,.13);}
    sphere(materials.body,0,1.02,.52,.30,.28,.30);
    for(const x of [-.42,.42])for(const z of [-.30,.30])sphere(materials.body,x,.48,z,.20,.18,.20);
  } else if(animal==="fox"){
    sphere(materials.body,0,.87,0,.48,.56,.40);sphere(materials.body,0,1.47,.02,.40,.38,.35);
    for(const x of [-.25,.25])add(new THREE.ConeGeometry(.18,.48,5),materials.body,x,1.83,0,1,1,1,x*.55);
    sphere(materials.light,0,1.32,.32,.27,.17,.10);sphere(materials.dark,0,1.35,.43,.11,.07,.06);
    for(const x of [-.14,.14])sphere(materials.dark,x,1.53,.32,.045,.05,.03);
    sphere(materials.light,0,.55,.32,.25,.30,.12);
  } else {
    sphere(materials.body,0,.86,0,.42,.55,.34);sphere(materials.body,0,1.48,.02,.34,.34,.30);
    for(const x of [-.24,.24]){sphere(materials.light,x,1.75,0,.16,.22,.10);sphere(materials.dark,x,1.75,.07,.08,.13,.05);}
    sphere(materials.light,0,1.37,.29,.21,.13,.09);sphere(materials.dark,0,1.40,.37,.06,.045,.03);
    for(const x of [-.13,.13])sphere(materials.dark,x,1.51,.28,.035,.045,.025);
    const tail=new THREE.TorusGeometry(.27,.055,8,16,Math.PI*1.4);add(tail,materials.light,.34,.56,-.10,.8,.8,.8,-.5);
  }
  const box=new THREE.Box3().setFromObject(group), center=box.getCenter(new THREE.Vector3());
  group.position.x-=center.x;group.position.z-=center.z;group.position.y-=box.min.y;
  group.traverse(o=>{if(o.isMesh){o.geometry.computeVertexNormals();}});
  const exporter=new GLTFExporter();
  const arrayBuffer=await new Promise((resolve,reject)=>exporter.parse(group,resolve,reject,{binary:true,onlyVisible:true}));
  const validation=validateGlbBinary(arrayBuffer);
  const blob=new Blob([arrayBuffer],{type:"model/gltf-binary"});
  const bounds=new THREE.Box3().setFromObject(group);
  const finalCenter=bounds.getCenter(new THREE.Vector3());
  const triangles=group.children.filter(x=>x.isMesh).reduce((sum,mesh)=>sum+(mesh.geometry.index?mesh.geometry.index.count:mesh.geometry.attributes.position.count)/3,0);
  return {blob,url:URL.createObjectURL(blob),filename:"jungle-ludo-"+animal+"-pawn.glb",shape:animal,stats:{meshes:group.children.filter(x=>x.isMesh).length,triangles:Math.round(triangles),bytes:validation.bytes,format:"GLB 2.0",validGlb:validation.valid,centered:Math.abs(finalCenter.x)<1e-5&&Math.abs(finalCenter.z)<1e-5,baseAtZero:Math.abs(bounds.min.y)<1e-5,textureIncluded:false,method:"local-procedural-animal-pawn",pivot:"centered on circular base"}};
}
