import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { hardenPbrScene } from "./materialSafety.js";
import { validateImageBlueprint } from "./blueprintValidation.js";

export function getImageReliefDimensions(width,height,maxSide=1.35){
  const w=Number(width),h=Number(height),limit=Number(maxSide);
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)throw new Error("Image dimensions must be positive.");
  if(!Number.isFinite(limit)||limit<=0)throw new Error("Maximum image side must be positive.");
  const scale=limit/Math.max(w,h);
  return {width:Math.max(.25,w*scale),height:Math.max(.25,h*scale)};
}

export function isTransparentMaskUseful(transparentRatio){
  return Number.isFinite(transparentRatio)&&transparentRatio>=.04&&transparentRatio<=.92;
}

export function validateGlbBinary(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<20)throw new Error("GLB export is empty or truncated.");
  const view=new DataView(buffer);
  if(view.getUint32(0,true)!==0x46546c67)throw new Error("GLB header magic is invalid.");
  if(view.getUint32(4,true)!==2)throw new Error("Only binary glTF 2.0 is supported.");
  if(view.getUint32(8,true)!==buffer.byteLength)throw new Error("GLB declared length does not match the exported file.");
  return {valid:true,version:2,bytes:buffer.byteLength};
}

/** Normalize an asset to a 1.0–1.5 unit tall, centered, grounded game pivot. */
export function normalizeGameAsset(root,{targetHeight=1.35,minHeight=1,maxHeight=1.5}={}){
  if(!root||!Number.isFinite(targetHeight)||!Number.isFinite(minHeight)||!Number.isFinite(maxHeight)||minHeight<=0||maxHeight<minHeight)throw new Error("Invalid game asset normalization options.");
  root.updateMatrixWorld(true);
  const initial=new THREE.Box3().setFromObject(root);
  if(initial.isEmpty())throw new Error("Cannot normalize an empty 3D asset.");
  const size=initial.getSize(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<=1e-6)throw new Error("3D asset has no measurable height.");
  const desired=THREE.MathUtils.clamp(targetHeight,minHeight,maxHeight);
  root.scale.multiplyScalar(desired/size.y);
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root);
  const center=bounds.getCenter(new THREE.Vector3());
  root.position.x-=center.x;
  root.position.z-=center.z;
  root.position.y-=bounds.min.y;
  root.updateMatrixWorld(true);
  const finalBounds=new THREE.Box3().setFromObject(root);
  const finalSize=finalBounds.getSize(new THREE.Vector3());
  const finalCenter=finalBounds.getCenter(new THREE.Vector3());
  const centered=Math.abs(finalCenter.x)<1e-5&&Math.abs(finalCenter.z)<1e-5;
  const baseAtZero=Math.abs(finalBounds.min.y)<1e-5;
  const heightInRange=finalSize.y>=minHeight-1e-5&&finalSize.y<=maxHeight+1e-5;
  if(!centered||!baseAtZero||!heightInRange)throw new Error("Game asset normalization failed its centered, grounded or scale gate.");
  return {centered,baseAtZero,height:finalSize.y,width:finalSize.x,depth:finalSize.z,bounds:finalBounds};
}

function roundedPanel(width,height,radius){
  const shape=new THREE.Shape(),r=Math.min(radius,width/4,height/4);
  shape.moveTo(-width/2+r,0);shape.lineTo(width/2-r,0);shape.quadraticCurveTo(width/2,0,width/2,r);
  shape.lineTo(width/2,height-r);shape.quadraticCurveTo(width/2,height,width/2-r,height);
  shape.lineTo(-width/2+r,height);shape.quadraticCurveTo(-width/2,height,-width/2,height-r);
  shape.lineTo(-width/2,r);shape.quadraticCurveTo(-width/2,0,-width/2+r,0);
  return shape;
}

async function loadImage(file){
  if(typeof createImageBitmap==="function")return createImageBitmap(file);
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),image=new Image();
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("The selected image could not be decoded."));};
    image.src=url;
  });
}

/**
 * Offline image-to-GLB fallback. This deliberately creates a textured 2.5D
 * standee/relief, not an inferred watertight 3D reconstruction.
 */
