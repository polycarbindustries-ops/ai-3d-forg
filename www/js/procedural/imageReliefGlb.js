import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

export function getImageReliefDimensions(width,height,maxSide=1.5){
  const w=Number(width),h=Number(height);
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)throw new Error("Image dimensions must be positive.");
  const scale=maxSide/Math.max(w,h);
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
  const sourceWidth=image.width||image.naturalWidth,sourceHeight=image.height||image.naturalHeight;
  if(!sourceWidth||!sourceHeight)throw new Error("Image dimensions are unavailable.");
  const scale=Math.min(1,maxTextureSide/Math.max(sourceWidth,sourceHeight));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(sourceWidth*scale));canvas.height=Math.max(1,Math.round(sourceHeight*scale));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw new Error("Image canvas is unavailable on this device.");
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  let transparent=0;
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]<245)transparent++;
  const transparentRatio=transparent/(canvas.width*canvas.height);
  const hasUsefulAlpha=isTransparentMaskUseful(transparentRatio);
  const dims=getImageReliefDimensions(canvas.width,canvas.height);
  const depth=.12,baseY=.12;
  const group=new THREE.Group();group.name="Offline image relief standee";
  const panelShape=roundedPanel(dims.width,dims.height,.07);
  const panelGeometry=new THREE.ExtrudeGeometry(panelShape,{depth,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.018,bevelThickness:.018,curveSegments:4});
  panelGeometry.computeVertexNormals();
  const frame=new THREE.Mesh(panelGeometry,new THREE.MeshStandardMaterial({color:0x526b5b,roughness:.78,metalness:.02}));
  frame.position.y=baseY;frame.castShadow=true;frame.receiveShadow=true;group.add(frame);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=2;
  const faceMaterial=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.035,side:THREE.DoubleSide});
  const face=new THREE.Mesh(new THREE.PlaneGeometry(dims.width-.05,dims.height-.05),faceMaterial);
  face.position.set(0,baseY+dims.height/2,depth+.022);group.add(face);
  const baseMaterial=new THREE.MeshStandardMaterial({color:0x3e493f,roughness:.82});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.52,.58,.12,32),baseMaterial);
  base.position.set(0,.06,0);base.castShadow=true;base.receiveShadow=true;group.add(base);
  // Keep the pivot centered on the base and the lowest point at y=0.
  const box=new THREE.Box3().setFromObject(group),center=box.getCenter(new THREE.Vector3());
  group.position.x-=center.x;group.position.z-=center.z;group.position.y-=box.min.y;
  const exporter=new GLTFExporter();
  const arrayBuffer=await exporter.parseAsync(group,{binary:true,onlyVisible:true,maxTextureSize:maxTextureSide});
  const validation=validateGlbBinary(arrayBuffer);
  const blob=new Blob([arrayBuffer],{type:"model/gltf-binary"});
  const triangles=Math.round(group.children.reduce((sum,mesh)=>sum+(mesh.geometry.index?mesh.geometry.index.count:mesh.geometry.attributes.position.count)/3,0));
  const finalBounds=new THREE.Box3().setFromObject(group);
  const pivotCentered=Math.abs(finalBounds.getCenter(new THREE.Vector3()).x)<1e-5&&Math.abs(finalBounds.getCenter(new THREE.Vector3()).z)<1e-5;
  const baseAtZero=Math.abs(finalBounds.min.y)<1e-5;
  const safeName=String(file.name||"image").replace(/\.[^.]+$/,"").toLowerCase().replace(/[^a-z0-9-]+/g,"-").slice(0,36)||"image";
  if(typeof image.close==="function")image.close();
  texture.dispose();
  return {
    blob,url:URL.createObjectURL(blob),filename:safeName+"-offline-relief.glb",
    shape:hasUsefulAlpha?"transparent-image relief":"textured image standee",
    stats:{meshes:group.children.length,triangles,bytes:validation.bytes,format:"GLB 2.0",validGlb:validation.valid,centered:pivotCentered,baseAtZero,textureIncluded:true,alphaMaskDetected:hasUsefulAlpha,dimensions:dims,method:"offline-2.5d-relief"}
  };
}
