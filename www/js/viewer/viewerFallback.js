const DEFAULT_REASON="3D preview is unavailable because WebGL could not be initialized on this device or browser.";
export function createViewerFallback(error){
  const reason=error instanceof Error&&error.message.trim()?error.message.trim():DEFAULT_REASON;
  return Object.freeze({
    available:false,
    reason,
    loadModel(){return Promise.reject(new Error(reason));},
    applyStudioSettings(settings={}){return {...settings,modelLoaded:false,available:false};},
    resetView(){return false;},
    setInteractionEnabled(){return false;},
    dispose(){return false;}
  });
}
