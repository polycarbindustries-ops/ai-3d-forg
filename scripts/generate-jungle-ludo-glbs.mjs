import * as THREE from "three";
import {GLTFExporter} from "three/addons/exporters/GLTFExporter.js";
import {mkdir,writeFile} from "node:fs/promises";

// Node 24 has Blob but no FileReader; GLTFExporter uses FileReader only
// to convert its generated Blob into an ArrayBuffer for binary GLB output.
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class FileReader {
    result = null;
    error = null;
    onloadend = null;
    onerror = null;
    readAsArrayBuffer(blob) {
      blob.arrayBuffer()
        .then((buffer) => {
          this.result = buffer;
          this.onloadend?.();
        })
        .catch((error) => {
          this.error = error;
          this.onerror?.(error);
          this.onloadend?.();
        });
    }
  };
}


const out="assets/jungle-ludo";
const palette={lion:0xd99436,snake:0x4b9b55,monkey:0x93603e,turtle:0x438c58,fox:0xd86d2d,rat:0x92949b};
function build(name){
 const g=new THREE.Group();g.name="Jungle Ludo "+name;
 const mat=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:.78,metalness:.02,side:THREE.DoubleSide});
 const m=Object.values(palette).map(mat),base=mat(0x4b3827),light=mat(0xf1c16c),dark=mat(0x35402d);
 const add=(geo,ma,x,y,z,sx=1,sy=1,sz=1)=>{geo.computeVertexNormals();const o=new THREE.Mesh(geo,ma);o.position.set(x,y,z);o.scale.set(sx,sy,sz);g.add(o);};
 const sph=(ma,x,y,z,sx,sy,sz)=>add(new THREE.SphereGeometry(.5,16,12),ma,x,y,z,sx,sy,sz);
 const cyl=(ma,x,y,z,rt,rb,h)=>add(new THREE.CylinderGeometry(rt,rb,h,20),ma,x,y,z);
 const box=(ma,x,y,z,sx,sy,sz)=>add(new THREE.BoxGeometry(sx,sy,sz),ma,x,y,z);
 const cone=(ma,x,y,z,r,h)=>add(new THREE.ConeGeometry(r,h,8),ma,x,y,z);
 if(palette[name]){
  const c=mat(palette[name]);c.side=THREE.DoubleSide;
  cyl(base,0,.08,0,.42,.45,.16);cyl(light,0,.17,0,.30,.30,.04);
  if(name==="snake"){for(let i=0;i<5;i++)sph(i%2?dark:c,Math.sin(i*.9)*.13,.38+i*.18,0,.25,.23,.24);sph(c,0,1.27,.05,.32,.25,.3);}
  else if(name==="turtle"){sph(c,0,.58,0,.56,.28,.52);sph(dark,0,.84,0,.48,.36,.45);sph(c,0,.9,.43,.27,.25,.25);for(const x of [-.35,.35])for(const z of [-.28,.28])sph(c,x,.32,z,.2,.18,.2);}
  else if(name==="fox"){sph(c,0,.55,0,.45,.5,.38);sph(c,0,1.08,0,.34,.32,.32);for(const x of [-.22,.22])cone(c,x,1.43,0,.16,.42);sph(light,0,1.02,.28,.23,.14,.1);}
  else if(name==="monkey"){sph(c,0,.58,0,.42,.5,.38);sph(c,0,1.15,0,.34,.34,.3);sph(light,0,1.08,.27,.22,.16,.1);for(const x of [-.24,.24])sph(c,x,1.2,0,.16,.17,.14);}
  else if(name==="rat"){sph(c,0,.55,0,.4,.5,.34);sph(c,0,1.1,0,.31,.3,.28);for(const x of [-.2,.2])sph(light,x,1.38,0,.13,.18,.09);sph(light,0,1.02,.25,.2,.12,.08);}
  else{sph(c,0,.62,0,.48,.54,.4);sph(dark,0,1.12,0,.46,.4,.4);sph(light,0,.95,.34,.25,.18,.1);for(const x of [-.3,.3])sph(c,x,1.4,0,.16,.16,.14);}
 }else if(name==="jungle_tree"){cyl(base,0,.45,0,.12,.18,.9);cone(dark,0,1.05,0,.55,1.1);cone(mat(0x4b9b55),0,1.55,0,.42,.9);}
 else if(name==="wooden_dice"){box(base,0,.48,0,.9,.9,.9);const dot=mat(0xf3e2bd);for(const [x,y,z] of [[0,.94,.46],[-.22,.94,.46],[.22,.94,.46],[.46,.48,0],[-.46,.48,0],[0,.48,.46]])sph(dot,x,y,z,.09,.09,.05);}
 else{cyl(base,0,.25,0,.52,.58,.5);cyl(light,0,.53,0,.42,.42,.08);cyl(base,0,.88,0,.32,.32,.62);cyl(light,0,1.22,0,.44,.44,.12);}
 const b=new THREE.Box3().setFromObject(g);
 g.position.y-=b.min.y;
 g.updateMatrixWorld(true);
 const h=new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).y;
 g.scale.setScalar(1.25/h);
 g.updateMatrixWorld(true);
 // Recenter after scaling: group transforms also scale its translation, so
 // applying the pre-scale center offset leaves a residual on asymmetric meshes.
 const scaledBounds=new THREE.Box3().setFromObject(g);
 const scaledCenter=scaledBounds.getCenter(new THREE.Vector3());
 g.position.x-=scaledCenter.x;
 g.position.z-=scaledCenter.z;
 g.position.y-=scaledBounds.min.y;
 g.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(g),c=bounds.getCenter(new THREE.Vector3());
 if(Math.abs(c.x)>.001||Math.abs(c.z)>.001||Math.abs(bounds.min.y)>.001)throw Error(name+" failed pivot normalization");
 return g;
}
await mkdir(out,{recursive:true});
const exporter=new GLTFExporter(),results=[];
for(const name of Object.keys(palette).concat(["jungle_tree","wooden_dice","pedestal"])){
 const group=build(name);
 const ab=await new Promise((resolve,reject)=>exporter.parse(group,resolve,reject,{binary:true,onlyVisible:true}));
 const buffer=Buffer.from(ab);
 if(buffer.length<20||buffer.readUInt32LE(0)!==0x46546c67||buffer.readUInt32LE(4)!==2||buffer.readUInt32LE(8)!==buffer.length)throw Error(name+" invalid GLB binary header");
 const jsonLength=buffer.readUInt32LE(12),gltf=JSON.parse(buffer.toString("utf8",20,20+jsonLength).replace(/[\\u0000\\u0020]+$/g,""));
 const hasNormals=(gltf.meshes||[]).every(mesh=>mesh.primitives.every(primitive=>Number.isInteger(primitive.attributes?.NORMAL)));
 const doubleSided=(gltf.materials||[]).length>0&&(gltf.materials||[]).every(material=>material.doubleSided===true);
 const checkBounds=new THREE.Box3().setFromObject(group),size=checkBounds.getSize(new THREE.Vector3()),center=checkBounds.getCenter(new THREE.Vector3());
 const check={gameReady:Math.abs(center.x)<.02&&Math.abs(center.z)<.02&&Math.abs(checkBounds.min.y)<.02&&size.y>=.98&&size.y<=1.52,hasNormals,doubleSided,height:size.y};
 if(!check.gameReady||!hasNormals||!doubleSided)throw Error(name+" failed GLB validation: "+JSON.stringify(check));
 const file=out+"/"+name+".glb";await writeFile(file,buffer);
 results.push({name,file,bytes:buffer.length,sha256:(await import("node:crypto")).createHash("sha256").update(buffer).digest("hex"),height:check.height,magic:buffer.readUInt32LE(0).toString(16),normals:check.hasNormals,doubleSided:check.doubleSided,valid:check.gameReady});
}
console.log(JSON.stringify({generated:results.length,results},null,2));