export async function createImageReliefGlb(file,{maxTextureSide=768}={}){
  if(!file||!String(file.type||"").startsWith("image/"))throw new Error("Choose a valid image file.");
  if(file.size>7*1024*1024)throw new Error("Image must be 7 MB or smaller.");
  const image=await loadImage(file);
  try{
    const sourceWidth=image.width||image.naturalWidth,sourceHeight=image.height||image.naturalHeight;
    const blueprint=validateImageBlueprint({mimeType:file.type,size:file.size,width:sourceWidth,height:sourceHeight,maxTextureSide});
    const scale=Math.min(1,blueprint.maxTextureSide/Math.max(sourceWidth,sourceHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(sourceWidth*scale));canvas.height=Math.max(1,Math.round(sourceHeight*scale));
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    if(!ctx)throw new Error("Image canvas is unavailable on this device.");
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    let transparent=0;
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]<245)transparent++;
    const hasUsefulAlpha=isTransparentMaskUseful(transparent/(canvas.width*canvas.height));
    const dims=getImageReliefDimensions(canvas.width,canvas.height,1.35);
    const depth=.10,baseY=.10;
    const group=new THREE.Group();group.name="Offline image relief standee";
    const panelGeometry=new THREE.ExtrudeGeometry(roundedPanel(dims.width,dims.height,.07),{depth,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.012,bevelThickness:.012,curveSegments:4});
    const frame=new THREE.Mesh(panelGeometry,new THREE.MeshStandardMaterial({color:0x526b5b,roughness:.82,metalness:.01,side:THREE.DoubleSide}));
    frame.position.y=baseY;frame.castShadow=true;frame.receiveShadow=true;group.add(frame);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2;
    const faceMaterial=new THREE.MeshStandardMaterial({map:texture,transparent:true,alphaTest:.035,side:THREE.DoubleSide,roughness:.9,metalness:0});
    const faceGeometry=new THREE.PlaneGeometry(dims.width-.05,dims.height-.05);
    faceGeometry.computeVertexNormals();
    const face=new THREE.Mesh(faceGeometry,faceMaterial);
    face.position.set(0,baseY+dims.height/2,depth+.016);group.add(face);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.52,.58,.10,32),new THREE.MeshStandardMaterial({color:0x3e493f,roughness:.84,metalness:0,side:THREE.DoubleSide}));
    base.position.set(0,.05,0);base.castShadow=true;base.receiveShadow=true;group.add(base);
    group.traverse(object=>{if(object.isMesh)object.geometry.computeVertexNormals();});
    const materialAudit=hardenPbrScene(group);
    const normalized=normalizeGameAsset(group,{targetHeight:1.35,minHeight:1,maxHeight:1.5});
    const exporter=new GLTFExporter();
    const arrayBuffer=await exporter.parseAsync(group,{binary:true,onlyVisible:true,maxTextureSize:maxTextureSide});
    const validation=validateGlbBinary(arrayBuffer);
    const blob=new Blob([arrayBuffer],{type:"model/gltf-binary"});
    const triangles=group.children.filter(mesh=>mesh.isMesh).reduce((sum,mesh)=>sum+(mesh.geometry.index?mesh.geometry.index.count:mesh.geometry.attributes.position.count)/3,0);
    const safeName=String(file.name||"image").replace(/\.[^.]+$/,"").toLowerCase().replace(/[^a-z0-9-]+/g,"-").slice(0,36)||"image";
    texture.dispose();
    return {
      blob,url:URL.createObjectURL(blob),filename:safeName+"-offline-relief.glb",
      shape:hasUsefulAlpha?"transparent-image relief":"textured image standee",
      stats:{meshes:group.children.filter(mesh=>mesh.isMesh).length,triangles:Math.round(triangles),bytes:validation.bytes,format:"GLB 2.0",validGlb:validation.valid,centered:normalized.centered,baseAtZero:normalized.baseAtZero,height:normalized.height,width:normalized.width,depth:normalized.depth,scaleRange:"1.0–1.5 units",textureIncluded:true,alphaMaskDetected:hasUsefulAlpha,method:"offline-2.5d-relief",doubleSided:materialAudit.doubleSided,repairedMaterials:materialAudit.repairedMaterials,engineBadge:"Local Offline Engine"}
    };
  }finally{if(typeof image.close==="function")image.close();}
}
