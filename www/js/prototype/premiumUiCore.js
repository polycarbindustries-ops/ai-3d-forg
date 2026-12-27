export const PREMIUM_NAV_ITEMS=Object.freeze([
 {route:"dashboard",label:"Home",icon:"⌂",description:"Your TITAN overview"},
 {route:"chat",label:"AI Chat",icon:"✦",description:"Conversations and projects"},
 {route:"studio",label:"3D Studio",icon:"◇",description:"Build and preview 3D scenes"},
 {route:"agents",label:"AI Agents",icon:"◎",description:"Plan and review workflows"},
 {route:"files",label:"Files",icon:"▤",description:"Your local workspace files"}
]);
export const PREMIUM_FEATURES=Object.freeze([
 {route:"chat",title:"AI Chat",description:"Continue conversations, search history and organize projects.",icon:"✦"},
 {route:"studio",title:"3D Studio",description:"Load GLB/GLTF models, tune the scene and export project settings.",icon:"◇"},
 {route:"agents",title:"AI Agents",description:"Create a plan, run a bounded local simulation and inspect its audit.",icon:"◎"},
 {route:"files",title:"Files",description:"Review supported file metadata and local previews on this device.",icon:"▤"}
]);
export function buildPremiumNavigation(routes){if(!Array.isArray(routes))throw new TypeError("routes must be an array");return PREMIUM_NAV_ITEMS.filter(item=>routes.includes(item.route)).map(item=>({...item}));}
export function getPremiumDashboardMetrics({routeCount=0,localFirst=true,viewerReady=false}={}){if(!Number.isInteger(routeCount)||routeCount<0||typeof localFirst!=="boolean"||typeof viewerReady!=="boolean")throw new TypeError("dashboard metric inputs invalid");return[{value:String(routeCount),label:"Workspaces"},{value:localFirst?"Local-first":"Connected",label:"Privacy mode"},{value:viewerReady?"Ready":"Available",label:"3D viewer"}];}
export function validatePremiumTheme(theme){return["dark","system"].includes(theme)?theme:"dark";}
export function getFeatureRoute(feature){return PREMIUM_FEATURES.some(item=>item.route===feature)?feature:null;}
