export const MODEL_EXTENSIONS=Object.freeze([".glb",".gltf"]);
export const MODEL_MIME_TYPES=Object.freeze(["model/gltf-binary","model/gltf+json","application/octet-stream"]);
export const STUDIO_PRESETS=Object.freeze(["balanced","draft","detail"]);
export function extensionOf(name=""){const value=String(name).toLowerCase();const i=value.lastIndexOf(".");return i<0?"":value.slice(i);}
export function validateModelFile(file={},maxBytes=50*1024*1024){
 const issues=[];const ext=extensionOf(file.name);
 if(typeof file.name!=="string"||!file.name.trim())issues.push("INVALID_NAME");
 if(!MODEL_EXTENSIONS.includes(ext))issues.push("UNSUPPORTED_EXTENSION");
 if(!Number.isFinite(file.size)||file.size<=0||file.size>maxBytes)issues.push("INVALID_SIZE");
 if(file.type&& !MODEL_MIME_TYPES.includes(file.type)&&!MODEL_EXTENSIONS.includes(ext))issues.push("UNSUPPORTED_MIME");
 return {ok:issues.length===0,issues,extension:ext,sizeBytes:Number.isFinite(file.size)?file.size:0};
}
export function createSceneSettings(input={}){
 const scale=Number(input.scale??1),rotation=Number(input.rotation??0),preset=input.preset??"balanced",background=input.background??"dark";
 if(!Number.isFinite(scale)||scale<0.1||scale>10)throw new Error("Scale must be between 0.1 and 10");
 if(!Number.isFinite(rotation)||rotation<0||rotation>360)throw new Error("Rotation must be between 0 and 360");
 if(!STUDIO_PRESETS.includes(preset))throw new Error("Unknown quality preset");
 if(!["dark","light","neutral"].includes(background))throw new Error("Unknown background");
 return {scale,rotation,preset,background};
}
export function updateSceneSettings(current,patch){return createSceneSettings({...current,...patch});}
export function resetSceneSettings(){return createSceneSettings();}
export function createModelRecord(file,now=Date.now()){
 const name=typeof file?.name==="string"?file.name.trim():"";
 const size=file?.size??file?.sizeBytes;
 const normalized={...file,name,size};
 const result=validateModelFile(normalized);if(!result.ok)throw new Error(result.issues.join(","));
 return {name:name.slice(0,180),extension:result.extension,sizeBytes:result.sizeBytes,selectedAt:now};
}
export function formatBytes(bytes){if(!Number.isFinite(bytes)||bytes<0)throw new Error("Invalid byte count");if(bytes<1024)return bytes+" B";const units=["KB","MB","GB"];let value=bytes/1024,index=0;while(value>=1024&&index<units.length-1){value/=1024;index++;}return value.toFixed(1)+" "+units[index];}
export function serializeStudioProject(project){
 if(!project||typeof project!=="object")throw new Error("Invalid project");
 const settings=createSceneSettings(project.settings);
 const model=project.model===null?null:createModelRecord({...project.model},project.model.selectedAt);
 return JSON.stringify({schemaVersion:1,settings,model},null,2);
}
export function parseStudioProject(source){
 if(typeof source!=="string"||source.length>100000)throw new Error("Invalid project data");
 const data=JSON.parse(source);if(data?.schemaVersion!==1)throw new Error("Unsupported project version");
 const settings=createSceneSettings(data.settings);const model=data.model===null?null:createModelRecord(data.model,data.model?.selectedAt);
 return {schemaVersion:1,settings,model};
}
export function createStudioSummary(model,settings){const safe=createSceneSettings(settings);return {modelName:model?.name??null,hasModel:Boolean(model),preset:safe.preset,scale:safe.scale,rotation:safe.rotation,background:safe.background};}
