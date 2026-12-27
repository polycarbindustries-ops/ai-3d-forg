export function getViewerQualityProfile({deviceMemory=0,viewportWidth=1024}={}){
  const memory=Number(deviceMemory)||0,width=Number(viewportWidth)||1024;
  const lowMemoryDevice=(memory>0&&memory<=4)||width<=768;
  return Object.freeze({lowMemoryDevice,pixelRatioCap:lowMemoryDevice?1.25:2,antialias:!lowMemoryDevice,powerPreference:lowMemoryDevice?"low-power":"high-performance",shadowMapSize:lowMemoryDevice?512:1024});
}
